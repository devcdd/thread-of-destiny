import { useCallback, useEffect, useRef, useState } from "react";
import type { ILatLng } from "@/shared/api/types";
import { callNative, HAS_NATIVE_BRIDGE } from "@/shared/lib/shell";
import { onNativeEvent, supports } from "@/shared/lib/nativeApp";

/**
 * granted면 위치를 받는 중이고, pending은 권한 창에 답을 기다리거나 첫 위치를 잡는 중이다. unsupported는 위치를 받을 방법이 없는 예전 앱이다.
 * failed는 권한은 있는데 위치를 잡지 못해 멈춘 것이라 request로 다시 받을 수 있다
 */
export type TPositionStatus = "idle" | "pending" | "granted" | "denied" | "failed" | "unsupported";

export interface IMyPosition extends ILatLng {
  /** 오차 반경(m) */
  accuracy: number;
}

/** 방향은 15도 단위로 끊는다. 앱이 방향마다 점 그림을 새로 떠서 가짓수를 24장으로 묶는다 */
const roundHeading = (degrees: number) => (Math.round(degrees / 15) * 15) % 360;

type TSource = "native" | "browser" | "none";

// 앱이 위치를 받는 정밀도(m)와 다시 알리는 간격. 지도에서 건물을 가리킬 만큼이면 충분하고, 더 정밀하게 받으면 배터리만 쓴다.
// 방향은 지도가 부채꼴을 화면마다 부드럽게 돌려서 1도마다 받는다.
const NATIVE_PRECISION = { accuracy: 10, distanceFilter: 10, headingFilter: 1 };

// 브라우저가 첫 위치를 이만큼(ms) 못 잡으면 멈추고 알린다. 안 주면 끝없이 기다려서 위치 버튼이 계속 깜빡인다.
const BROWSER_TIMEOUT = 20_000;

const sourceOf = async (): Promise<TSource> => {
  if (HAS_NATIVE_BRIDGE) return (await supports("location")) ? "native" : "none";
  return "geolocation" in navigator ? "browser" : "none";
};

/**
 * 지도 화면을 보는 동안 기기 위치를 계속 받는다. 화면을 떠나면 멈춘다. 위치는 서버에 보내지 않고 화면에만 쓴다.
 * 이미 허락한 사람은 화면을 열 때 바로 받고, 아직 묻지 않은 사람은 request를 부를 때 권한을 묻는다
 */
export const useMyPosition = () => {
  const [position, setPosition] = useState<IMyPosition>();
  const [status, setStatus] = useState<TPositionStatus>("idle");
  /** 바라보는 방향(북쪽에서 시계 방향 도). 앱은 나침반으로, 브라우저는 움직이는 방향으로 알고 모르면 없다 */
  const [heading, setHeading] = useState<number>();
  const sourceRef = useRef<Promise<TSource>>(undefined);
  const watchRef = useRef<number>(undefined);
  const hasPositionRef = useRef(false);

  const watchBrowser = useCallback(() => {
    if (watchRef.current !== undefined) return;
    setStatus(previous => (previous === "granted" ? previous : "pending"));
    watchRef.current = navigator.geolocation.watchPosition(
      ({ coords }) => {
        hasPositionRef.current = true;
        setStatus("granted");
        setPosition({ lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy });
        if (coords.heading !== null && !Number.isNaN(coords.heading)) setHeading(roundHeading(coords.heading));
      },
      error => {
        const isDenied = error.code === error.PERMISSION_DENIED;
        // 한 번 잡은 뒤에 잠깐 못 잡는 것은 그대로 두고 받던 위치를 쓴다.
        if (!isDenied && hasPositionRef.current) return;
        setStatus(isDenied ? "denied" : "failed");
        if (watchRef.current !== undefined) navigator.geolocation.clearWatch(watchRef.current);
        watchRef.current = undefined;
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: BROWSER_TIMEOUT },
    );
  }, []);

  const start = useCallback(
    async (prompt: boolean) => {
      // 앞서 거절했거나 못 잡은 상태가 남아 있으면, 다시 묻자마자 그 결과로 보인다.
      if (prompt) setStatus(previous => (previous === "granted" ? previous : "pending"));
      sourceRef.current ??= sourceOf();
      const source = await sourceRef.current;
      if (source === "none") {
        setStatus("unsupported");
        return;
      }
      if (source === "native") {
        const result = await callNative<"granted" | "pending" | "denied" | "undetermined">({ type: "location", action: "start", prompt, ...NATIVE_PRECISION }).catch(() => "denied" as const);
        if (result !== "undetermined") setStatus(result);
        return;
      }
      if (!prompt) {
        // 이미 허락한 사람만 조용히 받는다. permissions를 모르는 브라우저는 버튼을 누를 때까지 기다린다.
        const state = await navigator.permissions?.query({ name: "geolocation" }).then(
          result => result.state,
          () => undefined,
        );
        if (state === "granted") watchBrowser();
        else if (state === "denied") setStatus("denied");
        return;
      }
      watchBrowser();
    },
    [watchBrowser],
  );

  useEffect(() => {
    const off = onNativeEvent("location", payload => {
      if (payload.event === "update" && typeof payload.lat === "number" && typeof payload.lng === "number") {
        setStatus("granted");
        setPosition({ lat: payload.lat, lng: payload.lng, accuracy: typeof payload.accuracy === "number" ? payload.accuracy : 0 });
      } else if (payload.event === "heading" && typeof payload.heading === "number") {
        setHeading(roundHeading(payload.heading));
      } else if (payload.event === "status" && (payload.status === "granted" || payload.status === "denied" || payload.status === "failed")) {
        setStatus(payload.status);
      }
    });
    void start(false);
    return () => {
      off();
      if (watchRef.current !== undefined) navigator.geolocation.clearWatch(watchRef.current);
      watchRef.current = undefined;
      void sourceRef.current?.then(source => {
        if (source === "native") void callNative({ type: "location", action: "stop" }).catch(() => undefined);
      });
    };
  }, [start]);

  /** 권한을 묻고 받기 시작한다. 이미 받는 중이면 아무 일도 하지 않는다 */
  const request = useCallback(() => start(true), [start]);

  return { position, heading, status, request };
};

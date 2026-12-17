import { useEffect, useRef } from "react";
import { shareLive, stopLive } from "./api";
import { type ILatLng } from "@/shared/api/types";
import { useLatestRef } from "@/shared/hooks/useLatestRef";

// 상대 화면이 자연스럽게 따라오면서도 걸을 때마다 요청이 몰리지 않게, 위치가 바뀌어도 이 간격보다 자주 보내지 않는다.
const SEND_GAP_MS = 3_000;
// 가만히 있으면 기기가 새 위치를 주지 않아서, 서버가 끊긴 것으로 보고 지우기(2분) 전에 같은 위치를 다시 보낸다.
const HEARTBEAT_MS = 60_000;
const MOVE_METERS = 5;

const metersBetween = (a: ILatLng, b: ILatLng) => {
  const toRad = Math.PI / 180;
  const x = (b.lng - a.lng) * toRad * Math.cos(((a.lat + b.lat) / 2) * toRad);
  const y = (b.lat - a.lat) * toRad;
  return Math.hypot(x, y) * 6_371_000;
};

type TLive = ILatLng & { heading?: number };

/**
 * isSharing인 동안 내 위치를 상대에게 보낸다. 끄거나 화면을 떠나면 멈추고 서버의 위치를 지운다.
 * 서버가 받으면 보낸 위치로 onSent를, 실패하면 onError를 부른다. 실패하면 다음 위치나 1분 뒤에 다시 보낸다
 */
export const useLiveShare = (
  isSharing: boolean,
  position: ILatLng | undefined,
  heading: number | undefined,
  onError: (error: unknown) => void,
  onSent?: (at: ILatLng) => void,
) => {
  const latestRef = useRef<TLive>(undefined);
  latestRef.current = position && { lat: position.lat, lng: position.lng, heading };
  const sentRef = useRef<TLive & { at: number }>(undefined);
  const claimedRef = useRef(false);
  const trailingRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onErrorRef = useLatestRef(onError);
  const onSentRef = useLatestRef(onSent);

  const sendRef = useRef((force: boolean) => {
    const latest = latestRef.current;
    if (!latest) return;
    const sent = sentRef.current;
    const now = Date.now();
    if (!force && sent) {
      if (metersBetween(sent, latest) < MOVE_METERS && sent.heading === latest.heading) return;
      const wait = sent.at + SEND_GAP_MS - now;
      if (wait > 0) {
        // 마지막 위치를 빠뜨리지 않게 간격이 지나면 그때의 최신 위치를 보낸다.
        trailingRef.current ??= setTimeout(() => {
          trailingRef.current = undefined;
          sendRef.current(false);
        }, wait);
        return;
      }
    }
    sentRef.current = { ...latest, at: now };
    shareLive(latest, !claimedRef.current).then(
      () => {
        claimedRef.current = true;
        onSentRef.current?.(latest);
      },
      error => onErrorRef.current(error),
    );
  });

  useEffect(() => {
    if (isSharing) sendRef.current(false);
  }, [isSharing, position?.lat, position?.lng, heading]);

  useEffect(() => {
    if (!isSharing) return;
    claimedRef.current = false;
    sendRef.current(true);
    const beat = setInterval(() => sendRef.current(true), HEARTBEAT_MS);
    return () => {
      clearInterval(beat);
      clearTimeout(trailingRef.current);
      trailingRef.current = undefined;
      sentRef.current = undefined;
      void stopLive().catch(() => undefined);
    };
  }, [isSharing]);
};

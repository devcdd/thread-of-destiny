import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { reloadForMissingFile } from "@/app/appVersion";
import { hasLeaveGuard } from "@/app/router";
import { useIsScreenActive } from "@/app/screenStack";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import { isTextField } from "@/shared/lib/keyboard";
import { isOverlayOpen } from "@/shared/lib/overlays";
import { LoadState } from "@/shared/ui/LoadState";

const FAILED = new Error("화면을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요");

/**
 * 이만큼 지나도 받기가 끝나지 않으면 실패로 본다. 와이파이와 LTE가 바뀐 직후처럼 요청이 실패하지도 않고 멈출 때가 있고,
 * 한번 멈춘 파일은 문서를 새로 열기 전에는 다시 받지 않는다
 */
const STUCK_MS = 15_000;

const isBusy = () => isOverlayOpen() || hasLeaveGuard() || isTextField(document.activeElement);

/**
 * 코드를 따로 받는 화면. 받는 동안과 실패했을 때는 renderWaiting이 나갈 버튼을 둔 틀에 LoadState를 넣어 그린다. 미리 받으려면 preload를 부른다.
 * React의 lazy는 한 번 실패하면 다시 받지 않고 앱을 통째로 내려서 쓰지 않는다
 */
export const lazyScreen = <P extends object>(load: () => Promise<ComponentType<P>>, renderWaiting: (loadState: ReactNode, props: P) => ReactNode) => {
  let Screen: ComponentType<P> | undefined;
  let loading: Promise<void> | undefined;
  let isStuck = false;
  const preload = () =>
    (loading ??= load().then(
      loaded => {
        Screen = loaded;
        isStuck = false;
      },
      (error: unknown) => {
        loading = undefined;
        isStuck = false;
        throw error;
      },
    ));

  const LazyScreen = (props: P) => {
    const [isFetching, setIsFetching] = useState(!Screen);
    const [error, setError] = useState<Error>();
    const isShownRef = useRef(false);
    const isActiveRef = useLatestRef(useIsScreenActive());

    const fetchScreen = async (isAsked: boolean) => {
      // 이번에 처음 멈춘 것까지 치면 느린 연결에서 다 받기 전에 문서를 끝없이 새로 연다.
      const wasStuck = isStuck;
      // 스택에 숨은 화면은 마운트된 채라 isShownRef만으로는 떠난 것을 모른다.
      const canReload = () => !Screen && isShownRef.current && isActiveRef.current && (isAsked || !isBusy());
      setIsFetching(true);
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        if (isStuck) throw FAILED;
        const loaded = preload();
        const stuck = new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            isStuck = true;
            // 느려서 늦은 것이면 다 받은 때에 화면을 보여 준다.
            loaded.then(() => isShownRef.current && setError(undefined), () => undefined);
            reject(FAILED);
          }, STUCK_MS);
        });
        await Promise.race([loaded, stuck]);
        setError(undefined);
      } catch {
        // 새로 불러오기 시작했으면 문서가 바뀔 때까지 받는 중으로 둔다.
        if (canReload() && (await reloadForMissingFile({ isAsked: isAsked || wasStuck, canReload }))) return;
        setError(FAILED);
      } finally {
        clearTimeout(timer);
      }
      setIsFetching(false);
    };

    useEffect(() => {
      isShownRef.current = true;
      if (isFetching) void fetchScreen(false);
      return () => {
        isShownRef.current = false;
      };
    }, []);

    if (Screen) return <Screen {...props} />;
    return renderWaiting(<LoadState query={{ error, isFetching, refetch: () => fetchScreen(true) }} className="my-auto py-16" />, props);
  };

  return Object.assign(LazyScreen, { preload });
};

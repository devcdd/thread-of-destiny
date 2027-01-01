import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { reloadForMissingFile } from "@/app/appVersion";
import { hasLeaveGuard } from "@/app/router";
import { isTextField } from "@/shared/lib/keyboard";
import { isOverlayOpen } from "@/shared/lib/overlays";
import { LoadState } from "@/shared/ui/LoadState";

const FAILED = new Error("화면을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요");

const isBusy = () => isOverlayOpen() || hasLeaveGuard() || isTextField(document.activeElement);

/**
 * 코드를 따로 받는 화면. 받는 동안과 실패했을 때는 renderWaiting이 나갈 버튼을 둔 틀에 LoadState를 넣어 그린다. 미리 받으려면 preload를 부른다.
 * React의 lazy는 한 번 실패하면 다시 받지 않고 앱을 통째로 내려서 쓰지 않는다
 */
export const lazyScreen = <P extends object>(load: () => Promise<ComponentType<P>>, renderWaiting: (loadState: ReactNode, props: P) => ReactNode) => {
  let Screen: ComponentType<P> | undefined;
  let loading: Promise<void> | undefined;
  const preload = () =>
    (loading ??= load().then(
      loaded => void (Screen = loaded),
      (error: unknown) => {
        loading = undefined;
        throw error;
      },
    ));

  const LazyScreen = (props: P) => {
    const [isFetching, setIsFetching] = useState(!Screen);
    const [error, setError] = useState<Error>();
    const isShownRef = useRef(false);

    const fetchScreen = async (isAsked: boolean) => {
      setIsFetching(true);
      try {
        await preload();
        setError(undefined);
      } catch {
        // 새로 불러오기 시작했으면 문서가 바뀔 때까지 받는 중으로 둔다.
        if (isShownRef.current && (isAsked || !isBusy()) && (await reloadForMissingFile({ isAsked }))) return;
        setError(FAILED);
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

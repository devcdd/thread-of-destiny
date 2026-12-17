import { useCallback, useEffect, useRef, useState } from "react";
import { getAppInfo, type IAppInfo } from "@/shared/lib/nativeApp";

/** 알림 권한은 앱 밖 설정에서 바뀌어서 화면으로 돌아올 때마다 다시 묻는다. refresh는 권한을 바꾼 직후처럼 바로 다시 읽을 때 부른다 */
export const useAppInfo = () => {
  const [info, setInfo] = useState<IAppInfo>();
  const isMountedRef = useRef(true);
  const refresh = useCallback(async () => {
    const next = await getAppInfo({ fresh: true });
    if (isMountedRef.current) setInfo(next);
  }, []);
  useEffect(() => {
    isMountedRef.current = true;
    const sync = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      isMountedRef.current = false;
      document.removeEventListener("visibilitychange", sync);
    };
  }, [refresh]);
  return { info, refresh };
};

import { useSyncExternalStore } from "react";

const subscribe = (listener: () => void) => {
  document.addEventListener("visibilitychange", listener);
  return () => document.removeEventListener("visibilitychange", listener);
};

/** 창이나 앱이 가려지지 않고 화면에 보이는지 */
export const usePageVisible = () => useSyncExternalStore(subscribe, () => document.visibilityState === "visible");

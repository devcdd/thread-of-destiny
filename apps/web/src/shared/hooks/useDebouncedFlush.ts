import { useCallback, useEffect, useRef } from "react";
import { useLatestRef } from "./useLatestRef";

/**
 * 누를 때마다 모아 두고, 손을 멈춘 지 delayMs가 지나면 flush를 한 번 부른다.
 * 화면을 떠날 때도 모아 둔 것을 버리지 않게 flush(true)를 부른다. true는 페이지가 닫혀도 요청을 끝까지 보내라는 keepalive다
 */
export const useDebouncedFlush = (flush: (keepalive: boolean) => void, delayMs: number) => {
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flushRef = useLatestRef(flush);
  const flushNow = useCallback((keepalive = false) => {
    clearTimeout(timerRef.current);
    timerRef.current = undefined;
    flushRef.current(keepalive);
  }, []);
  const schedule = useCallback(() => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => flushNow(), delayMs);
  }, [delayMs, flushNow]);
  const isScheduled = useCallback(() => timerRef.current !== undefined, []);
  useEffect(() => () => flushNow(true), [flushNow]);
  return { schedule, flushNow, isScheduled };
};

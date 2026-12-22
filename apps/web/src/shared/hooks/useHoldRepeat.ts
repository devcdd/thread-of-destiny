import { useCallback, useEffect, useRef, type PointerEvent } from "react";
import { haptic } from "@/shared/lib/haptics";
import { HOLD_DELAY_MS, HOLD_MAX, startHoldRepeat } from "@/shared/lib/holdRepeat";
import { useLatestRef } from "./useLatestRef";

/**
 * 버튼을 꾹 누르고 있으면 onStep을 점점 빠르게 되풀이한다. 돌려준 핸들러를 버튼에 펼쳐 붙인다.
 * 꾹 눌렀다 떼면 click이 한 번 더 오므로, 버튼의 onClick은 먼저 consumeClick()이 true인지 보고 건너뛴다.
 * 누르는 순간 버튼이 이미 한 번 셌으면 firstStep을 1로 준다. max는 한 번 꾹 눌러 올릴 수 있는 최대 수다.
 * 한 번에 여럿씩 올리려면 amountOf를 주고, onStep이 받는 수만큼 올린다.
 * 스크롤되는 화면에 놓인 버튼에는 ref도 붙인다. 꾹 누르는 중에 손가락이 움직여도 스크롤로 넘어가 끊기지 않게 한다
 */
export const useHoldRepeat = (onStep: (amount: number) => void, firstStep = 0, max = HOLD_MAX, amountOf?: (step: number) => number) => {
  const onStepRef = useLatestRef(onStep);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stopRepeatRef = useRef<() => void>(undefined);
  const repeatedRef = useRef(false);

  const isRepeatingRef = useRef(false);

  const stop = () => {
    clearTimeout(timerRef.current);
    stopRepeatRef.current?.();
    isRepeatingRef.current = false;
  };
  useEffect(() => stop, []);

  // 되풀이가 시작된 뒤의 touchmove만 막는다. 그 전에 움직이면 평소처럼 스크롤된다.
  // React가 붙이는 touchmove는 passive라 preventDefault가 듣지 않아서 직접 붙인다.
  const ref = useCallback((element: HTMLElement | null) => {
    if (!element) return;
    const keepHolding = (event: TouchEvent) => {
      if (isRepeatingRef.current && event.cancelable) event.preventDefault();
    };
    element.addEventListener("touchmove", keepHolding, { passive: false });
    return () => element.removeEventListener("touchmove", keepHolding);
  }, []);

  return {
    ref,
    handlers: {
      onPointerDown: (event: PointerEvent) => {
        if (event.button !== 0) return;
        stop();
        repeatedRef.current = false;
        timerRef.current = setTimeout(() => {
          repeatedRef.current = true;
          isRepeatingRef.current = true;
          stopRepeatRef.current = startHoldRepeat(amount => onStepRef.current(amount), () => haptic("warning"), firstStep, max, amountOf);
        }, HOLD_DELAY_MS);
      },
      onPointerUp: stop,
      onPointerLeave: stop,
      onPointerCancel: stop,
      // 휴대폰에서 길게 누르면 뜨는 메뉴가 누르기를 끊지 않게 막는다.
      onContextMenu: (event: { preventDefault: () => void }) => event.preventDefault(),
    },
    consumeClick: () => {
      const repeated = repeatedRef.current;
      repeatedRef.current = false;
      return repeated;
    },
  };
};

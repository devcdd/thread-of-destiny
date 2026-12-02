import { useEffect, useRef, type PointerEvent } from "react";
import { haptic } from "./haptics";
import { HOLD_DELAY_MS, HOLD_MAX, holdInterval } from "./holdRepeat";

/**
 * 버튼을 꾹 누르고 있으면 onStep을 점점 빠르게 되풀이한다. 돌려준 핸들러를 버튼에 펼쳐 붙인다.
 * 꾹 눌렀다 떼면 click이 한 번 더 오므로, 버튼의 onClick은 먼저 consumeClick()이 true인지 보고 건너뛴다
 */
export const useHoldRepeat = (onStep: () => void) => {
  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const repeatedRef = useRef(false);

  const stop = () => clearTimeout(timerRef.current);
  useEffect(() => stop, []);

  const run = (step: number) => {
    onStepRef.current();
    if (step + 1 >= HOLD_MAX) {
      haptic("warning");
      return;
    }
    timerRef.current = setTimeout(() => run(step + 1), holdInterval(step));
  };

  return {
    handlers: {
      onPointerDown: (event: PointerEvent) => {
        if (event.button !== 0) return;
        stop();
        repeatedRef.current = false;
        timerRef.current = setTimeout(() => {
          repeatedRef.current = true;
          run(0);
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

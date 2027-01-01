import { useCallback, type RefObject } from "react";
import type { TMeetStage } from "./meetStage";

/** 장면 위에 뜬 알림에 다는 ref. 알림이 덮은 자리를 stage에 알려서, 화면 밖의 상대를 가리키는 얼굴이 그 밑에 깔리지 않게 한다 */
export const useCueCover = (stageRef: RefObject<TMeetStage | undefined>, canvasRef: RefObject<HTMLCanvasElement | null>) =>
  useCallback(
    (element: HTMLElement | null) => {
      const canvas = canvasRef.current;
      if (!element || !canvas) return;
      let uncover: (() => void) | undefined;
      const measure = () => {
        // 나타날 때 커지는 동작에 흔들리지 않게 배치된 자리로 잰다.
        let [left, top] = [0, 0];
        for (let at: Element | null = element; at instanceof HTMLElement && at !== canvas.parentElement; at = at.offsetParent) {
          left += at.offsetLeft;
          top += at.offsetTop;
        }
        uncover?.();
        uncover = stageRef.current?.cover({ left, right: left + element.offsetWidth, top, bottom: top + element.offsetHeight });
      };
      // 처음 재는 것도 observer에 맡긴다. ref가 달릴 때는 아직 stage가 없을 수 있다.
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      observer.observe(canvas);
      return () => {
        observer.disconnect();
        uncover?.();
      };
    },
    [stageRef, canvasRef],
  );

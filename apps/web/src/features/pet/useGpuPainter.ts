import { useEffect, useRef, type RefObject } from "react";
import { keepGpu } from "./keepGpu";
import type { TPetStage } from "./petStage";

/**
 * GPU 모드가 켜져 있으면 셰이더와 그림이 준비되는 대로 그리는 쪽을 GPU로 바꾼다.
 * 준비하는 동안과 쓸 수 없는 기기에서는 canvas 2D가 그대로 그린다. canvas를 넣을 자리의 ref를 돌려준다
 */
export const useGpuPainter = (stageRef: RefObject<TPetStage | undefined>, isOn: boolean) => {
  const hostRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isOn) return;
    return keepGpu(async (onLost, isStale) => {
      // 버린 컨텍스트는 되살릴 수 없어서 켤 때마다 canvas를 새로 만든다.
      const canvas = document.createElement("canvas");
      canvas.className = "absolute inset-0 size-full motion-safe:animate-[fade-in_320ms_ease-out]";
      const { createGpuPainter } = await import("./gpu/gpuPainter");
      const painter = await createGpuPainter(canvas, onLost);
      if (isStale()) return () => painter.destroy();
      stageRef.current?.replacePainter(painter, () => hostRef.current?.append(canvas));
      return () => {
        stageRef.current?.restorePainter();
        painter.destroy();
        canvas.remove();
      };
    });
  }, [isOn, stageRef]);
  return hostRef;
};

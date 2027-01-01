import { useEffect, useRef, useState, type RefObject } from "react";
import { emptyCanvas } from "./discard";
import { isForced2d } from "./forced2d";
import { keepGpu } from "./keepGpu";
import type { TPetStage } from "./petStage";

/**
 * 셰이더와 그림이 준비되는 대로 그리는 쪽을 GPU로 바꾼다.
 * 준비하는 동안과 쓸 수 없는 기기에서는 canvas 2D가 그대로 그린다. canvas를 넣을 자리의 ref와, 더 기다려도 그림이 바뀌지 않는지(isSettled)를 돌려준다
 */
export const useGpuPainter = (stageRef: RefObject<TPetStage | undefined>) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [isSettled, setIsSettled] = useState(isForced2d);
  useEffect(() => {
    if (isForced2d) return;
    return keepGpu(
      async (onLost, isStale) => {
        // 버린 컨텍스트는 되살릴 수 없어서 켤 때마다 canvas를 새로 만든다.
        const canvas = document.createElement("canvas");
        canvas.className = "absolute inset-0 size-full motion-safe:animate-[fade-in_240ms_ease-out]";
        const { createGpuPainter } = await import("./gpu/gpuPainter");
        const painter = await createGpuPainter(canvas, onLost);
        if (isStale()) return () => painter.destroy();
        stageRef.current?.replacePainter(painter, () => {
          hostRef.current?.append(canvas);
          setIsSettled(true);
        });
        return () => {
          stageRef.current?.restorePainter();
          painter.destroy();
          canvas.remove();
          emptyCanvas(canvas);
        };
      },
      () => setIsSettled(true),
    );
  }, [stageRef]);
  return { hostRef, isSettled };
};

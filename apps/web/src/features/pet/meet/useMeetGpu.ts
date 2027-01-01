import { useEffect, useRef, type RefObject } from "react";
import { emptyCanvas } from "@/features/pet/discard";
import { isForced2d } from "@/features/pet/forced2d";
import { keepGpu } from "@/features/pet/keepGpu";
import type { TMeetStage } from "./meetStage";

/**
 * 만나기의 캐릭터와 집 안을 WebGL로 그리고 바깥 장소를 비춘다. 준비하는 동안과 쓸 수 없는 기기에서는 canvas 2D가 그대로 그린다.
 * stageKey는 무대를 새로 만들게 하는 값이다. canvas를 넣을 자리의 ref를 돌려준다
 */
export const useMeetGpu = (stageRef: RefObject<TMeetStage | undefined>, stageKey: string) => {
  const hostRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isForced2d) return;
    return keepGpu(
      async (onLost, isStale) => {
        const canvas = document.createElement("canvas");
        const top = document.createElement("canvas");
        for (const each of [canvas, top]) each.className = "absolute inset-0 size-full";
        const { createMeetGpu } = await import("./meetGpu");
        const gpu = await createMeetGpu(canvas, top, onLost);
        if (isStale()) return () => gpu.destroy();
        hostRef.current?.append(canvas, top);
        stageRef.current?.setGpu(gpu);
        return () => {
          stageRef.current?.setGpu(undefined);
          gpu.destroy();
          canvas.remove();
          top.remove();
          emptyCanvas(canvas, top);
        };
      },
      () => stageRef.current?.giveUpGpu(),
    );
  }, [stageRef, stageKey]);
  return hostRef;
};

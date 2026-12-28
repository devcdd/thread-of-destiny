import { useEffect, useRef, type RefObject } from "react";
import type { IPainter } from "./painter";
import type { TPetStage } from "./petStage";

/** 앱을 오래 내려 두면 기기가 GPU 메모리를 거둬 간다. 다시 볼 때 새로 만들되, 계속 잃는 기기에서는 그만둔다 */
const MAX_LOSSES = 3;
const RETRY_MS = 800;

/**
 * GPU 모드가 켜져 있으면 셰이더와 그림이 준비되는 대로 그리는 쪽을 GPU로 바꾼다.
 * 준비하는 동안과 쓸 수 없는 기기에서는 canvas 2D가 그대로 그린다. canvas를 넣을 자리의 ref를 돌려준다
 */
export const useGpuPainter = (stageRef: RefObject<TPetStage | undefined>, isOn: boolean) => {
  const hostRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isOn) return;
    let isGone = false;
    let losses = 0;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let drop: (() => void) | undefined;

    const start = async () => {
      // 버린 컨텍스트는 되살릴 수 없어서 켤 때마다 canvas를 새로 만든다.
      const canvas = document.createElement("canvas");
      canvas.className = "absolute inset-0 size-full motion-safe:animate-[fade-in_320ms_ease-out]";
      let painter: IPainter | undefined;
      const lose = () => {
        drop?.();
        losses += 1;
        if (!isGone && losses < MAX_LOSSES) retry = setTimeout(startWhenSeen, RETRY_MS);
      };
      try {
        const { createGpuPainter } = await import("./gpu/gpuPainter");
        if (isGone) return;
        painter = await createGpuPainter(canvas, lose);
      } catch (reason) {
        console.warn("GPU로 그리지 못해 canvas 2D로 그려요", reason);
        return;
      }
      drop = () => {
        drop = undefined;
        stageRef.current?.restorePainter();
        painter?.destroy();
        canvas.remove();
      };
      if (isGone) return drop();
      stageRef.current?.replacePainter(painter, () => hostRef.current?.append(canvas));
    };
    const startWhenSeen = () => {
      if (document.visibilityState === "visible") return void start();
      document.addEventListener("visibilitychange", startWhenSeen, { once: true });
    };

    void start();
    return () => {
      isGone = true;
      clearTimeout(retry);
      document.removeEventListener("visibilitychange", startWhenSeen);
      drop?.();
    };
  }, [isOn, stageRef]);
  return hostRef;
};

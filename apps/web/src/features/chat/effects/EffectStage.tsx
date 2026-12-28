import { useEffect, useRef } from "react";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import type { TChatEffect } from "./chatEffects";
import { sceneOf } from "./scenes";

// 배율이 3인 휴대폰에서 다 그리면 픽셀이 두 배로 늘지만 흐린 빛이라 차이가 보이지 않는다.
const MAX_RATIO = 2;
const STILL_MS = 1800;

/** 채팅 위에 효과를 한 번 그리고 끝나면 onDone을 부른다. 누르는 것을 막지 않아서 뜨는 동안에도 이어서 쓴다 */
export const EffectStage = ({ effect, onDone }: { effect: TChatEffect; onDone: () => void }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onDoneRef = useLatestRef(onDone);
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) {
      onDoneRef.current();
      return;
    }
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_RATIO);
    const { clientWidth: width, clientHeight: height } = canvas;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const scene = sceneOf(effect, width, height, ratio);
    const paint = (time: number) => {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, width, height);
      scene.draw(ctx, time);
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      paint(scene.stillAt);
      const timer = setTimeout(() => onDoneRef.current(), STILL_MS);
      return () => clearTimeout(timer);
    }
    let startedAt: number | undefined;
    let frame = requestAnimationFrame(function tick(now) {
      startedAt ??= now;
      const time = (now - startedAt) / 1000;
      if (time >= scene.duration) {
        onDoneRef.current();
        return;
      }
      paint(time);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [effect]);
  return <canvas ref={canvasRef} aria-hidden className="pointer-events-none fixed inset-0 z-40 size-full" />;
};

import { bakeLater } from "./bakeQueue";
import type { ICharacterSpec } from "./parts.js";
import { portraitJob, sketchPortrait } from "./portrait";

/** 화면에 보이기 시작한 캐릭터만 굽는다. 상점 목록은 수십 명이라 한꺼번에 구우면 휴대폰이 버벅인다 */
export const mountPortrait = (open: HTMLCanvasElement, shut: HTMLCanvasElement | null, spec: ICharacterSpec, view: readonly number[], width: number) => {
  const stops: (() => void)[] = [];
  const start = () => {
    const ratio = Math.min(3, window.devicePixelRatio || 1);
    const pixels = Math.round((open.clientWidth || width) * ratio);
    for (const canvas of [open, shut]) {
      if (!canvas) continue;
      canvas.width = pixels;
      canvas.height = Math.round((pixels * view[3]!) / view[2]!);
    }
    const job = portraitJob(open, spec, view);
    if (job.isReady()) job.step();
    else {
      stops.push(bakeLater(() => (sketchPortrait(open, spec, view), false), true));
      stops.push(bakeLater(job.step));
    }
    if (shut) stops.push(bakeLater(portraitJob(shut, spec, view, true).step));
  };
  const watcher = new IntersectionObserver(
    entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      watcher.disconnect();
      start();
    },
    { rootMargin: "120px" },
  );
  watcher.observe(open);
  return () => {
    watcher.disconnect();
    for (const stop of stops) stop();
  };
};

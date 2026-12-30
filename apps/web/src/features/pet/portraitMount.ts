import { bakeLater, fitCanvas, whenSeen } from "./bakeQueue";
import type { ICharacterSpec } from "./parts.js";
import { portraitJob, sketchPortrait } from "./portrait";

/** 화면에 보이기 시작한 캐릭터를 굽는다. shut은 눈을 감은 그림을 겹쳐 둘 canvas다 */
export const mountPortrait = (open: HTMLCanvasElement, shut: HTMLCanvasElement | null, spec: ICharacterSpec, view: readonly number[], width: number) =>
  whenSeen(open, () => {
    for (const canvas of [open, shut]) if (canvas) fitCanvas(canvas, width, view);
    const stops: (() => void)[] = [];
    const job = portraitJob(open, spec, view);
    if (job.isReady()) job.step();
    else {
      stops.push(bakeLater(() => (sketchPortrait(open, spec, view), false), true));
      stops.push(bakeLater(job.step));
    }
    if (shut) stops.push(bakeLater(portraitJob(shut, spec, view, true).step));
    return stops;
  });

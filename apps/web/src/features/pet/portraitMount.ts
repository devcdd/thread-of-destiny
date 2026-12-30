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
    if (shut) stops.push(bakeLater(portraitJob(shut, spec, view, { isShut: true }).step));
    return stops;
  });

/** 화면에 걸지 않은 canvas에 굽는다. width는 그림의 화소 폭이고, isHead면 목 아래를 뺀다 */
export const bakePortrait = (spec: ICharacterSpec, view: readonly number[], width: number, isHead = false) =>
  new Promise<HTMLCanvasElement>(resolve => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = Math.round((width * view[3]!) / view[2]!);
    const job = portraitJob(canvas, spec, view, { isHead });
    bakeLater(() => {
      if (job.step()) return true;
      resolve(canvas);
      return false;
    });
  });

/** canvas를 PNG 주소로 바꾸고 canvas는 비운다 */
export const toImage = (canvas: HTMLCanvasElement) => {
  const url = canvas.toDataURL("image/png");
  canvas.width = canvas.height = 0;
  return url;
};

/** 앱의 위젯과 네이티브 지도처럼 canvas를 넘길 수 없는 자리에 쓰는 PNG 주소 */
export const portraitImage = async (spec: ICharacterSpec, view: readonly number[], width: number) => toImage(await bakePortrait(spec, view, width));

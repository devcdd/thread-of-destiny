import { PROP_SHADE } from "@/features/pet/gpu/propLook";
import { boxOf, type IBox, type IInk } from "@/features/pet/ink";
import type { ISheet } from "./landPainter";
import { finish, sculptSlowly, sketch, type TSteps } from "./sculpt";

/** 한 장으로 굽는 가로 화소의 상한. 오래된 기기의 canvas 한도(4096)보다 넉넉히 작게 잡는다 */
const SHEET_PIXELS = 3600;
/** 그림 한 장이 쓰는 화소의 상한. 언덕과 길처럼 넓은 것은 배율을 낮춰 굽는다. 멀리 있거나 바닥에 깔린 것이라 조금 흐려도 티가 나지 않는다 */
const SHEET_AREA = 1_600_000;
/** 한 장소에서 구워 두는 화소의 상한. 넘으면 남은 그림은 그때그때 그린다 */
const BUDGET_PIXELS = 18_000_000;
/** 한 프레임에 굽는 데 쓰는 시간. 넘으면 다음 프레임으로 미루고 그동안 빛 없이 그린다 */
const FRAME_BUDGET_MS = 12;
/** 걷는 동안 곧 보일 그림을 미리 굽는 데 한 프레임에 쓰는 시간 */
const AHEAD_BUDGET_MS = 5;
/** 화면이 가려진 동안에는 멈칫해도 보이지 않아서 한 프레임에 이만큼 굽는다 */
const HURRY_BUDGET_MS = 44;
/** 이만큼 지나면 다음 프레임으로 본다 */
const FRAME_MS = 12;
/** 드리운 그림자는 눌려 보여서 이만큼 줄여 굽는다 */
const SHADOW_RATIO = 0.8;

/** 그림 크기에 맞춰 낮춘 배율 */
export const sheetRatioOf = ({ left, top, right, bottom }: IBox, ratio: number) => {
  const width = Math.max(1, right - left);
  const height = Math.max(1, bottom - top);
  return Math.min(ratio, SHEET_PIXELS / width, Math.sqrt(SHEET_AREA / (width * height)));
};

/** 찍은 그림을 받아 적는 쪽. GPU가 장소를 비출 때 쓴다 */
export interface IStampFollower {
  stamp: (ctx: CanvasRenderingContext2D, sheet: ISheet, isFlat: boolean) => void;
  ground: (ctx: CanvasRenderingContext2D, top: number, soil: readonly [string, string]) => void;
}

const discard = (sheet: ISheet | undefined) => {
  // 크기를 0으로 줄여야 iOS가 canvas 메모리를 바로 돌려준다.
  if (sheet) sheet.image.width = sheet.image.height = 0;
};

const stamp = (ctx: CanvasRenderingContext2D, { box, image }: ISheet) => ctx.drawImage(image, box.left, box.top, box.right - box.left, box.bottom - box.top);

/** 그림의 모양을 한 색으로 채운 그림자 한 장 */
const shadowOf = ({ box, image }: ISheet): ISheet => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil((box.right - box.left) * SHADOW_RATIO);
  canvas.height = Math.ceil((box.bottom - box.top) * SHADOW_RATIO);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = "rgb(66, 58, 84)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return { box, image: canvas };
};

/** 카메라 바로 앞에 있어서 shade만큼 한 톤 어둡게 한 그림 한 장 */
const dimOf = ({ box, image }: ISheet, shade: number): ISheet => {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(image, 0, 0);
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = PROP_SHADE.color;
  ctx.globalAlpha = shade;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return { box, image: canvas };
};

/**
 * 모양이 바뀌지 않는 그림을 처음 그릴 때 빛까지 비춰 구워 두고, 다음부터는 구운 그림을 찍는다.
 * 넓은 장소의 나무와 집을 매 프레임 선으로 다시 그리면 휴대폰에서 프레임이 밀려서, 방(stageRoom)처럼 한 번만 그린다
 */
export const createStillKiln = ({ isSnowy = false }: { /** 눈이 내리는 장소. 눈을 받는 그림마다 눈을 얹어 굽는다 */ isSnowy?: boolean } = {}) => {
  let ratio = 0;
  let pixels = 0;
  let frameAt = 0;
  let spent = 0;
  let budget = FRAME_BUDGET_MS;
  /** 이번 프레임에 아직 굽지 못해 빛 없이 그린 것이 있는지 */
  let isWaiting = false;
  /** undefined는 자리가 모자라 굽지 못한 그림이다 */
  const sheets = new Map<IInk[], ISheet | undefined>();
  const shadows = new Map<IInk[], ISheet>();
  const dims = new Map<IInk[], ISheet>();

  let follower: IStampFollower | undefined;
  /** 여러 프레임에 나눠 굽고 있는 그림 */
  let slow: { inks: IInk[]; steps: TSteps<ISheet> } | undefined;

  const drop = () => {
    slow = undefined;
    for (const sheet of [...sheets.values(), ...shadows.values(), ...dims.values()]) discard(sheet);
    sheets.clear();
    shadows.clear();
    dims.clear();
    pixels = 0;
  };

  /** 이번 프레임에 구울 시간이 남았는지 */
  const hasTime = () => {
    const now = performance.now();
    if (now - frameAt > FRAME_MS + spent) {
      frameAt = now;
      spent = 0;
    }
    return spent < budget;
  };

  const start = (inks: IInk[], isFlat: boolean, catchesSnow: boolean) => {
    const box = boxOf(inks);
    if (!Number.isFinite(box.left)) return undefined;
    const own = sheetRatioOf(box, ratio);
    const size = (box.right - box.left) * (box.bottom - box.top) * own * own;
    if (pixels + size > BUDGET_PIXELS) return undefined;
    pixels += size;
    return sculptSlowly(inks, own, { isFlat, isSnowy, catchesSnow, keepsBumps: true });
  };

  /** 굽는 데 든 시간을 센다 */
  const timed = <T,>(work: () => T): T | undefined => {
    const from = performance.now();
    try {
      return work();
    } catch {
      // 메모리가 모자라면 canvas를 못 만든다. 선으로 그린다.
      return undefined;
    } finally {
      spent += performance.now() - from;
    }
  };

  const bake = (inks: IInk[], isFlat: boolean, catchesSnow: boolean): ISheet | undefined => {
    const steps = slow?.inks === inks ? slow.steps : start(inks, isFlat, catchesSnow);
    if (slow?.inks === inks) slow = undefined;
    return steps && timed(() => finish(steps));
  };

  /** 굽던 그림을 시간이 되는 만큼만 더 굽는다. 다 구웠으면 true를 돌려준다 */
  const bakeAhead = (now: { inks: IInk[]; steps: TSteps<ISheet> }) => {
    const until = performance.now() + Math.max(AHEAD_BUDGET_MS, budget === HURRY_BUDGET_MS ? budget : 0);
    const last = timed(() => {
      for (;;) {
        const step = now.steps.next();
        if (step.done || performance.now() > until) return step;
      }
    });
    if (last && !last.done) return false;
    sheets.set(now.inks, last?.value);
    slow = undefined;
    return true;
  };

  const sheetOf = (inks: IInk[], isFlat: boolean, catchesSnow: boolean) => {
    if (!sheets.has(inks) && ratio > 0 && hasTime()) sheets.set(inks, bake(inks, isFlat, catchesSnow));
    return sheets.get(inks);
  };

  return {
    /** 그림 한 칸의 화소 수. 바뀌면 구워 둔 것을 버리고 다시 굽는다 */
    setRatio(next: number) {
      if (next === ratio) return;
      ratio = next;
      drop();
    },
    /** isFlat이면 바닥에 깔린 그림이라 부풀리지 않는다. catchesSnow면 눈이 올 때 윗변에 눈이 쌓인다 */
    draw(ctx: CanvasRenderingContext2D, inks: IInk[], isFlat = false, catchesSnow = false) {
      const sheet = sheetOf(inks, isFlat, catchesSnow);
      if (sheet) {
        follower?.stamp(ctx, sheet, isFlat);
        return stamp(ctx, sheet);
      }
      if (!sheets.has(inks)) isWaiting = true;
      sketch(ctx, inks);
    },
    /** 장소의 조명을 받지 않게 찍는다 */
    drawUnlit(ctx: CanvasRenderingContext2D, inks: IInk[]) {
      const sheet = sheetOf(inks, false, false);
      if (sheet) return stamp(ctx, sheet);
      if (!sheets.has(inks)) isWaiting = true;
      sketch(ctx, inks);
    },
    /** 찍는 그림을 next가 받아 적게 한다. 비우면 그만둔다 */
    follow(next?: IStampFollower) {
      follower = next;
    },
    /** 그 위로 땅을 깔았다고 알린다. 땅에 가린 먼 언덕의 아랫부분까지 비추지 않게 한다 */
    layGround: (ctx: CanvasRenderingContext2D, top: number, soil: readonly [string, string]) => follower?.ground(ctx, top, soil),
    /** 곧 보일 그림을 시간이 남을 때 미리 굽는다. 시간이 없으면 false를 돌려준다 */
    warm(inks: IInk[], isFlat: boolean, catchesSnow: boolean) {
      if (sheets.has(inks)) return true;
      if (isWaiting || ratio === 0 || !hasTime()) return false;
      if (!slow) {
        const steps = start(inks, isFlat, catchesSnow);
        if (!steps) return !!sheets.set(inks, undefined);
        slow = { inks, steps };
      }
      const isMine = slow.inks === inks;
      return bakeAhead(slow) && isMine;
    },
    /** 앞서 물은 뒤로 굽지 못한 채 그린 것이 있었는지 */
    takeWaiting() {
      const was = isWaiting;
      isWaiting = false;
      return was;
    },
    /** 화면이 가려진 동안 서둘러 굽는다 */
    hurry(isOn: boolean) {
      budget = isOn ? HURRY_BUDGET_MS : FRAME_BUDGET_MS;
    },
    /** 그림의 모양대로 드리운 그림자. 아직 굽지 않은 그림은 건너뛴다 */
    drawShadow(ctx: CanvasRenderingContext2D, inks: IInk[]) {
      const sheet = sheets.get(inks);
      if (!sheet) return;
      let shadow = shadows.get(inks);
      if (!shadow) shadows.set(inks, (shadow = shadowOf(sheet)));
      stamp(ctx, shadow);
    },
    /** 카메라 바로 앞에 있어 한 톤 어두운 그림. 굽기 전에는 그리지 않는다 */
    drawDim(ctx: CanvasRenderingContext2D, inks: IInk[], catchesSnow: boolean, shade: number) {
      const sheet = sheetOf(inks, false, catchesSnow);
      if (!sheet) {
        if (!sheets.has(inks)) isWaiting = true;
        return;
      }
      let dim = dims.get(inks);
      if (!dim) dims.set(inks, (dim = dimOf(sheet, shade)));
      stamp(ctx, dim);
    },
    release: drop,
  };
};

export type TStillKiln = ReturnType<typeof createStillKiln>;

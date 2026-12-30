import { boxOf, type IBox, type IInk } from "@/features/pet/ink";
import { sculpt, sketch } from "./sculpt";

/** 한 장으로 굽는 가로 화소의 상한. 오래된 기기의 canvas 한도(4096)보다 넉넉히 작게 잡는다 */
const SHEET_PIXELS = 3600;
/** 그림 한 장이 쓰는 화소의 상한. 언덕과 길처럼 넓은 것은 배율을 낮춰 굽는다. 멀리 있거나 바닥에 깔린 것이라 조금 흐려도 티가 나지 않는다 */
const SHEET_AREA = 1_600_000;
/** 한 장소에서 구워 두는 화소의 상한. 넘으면 남은 그림은 그때그때 그린다 */
const BUDGET_PIXELS = 18_000_000;
/** 한 프레임에 굽는 데 쓰는 시간. 넘으면 다음 프레임으로 미루고 그동안 빛 없이 그린다 */
const FRAME_BUDGET_MS = 12;
/** 화면이 가려진 동안에는 멈칫해도 보이지 않아서 한 프레임에 이만큼 굽는다 */
const HURRY_BUDGET_MS = 44;
/** 이만큼 지나면 다음 프레임으로 본다 */
const FRAME_MS = 12;
/** 드리운 그림자는 번져 있어서 이만큼 줄여 굽는다 */
const SHADOW_RATIO = 0.42;
/** 드리운 그림자가 번지는 폭(그림 좌표) */
const SHADOW_BLUR = 5;

/** 그림 크기에 맞춰 낮춘 배율 */
export const sheetRatioOf = ({ left, top, right, bottom }: IBox, ratio: number) => {
  const width = Math.max(1, right - left);
  const height = Math.max(1, bottom - top);
  return Math.min(ratio, SHEET_PIXELS / width, Math.sqrt(SHEET_AREA / (width * height)));
};

interface ISheet {
  box: IBox;
  image: HTMLCanvasElement;
}

const discard = (sheet: ISheet | undefined) => {
  // 크기를 0으로 줄여야 iOS가 canvas 메모리를 바로 돌려준다.
  if (sheet) sheet.image.width = sheet.image.height = 0;
};

const stamp = (ctx: CanvasRenderingContext2D, { box, image }: ISheet) => ctx.drawImage(image, box.left, box.top, box.right - box.left, box.bottom - box.top);

/** 그림의 모양대로 번진 그림자 한 장. canvas의 blur 필터는 iOS가 몰라서 shadowBlur로 번지게 하고 원래 그림은 화면 밖에 그린다 */
const shadowOf = ({ box, image }: ISheet): ISheet => {
  const pad = SHADOW_BLUR * 2;
  const grown = { left: box.left - pad, top: box.top - pad, right: box.right + pad, bottom: box.bottom + pad };
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil((grown.right - grown.left) * SHADOW_RATIO);
  canvas.height = Math.ceil((grown.bottom - grown.top) * SHADOW_RATIO);
  const ctx = canvas.getContext("2d")!;
  const away = canvas.width + 40;
  ctx.shadowColor = "rgb(38, 44, 84)";
  ctx.shadowBlur = SHADOW_BLUR * SHADOW_RATIO * 2;
  ctx.shadowOffsetX = away;
  ctx.drawImage(image, pad * SHADOW_RATIO - away, pad * SHADOW_RATIO, (box.right - box.left) * SHADOW_RATIO, (box.bottom - box.top) * SHADOW_RATIO);
  return { box: grown, image: canvas };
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

  const drop = () => {
    for (const sheet of [...sheets.values(), ...shadows.values()]) discard(sheet);
    sheets.clear();
    shadows.clear();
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

  const bake = (inks: IInk[], isFlat: boolean, catchesSnow: boolean): ISheet | undefined => {
    const box = boxOf(inks);
    if (!Number.isFinite(box.left)) return undefined;
    const own = sheetRatioOf(box, ratio);
    const size = (box.right - box.left) * (box.bottom - box.top) * own * own;
    if (pixels + size > BUDGET_PIXELS) return undefined;
    const from = performance.now();
    pixels += size;
    try {
      return sculpt(inks, own, { isFlat, isSnowy, catchesSnow });
    } catch {
      // 메모리가 모자라면 canvas를 못 만든다. 선으로 그린다.
      return undefined;
    } finally {
      spent += performance.now() - from;
    }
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
      if (sheet) return stamp(ctx, sheet);
      if (!sheets.has(inks)) isWaiting = true;
      sketch(ctx, inks);
    },
    /** 곧 보일 그림을 시간이 남을 때 미리 굽는다. 시간이 없으면 false를 돌려준다 */
    warm(inks: IInk[], isFlat: boolean, catchesSnow: boolean) {
      if (sheets.has(inks)) return true;
      if (isWaiting || ratio === 0 || !hasTime()) return false;
      sheetOf(inks, isFlat, catchesSnow);
      return true;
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
    /** 그림의 모양대로 번진 그림자. 아직 굽지 않은 그림은 건너뛴다 */
    drawShadow(ctx: CanvasRenderingContext2D, inks: IInk[]) {
      const sheet = sheets.get(inks);
      if (!sheet) return;
      let shadow = shadows.get(inks);
      if (!shadow) shadows.set(inks, (shadow = shadowOf(sheet)));
      stamp(ctx, shadow);
    },
    release: drop,
  };
};

export type TStillKiln = ReturnType<typeof createStillKiln>;

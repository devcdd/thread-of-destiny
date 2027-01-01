import { FACE_VIEW } from "@/features/pet/crops";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { sketchPortrait } from "@/features/pet/portrait";
import { springTo, type ISpring } from "@/features/pet/timing";

/**
 * 같은 장소에 있는 상대가 화면 밖에 있을 때 어느 쪽에 있는지 화면 가장자리에 띄우는 얼굴.
 * 버튼을 따로 두지 않고 풍경에 그린다. 그 위에서 끌면 다른 데처럼 조이스틱이 나오고, 톡 누르면 상대 쪽으로 걷는다.
 * 자리는 모두 canvas 왼쪽 위에서 잰 CSS 픽셀이다
 */

/** 얼굴을 담은 동그라미의 반지름과, 상대가 있는 쪽으로 뾰족하게 나온 길이 */
const R = 22;
const TIP = 9;
/** 뾰족한 끝에서 화면 끝까지 */
const MARGIN = 6;
/** 이름표, 말풍선과 벌리는 틈 */
const GAP = 6;
/** 위쪽 버튼 줄과의 틈. 안내 문구와 길목 이름표가 이 사이에 뜬다 */
const TOP_ROOM = 40;
/** 아래 버튼 줄의 오른쪽 위에 나오는 앉기 같은 버튼의 높이. 눕힌 폰에서는 줄 옆에 나온다 */
const VERB_ROOM = 60;
/** 눕힌 폰으로 보는 화면 높이의 상한. index.css의 lying과 같다 */
const LYING_HEIGHT = 500;
/** 손가락이 닿는 자리의 반지름 */
const TAP_R = 28;

/** 몸이 이만큼(장소 좌표) 화면 밖으로 나가야 뜨고, 이만큼 안으로 들어와야 사라진다. 두 값이 같으면 경계에 섰을 때 깜빡인다 */
const OUT = 26;
const IN = 4;
const FADE_SECONDS = 0.18;
const ROW_HZ = 2.2;

const LINE = { color: "#6b5750", width: 1.25 };
const DROP = { color: "rgba(74, 58, 52, 0.26)", y: 2 };
const PAPER = "#fdf8f1";
const FACE_BACK = "#dcd8ea";

export interface IBlock {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export type TSide = -1 | 1;

/** 상대가 화면의 어느 쪽 밖에 있는지. was는 바로 앞 프레임의 답이다 */
export const sideOutOf = (x: number, view: { left: number; right: number }, was: TSide | undefined): TSide | undefined => {
  const past = { [-1]: view.left - x, 1: x - view.right };
  for (const side of [-1, 1] as const) if (past[side] > (was === side ? -IN : OUT)) return side;
  return undefined;
};

/** want에서 가장 가까우면서 막힌 것과 겹치지 않는 높이. 비킬 데가 없으면 want를 범위 안으로만 옮긴다 */
export const freeRowOf = (want: number, [min, max]: readonly [number, number], blocks: readonly IBlock[], half = R + GAP) => {
  const inside = Math.min(Math.max(want, min), Math.max(min, max));
  const isFree = (y: number) => y >= min && y <= max && blocks.every(({ top, bottom }) => y + half <= top || y - half >= bottom);
  return [inside, ...blocks.flatMap(({ top, bottom }) => [top - half, bottom + half])].filter(isFree).sort((a, b) => Math.abs(a - inside) - Math.abs(b - inside))[0] ?? inside;
};

export interface ICueScreen {
  width: number;
  height: number;
  ratio: number;
  /** 위아래에 뜬 버튼 줄이 가리는 높이 */
  clear: { top: number; bottom: number };
}

const rowsOf = ({ width, height, clear }: ICueScreen, side: TSide): readonly [number, number] => {
  const isLying = height <= LYING_HEIGHT && width > height;
  return [clear.top + TOP_ROOM + R, height - clear.bottom - (side === 1 && !isLying ? VERB_ROOM : 0) - GAP - R];
};

export const createMateCue = (isStill: boolean) => {
  let side: TSide | undefined;
  /** 나온 정도. 사라지는 동안에는 마지막에 있던 쪽(at)에 그린다 */
  let shown = 0;
  let at: TSide = 1;
  const row: ISpring = { p: 0, v: 0 };
  let want = 0;
  let isPlaced = false;
  let screen: ICueScreen = { width: 0, height: 0, ratio: 1, clear: { top: 0, bottom: 0 } };
  let elapsed = 0;
  let look: ICharacterSpec | undefined;
  let face: { key: string; image: HTMLCanvasElement } | undefined;

  const faceOf = (spec: ICharacterSpec) => {
    const key = JSON.stringify(spec);
    if (face?.key === key) return face.image;
    const image = face?.image ?? document.createElement("canvas");
    image.width = image.height = Math.ceil((R - 2) * 2 * screen.ratio);
    sketchPortrait(image, { ...spec, collapsed: false, name: "" }, FACE_VIEW);
    face = { key, image };
    return image;
  };

  const centerX = () => (at === 1 ? screen.width - MARGIN - TIP - R : MARGIN + TIP + R);

  return {
    /**
     * mate는 상대의 x(장소 좌표)와 얼굴이 놓인 화면 높이, 입은 차림이다. 상대가 다른 장소에 있거나 사진을 찍는 동안에는 비운다.
     * 그리는 차림을 받으면 등을 보이고 걷는 동안 얼굴 자리에 뒤통수가 나온다
     */
    follow(dt: number, next: ICueScreen, view: { left: number; right: number }, mate: { x: number; row: number; spec: ICharacterSpec } | undefined) {
      if (next.ratio !== screen.ratio) face = undefined;
      screen = next;
      elapsed = dt;
      if (mate) look = mate.spec;
      side = mate && sideOutOf(mate.x, view, side);
      if (side && mate) {
        // 반대쪽으로 넘어갔으면 화면을 가로질러 미끄러지지 않고 그쪽에서 새로 나온다.
        if (at !== side || shown === 0) isPlaced = false;
        if (at !== side) shown = 0;
        at = side;
        want = mate.row;
      }
      if (!mate) shown = 0;
      else shown = isStill ? (side ? 1 : 0) : Math.min(1, Math.max(0, shown + (side ? dt : -dt) / FADE_SECONDS));
    },
    get shown() {
      return shown;
    },
    get isMoving() {
      return (shown > 0 && shown < 1) || (shown > 0 && Math.abs(row.v) > 2);
    },
    /** 이름표와 말풍선을 비켜 세운 자리. 그리기 전에 프레임마다 한 번 부른다 */
    settle(blocks: readonly IBlock[]) {
      const x = centerX();
      const beside = blocks.filter(({ left, right }) => left < x + R + TIP + GAP && right > x - R - TIP - GAP);
      const goal = freeRowOf(want, rowsOf(screen, at), beside);
      if (isPlaced && !isStill) springTo(row, goal, ROW_HZ, 1, elapsed);
      else Object.assign(row, { p: goal, v: 0 });
      elapsed = 0;
      isPlaced = true;
      return { x, y: row.p, top: row.p - R };
    },
    contains: (x: number, y: number) => shown > 0.5 && Math.hypot(x - centerX(), y - row.p) < TAP_R,
    /** ctx의 좌표가 CSS 픽셀일 때 부른다 */
    draw(ctx: CanvasRenderingContext2D, time: number) {
      if (shown === 0 || !look) return;
      const nudge = isStill ? 0 : (Math.sin(time * 3.2) + 1) * 1.2;
      const shape = (dy: number, r: number, tip: number) => {
        ctx.beginPath();
        ctx.arc(0, dy, r, 0.5, Math.PI * 2 - 0.5);
        ctx.quadraticCurveTo(r + tip * 0.35, dy - r * 0.26, r + tip, dy);
        ctx.quadraticCurveTo(r + tip * 0.35, dy + r * 0.26, Math.cos(0.5) * r, dy + Math.sin(0.5) * r);
        ctx.closePath();
      };
      ctx.save();
      ctx.globalAlpha = shown;
      ctx.translate(centerX() + at * (nudge + (isStill ? 0 : (1 - shown) * 10)), row.p);
      ctx.save();
      ctx.scale(at, 1);
      shape(DROP.y, R, TIP);
      ctx.fillStyle = DROP.color;
      ctx.fill();
      shape(0, R - LINE.width / 2, TIP);
      ctx.fillStyle = PAPER;
      ctx.fill();
      ctx.lineJoin = "round";
      ctx.lineWidth = LINE.width;
      ctx.strokeStyle = LINE.color;
      ctx.stroke();
      ctx.restore();
      const inner = R - 4;
      ctx.beginPath();
      ctx.arc(0, 0, inner, 0, Math.PI * 2);
      ctx.fillStyle = FACE_BACK;
      ctx.fill();
      ctx.clip();
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(faceOf(look), -inner, -inner, inner * 2, inner * 2);
      ctx.restore();
    },
  };
};

export type TMateCue = ReturnType<typeof createMateCue>;

import { alongOf, boneRowAt, onRow } from "@/features/pet/armPose";
import { rootRowAt, sideAt, type IArm, type ILimb, type IStroke } from "@/features/pet/armShape";
import type { IPoint } from "@/features/pet/ink";
import type { ISheet } from "./bake";
import type { Gpu, IOwnMesh, ITexture } from "./gl";
import { spriteOf, type ISprite } from "./sprite";

/** armShape.ts의 팔을 GPU로 그리는 메시. 면은 팔의 축을 따라 나눈 격자로 휘고, 바깥선은 윤곽을 따라 두른 띠로 긋는다 */

/** 몸통에 이어지는 뿌리를 나눈 줄의 수. 어깨 솔기가 첫 줄이라, 팔을 들어 솔기가 옮겨 가도 그 안쪽에 가린 옷감이 비어져 나오지 않는다 */
const ROOT_ROWS = 14;
/** 뿌리 아래로 축을 따라 나눈 줄의 간격. 팔꿈치는 크게 휘어서 촘촘하게 나눈다 */
const spacingAt = (along: number) => (along < 46 ? 1 : 4);
/** 축에서 떨어진 거리로 나눈 세로줄. 팔꿈치 안쪽이 잘리는 데를 지나는 줄이 촘촘해야 면이 선까지 찬다 */
const COLUMNS = [1.6, 2.6, 3.2, 3.6, 4.2, 5, 6];
/** 뿌리에서 가장자리 밖으로 남기는 여백. 팔 너비에 곱한다 */
const ROOT_SPILL = 0.03;

export interface ILimbSprite extends ISprite {
  /** 뿌리 아래 가로줄의 along과 세로줄의 across */
  alongs: number[];
  acrosses: number[];
}

/** 쉬는 팔의 (along, across)를 그림판의 자리로 되돌린다. alongOf는 길이를 지키는 변환이라 두 축의 값만 있으면 된다 */
const ORIGIN = alongOf(0, 0);
const [UNIT_X, UNIT_Y] = [alongOf(1, 0), alongOf(0, 1)].map(([a, c]) => [a - ORIGIN[0], c - ORIGIN[1]] as const) as [readonly [number, number], readonly [number, number]];
const putRest = (rest: Float32Array, i: number, along: number, across: number) => {
  const [a, c] = [along - ORIGIN[0], across - ORIGIN[1]];
  rest[i * 2] = a * UNIT_X[0] + c * UNIT_X[1];
  rest[i * 2 + 1] = a * UNIT_Y[0] + c * UNIT_Y[1];
};

/** blend는 뿌리가 끝나는 along, cuff는 손을 뺀 팔이 끝나는 along이다 */
export const createLimb = (gpu: Gpu, sheet: ISheet, { blend, cuff }: Pick<ILimb, "blend" | "cuff">): ILimbSprite => {
  const { left, top, right, bottom } = sheet.box;
  const corners = [alongOf(left, top), alongOf(right, top), alongOf(left, bottom), alongOf(right, bottom)];
  const last = Math.max(...corners.map(([along]) => along));
  const half = Math.max(...corners.map(([, across]) => Math.abs(across)));
  const columns = [...COLUMNS.filter(each => each < half - 0.5), half];
  const acrosses = [...columns.toReversed().map(each => -each), 0, ...columns];
  const alongs = [blend];
  while (alongs.at(-1)! < last) {
    const [from, next] = [alongs.at(-1)!, alongs.at(-1)! + spacingAt(alongs.at(-1)!)];
    alongs.push(from < cuff && next > cuff ? cuff : next);
  }
  const wide = acrosses.length;
  const rows = ROOT_ROWS + alongs.length;
  const rest = new Float32Array(rows * wide * 2);
  const indices = new Uint16Array((rows - 1) * (wide - 1) * 6);
  for (let y = 0, i = 0; y < rows - 1; y++)
    for (let x = 0; x < wide - 1; x++, i += 6) {
      const a = y * wide + x;
      const b = a + wide;
      indices.set([a, a + 1, b, b, a + 1, b + 1], i);
    }
  const sprite = { ...spriteOf(gpu, sheet, rest, indices, { columns: wide - 1, rows: rows - 1 }), alongs, acrosses };
  // 뿌리 아래는 어느 자세에서든 쉬는 팔의 같은 자리를 읽어서 만들 때 한 번만 적는다.
  for (const [n, along] of alongs.entries()) for (const [column, across] of acrosses.entries()) readFrom(sprite, (ROOT_ROWS + n) * wide + column, along, across);
  return sprite;
};

/** 몸에 드리우는 그늘은 어깨에 붙은 데에서 사라졌다가 이 사이에서 나타난다. 어깨부터 드리우면 이음매를 따라 금이 생긴다 */
const CAST_FROM = 12;
const CAST_TO = 30;

/** i번째 꼭짓점에 입힐 그림의 자리와, 몸에 드리우는 그늘이 나타난 정도를 적는다. 그늘은 LIMB_SHADE_VERTEX가 a_turn.z에서 읽는다 */
const readFrom = ({ rest, live }: Pick<ISprite, "rest" | "live">, i: number, along: number, across: number) => {
  putRest(rest, i, along, across);
  live[i * 6 + 2] = live[i * 6 + 5] = 1;
  live[i * 6 + 4] = Math.min(1, Math.max(0, (along - CAST_FROM) / (CAST_TO - CAST_FROM)));
};

/** 팔의 면을 솔기 너머 몸판 위로 이만큼 겹친다. 맞닿게만 두면 번진 가장자리 사이로 배경이 실금처럼 비친다 */
const SEAM_LAP = 0.3;
/** 첫 줄에 입히는 그림을 솔기에서 이만큼 안쪽에서 읽는다. 구운 그림도 가장자리가 번져 있다 */
const SEAM_INSET = 0.025;

/** 꼭짓점을 팔의 자세로 옮기고, 아래팔이 시작하고 끝나는 index의 자리를 준다 */
export const bendLimb = (sprite: ILimbSprite, arm: IArm, put: (point: IPoint, out: IPoint) => void) => {
  const { alongs, acrosses, rest, live, mesh } = sprite;
  const at = { x: 0, y: 0 };
  const wide = acrosses.length;
  let i = 0;
  const add = (point: IPoint) => {
    put(point, at);
    live[i * 6] = at.x;
    live[i * 6 + 1] = at.y;
    i += 1;
  };
  const sides = acrosses.map(across => Math.min(1 + ROOT_SPILL, Math.max(-ROOT_SPILL, sideAt(arm, across))));
  const { top, pit } = arm.root;
  const long = Math.hypot(pit.x - top.x, pit.y - top.y) || 1;
  const tucked = ({ x, y }: IPoint): IPoint => ({ x: x + ((pit.y - top.y) / long) * SEAM_LAP, y: y - ((pit.x - top.x) / long) * SEAM_LAP });
  const seam = rootRowAt(arm, 0);
  for (let n = 0; n < ROOT_ROWS; n++) {
    const row = rootRowAt(arm, Math.max(SEAM_INSET, n / ROOT_ROWS));
    for (const side of sides) {
      const { along, across, point } = row(side);
      readFrom(sprite, i, along, across);
      add(n > 0 ? point : tucked(seam(side).point));
    }
  }
  let [fore, last] = [0, ROOT_ROWS + alongs.length - 1];
  for (const [n, along] of alongs.entries()) {
    if (along < arm.bones.from) fore = ROOT_ROWS + n;
    if (!arm.hasHand && along <= arm.limb.cuff) last = ROOT_ROWS + n;
    const row = boneRowAt(along, arm.bones);
    for (const across of acrosses) add(onRow(row, across));
  }
  mesh.update(0, rest);
  mesh.update(1, live);
  return { fore: fore * (wide - 1) * 6, end: last * (wide - 1) * 6 };
};

export interface ILines {
  box: { left: number; top: number; right: number; bottom: number };
  paint: ITexture;
  mesh: IOwnMesh;
}

/** 선은 가장자리에서 가운데로 갈수록 진해지는 두 칸짜리 그림을 띠에 입혀 긋는다. 그림 좌표 한 칸이 화면의 한 화소라서 확대해도 가장자리가 뭉개지지 않는다 */
export const createLines = (gpu: Gpu, color: string): ILines => {
  const canvas = document.createElement("canvas");
  canvas.width = 2;
  canvas.height = 1;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = color;
  ctx.fillRect(1, 0, 1, 1);
  const paint = gpu.picture(canvas);
  canvas.width = canvas.height = 0;
  return { box: { left: -0.5, top: 0, right: 1.5, bottom: 1 }, paint, mesh: gpu.mesh([{ data: new Float32Array(2), sizes: [2], isDynamic: true }, { data: new Float32Array(6), sizes: [2, 4], isDynamic: true }]) };
};

/** 구운 그림에 들어 있는 선은 가장자리가 번져서 조금 굵어 보인다. 몸통과 다리의 선과 같아 보이게 이만큼 더한다 */
const BLEED = 1.2;
/** 꺾이는 모서리에서 띠가 뾰족하게 늘어나는 한도 */
const MITER = 1.6;

/** 선을 펴는 동안 쓰는 자리. 프레임마다 수천 칸을 새로 만들면 치우느라 화면이 멈칫해서 모자랄 때만 늘린다 */
const loom = { rest: new Float32Array(0), live: new Float32Array(0), spots: new Float64Array(0) };
/** loom.spots에 점 하나가 차지하는 칸. 화면의 x, y와 굵기, 다음 점으로 가는 방향이다 */
const SPOT = 5;

/** 선들을 삼각형 띠로 편다. pixel은 화면 한 화소의 길이, scale은 그림 한 칸이 화면에서 놓이는 길이다. 돌려준 배열은 다음에 부를 때 덮어쓴다 */
export const weaveLines = (strokes: IStroke[], put: (point: IPoint, out: IPoint) => void, scale: number, pixel: number) => {
  const count = strokes.reduce((sum, { points }) => sum + Math.max(0, points.length - 1), 0) * 12;
  const longest = strokes.reduce((most, { points }) => Math.max(most, points.length), 0);
  if (loom.rest.length < count * 2) Object.assign(loom, { rest: new Float32Array(count * 2).fill(0.5), live: new Float32Array(count * 6) });
  if (loom.spots.length < longest * SPOT) loom.spots = new Float64Array(longest * SPOT);
  const { rest, live, spots } = loom;
  let size = 0;
  const add = (x: number, y: number, depth: number) => {
    rest[size * 2] = depth;
    live[size * 6] = x;
    live[size * 6 + 1] = y;
    live[size * 6 + 2] = live[size * 6 + 5] = 1;
    size += 1;
  };
  const at = { x: 0, y: 0 };
  for (const { points, widths, alpha } of strokes) {
    let end = 0;
    for (let i = 0; i < points.length; i++) {
      put(points[i]!, at);
      if (end > 0) {
        const [dx, dy] = [at.x - spots[end - SPOT]!, at.y - spots[end - SPOT + 1]!];
        const long = Math.hypot(dx, dy);
        if (long < pixel * 0.05) continue;
        spots[end - 2] = dx / long;
        spots[end - 1] = dy / long;
      }
      spots[end] = at.x;
      spots[end + 1] = at.y;
      spots[end + 2] = widths[i]!;
      spots[end + 3] = spots[end + 4] = 0;
      end += SPOT;
    }
    const last = end - SPOT;
    if (last < SPOT) continue;
    let [px, py, pnx, pny, pDepth] = [0, 0, 0, 0, 0];
    for (let n = 0; n <= last; n += SPOT) {
      const width = spots[n + 2]!;
      const into = Math.max(0, n - SPOT);
      const out = n < last ? n : into;
      const [intoX, intoY] = [spots[into + 3]!, spots[into + 4]!];
      const [sumX, sumY] = [intoX + spots[out + 3]!, intoY + spots[out + 4]!];
      const long = Math.hypot(sumX, sumY);
      const isTight = long < 0.2;
      const [dirX, dirY] = [isTight ? intoX : sumX / long, isTight ? intoY : sumY / long];
      const line = width * scale * BLEED;
      // 한 화소보다 가는 선은 굵기 대신 진하기를 줄인다.
      const solid = Math.min(1, line / (pixel * 0.9));
      const reach = line / 2 + pixel / 2;
      const miter = Math.min(MITER, 1 / Math.max(0.3, dirX * intoX + dirY * intoY));
      // 선의 양 끝이 이어지는 선과 벌어지지 않게 굵기의 반만큼 더 나간다.
      const over = n === 0 ? -line / 2 : n === last ? line / 2 : 0;
      const [x, y, nx, ny] = [spots[n]! + dirX * over, spots[n + 1]! + dirY * over, -dirY * reach * miter, dirX * reach * miter];
      const depth = width < 0.01 ? 0 : Math.min(solid, reach / pixel) * alpha;
      for (let side = -1; n > 0 && side <= 1; side += 2) {
        add(px, py, pDepth);
        add(px + pnx * side, py + pny * side, 0);
        add(x, y, depth);
        add(x, y, depth);
        add(px + pnx * side, py + pny * side, 0);
        add(x + nx * side, y + ny * side, 0);
      }
      [px, py, pnx, pny, pDepth] = [x, y, nx, ny, depth];
    }
  }
  return { rest: rest.subarray(0, size * 2), live: live.subarray(0, size * 6) };
};

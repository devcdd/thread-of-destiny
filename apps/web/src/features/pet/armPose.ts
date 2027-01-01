import { ARM_POSES, HANDS as HANDS_AT, M, SHOULDER as SHOULDER_AT, type TArmPose } from "./body.js";
import type { IPoint } from "./ink";

/** 팔의 운동학. 어깨에서 손까지의 축을 따라 잰 거리로 팔꿈치를 굽히고 손을 놓는다. 굽힌 팔의 모양은 armShape.ts가 만든다 */

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const ramp = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
const pointOf = ([x, y]: readonly [number, number]): IPoint => ({ x, y });

export const SHOULDER: IPoint = { x: SHOULDER_AT[0], y: SHOULDER_AT[1] };
export const HANDS: Record<TArmPose, IPoint> = { down: pointOf(HANDS_AT.down), hold: pointOf(HANDS_AT.hold), front: pointOf(HANDS_AT.front), nibble: pointOf(HANDS_AT.nibble) };
/** 팔꿈치를 가장 많이 굽히는 각. 이보다 굽히면 위팔과 아래팔이 한 덩어리로 겹친다 */
export const FOLD_LIMIT = 2.8;
/** 팔꿈치가 놓이는 자리와 둥글게 굽는 폭의 반. 자리는 어깨에서 손까지의 길이에 곱한다 */
export const ELBOW = 0.46;
export const ELBOW_ROUND = M.ea * 1.45;
/** 다 접은 팔꿈치에서 둥근 데가 줄어드는 비율과, 줄기 시작하는 각(rad) */
const ELBOW_TIGHT = 0.85;
const TIGHT_FROM = 2.75;
/** 팔꿈치를 fold만큼 굽힐 때 둥근 데의 길이. 다 접으면 점에 가까워져야 아래팔이 위팔의 이쪽에서 저쪽으로 넘어갈 때 팔꿈치가 옆으로 튀지 않는다 */
export const arcOf = (fold: number) => ELBOW_ROUND * 2 * (1 - ELBOW_TIGHT * ramp(TIGHT_FROM, Math.PI, Math.abs(fold)));
/** 몸 앞으로 접은 아래팔은 이쪽을 향해 나와서 이만큼까지 짧아 보인다. 길이를 그대로 두면 팔꿈치가 양옆으로 솟는다 */
const FOREARM_SHORT = 0.52;
/** 팔을 늘여도 그대로인 손과 소매 윗부분의 길이 */
export const PALM = 9;
/** 오므린 손이 접히기 시작하는 자리와 접혀서 짧아지는 정도 */
const CURL_FROM = 1.5;
const CURL = 0.5;
const CUFF = 6;
/** 팔을 이보다 들면 머리 위에서 두 손이 엇갈린다 */
export const ARM_LIMIT = 2.9;

/** 팔꿈치를 fold만큼 접은 아래팔이 보이는 길이의 배율. 돌아선 몸에서는 팔꿈치가 가는 쪽으로 굽어서 길이가 그대로 보인다 */
export const forearmOf = (fold: number, turn = 0) => 1 - FOREARM_SHORT * (1 - Math.min(1, Math.abs(turn))) * ramp(0, 1.35, -fold);

/**
 * 높이 든 팔의 한 점. 굵기와 손의 크기는 그대로 두고 소매만 늘인 뒤, 팔꿈치에서 fold만큼 위로 꺾는다.
 * fold가 0이면 손은 어깨에서 angle만큼 돌려 reach배 늘인 자리(armTo)에 놓인다
 */
export const liftedAt = (x: number, y: number, hand: IPoint, angle: number, reach: number, fold: number, fore = 0, grip = 0, turn = 0): IPoint => {
  const long = Math.hypot(hand.x - SHOULDER.x, hand.y - SHOULDER.y);
  const [ax, ay] = [(hand.x - SHOULDER.x) / long, (hand.y - SHOULDER.y) / long];
  const [dx, dy] = [x - SHOULDER.x, y - SHOULDER.y];
  const along = dx * ax + dy * ay;
  const across = dy * ax - dx * ay;
  const full = long * reach;
  const wrist = long - PALM;
  // 오므린 손은 손가락이 접혀서 손끝만 짧아진다.
  const tip = Math.max(0, along - long + CURL_FROM) * CURL * grip;
  const at = along <= CUFF ? along : along < wrist ? CUFF + ((along - CUFF) * (full - PALM - CUFF)) / (wrist - CUFF) : along + full - long - tip;
  const from = full * ELBOW - ELBOW_ROUND;
  const turned = clamp((at - from) / (ELBOW_ROUND * 2), 0, 1) * fold;
  let [cx, cy] = [at, 0];
  if (at > from) {
    const past = Math.max(0, at - from - ELBOW_ROUND * 2);
    const rest = past - Math.min(past, full - PALM - from - ELBOW_ROUND * 2) * (1 - forearmOf(fold, turn) * (1 + fore));
    // 팔꿈치가 펴진 순간에도 짧아 보이던 아래팔은 그대로 짧다.
    if (Math.abs(fold) < 0.001) cx = Math.min(at, from + ELBOW_ROUND * 2) + rest;
    else {
      const round = arcOf(fold) / fold;
      cx = from + round * Math.sin(turned) + rest * Math.cos(fold);
      cy = round * (1 - Math.cos(turned)) + rest * Math.sin(fold);
    }
  }
  cx -= across * Math.sin(turned);
  cy += across * Math.cos(turned);
  const aim = Math.atan2(ay, ax) + angle;
  return { x: SHOULDER.x + cx * Math.cos(aim) - cy * Math.sin(aim), y: SHOULDER.y + cx * Math.sin(aim) + cy * Math.cos(aim) };
};

export const ARM_REST: IPoint = { x: HANDS.down.x - SHOULDER.x, y: HANDS.down.y - SHOULDER.y };

/** 팔꿈치를 fold만큼 굽힌 팔의 손이 어깨에서 놓이는 자리. 굽히지 않은 팔의 방향을 x축으로 잰다. full은 늘인 팔의 길이다 */
export const foldedHand = (full: number, fold: number, turn = 0): IPoint => {
  if (Math.abs(fold) < 0.001) return { x: full, y: 0 };
  const from = full * ELBOW - ELBOW_ROUND;
  const round = arcOf(fold) / fold;
  const rest = PALM + Math.max(0, full - PALM - from - ELBOW_ROUND * 2) * forearmOf(fold, turn);
  return { x: from + round * Math.sin(fold) + rest * Math.cos(fold), y: round * (1 - Math.cos(fold)) + rest * Math.sin(fold) };
};

/** 팔 한 벌의 뼈대. 쉬는 팔의 축을 따라 잰 거리(along)를 굽힌 팔 위의 자리로 옮기는 데 필요한 값이다. 왼팔 좌표로 잰다 */
export interface IBones {
  shoulder: IPoint;
  /** 위팔이 향하는 각과 팔꿈치를 굽힌 각(rad) */
  aim: number;
  fold: number;
  /** 어깨에서 팔꿈치의 둥근 데가 시작하는 곳까지, 둥근 데, 거기서 손목까지의 길이 */
  upper: number;
  arc: number;
  fore: number;
  /** 둥근 데가 시작하고 끝나는 자리와 손목. 쉬는 팔의 along이다 */
  from: number;
  to: number;
  wrist: number;
  grip: number;
  /** 팔꿈치에서 축의 바깥과 안쪽 가장자리까지의 거리. 비우면 접힌 데를 다듬지 않는다 */
  elbow?: readonly [outer: number, inner: number];
}

const LONG = Math.hypot(ARM_REST.x, ARM_REST.y);
/** 쉬는 팔이 향하는 각(rad) */
export const AIM = Math.atan2(ARM_REST.y, ARM_REST.x);
/** 둥근 데가 쉬는 팔에서 차지하는 자리 */
const ARC_FROM = LONG * ELBOW - ELBOW_ROUND;
const ARC_TO = ARC_FROM + ELBOW_ROUND * 2;

/** 그림판의 점을 쉬는 팔의 축을 따라 잰 along과 축에서 바깥으로 벌어진 across로 바꾼다 */
export const alongOf = (x: number, y: number): readonly [along: number, across: number] => {
  const [dx, dy] = [x - SHOULDER.x, y - SHOULDER.y];
  return [dx * Math.cos(AIM) + dy * Math.sin(AIM), dy * Math.cos(AIM) - dx * Math.sin(AIM)];
};
const WRIST = alongOf(...ARM_POSES.down.wrist)[0];

/** liftedAt과 같은 자리에 손이 놓이는 내린 팔의 뼈대 */
export const downBones = (shoulder: IPoint, angle: number, reach: number, fold: number, fore: number, grip: number, turn: number): IBones => {
  const full = LONG * reach;
  const wrist = LONG - PALM;
  const upper = full * ELBOW - ELBOW_ROUND;
  const restOf = (at: number) => CUFF + ((at - CUFF) * (wrist - CUFF)) / (full - PALM - CUFF);
  const rest = full - PALM - upper - ELBOW_ROUND * 2;
  const isBent = Math.abs(fold) > 0.001;
  return { shoulder, aim: AIM + angle, fold: isBent ? fold : 0, upper, arc: isBent ? arcOf(fold) : ELBOW_ROUND * 2, fore: rest * forearmOf(fold, turn) * (1 + fore), from: restOf(upper), to: restOf(upper + ELBOW_ROUND * 2), wrist, grip };
};

/** 물건을 든 팔은 팔꿈치가 각지게 꺾여서 둥근 데가 이보다 길게 팔을 깎아 먹지 않게 한다 */
const CORNER = 3;
/** 팔꿈치와 손목의 자리로 만든 뼈대. 주먹을 물건과 함께 그리는 팔(hold, front, nibble)에 쓴다 */
export const heldBones = (shoulder: IPoint, elbow: IPoint, wrist: IPoint): IBones => {
  const aim = Math.atan2(elbow.y - shoulder.y, elbow.x - shoulder.x);
  const turned = Math.atan2(wrist.y - elbow.y, wrist.x - elbow.x) - aim;
  const fold = Math.atan2(Math.sin(turned), Math.cos(turned));
  const [upper, fore] = [Math.hypot(elbow.x - shoulder.x, elbow.y - shoulder.y), Math.hypot(wrist.x - elbow.x, wrist.y - elbow.y)];
  const half = Math.tan(Math.abs(fold) / 2);
  const corner = Math.min(CORNER, upper * 0.5, fore * 0.5);
  const radius = half < 0.01 ? 0 : Math.min((ELBOW_ROUND * 2) / Math.abs(fold), corner / half);
  const cut = half < 0.01 ? Math.min(ELBOW_ROUND, corner) : radius * half;
  return { shoulder, aim, fold: half < 0.01 ? 0 : fold, upper: upper - cut, arc: half < 0.01 ? cut * 2 : radius * Math.abs(fold), fore: fore - cut, from: ARC_FROM, to: ARC_TO, wrist: WRIST, grip: 0 };
};

/** 어깨에서 손목까지 닿게 팔꿈치를 굽힌 자리. 쉬는 팔꿈치(rest)와 같은 쪽으로 굽히고, 팔이 짧으면 늘인다 */
export const elbowFor = (shoulder: IPoint, wrist: IPoint, rest: { shoulder: IPoint; elbow: IPoint; wrist: IPoint }): IPoint => {
  const [toElbow, toWrist] = [rest.elbow, rest.wrist].map(({ x, y }) => ({ x: x - rest.shoulder.x, y: y - rest.shoulder.y })) as [IPoint, IPoint];
  const upper = Math.hypot(toElbow.x, toElbow.y);
  const fore = Math.hypot(toWrist.x - toElbow.x, toWrist.y - toElbow.y);
  const [dx, dy] = [wrist.x - shoulder.x, wrist.y - shoulder.y];
  const far = Math.max(1, Math.hypot(dx, dy));
  const k = Math.max(1, far / (upper + fore));
  const along = clamp(((upper * k) ** 2 + far ** 2 - (fore * k) ** 2) / (2 * far), -upper * k, upper * k);
  const side = Math.sign(toWrist.x * toElbow.y - toWrist.y * toElbow.x);
  const out = Math.sqrt((upper * k) ** 2 - along ** 2) * side;
  return { x: shoulder.x + (dx * along - dy * out) / far, y: shoulder.y + (dy * along + dx * out) / far };
};

/** 팔꿈치가 굽은 원의 반지름. 굽힌 쪽과 부호가 같고 편 팔에는 없다 */
export const roundOf = ({ fold, arc }: IBones) => (fold === 0 ? undefined : arc / fold);

/** 팔꿈치를 많이 굽히면 안쪽 살이 밀려 맞닿는다. 그 사이에 바늘구멍 같은 틈이 남지 않게 접힌 데의 안쪽을 이만큼 더 내민다 */
export const creaseOf = ({ fold, from, to }: IBones, along: number) => 1.3 * ramp(1.7, 2.5, Math.abs(fold)) * ramp(from - 12, from - 2, along) * ramp(to + 12, to + 2, along);

/** 쉬는 팔을 along에서 가로지르는 줄이 굽힌 팔에서 놓이는 자리 */
export interface IBoneRow {
  /** 축 위의 자리와, 축에서 바깥으로 벌어지는 방향 */
  x: number;
  y: number;
  outX: number;
  outY: number;
  /** 접힌 안쪽이 밀려 나오는 거리와, 안쪽으로 벌어질 수 있는 한도. 안쪽은 fold의 부호 쪽이다 */
  crease: number;
  limit: number;
  fold: number;
}
/** 접힌 안쪽 면을 맞은편 바깥선보다 이만큼 안에서 멈춘다. 그 선을 덮지 않아야 한다 */
const TUCK = 0.6;
/**
 * 거의 다 접은 팔에서 안쪽 면이 벌어질 수 있는 한도. 팔꿈치의 축은 가운데가 아니라서, 넓은 쪽으로 접으면 안쪽 면이 맞은편 바깥선 밖으로 삐져나온다.
 * past는 접힌 데에서 떨어진 거리다
 */
const tuckedIn = ({ fold, elbow }: IBones, past: number) => {
  const gap = Math.PI - Math.abs(fold);
  if (!elbow || gap > 1.2) return Infinity;
  return (elbow[fold > 0 ? 1 : 0] - TUCK + Math.max(0, past) * Math.sin(gap)) / Math.cos(gap);
};
export const boneRowAt = (along: number, bones: IBones): IBoneRow => {
  const { shoulder, aim, fold, upper, arc, fore, from, to, wrist, grip } = bones;
  const round = fold === 0 ? 0 : arc / fold;
  let [cx, cy, turned, limit] = [0, 0, 0, Infinity];
  if (along <= from) {
    cx = along <= CUFF ? along : CUFF + ((along - CUFF) * (upper - CUFF)) / (from - CUFF);
    limit = tuckedIn(bones, upper - cx);
  } else {
    const past = Math.min(1, (along - from) / (to - from));
    turned = past * fold;
    [cx, cy] = fold === 0 ? [upper + past * arc, 0] : [upper + round * Math.sin(turned), round * (1 - Math.cos(turned))];
    // 접히는 안쪽은 원의 가운데보다 안으로 들어갈 수 없다. 넘어간 만큼 잘라야 옷감이 뒤집혀 고리가 생기지 않는다.
    if (past < 1 && fold !== 0) limit = Math.abs(round);
    const tip = Math.max(0, along - LONG + CURL_FROM) * CURL * grip;
    const rest = along <= to ? 0 : along < wrist ? ((along - to) / (wrist - to)) * fore : fore + along - wrist - tip;
    if (along >= to) limit = tuckedIn(bones, rest);
    cx += rest * Math.cos(fold);
    cy += rest * Math.sin(fold);
  }
  const [cos, sin] = [Math.cos(aim), Math.sin(aim)];
  return { x: shoulder.x + cx * cos - cy * sin, y: shoulder.y + cx * sin + cy * cos, outX: -Math.sin(aim + turned), outY: Math.cos(aim + turned), crease: creaseOf(bones, along), limit, fold };
};
/** 그 줄에서 축과 across만큼 떨어진 자리 */
export const onRow = ({ x, y, outX, outY, crease, limit, fold }: IBoneRow, across: number): IPoint => {
  const size = Math.abs(across);
  const wide = across * fold > 0 ? Math.sign(across) * Math.min(limit, size + crease * Math.min(1, size / 2.5)) : across;
  return { x: x + outX * wide, y: y + outY * wide };
};
/** 쉬는 팔의 (along, across)가 굽힌 팔에서 놓이는 자리 */
export const boneAt = (along: number, across: number, bones: IBones): IPoint => onRow(boneRowAt(along, bones), across);

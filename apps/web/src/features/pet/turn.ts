import { CROWN, GROUND, HEAD_CENTER, M, SHOULDER } from "./body.js";
import type { IInk } from "./ink";

/**
 * 앞이나 뒤에서 본 그림 한 장을 3/4 옆모습으로 돌려 보이는 계산. 몸통은 납작한 원통으로, 머리는 부위마다 정한 자리표로 옮긴다.
 * turn은 -1(왼쪽)에서 1(오른쪽)이고 0이면 모두 제자리다. 완전한 옆모습은 그림이 없어서 3/4까지만 돈다.
 * 뒷모습(isBack)에서도 turn은 화면에서 향하는 쪽이다. 등은 향하는 쪽의 반대로 밀리고 가까운 팔다리도 반대쪽이다
 */

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** turn이 1일 때 몸이 돌아간 각(rad) */
const TURN_ANGLE = 0.96;
/** 몸통의 두께를 너비로 나눈 값 */
const DEEPNESS = 0.74;
/** 다 돌았을 때 가슴 가운데가 도는 쪽으로 옮겨 가는 거리. 몸통 너비의 반에 곱한다. 0.5를 넘으면 도는 쪽 가장자리의 그림이 접힌다 */
const CENTER_SHIFT = 0.42;
/** 도는 쪽을 바꿀 때 옆에서 흔들리는 비틀림까지 더해도 이 이상은 돌지 않는다 */
const TURN_MAX = 1.15;
/** 이만큼 돌면 가까운 팔다리를 몸 앞에, 먼 팔다리를 몸 뒤에 그린다 */
export const TURN_SWAP = 0.14;
/** 정면에서 바깥으로 벌어져 있던 팔이 다 돌았을 때 곧게 내려오는 각(rad) */
const ARM_HANG = 0.15;
/** 다 돌았을 때 머리가 도는 쪽으로 나오는 거리 */
const HEAD_AHEAD = 2;
/** 가까운 발은 먼 발보다 화면 아래에 있다. 그 차이의 반이다 */
const FOOT_DEPTH = 1.5;
/** 앞으로 나온 발끝과 뒤꿈치의 길이. 정면 신발의 반쪽에 곱한다 */
const TOE_LONG = 0.95;
const HEEL_SHORT = 0.12;
/** 발목에서 잰 뒤꿈치와 앞꿈치(발볼)의 거리. 발을 굴릴 때 바닥에 닿아 있는 점이다 */
const HEEL = 5;
const BALL = 7.5;

export interface ITurned {
  /** 도는 쪽. -1은 왼쪽이고 돌지 않았으면 0이다 */
  side: -1 | 0 | 1;
  /** 돈 정도. 0에서 1 사이다 */
  size: number;
  cos: number;
  /** 몸통의 보이는 너비가 줄어드는 배율 */
  slim: number;
  /** 가운데 선이 도는 쪽으로 옮겨 가는 정도 */
  shift: number;
}

export const turnedOf = (turn: number): ITurned => {
  const v = clamp(turn, -TURN_MAX, TURN_MAX);
  const angle = v * TURN_ANGLE;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return { side: v === 0 ? 0 : v > 0 ? 1 : -1, size: Math.min(1, Math.abs(v)), cos, slim: Math.hypot(cos, DEEPNESS * sin), shift: (CENTER_SHIFT * sin) / Math.sin(TURN_ANGLE) };
};

/** 너비의 반이 half인 몸통 위의 x가 돌아간 몸에서 놓이는 자리 */
export const aroundBody = (x: number, half: number, { slim, shift }: Pick<ITurned, "slim" | "shift">) => {
  const u = (x - 100) / half;
  return 100 + (Math.abs(u) < 1 ? u + shift * (1 - u * u) : u) * half * slim;
};

/** 어깨 관절이 몸 가운데로 다가오는 거리. 양쪽이 같다 */
export const shoulderIn = (turn: number) => (100 - SHOULDER[0]) * (1 - turnedOf(turn).cos);
/** 돌아간 몸에서 팔을 내렸을 때 정면보다 안으로 모이는 각(rad) */
export const armHang = (turn: number) => ARM_HANG * Math.min(1, Math.abs(turn));
/**
 * 그 자세에서 몸이 도는 만큼 한쪽 팔이 받는 값. 팔을 그리거나 겹치는 차례를 정할 때는 이것만 본다.
 * 각과 거리는 왼팔 기준이고 오른팔은 좌우를 뒤집은 좌표에서 그대로 쓴다
 */
export const armTurnOf = ({ turn, twist }: { turn: number; twist: number }, isRight: boolean, isBack = false) => ({
  /** 어깨가 달린 가슴이 돌아간 방향. liftedAt, bendTo, handTo에 넘기는 turn이다 */
  turn: turn + twist,
  /** 어깨 관절이 몸 가운데로 다가오는 거리 */
  inward: shoulderIn(turn + twist),
  /** 팔의 각에서 빼는 값 */
  hang: armHang(turn + twist),
  /** 몸 뒤로 가는 먼 팔인지. 앞뒤를 가리지 않는 정면이면 비어 있다. 걸을 때 twist로 차례가 깜빡이지 않게 turn만 본다 */
  isFar: Math.abs(turn) > TURN_SWAP ? (isRight === turn > 0) !== isBack : undefined,
});
/** 다리의 x(가운데에서 잰 거리)가 몸 가운데로 다가오는 비율 */
export const legIn = (turn: number) => 1 - turnedOf(turn).cos;
/** 서 있는 왼발이 turn만큼 돌 때 화면에서 옮겨 가는 거리. 오른발은 x가 반대고, 도는 쪽이 바뀌면 y의 부호가 바뀐다 */
export const footShift = (turn: number, isRight: boolean, isBack = false) => {
  const { side, size } = turnedOf(turn);
  return { x: (isRight ? -1 : 1) * M.ax * legIn(turn), y: (side * (isRight !== isBack ? -1 : 1) > 0 ? FOOT_DEPTH : -FOOT_DEPTH) * size };
};

/** [정면에서의 자리, 다 돌았을 때의 자리]. 머리 가운데가 0, 머리 너비의 반이 1이고 도는 쪽이 양수다 */
type TKnots = readonly (readonly [from: number, to: number])[];

/** 가까운 눈은 제 너비로 얼굴 가운데에 오고 먼 눈은 좁아져서 가장자리로 간다 */
const FACE: TKnots = [[-1, -0.86], [-0.7, -0.37], [-0.2, 0.1], [0, 0.36], [0.2, 0.5], [0.7, 0.87], [1, 1]];
const FRINGE: TKnots = [[-1.3, -1.2], [-1, -0.96], [-0.8, -0.62], [0, 0.22], [0.8, 0.88], [1, 1], [1.3, 1.16]];
const HAT: TKnots = [[-1.3, -1.28], [-1, -0.98], [0, 0.18], [1, 1], [1.3, 1.28]];
const HOOD: TKnots = [[-1.2, -1.18], [-1, -0.96], [-0.75, -0.56], [0, 0.28], [0.75, 0.86], [1, 1], [1.2, 1.18]];
/** 뒷머리는 도는 쪽의 반대로 나온다 */
const BEHIND: TKnots = [[-1.3, -1.36], [-1, -1.08], [0, -0.14], [1, 0.84], [1.3, 1.02]];
const EAR: TKnots = [[-1.2, -1.08], [-1, -0.9], [1, 0.84], [1.2, 0.96]];

/** 뒤에서 본 머리. 가마와 묶은 자리는 향하는 쪽의 반대로 가고, 향하는 쪽 옆머리는 그대로 얼굴 옆에 남는다 */
const REAR: TKnots = [[-1.3, -1.34], [-1, -1.05], [0, -0.3], [1, 0.97], [1.3, 1.2]];
/** 귀가 드러난 머리는 그 높이에서 머리카락이 귀 뒤로 물러나 볼이 조금 보인다 */
const REAR_LOW: TKnots = [[-1.3, -1.34], [-1, -1.05], [0, -0.34], [1, 0.68], [1.3, 0.98]];
const CHEEK_FROM = [0.24, 0.5] as const;
/** 가까운 귀는 머리 옆으로 들어오고 먼 귀는 머리 뒤로 숨는다 */
const REAR_EAR: TKnots = [[-1.2, -0.96], [-1, -0.84], [1, 0.6], [1.2, 0.79]];
const REAR_HAT: TKnots = [[-1.3, -1.28], [-1, -0.98], [0, -0.2], [1, 0.99], [1.3, 1.28]];
const REAR_HOOD: TKnots = [[-1.2, -1.2], [-1, -1], [0, -0.28], [1, 0.96], [1.2, 1.16]];

const REAR_KNOTS: Record<string, TKnots> = { "hair-rear": REAR, "hood-rear": REAR_HOOD, hat: REAR_HAT, "ear-l": REAR_EAR, "ear-r": REAR_EAR };

const HEAD_KNOTS: Record<string, TKnots> = {
  cheek: FACE,
  eye: FACE,
  "eye-line": FACE,
  brow: FACE,
  glasses: FACE,
  "hair-front": FRINGE,
  "hood-front": HOOD,
  "hood-back": HOOD,
  hat: HAT,
  "hair-back": BEHIND,
  "hair-tie": BEHIND,
  ear: EAR,
};
const MOUTH_SHIFT = 0.4;
const MOUTH_SLIM = 0.14;
const CHIN_SHIFT = 0.15;

const through = (knots: TKnots, u: number) => {
  const [first, last] = [knots[0]!, knots.at(-1)!];
  if (u <= first[0]) return u + first[1] - first[0];
  if (u >= last[0]) return u + last[1] - last[0];
  let next = 1;
  while (knots[next]![0] < u) next += 1;
  const [before, after] = [knots[next - 1]!, knots[next]!];
  return before[1] + ((after[1] - before[1]) * (u - before[0])) / (after[0] - before[0]);
};

/** 머리에 붙은 부위의 x가 돌아간 머리에서 놓이는 자리 */
export const aroundHead = (part: string, x: number, y: number, { side, size }: ITurned) => {
  if (side === 0) return x;
  const u = ((x - HEAD_CENTER[0]) / M.a) * side;
  const ahead = (HEAD_AHEAD * size) / M.a;
  const at = (v: number) => HEAD_CENTER[0] + (u + (v - u) * size + ahead) * side * M.a;
  if (part === "mouth") return at(MOUTH_SHIFT + u * (1 - MOUTH_SLIM));
  if (part === "head") return at(u + CHIN_SHIFT * clamp((y - (M.chin - 20)) / 20, 0, 1));
  const knots = HEAD_KNOTS[part];
  return at(knots ? through(knots, u) : u);
};
/** 뒤에서 본 머리에 붙은 부위의 x가 놓이는 자리. showsEars면 귀 높이에서 머리카락이 물러난다 */
export const behindHead = (part: string, x: number, y: number, { side, size }: ITurned, showsEars: boolean) => {
  if (side === 0) return x;
  const u = ((x - HEAD_CENTER[0]) / M.a) * side;
  const knots = REAR_KNOTS[part];
  let v = knots ? through(knots, u) : u;
  if (part === "hair-rear" && showsEars) {
    const low = clamp(((y - CROWN) / M.h - CHEEK_FROM[0]) / (CHEEK_FROM[1] - CHEEK_FROM[0]), 0, 1);
    v += (through(REAR_LOW, u) - v) * low * low * (3 - 2 * low);
  }
  return HEAD_CENTER[0] + (u + (v - u) * size + (HEAD_AHEAD * size) / M.a) * side * M.a;
};
/** 목 위쪽이 머리를 따라 나오는 거리 */
export const headAhead = ({ side, size }: ITurned) => HEAD_AHEAD * side * size;

/**
 * 왼쪽 신발의 한 점(발목에서 잰 거리)을 turn만큼 돌리고 roll만큼 굴린 자리. toe는 발끝이 향하는 쪽이다.
 * roll이 양수면 앞꿈치를 딛고 뒤꿈치를 들고, 음수면 뒤꿈치를 딛고 발끝을 든다
 */
export const shoeOf = (size: number, toe: number, roll: number) => {
  const pivot = { x: toe * (roll > 0 ? BALL : -HEEL) * size, y: M.footH };
  const [cos, sin] = [Math.cos(toe * roll * size), Math.sin(toe * roll * size)];
  const rolled = (x: number, y: number) => ({ x: pivot.x + (x - pivot.x) * cos - (y - pivot.y) * sin, y: pivot.y + (x - pivot.x) * sin + (y - pivot.y) * cos });
  return {
    /** 발을 굴린 만큼 발목이 옮겨 간 거리 */
    ankle: rolled(0, 0),
    at(x: number, y: number) {
      const ahead = x * toe;
      const k = size * clamp((y + 1) / 5, 0, 1);
      const long = x * (1 + k * (ahead > 0 ? TOE_LONG : -HEEL_SHORT));
      const turned = rolled(long, y);
      if (roll <= 0) return turned;
      // 앞꿈치를 디디면 발가락은 꺾여서 바닥에 남는다. 통째로 돌리면 신발 코가 바닥을 뚫는다.
      const flat = clamp((long * toe - BALL * size + 1) / 4, 0, 1);
      return { x: turned.x + (long - turned.x) * flat, y: turned.y + (y - turned.y) * flat };
    },
  };
};

/** 칸마다 재 둔 몸통의 너비. 옷마다 품이 달라서 그림에서 읽는다 */
export interface IGirth {
  top: number;
  halves: Float32Array;
}
const GIRTH_STEP = 3;
const GIRTH_FLOOR = 6;

/** 부위의 면이 높이마다 가운데에서 가장 멀리 나간 거리를 잰다 */
export const girthOf = (inks: IInk[]): IGirth => {
  const top = 40;
  const halves = new Float32Array(Math.ceil((GROUND - top) / GIRTH_STEP) + 1).fill(GIRTH_FLOOR);
  const mark = (x: number, y: number) => {
    const i = Math.round((y - top) / GIRTH_STEP);
    if (i >= 0 && i < halves.length) halves[i] = Math.max(halves[i]!, Math.abs(x - 100));
  };
  for (const { points, ops, fill, clip } of inks) {
    if (!fill || clip) continue;
    let at = 0;
    let [x, y] = [0, 0];
    for (const op of ops) {
      if (op === 2) continue;
      at += op === 1 ? 6 : 2;
      const [nextX, nextY] = [points[at - 2]!, points[at - 1]!];
      if (op === 0) mark(nextX, nextY);
      else {
        const [ax, ay, bx, by] = points.subarray(at - 6, at - 2) as unknown as [number, number, number, number];
        const steps = Math.ceil((Math.abs(nextY - y) * 2) / GIRTH_STEP) + 2;
        for (let n = 0; n <= steps; n++) {
          const t = n / steps;
          const [p, q, r, s] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
          mark(p * x + q * ax + r * bx + s * nextX, p * y + q * ay + r * by + s * nextY);
        }
      }
      [x, y] = [nextX, nextY];
    }
  }
  // 옷깃이나 밑단처럼 면이 끝난 높이 밖에서는 가장 가까운 칸의 너비를 쓴다.
  for (let i = 1; i < halves.length; i++) if (halves[i] === GIRTH_FLOOR) halves[i] = halves[i - 1]!;
  for (let i = halves.length - 2; i >= 0; i--) if (halves[i] === GIRTH_FLOOR) halves[i] = halves[i + 1]!;
  return { top, halves };
};

export const halfAt = ({ top, halves }: IGirth, y: number) => {
  const at = clamp((y - top) / GIRTH_STEP, 0, halves.length - 1.001);
  const i = Math.floor(at);
  return halves[i]! + (halves[i + 1]! - halves[i]!) * (at - i);
};

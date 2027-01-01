import { AIM, alongOf, boneAt, creaseOf, roundOf, SHOULDER, type IBones } from "./armPose";
import { inkOfSvg, isSameShape, remapInks, type IInk, type IPoint } from "./ink";
import { limbs, type ICharacterSpec } from "./parts.js";

/**
 * 어깨에서 손까지 한 줄기로 이어진 팔을 자세마다 새로 만든다.
 * 면은 온전히 그린 팔 한 장을 뼈대를 따라 휘어 쓰고, 바깥선은 그 그림에서 빼 두었다가 휜 뒤의 윤곽을 따라 같은 굵기로 긋는다.
 * 그래서 어깨와 팔꿈치에서 겹친 선은 긋지 않고, 면이 접혀도 선은 늘어나지 않는다. 좌표는 모두 왼팔이고 오른팔은 좌우를 뒤집는다
 */

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const ramp = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
const mix = (from: number, to: number, t: number) => from + (to - from) * t;
const between = (from: IPoint, to: IPoint, t: number): IPoint => ({ x: mix(from.x, to.x, t), y: mix(from.y, to.y, t) });
const plus = (a: IPoint, b: IPoint, k = 1): IPoint => ({ x: a.x + b.x * k, y: a.y + b.y * k });
const minus = (a: IPoint, b: IPoint): IPoint => ({ x: a.x - b.x, y: a.y - b.y });

/** 소매가 몸통에 붙은 선의 위쪽 끝과 겨드랑이 */
export interface IHole {
  top: IPoint;
  pit: IPoint;
}

/** 쉬는 팔의 윤곽 한 줄. along과 across를 번갈아 담는다 */
interface IEdge {
  points: Float32Array;
  color: string;
  width: number;
  alpha: number;
}

export interface ILimb {
  /** 바깥선을 뺀 온전한 왼팔. 손까지 있다 */
  inks: IInk[];
  /** 위의 그림에서 뺀 바깥선 가운데 다른 면에 가리지 않는 줄 */
  edges: IEdge[];
  /** 소매가 쉬는 몸통에 붙은 자리 */
  hole: IHole;
  /** 소매의 색이 몸판과 달라서 어깨 솔기에 늘 선을 긋는다 */
  isSeamed: boolean;
  isBare: boolean;
  /** 어깨에 붙는 조각의 색. 맨팔이면 살갗이다 */
  skin: string;
  line: string;
  /** 이보다 먼 데는 뼈대를 따라 통째로 돈다. 어깨에서 여기까지가 몸통에 이어지는 뿌리다 */
  blend: number;
  /** 손을 뺀 팔이 끝나는 along. 긴소매는 소맷부리가 손목을 조금 덮는다 */
  cuff: number;
  /** 팔꿈치에서 축의 바깥과 안쪽 가장자리까지의 거리 */
  elbow: readonly [outer: number, inner: number];
  /** 뿌리에서 TABLE_FROM부터 along 한 칸마다 바깥과 안쪽 가장자리까지의 거리 */
  outer: Float32Array;
  inner: Float32Array;
  /** 그려 둔 내린 팔에서 겨드랑이부터 blend까지의 안쪽 가장자리. 뿌리를 ROOT_STEPS로 나눈 자리마다 잰다 */
  tucked: Float32Array;
  /** 뿌리의 양쪽 가장자리가 시작하는 along */
  from: readonly [outer: number, inner: number];
  /** 쉬는 자세의 가장자리와 뿌리 곡선의 차이. 이것을 더해야 내린 팔이 그려 둔 그대로다 */
  rest: readonly [outer: IPoint[], inner: IPoint[]];
  /** 쉬는 자세에서 두 가장자리가 시작하는 방향(rad) */
  starts: readonly [outer: number, inner: number];
}

const EDGE_STEP = 1;
/** 곡선을 잘게 나눠 점으로 편다. 닫힌 path는 첫 점으로 돌아온다 */
const flatten = ({ ops, points }: IInk, step = EDGE_STEP): number[][] => {
  const runs: number[][] = [];
  let at = 0;
  let run: number[] = [];
  for (const op of ops) {
    if (op === 2) {
      run.push(run[0]!, run[1]!);
      continue;
    }
    if (op === 0) {
      run = [points[at]!, points[at + 1]!];
      runs.push(run);
      at += 2;
      continue;
    }
    const [x0, y0] = [run.at(-2)!, run.at(-1)!];
    const [x1, y1, x2, y2, x3, y3] = points.subarray(at, at + 6) as unknown as [number, number, number, number, number, number];
    at += 6;
    const count = Math.max(1, Math.ceil((Math.hypot(x1 - x0, y1 - y0) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(x3 - x2, y3 - y2)) / step));
    for (let i = 1; i <= count; i++) {
      const t = i / count;
      const [a, b, c, d] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
      run.push(a * x0 + b * x1 + c * x2 + d * x3, a * y0 + b * y1 + c * y2 + d * y3);
    }
  }
  return runs;
};

const isWithin = (x: number, y: number, run: number[]) => {
  let isIn = false;
  for (let i = 0, j = run.length - 2; i < run.length; j = i, i += 2) {
    const [ax, ay, bx, by] = [run[i]!, run[i + 1]!, run[j]!, run[j + 1]!];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) isIn = !isIn;
  }
  return isIn;
};

const mirrored = (ink: IInk): IInk => ({ ...ink, points: ink.points.map((v, i) => (i % 2 ? v : 200 - v)) });
const isTube = ({ material }: IInk) => material === "sleeve" || material === "tube";

/** 소매 path의 점들을 솔기 위쪽에서 소맷부리까지와 소맷부리에서 겨드랑이까지로 나눈다 */
const sidesOf = (sleeve: IInk) => {
  const run = flatten(sleeve)[0]!;
  const spots = Array.from({ length: run.length / 2 }, (_, i) => alongOf(run[i * 2]!, run[i * 2 + 1]!));
  const end = Math.max(...spots.map(([along]) => along)) - 1;
  const [first, last] = [spots.findIndex(([along]) => along > end), spots.findLastIndex(([along]) => along > end)];
  return [spots.slice(0, first + 1), spots.slice(last).reverse()] as const;
};
type TSide = readonly (readonly [along: number, across: number])[];
const acrossAt = (side: TSide, along: number) => {
  const next = side.findIndex(([at]) => at >= along);
  if (next <= 0) return next === 0 ? side[0]![1] : side.at(-1)![1];
  const [[a, c], [b, d]] = [side[next - 1]!, side[next]!];
  return mix(c, d, (along - a) / (b - a || 1));
};

const INK_STEP = 3;
const BLEND = 20;
const ROOT_STEPS = 12;
/** 가장자리 표의 첫 along. 솔기 위쪽 끝은 어깨 관절보다 조금 위라 음수다 */
const TABLE_FROM = -4;
const REST: IBones = { shoulder: SHOULDER, aim: AIM, fold: 0, upper: 30, arc: 9, fore: 30, from: 30, to: 39, wrist: 69, grip: 0 };

const hermite = (v: number, from: IPoint, start: IPoint, to: IPoint, end: IPoint): IPoint => {
  const [a, b, c, d] = [(1 + 2 * v) * (1 - v) ** 2, v * (1 - v) ** 2, v * v * (3 - 2 * v), v * v * (v - 1)];
  return { x: a * from.x + b * start.x + c * to.x + d * end.x, y: a * from.y + b * start.y + c * to.y + d * end.y };
};
type TCurve = readonly [from: IPoint, start: IPoint, to: IPoint, end: IPoint];
const curveOf = (from: IPoint, start: number, to: IPoint, end: number): TCurve => {
  const long = Math.hypot(to.x - from.x, to.y - from.y);
  return [from, { x: Math.cos(start) * long, y: Math.sin(start) * long }, to, { x: Math.cos(end) * long, y: Math.sin(end) * long }];
};

/** 이보다 가는 선은 무늬가 아니라 누빔과 주름이다. 팔꿈치에 걸친 것은 면과 함께 휘면 굵기가 뭉개져서 바깥선처럼 따로 긋는다 */
const FINE_WIDTH = 1.2;
const isOnElbow = (run: number[]) => run.some((x, i) => i % 2 === 0 && Math.abs(alongOf(x, run[i + 1]!)[0] - (REST.from + REST.to) / 2) < 9);

/** 칠한 면이 없어도 선만 다시 그은 조각까지 더해, 팔의 통을 두른 바깥선을 골라낸다 */
const splitOutline = (all: IInk[]) => {
  const tubes = all.filter(ink => isTube(ink) && ink.fill);
  const inks: IInk[] = [];
  const edges: IEdge[] = [];
  const solid = (ink: IInk) => !!ink.fill && !ink.clip && ink.fillOpacity > 0.9;
  for (const [at, ink] of all.entries()) {
    const tube = ink.clip ? undefined : tubes.find(each => each === ink || isSameShape(each, ink));
    const isCrease = !tube && !ink.fill && !!ink.stroke && !ink.dash && ink.width < FINE_WIDTH && flatten(ink).some(isOnElbow);
    if (!tube && !isCrease) {
      inks.push(ink);
      continue;
    }
    if (tube && !ink.fill) continue;
    if (tube) inks.push({ ...ink, stroke: undefined });
    const within = isCrease && ink.clip ? ink.clip.flatMap(each => flatten(each)) : undefined;
    const over = all.slice(at + 1).filter(each => solid(each) && !(tube && isSameShape(each, tube))).flatMap(each => flatten(each));
    for (const run of flatten(ink)) {
      let line: number[] = [];
      const flush = () => {
        if (line.length > 4) edges.push({ points: Float32Array.from(line), color: ink.stroke!, width: ink.width, alpha: ink.strokeOpacity });
        line = [];
      };
      const isHidden = (x: number, y: number) => over.some(each => isWithin(x, y, each)) || (!!within && !within.some(each => isWithin(x, y, each)));
      /** 가리기 시작하는 자리까지 선을 이어서 소맷부리와 살갗 사이에 틈이 남지 않게 한다 */
      const brinkOf = (seen: number, hidden: number): [number, number] => {
        let [a, b] = [0, 1];
        const at = (t: number) => [mix(run[seen]!, run[hidden]!, t), mix(run[seen + 1]!, run[hidden + 1]!, t)] as const;
        for (let n = 0; n < 6; n++) {
          const t = (a + b) / 2;
          if (isHidden(...at(t))) b = t;
          else a = t;
        }
        return [...alongOf(...at(b))] as [number, number];
      };
      const hidden = Array.from({ length: run.length / 2 }, (_, i) => isHidden(run[i * 2]!, run[i * 2 + 1]!));
      for (const [i, isOff] of hidden.entries()) {
        const wasOff = hidden[i - 1];
        if (isOff && wasOff === false) line.push(...brinkOf((i - 1) * 2, i * 2));
        if (isOff) {
          flush();
          continue;
        }
        if (wasOff) line.push(...brinkOf(i * 2, (i - 1) * 2));
        line.push(...alongOf(run[i * 2]!, run[i * 2 + 1]!));
      }
      flush();
    }
  }
  return { inks, edges };
};

/** 몸판에서 팔이 붙은 선으로 볼 만큼 솔기에 가까운 거리 */
const HOLE_NEAR = 4;
/** path를 한 획씩 본다. 팔이 붙은 선이면 true를 준다. 맨몸은 어깨 끝을 지난 선이 팔 속에 묻히니 솔기 바깥의 획도 모두 뺀다 */
const holeSegments = ({ ops, points }: IInk, { top, pit }: IHole, isBare = false): boolean[] => {
  const line = minus(pit, top);
  const long = Math.hypot(line.x, line.y);
  const farOf = (x: number, y: number) => {
    const t = clamp(((x - top.x) * line.x + (y - top.y) * line.y) / long ** 2, 0, 1);
    return Math.hypot(x - top.x - line.x * t, y - top.y - line.y * t);
  };
  let at = 0;
  let last: readonly [number, number] = [0, 0];
  return ops.map(op => {
    const from = last;
    at += op === 0 ? 2 : op === 1 ? 6 : 0;
    if (op !== 2) last = [points[at - 2]!, points[at - 1]!];
    if (op === 1 && isBare && last[1] < pit.y + 1 && from[1] < pit.y + 1) {
      const outOf = ([x, y]: readonly [number, number]) => ((x - top.x) * line.y - (y - top.y) * line.x) * -Math.sign(line.x);
      if (Math.min(outOf(from), outOf(last)) > -1) return true;
    }
    return op === 1 && Math.hypot(last[0] - from[0], last[1] - from[1]) > long * 0.4 && Math.max(farOf(...from), farOf(...last)) < HOLE_NEAR;
  });
};
const flipHole = ({ top, pit }: IHole): IHole => ({ top: { x: 200 - top.x, y: top.y }, pit: { x: 200 - pit.x, y: pit.y } });

/** 맨몸에서 솔기 바깥으로 나간 살을 솔기를 따라 곧게 자른다. 남겨 두면 팔을 들거나 몸을 돌렸을 때 팔과 따로 삐져나온다 */
const trimmed = (ink: IInk, left: boolean[], right: boolean[]): IInk => {
  const ops: number[] = [];
  const points: number[] = [];
  let at = 0;
  const isOut = (i: number) => left[i] || right[i];
  for (const [i, op] of ink.ops.entries()) {
    const taken = [...ink.points.subarray(at, (at += op === 0 ? 2 : op === 1 ? 6 : 0))];
    if (isOut(i) && isOut(i + 1)) continue;
    ops.push(op);
    if (!isOut(i)) {
      points.push(...taken);
      continue;
    }
    const [x, y] = [points.at(-2)!, points.at(-1)!];
    const [toX, toY] = taken.slice(-2) as [number, number];
    points.push(mix(x, toX, 1 / 3), mix(y, toY, 1 / 3), mix(x, toX, 2 / 3), mix(y, toY, 2 / 3), toX, toY);
  }
  return { ...ink, ops, points: Float32Array.from(points) };
};

/** 몸판의 바깥선에서 팔이 붙은 선만 뺀다. 팔을 들면 이 선이 어깨를 가로질러 경계처럼 보여서 seamOf가 따로 긋는다 */
export const withoutHole = (inks: IInk[], { hole, isBare, skin }: ILimb): IInk[] =>
  inks.flatMap(ink => {
    if ((!ink.stroke && !isBare) || ink.clip) return [ink];
    if (isBare && !inks.some(each => each.fill === skin && isSameShape(each, ink))) return [ink];
    const [left, right] = [holeSegments(ink, hole, isBare), holeSegments(ink, flipHole(hole), isBare)];
    if (![...left, ...right].some(Boolean)) return [ink];
    if (!ink.stroke) return [trimmed(ink, left, right)];
    const ops: number[] = [];
    const points: number[] = [];
    let at = 0;
    let start: number[] = [];
    for (const [i, op] of ink.ops.entries()) {
      const taken = [...ink.points.subarray(at, (at += op === 0 ? 2 : op === 1 ? 6 : 0))];
      if (op === 0) start = taken;
      if (op === 2) {
        const [x, y] = [points.at(-2)!, points.at(-1)!];
        ops.push(1);
        points.push(mix(x, start[0]!, 1 / 3), mix(y, start[1]!, 1 / 3), mix(x, start[0]!, 2 / 3), mix(y, start[1]!, 2 / 3), start[0]!, start[1]!);
      } else if (left[i] || right[i]) {
        ops.push(0);
        points.push(...taken.slice(-2));
      } else {
        ops.push(op);
        points.push(...taken);
      }
    }
    const line: IInk = { ...ink, fill: undefined, ops, points: Float32Array.from(points) };
    return ink.fill ? [{ ...(isBare ? trimmed(ink, left, right) : ink), stroke: undefined }, line] : [line];
  });

/** 차림에 맞는 팔 한 벌. torso는 몸통에 그린 조각이다 */
export const limbOf = (spec: ICharacterSpec, wobble: number, torso: IInk[]): ILimb | undefined => {
  const all = inkOfSvg(limbs(spec), { wobble });
  const drawn = all.findLast(ink => ink.part === "arm-l" && ink.material === "sleeve" && ink.fill);
  const wide = all.filter(ink => ink.part === "arm-r");
  const clips = new Map<IInk[], IInk[]>();
  const own = wide.map(ink => {
    if (!ink.clip) return mirrored(ink);
    const clip = clips.get(ink.clip) ?? ink.clip.map(mirrored);
    clips.set(ink.clip, clip);
    return { ...mirrored(ink), clip };
  });
  const sleeve = own.findLast(ink => ink.material === "sleeve" && ink.fill);
  if (!drawn || !sleeve) return undefined;
  const hole: IHole = { top: { x: drawn.points[0]!, y: drawn.points[1]! }, pit: { x: drawn.points.at(-2)!, y: drawn.points.at(-1)! } };
  const [outer, rested] = sidesOf(drawn);
  const [, whole] = sidesOf(sleeve);
  const from = [alongOf(hole.top.x, hole.top.y)[0], alongOf(hole.pit.x, hole.pit.y)[0]] as const;
  const blend = Math.max(BLEND, from[1] + 5);
  const cells = Math.ceil(blend) + 2 - TABLE_FROM;
  const sides = [outer, rested] as const;
  const starts = sides.map((side, i) => {
    const [a, b] = [0, 0.25].map(v => {
      const along = mix(from[i]!, blend, v);
      return boneAt(along, v === 0 ? side[0]![1] : acrossAt(side, along), REST);
    }) as [IPoint, IPoint];
    return Math.atan2(b.y - a.y, b.x - a.x);
  }) as [number, number];
  const rest = sides.map((side, i) => {
    const start = [hole.top, hole.pit][i]!;
    const curve = curveOf(start, starts[i]!, boneAt(blend, acrossAt(side, blend), REST), AIM);
    return Array.from({ length: ROOT_STEPS + 1 }, (_, n) => {
      const v = n / ROOT_STEPS;
      const along = mix(from[i]!, blend, v);
      return n === 0 || n === ROOT_STEPS ? { x: 0, y: 0 } : minus(boneAt(along, acrossAt(side, along), REST), hermite(v, ...curve));
    });
  }) as unknown as ILimb["rest"];
  const { inks, edges } = splitOutline(own);
  // 긴 직선도 팔꿈치에서 둥글게 휘게 잘게 나눈다.
  const bent = edges.flatMap(({ points }) => Array.from({ length: points.length / 2 }, (_, i) => [points[i * 2]!, points[i * 2 + 1]!] as const)).flatMap(([along, across]) => (along > REST.from && along < REST.to ? [across] : []));
  const fine = remapInks(inks, () => (x, y) => ({ x, y }), INK_STEP);
  const isBare = own.every(({ fill, clip }) => !fill || !!clip || fill === sleeve.fill);
  const body = torso.findLast(ink => ink.fill && !ink.clip && ink.fillOpacity > 0.9 && holeSegments(ink, hole).some(Boolean))?.fill;
  return {
    inks: fine,
    edges,
    hole,
    isBare,
    isSeamed: !isBare && !!body && body !== sleeve.fill,
    skin: sleeve.fill!,
    line: sleeve.stroke!,
    blend,
    cuff: Math.max(...fine.flatMap(ink => (ink.fill && !ink.clip && ink.material !== "hand" ? alongsOf(ink) : []))),
    elbow: [Math.max(...bent), -Math.min(...bent)],
    outer: Float32Array.from({ length: cells }, (_, i) => acrossAt(outer, i + TABLE_FROM)),
    inner: Float32Array.from({ length: cells }, (_, i) => -acrossAt(whole, i + TABLE_FROM)),
    tucked: Float32Array.from({ length: ROOT_STEPS + 1 }, (_, n) => -(n === 0 ? rested[0]![1] : acrossAt(rested, mix(from[1], blend, n / ROOT_STEPS)))),
    from,
    rest,
    starts,
  };
};

const alongsOf = ({ points }: IInk) => Array.from({ length: points.length / 2 }, (_, i) => alongOf(points[i * 2]!, points[i * 2 + 1]!)[0]);
const tableAt = (table: Float32Array, along: number) => {
  const at = clamp(along - TABLE_FROM, 0, table.length - 1.001);
  const i = Math.floor(at);
  return mix(table[i]!, table[i + 1]!, at - i);
};

/** 어깨에서 몸통과 팔을 잇는 뿌리. 팔을 드는 각에 따라 솔기의 양 끝과 두 가장자리의 곡선을 정한다 */
export interface IRoot {
  /** 이 자세에서 팔이 몸통에 붙는 자리 */
  top: IPoint;
  pit: IPoint;
  /** 솔기를 긋는 자리. 몸 뒤로 간 팔에서는 몸판의 가장자리다 */
  line: IHole;
  /** 팔을 몸 앞으로 엇갈리면 드러나는 몸판의 옆선과 그것을 긋는 진하기. 쉬는 팔에서는 소매가 덮고 있다 */
  side: IHole;
  bared: number;
  /** 몸판이 팔을 따라 당겨지는 거리 */
  topMove: IPoint;
  pitMove: IPoint;
  outer: TCurve;
  inner: TCurve;
  /** 뿌리를 ROOT_STEPS로 나눈 자리마다 쉬는 팔에서 양쪽 가장자리가 놓인 (along, across). 바깥과 안쪽을 번갈아 담는다 */
  rows: Float32Array;
  /** 쉬는 윤곽을 남기는 정도와 그것을 돌리는 각 */
  rest: number;
  turn: number;
  /** 안쪽 선이 가슴 위에서 시작해 서서히 나타나는 정도 */
  soft: number;
  /** 어깨 솔기를 긋는 진하기 */
  seam: number;
  /** 몸 뒤로 간 팔인지 */
  isFar: boolean;
  lift: number;
}

export interface IArm {
  limb: ILimb;
  bones: IBones;
  root: IRoot;
  /** 물건을 든 팔은 주먹을 물건과 함께 그려서 손을 빼고 손목까지만 그린다 */
  hasHand: boolean;
}

interface IRootOptions {
  /** 몸이 돌고 흔들린 뒤에 쉬는 솔기가 놓인 자리 */
  hole: IHole;
  /** 겨드랑이 아래 옆선이 어깨 관절에서 바깥으로 나간 거리 */
  side: number;
  /** 몸이 돌아선 정도와, 그때 몸 뒤로 간 팔인지 */
  size: number;
  isFar: boolean;
  /** 몸 뒤로 간 팔의 뿌리로 옮겨 간 정도. 앞뒤가 바뀌는 때 0에서 시작해야 어깨가 튀지 않는다 */
  away: number;
}

/** 팔을 들면 어깨 끝이 팔의 윤곽을 따라 안으로 돌아 올라가는 한도(rad) */
const SHRUG_LIMIT = 2.15;
const SHRUG = 0.85;

/** 몸 뒤로 간 팔의 바깥선이 어깨 관절에서 시작하는 자리. 팔의 너비에 곱한다. 크게 잡으면 몸판 너머로 어깨가 삐져나온다 */
const FAR_TOP = 0.3;

export const rootOf = (limb: ILimb, bones: IBones, { hole, side, size, isFar, away }: IRootOptions): IRoot => {
  const swung = bones.aim - AIM;
  const lift = Math.atan2(Math.sin(swung), Math.cos(swung));
  const [up, down] = [Math.max(0, lift), Math.max(0, -lift)];
  const { shoulder } = bones;
  const [wide, thick] = [tableAt(limb.outer, limb.blend), tableAt(limb.inner, limb.blend)];
  const at = (along: number, across: number) => boneAt(along, across, bones);

  const shrugAim = AIM + Math.min(up, SHRUG_LIMIT);
  const shrug = Math.min(6, wide) * SHRUG;
  const shrugged = { x: shoulder.x - Math.sin(shrugAim) * shrug, y: shoulder.y + Math.cos(shrugAim) * shrug };
  const raisedTop = between(hole.top, shrugged, ramp(0.1, 1.25, up) * (1 - away));
  // 팔을 옆으로 들면 소매 밑이 옆선을 바깥 위로 당기고, 머리 위로 들면 조금 더 당긴다.
  const [pulled, stretched] = [ramp(0, 1.5, up), ramp(1.4, 2.7, up)];
  const target = { x: Math.min(hole.pit.x, shoulder.x - side + 1) - stretched * 0.6, y: mix(hole.pit.y, shoulder.y + thick + 5.5, limb.isBare ? 0.5 : 0.6) - stretched };
  const pull = pulled * (1 - away);
  const pitMove = { x: (target.x - hole.pit.x) * pull, y: (target.y - hole.pit.y) * pull };

  const carried = plus(limb.hole.pit, minus(shoulder, SHOULDER));
  const attached = between(carried, plus(hole.pit, pitMove), limb.isBare ? 1 : Math.max(1 - size, ramp(0.2, 0.9, up)));
  // 위팔을 내린 채 아래팔만 몸 앞으로 접어도 소매가 몸 위에 얹힌다. 겨드랑이를 몸판에 붙여 두면 안쪽 선이 거기서 꺾인다.
  const folded = limb.isBare ? 0 : ramp(0.5, 1.4, -bones.fold) * ramp(0.35, 0, up);
  const swept = ramp(0, 0.6, down);
  const crossed = Math.max(ramp(0, 0.3, down), folded);
  const ahead = { top: between(raisedTop, at(0, wide), ramp(0.6, 1.6, down)), pit: between(attached, at(9, -thick), crossed) };
  const top = between(ahead.top, at(0, wide * FAR_TOP), away);
  const pit = between(ahead.pit, at(1, -thick), away);
  const from = [mix(mix(limb.from[0], 0, ramp(0.6, 1.6, down)), 0, away), mix(mix(mix(limb.from[1], 3, ramp(0, 1.2, up)), 9, crossed), 1, away)] as const;
  const outerStart = mix(limb.starts[0] - down * 0.3, bones.aim, Math.max(ramp(0, 1.3, up), ramp(0.6, 1.6, down), away));
  const innerStart = mix(limb.starts[1] + Math.min(up * 1.5, 2.85), bones.aim, Math.max(crossed, away));
  return {
    top,
    pit,
    line: { top: between(ahead.top, hole.top, away), pit: between(ahead.pit, hole.pit, away) },
    side: hole,
    bared: isFar ? 0 : ramp(0.05, 0.3, down),
    topMove: minus(raisedTop, hole.top),
    pitMove,
    outer: curveOf(top, outerStart, at(limb.blend, wide), bones.aim),
    inner: curveOf(pit, innerStart, at(limb.blend, -thick), bones.aim),
    rows: rowsOf(limb, from, Math.max(away, ramp(0, 0.6, Math.abs(lift)))),
    rest: (1 - ramp(0.3, 1.2, Math.abs(lift))) * (1 - folded) * (1 - away),
    turn: lift * 0.5,
    soft: isFar ? 0 : Math.max(swept, limb.isSeamed || limb.isBare ? 0 : size * (1 - ramp(0.2, 0.9, up))),
    seam: 1 - ramp(0.1, 0.8, Math.abs(lift)),
    isFar,
    lift,
  };
};

/** 드러난 정도(open)만큼 안쪽 가장자리를 겨드랑이에서 잘린 선에서 온전한 소매의 선으로 옮긴다 */
function rowsOf(limb: ILimb, from: readonly [number, number], open: number) {
  const rows = new Float32Array((ROOT_STEPS + 1) * 4);
  for (let n = 0; n <= ROOT_STEPS; n++) {
    const v = n / ROOT_STEPS;
    const [out, back] = [mix(from[0], limb.blend, v), mix(from[1], limb.blend, v)];
    rows.set([out, tableAt(limb.outer, out), back, -mix(limb.tucked[n]!, tableAt(limb.inner, back), open)], n * 4);
  }
  return rows;
}

const restAt = (spots: readonly IPoint[], v: number) => {
  const at = clamp(v, 0, 1) * ROOT_STEPS;
  const i = Math.min(ROOT_STEPS - 1, Math.floor(at));
  return between(spots[i]!, spots[i + 1]!, at - i);
};
const edgeAt = ({ limb, root }: IArm, isInner: boolean, v: number): IPoint => {
  const point = hermite(v, ...(isInner ? root.inner : root.outer));
  if (root.rest === 0) return point;
  const { x, y } = restAt(limb.rest[isInner ? 1 : 0], v);
  const [cos, sin] = [Math.cos(root.turn) * root.rest, Math.sin(root.turn) * root.rest];
  return { x: point.x + x * cos - y * sin, y: point.y + x * sin + y * cos };
};
/** 쉬는 팔의 점이 뿌리의 n번째 줄보다 손 쪽에 얼마나 나가 있는지와, 그 줄에서 바깥 끝(0)과 안쪽 끝(1) 사이의 어디인지 */
const beyond = (rows: Float32Array, n: number, along: number, across: number) => {
  const [oa, oc, ia, ic] = [rows[n * 4]!, rows[n * 4 + 1]!, rows[n * 4 + 2]!, rows[n * 4 + 3]!];
  const [lx, ly] = [ia - oa, ic - oc];
  const [px, py] = [along - oa, across - oc];
  const long = lx * lx + ly * ly;
  return { past: (ly * px - lx * py) / -Math.sqrt(long), side: (px * lx + py * ly) / long };
};
/** 뿌리에서 바깥 가장자리가 0, 안쪽 가장자리가 1인 자리와, 솔기가 0이고 blend가 1인 자리. 음수면 몸통에 가린 데다 */
const spotOf = ({ root: { rows } }: IArm, along: number, across: number) => {
  let [low, high] = [0, ROOT_STEPS];
  const first = beyond(rows, 0, along, across);
  if (first.past <= 0) return { side: clamp(first.side, 0, 1), v: first.past / 10 };
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (beyond(rows, middle, along, across).past > 0) low = middle;
    else high = middle;
  }
  const [before, after] = [beyond(rows, low, along, across), beyond(rows, high, along, across)];
  const t = clamp(before.past / (before.past - after.past || 1), 0, 1);
  return { side: clamp(mix(before.side, after.side, t), -0.2, 1.2), v: (low + t) / ROOT_STEPS };
};

/** 뿌리의 v번째 줄. 바깥 끝(0)과 안쪽 끝(1) 사이의 side를 주면 그 점이 쉬는 팔에서 놓인 (along, across)와 이 자세에서 놓이는 자리를 준다. v는 0에서 1 사이다 */
export const rootRowAt = (arm: IArm, v: number): ((side: number) => { along: number; across: number; point: IPoint }) => {
  const { rows } = arm.root;
  const at = v * ROOT_STEPS;
  const i = Math.min(ROOT_STEPS - 1, Math.floor(at));
  const pick = (n: number) => mix(rows[i * 4 + n]!, rows[i * 4 + 4 + n]!, at - i);
  const [outerAlong, outerAcross, innerAlong, innerAcross] = [pick(0), pick(1), pick(2), pick(3)];
  const [outer, inner] = [edgeAt(arm, false, v), edgeAt(arm, true, v)];
  return side => ({ along: mix(outerAlong, innerAlong, side), across: mix(outerAcross, innerAcross, side), point: between(outer, inner, side) });
};
/** 뿌리가 끝나는 자리에서 across가 바깥 끝(0)과 안쪽 끝(1) 사이의 어디인지 */
export const sideAt = ({ limb: { outer, inner, blend } }: IArm, across: number) => {
  const wide = tableAt(outer, blend);
  return (wide - across) / (wide + tableAt(inner, blend));
};

/** 쉬는 팔의 (along, across)가 이 자세에서 놓이는 자리 */
export const armAt = (arm: IArm, along: number, across: number): IPoint => {
  if (along >= arm.limb.blend) return boneAt(along, across, arm.bones);
  const { side, v } = spotOf(arm, along, across);
  const shown = Math.max(0, v);
  return between(edgeAt(arm, false, shown), edgeAt(arm, true, shown), side);
};

/** 솔기에서 멀어질수록 몸판이 덜 당겨지는 거리. 위쪽은 목둘레에 닿지 않아야 한다 */
const PULL_FAR = [9.5, 10.5] as const;
/** 쉬는 몸판의 점이 팔을 따라 당겨지는 거리. 점과 돌려주는 값 모두 왼쪽 좌표다 */
export const pullOf = ({ limb: { hole }, root: { topMove, pitMove } }: IArm, x: number, y: number): IPoint => {
  const [lineX, lineY] = [hole.pit.x - hole.top.x, hole.pit.y - hole.top.y];
  const [dx, dy] = [x - hole.top.x, y - hole.top.y];
  const t = clamp((dx * lineX + dy * lineY) / (lineX ** 2 + lineY ** 2), 0, 1);
  const far = Math.hypot(dx - lineX * t, dy - lineY * t);
  const reach = mix(PULL_FAR[0], PULL_FAR[1], t);
  if (far >= reach) return UNPULLED;
  const k = 1 - ramp(0, reach, far);
  return { x: mix(topMove.x, pitMove.x, t) * k, y: mix(topMove.y, pitMove.y, t) * k };
};
const UNPULLED: IPoint = { x: 0, y: 0 };

/** 굵기가 점마다 다른 선 한 줄 */
export interface IStroke {
  points: IPoint[];
  widths: number[];
  color: string;
  alpha: number;
}

const SEAM_WIDTH = 0.5;
const FAINT = 0.35;
/** 맨팔을 들었을 때 겨드랑이에 잡히는 주름의 길이. 솔기 길이에 곱한다 */
const CREASE = 0.4;

/** 팔이 몸통에 붙은 선. 쉬는 팔에서는 솔기 그대로고, 들수록 옅어져서 몸통과 팔이 한 면으로 이어진다 */
export const seamOf = ({ limb, root }: IArm): IStroke[] => {
  const line = (until: number, widthAt: (t: number) => number, alpha: number): IStroke => {
    const spots = Array.from({ length: 9 }, (_, i) => (i / 8) * until);
    return { points: spots.map(t => between(root.line.pit, root.line.top, t)), widths: spots.map(t => widthAt(t / until)), color: limb.line, alpha };
  };
  const strong = limb.isSeamed || root.isFar ? 1 : limb.isBare ? 0 : mix(FAINT, 1, root.seam);
  const crease = (root.isFar ? 0 : 1 - root.seam) * (root.lift > 0 ? 1 : 0);
  return [
    ...(strong > 0.01 ? [line(1, () => SEAM_WIDTH, strong)] : []),
    ...(crease > 0.01 && !limb.isSeamed ? [line(CREASE, t => SEAM_WIDTH * crease * (1 - t), 1)] : []),
  ];
};

/** 아래팔의 안쪽 선은 위팔과 겹친 데에서 바로 나타나지 않고, 겹친 길이의 이 사이에서 굵어진다 */
const NOTCH = [0.3, 0.75] as const;
/** 직각쯤 굽힌 팔은 두 안쪽 선이 한 점에서 만나서, 그 점을 지나 더 긋지 않는다 */
const NOTCH_OPEN = [0.72, 1.02] as const;

/** 위팔과 아래팔의 선을 나눠 그을 때 아래팔의 선이 위팔 쪽으로 겹치는 길이. 아래팔의 면이 위팔의 선 끝을 덮어도 틈이 남지 않는다 */
const FORE_LAP = 2.5;

interface ISpot {
  point: IPoint;
  along: number;
  /** 위팔과 함께 그을 때와 아래팔과 함께 그을 때의 굵기 */
  upper: number;
  fore: number;
  /** 몸통에 가린 자리 */
  isCut: boolean;
}

/** 보이는 점들만 이어진 줄로 묶는다. 몸통에 가려서 끊긴 끝에는 경계 너머의 점 하나를 남겨 선이 솔기까지 닿게 한다 */
const linked = (spots: ISpot[], { color, alpha }: IEdge, part: "upper" | "fore", isOwn: (along: number) => boolean): IStroke[] => {
  const strokes: IStroke[] = [];
  const isSeen = (each?: ISpot) => !!each && !each.isCut && isOwn(each.along);
  let run: ISpot[] = [];
  for (const [i, spot] of spots.entries()) {
    if (isSeen(spot)) {
      if (run.length === 0 && spots[i - 1]?.isCut) run.push(spots[i - 1]!);
      run.push(spot);
      if (isSeen(spots[i + 1])) continue;
      if (spots[i + 1]?.isCut) run.push(spots[i + 1]!);
    }
    if (run.length > 1 && run.some(each => each[part] > 0.02)) strokes.push({ points: run.map(each => each.point), widths: run.map(each => each[part]), color, alpha });
    run = [];
  }
  return strokes;
};

/** 아래팔이 위팔을 덮을 만큼 팔꿈치를 굽혔는지. 그 전에는 면과 선을 나누지 않고 한 번에 그린다 */
export const isOverlapped = ({ bones }: IArm) => Math.abs(bones.fold) > 0.6;

/** 이 자세에서 긋는 선. side를 긋고 위팔을 칠하고 upper를 그은 뒤에 아래팔을 칠하고 fore를 긋는다. 많이 굽히지 않은 팔에는 upper만 있다 */
export const strokesOf = (arm: IArm): { side: IStroke[]; seam: IStroke[]; upper: IStroke[]; fore: IStroke[] } => {
  const { limb, bones, root } = arm;
  const round = Math.abs(roundOf(bones) ?? Infinity) - creaseOf(bones, bones.from);
  const half = Math.tan(Math.abs(bones.fold) / 2);
  const stretch = bones.fore / (bones.wrist - bones.to);
  const folded = ramp(1.6, 2.2, Math.abs(bones.fold));
  const [from, until] = [mix(NOTCH_OPEN[0], NOTCH[0], folded), mix(NOTCH_OPEN[1], NOTCH[1], folded)];
  const [upper, fore]: [IStroke[], IStroke[]] = [[], []];
  for (const edge of limb.edges) {
    const { points, width } = edge;
    const spots: ISpot[] = [];
    for (let i = 0; i < points.length; i += 2) {
      const [along, across] = [points[i]!, points[i + 1]!];
      let w = width;
      let isCut = false;
      if (along < limb.blend) {
        const { side, v } = spotOf(arm, along, across);
        isCut = v < 0;
        if (side > 0.5 && root.soft > 0) w *= mix(1, ramp(0, 0.4, v), root.soft);
      }
      let [onUpper, onFore] = [w, w];
      const over = across * bones.fold > 0 ? Math.abs(across) - round : 0;
      if (over > 0) {
        // 위팔과 아래팔의 안쪽 선은 접힌 자리보다 notch만큼 앞에서 만난다. 그 안쪽은 살이 맞닿은 데라 선을 가늘게 빼서 고리를 남기지 않는다.
        const notch = Math.min(over * half, bones.fore * 0.6);
        const open = 1 - ramp(0.3, 1.5, notch);
        if (along <= bones.from) [onUpper, onFore] = [w * (1 - ramp(bones.from - Math.min(4, notch), bones.from, along)), w * open];
        else if (along <= bones.to) [onUpper, onFore] = [w * open, w * open];
        else onUpper = onFore = w * Math.max(open, ramp(notch * from, notch * until, (along - bones.to) * stretch));
      }
      spots.push({ point: armAt(arm, along, across), along, upper: onUpper, fore: onFore, isCut });
    }
    if (isOverlapped(arm)) {
      upper.push(...linked(spots, edge, "upper", along => along <= bones.from + 1));
      fore.push(...linked(spots, edge, "fore", along => along > bones.from - FORE_LAP));
    } else upper.push(...linked(spots, edge, "upper", () => true));
  }
  const { top, pit } = root.side;
  const side: IStroke[] = root.bared > 0.01 ? [{ points: [top, pit], widths: [SEAM_WIDTH * 1.4, SEAM_WIDTH * 1.4], color: limb.line, alpha: root.bared }] : [];
  return { side, seam: seamOf(arm), upper, fore };
};

/** 아래팔 면의 둘레. canvas 2D로 그릴 때 위팔의 선을 이 안에서만 덮는다. 살갗과 소매 가운데 바깥에 있는 쪽을 따른다 */
export const foreShapeOf = (arm: IArm): IPoint[] => {
  const { limb, bones } = arm;
  const cells = Array.from({ length: Math.ceil(bones.wrist - bones.from) + 1 }, () => [0, 0]);
  for (const { points } of limb.edges)
    for (let i = 0; i < points.length; i += 2) {
      const cell = cells[Math.floor(points[i]! - bones.from)];
      if (!cell) continue;
      cell[0] = Math.max(cell[0]!, points[i + 1]!);
      cell[1] = Math.min(cell[1]!, points[i + 1]!);
    }
  const side = (isInner: 0 | 1) => cells.flatMap((cell, i) => (cell[isInner] ? [armAt(arm, bones.from + i + 0.5, cell[isInner]!)] : []));
  return [...side(0), ...side(1).reverse()];
};

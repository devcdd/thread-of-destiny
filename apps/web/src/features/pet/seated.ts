import { CX, GROUND, KNEEL_DROP, M, SEAT_DROP, SEAT_FOLD, SEAT_FROM } from "./body.js";
import { boxOf, remapInks, type IInk, type IPoint } from "./ink";

/**
 * 앉은 하체의 모양. 그림은 정면을 본 선 자세 하나뿐이라, 그 제어점을 옮겨서 허벅지가 이쪽으로 나온 모습을 만든다.
 * 의자에 앉으면 허벅지만 짧게 접혀 무릎 아래가 늘어지고, 바닥에 앉으면 무릎을 꿇어 무릎 아래가 허벅지 뒤로 들어간다
 */

/** 서 있는 그림의 한 점을 앉은 자리로 옮긴다. side는 그 점이 딸린 다리로, 그림에서 왼쪽이 -1이다 */
type TSeatedMove = (x: number, y: number, side: -1 | 1) => IPoint;

/** 다리 한쪽의 무릎 높이에서 잰 가운데와 너비의 반. 몸 가운데에서 잰 거리다 */
interface IKnee {
  middle: number;
  half: number;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ramp = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t));
const mix = (from: number, to: number, t: number) => from + (to - from) * t;
/** 접히기 시작하는 데가 0, 무릎이 1이다 */
const thighAt = (y: number) => clamp((y - SEAT_FROM) / (M.yk - SEAT_FROM));

/** 의자에 앉으면 무릎이 몸보다 이쪽에 있어서 이만큼 크게 보인다. 정강이는 CALF만큼 내려가는 동안 제 굵기로 돌아간다 */
const KNEE_NEAR = 0.14;
const LAP_NEAR = 0.08;
const CALF = M.L * 0.3;

/** 의자에 앉았을 때 그 높이의 점이 오는 높이 */
export const seatedY = (y: number) => (y <= SEAT_FROM ? y : y < M.yk ? SEAT_FROM + (y - SEAT_FROM) * SEAT_FOLD : y - SEAT_DROP);
/** 의자에 앉은 다리와 바지. 몸 가운데에서 바깥으로만 커져서 두 무릎이 겹치지 않는다 */
const seatedLeg: TSeatedMove = (x, y) => ({ x: x + (x - CX) * KNEE_NEAR * ramp(thighAt(y)) * (1 - ramp((y - M.yk) / CALF)), y: seatedY(y) });
/** 의자에 앉은 치마와 긴 옷자락. 한 장이라 두 무릎을 함께 덮는다 */
const seatedSkirt: TSeatedMove = (x, y) => ({ x: x + (x - CX) * LAP_NEAR * ramp(thighAt(y)), y: seatedY(y) });

/** 꿇으면 몸이 KNEEL_DROP만큼 내려와서 바닥이 이 높이다 */
const FLOOR = GROUND - KNEEL_DROP;
/** 무릎이 바닥으로 둥글게 말려 들어가는 높이와, 그 둥근 면을 이루는 정강이의 길이. 그 아래는 무릎 밑에 숨는다 */
const CAP = M.th * 1.05;
const CAP_FROM = FLOOR - CAP;
const WRAP = M.L * 0.17;
/** 1이면 반원이고 작을수록 바닥에 눌려 넓적하다 */
const SQUASH = 0.62;
/** 꿇은 무릎 하나의 너비의 반. 통이 넓은 바지도 두 무릎이 한 덩어리로 보이지 않을 만큼만 퍼진다 */
const KNEE_WIDTH = [M.th * 0.94, M.th * 1.36] as const;
/** 두 무릎 사이의 틈의 반 */
const KNEE_GAP = 0.9;
/** 무릎 위로 펼쳐진 치마가 넓어지는 비율, 무릎보다 긴 자락이 바닥에 닿을 때까지의 길이, 무릎에 밀린 가운데보다 양 끝이 뒤로 물러난 높이 */
const SPREAD = 0.16;
const DRAPE = M.L * 0.24;
const SIDE_BACK = 3;

/** isRound를 끄면 무릎 아래가 제 너비로 바닥에 눌린다. 꿇는 도중에 둥글게 말면 종아리가 뾰족하게 좁아진다 */
const kneeledLeg = ({ middle, half }: IKnee, isRound: boolean): TSeatedMove => {
  const wide = Math.min(KNEE_WIDTH[1], Math.max(KNEE_WIDTH[0], half * 1.12));
  return (x, y, side) => {
    if (y <= SEAT_FROM) return { x, y };
    const t = thighAt(y);
    const turn = (clamp((y - M.yk) / WRAP) * Math.PI) / 2;
    const from = mix(M.hipX, middle, t);
    const to = mix(M.hipX, wide + KNEE_GAP, t);
    const out = to + ((x - CX) * side - from) * mix(1, wide / half, t) * (isRound ? Math.cos(turn) ** SQUASH : 1);
    return { x: CX + side * out, y: mix(SEAT_FROM, CAP_FROM, t) + CAP * Math.sin(turn) };
  };
};

const kneeledSkirt: TSeatedMove = (x, y) => {
  if (y <= SEAT_FROM) return { x, y };
  const t = thighAt(y);
  const down = clamp((y - M.yk) / DRAPE);
  return { x: CX + (x - CX) * (1 + SPREAD * t), y: mix(SEAT_FROM, CAP_FROM, t) + down * (CAP - SIDE_BACK * ((x - CX) / (M.hw * 1.4)) ** 2) };
};

/** 양말과 신발이 시작하는 높이 */
const FOOT_FROM = M.ya - M.L * 0.13;
/** 접힌 발이 허벅지 뒤에서 바깥으로 비어져 나온 자리와 누운 각도(rad) */
const FOOT = { x: M.hipX + M.th * 1.86, y: FLOOR - M.footH * 0.72, turn: -1.05 } as const;
const kneeledFoot: TSeatedMove = (x, y, side) => {
  const [dx, dy] = [(x - CX) * side - M.ax, y - GROUND + M.footH * 0.5];
  const [cos, sin] = [Math.cos(FOOT.turn), Math.sin(FOOT.turn)];
  return { x: CX + side * (FOOT.x + dx * cos - dy * sin), y: FOOT.y + dx * sin + dy * cos };
};

/** 꿇는 도중의 다리. 발목 아래는 발을 따라 바깥으로 나가고 종아리가 그 사이를 잇는다 */
const kneelingLeg = (knee: IKnee): TSeatedMove => {
  const leg = kneeledLeg(knee, false);
  return (x, y, side) => {
    const k = ramp((y - M.yk) / (FOOT_FROM - M.yk));
    const [shin, foot] = [leg(x, y, side), kneeledFoot(x, y, side)];
    return { x: mix(shin.x, foot.x, k), y: mix(shin.y, foot.y, k) };
  };
};

const pointsOf = ({ points }: IInk) => Array.from({ length: points.length / 2 }, (_, i) => ({ out: points[i * 2]! - CX, y: points[i * 2 + 1]! }));
const isFace = ({ fill, clip }: IInk) => !!fill && !clip;

/** 오른쪽 다리나 바짓가랑이를 무릎 높이에서 잰다 */
const kneeOf = (inks: IInk[]): IKnee => {
  const outs = inks
    .filter(isFace)
    .flatMap(pointsOf)
    .filter(({ out, y }) => out >= 0 && Math.abs(y - M.yk) < M.L * 0.09)
    .map(({ out }) => out);
  const [near, far] = [Math.min(...outs), Math.max(...outs)];
  return far > near ? { middle: (near + far) / 2, half: (far - near) / 2 } : { middle: M.kx, half: M.kn };
};

/** 가운데를 이보다 넘어가면 반바지처럼 두 다리를 함께 그린 조각이다 */
const ACROSS = 4;
/** 조각이 어느 다리에 딸렸는지. 두 다리에 걸친 조각은 점마다 가른다. 한쪽 다리의 무늬까지 점마다 가르면 가운데를 조금 넘어간 것이 두 무릎에 걸쳐 늘어난다 */
const sideOf = (ink: IInk) => {
  const outs = pointsOf(ink).map(({ out }) => out);
  if (Math.min(...outs) < -ACROSS && Math.max(...outs) > ACROSS) return undefined;
  return outs.reduce((sum, out) => sum + out, 0) < 0 ? -1 : 1;
};
const remapped = (inks: IInk[], move: TSeatedMove) =>
  remapInks(
    inks,
    ink => {
      const side = sideOf(ink);
      if (side) return (x, y) => move(x, y, side);
      // 꿇으면 허벅지가 굵어져서, 붙들지 않으면 반바지의 두 밑단이 가운데에서 엇갈려 고리처럼 보인다.
      return (x, y) => {
        const own = x < CX ? -1 : 1;
        const to = move(x, y, own);
        return { x: CX + own * Math.max(0, (to.x - CX) * own), y: to.y };
      };
    },
    3,
  );
/** 무릎 밑에 숨은 조각은 한 점으로 뭉치니 뺀다 */
const kneeled = (inks: IInk[], move: TSeatedMove) =>
  remapped(inks, move).filter(ink => {
    const { left, right } = boxOf([{ ...ink, stroke: undefined }]);
    return right - left > 1;
  });

const isFoot = (ink: IInk) => pointsOf(ink).every(({ y }) => y > FOOT_FROM);

/** 서 있는 그림을 접는 법. 앉거나 꿇는 동안에는 이것으로 조금씩 접는다 */
export interface IFolds {
  sit: TSeatedMove;
  kneel: TSeatedMove;
}

/** sat은 의자에 앉은 것이고 knelt는 바닥에 꿇은 것이다 */
export type TSeatKind = "sat" | "knelt";

/** 다 앉은 하체의 그림 */
export interface ISeatedPart {
  part: `${TSeatKind}-${"l" | "r" | "bottom" | "torso"}`;
  /** 이 그림이 대신하는 묶음의 차례. 상의는 팔 앞뒤로 나뉘어서 이름만으로는 못 가린다 */
  at: number;
  inks: IInk[];
}

export interface ISeated {
  /** 부위마다 접는 법 */
  folds: Record<string, IFolds>;
  /** 다 앉은 그림. 앉지 않는 차림이 많아서 처음 부를 때 만든다 */
  seated: (kind: TSeatKind) => ISeatedPart[];
}

/** groups는 그리는 순서대로 모은 부위고, isSkirt와 isLong은 하의가 치마인지, 상의의 자락이 다리까지 내려오는지다 */
export const seatedOf = (groups: { part: string; inks: IInk[] }[], isSkirt: boolean, isLong: boolean): ISeated => {
  const bottom = groups.flatMap(({ part, inks }) => (part === "bottom" ? inks : []));
  const bare: IKnee = { middle: M.kx, half: M.kn };
  const trouser = kneeOf(bottom);
  const leg: IFolds = { sit: seatedLeg, kneel: kneelingLeg(bare) };
  const skirt: IFolds = { sit: seatedSkirt, kneel: kneeledSkirt };
  const folds: Record<string, IFolds> = { "leg-l": leg, "leg-r": leg, bottom: isSkirt ? skirt : { sit: seatedLeg, kneel: kneeledLeg(trouser, false) }, torso: skirt };
  // 무릎을 덮는 바지를 입으면 맨다리가 바지 사이로 비어져 나오지 않게 발만 남긴다.
  const isCovered = !isSkirt && bottom.some(ink => isFace(ink) && pointsOf(ink).some(({ y }) => y > M.yk + WRAP));
  const kneltInks = (part: string, inks: IInk[]) => {
    if (part === "bottom") return kneeled(inks, isSkirt ? kneeledSkirt : kneeledLeg(trouser, true));
    if (part === "torso") return kneeled(inks, kneeledSkirt);
    const shin = isCovered ? [] : inks.filter(ink => !isFoot(ink));
    return [...remapped(inks.filter(isFoot), kneeledFoot), ...kneeled(shin, kneeledLeg(bare, true))];
  };
  // 짧은 상의는 밑단이 접히는 데보다 위에 있어서 서 있는 그림을 그대로 쓴다.
  const isFolded = (part: string, inks: IInk[]) => part !== "torso" || (isLong && inks.some(ink => pointsOf(ink).some(({ y }) => y > M.yc + CAP)));
  const build = (kind: TSeatKind) =>
    groups.flatMap(({ part, inks }, at): ISeatedPart[] => {
      const own = folds[part];
      if (!own || !isFolded(part, inks)) return [];
      const name = part.replace("leg-", "") as "l" | "r" | "bottom" | "torso";
      return [{ part: `${kind}-${name}`, at, inks: kind === "sat" ? remapped(inks, own.sit) : kneltInks(part, inks) }];
    });
  const built: Partial<Record<TSeatKind, ISeatedPart[]>> = {};
  return { folds, seated: kind => (built[kind] ??= build(kind)) };
};

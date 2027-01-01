import { boxOf, FAR, fillInk, inkOfSvg, pathOf, shadePath, strokeInk, type IInk, type IPoint, type TWarp } from "./ink";
import { character, COVERING_HATS, FRONT_HAND, HOLD_HAND, INK, NIBBLE_HAND, type ICharacterSpec } from "./parts.js";

/**
 * parts.js가 정면으로 그린 캐릭터를 관절이 있는 인형처럼 움직인다. 부위마다 제어점을 옮기는 방법만 다르고 그림은 그대로 쓴다.
 * 좌표는 parts.js의 200 x 220 그림판 기준이고, 발바닥이 y = 211이다.
 */

export const GROUND_Y = 211;
/** 몸을 던지거나 거꾸로 들 때 돌아가는 중심 */
export const CENTER: IPoint = { x: 100, y: 116 };
const NECK: IPoint = { x: 100, y: 134 };
const HEAD_CENTER: IPoint = { x: 100, y: 86 };

/** 한 점을 잡아당긴 만큼 둘레가 부드럽게 따라 늘어난다 */
export interface IPull {
  x: number;
  y: number;
  dx: number;
  dy: number;
  /** 따라 늘어나는 둘레의 크기 */
  reach: number;
}

export interface IPose {
  /** 얼굴 방향. -1은 왼쪽, 1은 오른쪽이고 세로는 1이 아래다 */
  yaw: number;
  pitch: number;
  /** 고개 기울기(rad)와 머리 위치 */
  tilt: number;
  headX: number;
  headY: number;
  /** 0에서 1 사이로 오르내리는 숨 */
  breath: number;
  /** 허리 위를 옆으로 미는 폭 */
  bend: number;
  /** 팔을 바깥으로 드는 각(rad)과 뻗는 길이. 왼쪽, 오른쪽은 그림에서 보이는 쪽이다 */
  armL: number;
  armR: number;
  reachL: number;
  reachR: number;
  /** 팔꿈치 위를 더 꺾어 올리는 각(rad) */
  foldL: number;
  foldR: number;
  /** 발을 옮기는 거리 */
  legL: IPoint;
  legR: IPoint;
  /** 1이면 앉은 다리다 */
  sit: number;
  /** 머리카락과 치맛자락, 손에 든 물건이 늦게 따라오는 정도 */
  hairX: number;
  hairY: number;
  skirt: number;
  itemL: number;
  itemR: number;
  itemScale: number;
  /** 1이면 눈을 뜬 것, 0이면 감은 것 */
  blink: number;
  /** 입을 위아래로 벌린 정도. 1이 그려 둔 그대로다 */
  mouthOpen: number;
  /** 음식을 베어 문 횟수 */
  bites: number;
  pulls: IPull[];
  /** 효과와 선 떨림에 쓰는 시각(초) */
  time: number;
  /** 선이 제자리에서 살아 움직이는 폭 */
  boil: number;
  /** 상대에게 머리를 기대서 그쪽 뒷머리가 눌린 정도. 양수면 오른쪽이 눌린다. 눌린 뒷머리는 머리 뒤로 숨어서 상대 얼굴을 가리지 않는다 */
  tuck: number;
}

export const restPose = (): IPose => ({
  yaw: 0,
  pitch: 0,
  tilt: 0,
  headX: 0,
  headY: 0,
  breath: 0,
  bend: 0,
  armL: 0,
  armR: 0,
  reachL: 1,
  reachR: 1,
  foldL: 0,
  foldR: 0,
  legL: { x: 0, y: 0 },
  legR: { x: 0, y: 0 },
  sit: 0,
  hairX: 0,
  hairY: 0,
  skirt: 0,
  itemL: 0,
  itemR: 0,
  itemScale: 1,
  blink: 1,
  mouthOpen: 1,
  bites: 0,
  pulls: [],
  time: 0,
  boil: 0,
  tuck: 0,
});

/** 인형을 화면에 놓는 자리. anchor가 화면의 (x, y)에 오고 그 점을 중심으로 돌고 늘어난다 */
export interface IPlace {
  anchorX: number;
  anchorY: number;
  x: number;
  y: number;
  angle: number;
  scale: number;
  stretchX: number;
  stretchY: number;
}

export const toStage = (place: IPlace, x: number, y: number): IPoint => {
  const lx = (x - place.anchorX) * place.scale * place.stretchX;
  const ly = (y - place.anchorY) * place.scale * place.stretchY;
  const cos = Math.cos(place.angle);
  const sin = Math.sin(place.angle);
  return { x: place.x + lx * cos - ly * sin, y: place.y + lx * sin + ly * cos };
};

export const toRest = (place: IPlace, x: number, y: number): IPoint => {
  const cos = Math.cos(place.angle);
  const sin = Math.sin(place.angle);
  const dx = x - place.x;
  const dy = y - place.y;
  return {
    x: (dx * cos + dy * sin) / (place.scale * place.stretchX) + place.anchorX,
    y: (-dx * sin + dy * cos) / (place.scale * place.stretchY) + place.anchorY,
  };
};

type TArm = "down" | "hold" | "front";

export interface IFigure {
  /** 그리는 순서대로 모은 부위 */
  groups: { part: string; inks: IInk[] }[];
  head?: IInk;
  /** 뜬 눈이 감겼을 때 눈동자 대신 긋는 선 */
  lids: IInk[];
  hairBack: IInk[];
  arms: readonly [TArm, TArm];
  /** 높이 든 팔. 소매의 잘린 끝에 둥근 어깨를 달아서 통째로 돌려도 단면이 보이지 않는다. 두 손을 모은 팔에는 없다 */
  lifted: { part: "lift-l" | "lift-r"; inks: IInk[] }[];
  /** 소매 아래쪽이 몸통에 붙는 자리. 옷마다 품이 달라서 그림에서 읽고, 오른쪽은 왼쪽으로 뒤집은 좌표다 */
  pits: readonly [IPoint, IPoint];
  isSkirt: boolean;
  /** 바지나 치마, 긴 상의가 정강이를 덮어서 앉으면 신발만 앞으로 나온다 */
  coversShins: boolean;
  isNibbling: boolean;
  isCollapsed: boolean;
  /** 정수리를 덮는 모자를 썼는지 */
  isCovered: boolean;
  /** 머리카락과 모자까지 더한 머리의 맨 위 */
  crown: number;
  /** 머리카락과 모자가 몸 가운데에서 옆으로 가장 멀리 나간 거리. 둘이 나란히 서면 덜 나온 쪽을 앞에 그려야 상대 얼굴을 덜 가린다 */
  headReach: number;
  /** 앞머리 선 가운데 뒷머리와 겹치는 것을 지울지 */
  hidesSeam: boolean;
  hasShine: boolean;
}

// towelwrap과 towel은 만나기에서 물에 들어갈 때만 입는 수건 차림이다.
const LONG_TOPS = new Set(["dress", "raincoat", "coat", "doublecoat", "trench", "duffle", "asym", "towelwrap"]);
const SKIRTS = new Set(["skirt", "checkskirt", "leatherskirt", "midiskirt", "denimskirt", "towel"]);
const SHORT_BOTTOMS = new Set(["none", "shorts"]);

/** 높이 든 팔의 어깨가 볼록한 정도. 소매가 몸통에 붙는 길이에 곱한다 */
const SHOULDER_BULGE = 0.42;

/** 소매는 어깨에서 시작해 겨드랑이에서 끝나는 열린 선이다. 엎어진 그림에는 소매가 없고 팔도 움직이지 않는다 */
const pitOf = (inks: IInk[], part: "arm-l" | "arm-r"): IPoint => {
  const sleeve = inks.findLast(ink => ink.part === part && ink.fill && !ink.ops.includes(2));
  if (!sleeve) return SHOULDER;
  const x = sleeve.points.at(-2)!;
  return { x: part === "arm-r" ? 200 - x : x, y: sleeve.points.at(-1)! };
};

const liftedArmOf = (inks: IInk[], side: "l" | "r"): IFigure["lifted"] => {
  const own = inks.filter(ink => ink.part === `arm-${side}` && ink.cap !== "butt");
  const sleeve = own.findLast(ink => ink.fill && !ink.ops.includes(2));
  if (!sleeve) return [];
  const [x1, y1] = [sleeve.points[0]!, sleeve.points[1]!];
  const [x2, y2] = [sleeve.points.at(-2)!, sleeve.points.at(-1)!];
  // 소매의 반대쪽으로 볼록하게 닫는다.
  const turn = side === "l" ? 1 : -1;
  const [outX, outY] = [(y2 - y1) * SHOULDER_BULGE * turn, (x1 - x2) * SHOULDER_BULGE * turn];
  const closed = { ...sleeve, points: Float32Array.of(...sleeve.points, x2 + outX, y2 + outY, x1 + outX, y1 + outY, x1, y1), ops: [...sleeve.ops, 1, 2] };
  return [{ part: `lift-${side}`, inks: own.map(ink => (ink === sleeve ? closed : ink)) }];
};

/** 눈 묶음에는 눈썹, 눈물, 감은 눈 선도 들어 있다. 깜빡일 때 눈동자만 접히게 나머지를 다른 부위로 나눈다 */
const splitEyes = (inks: IInk[]) => {
  const pupils = inks.filter(ink => {
    if (ink.part !== "eye" || !ink.fill) return false;
    const { left, top, right, bottom } = boxOf([ink]);
    return Math.abs(Math.abs((left + right) / 2 - 100) - 20) < 10 && Math.abs((top + bottom) / 2 - 94.5) < 7;
  });
  for (const ink of inks) if (ink.part === "eye" && !pupils.includes(ink)) ink.part = "eye-line";
  return [-1, 1].flatMap(side => {
    const own = pupils.filter(ink => Math.sign(ink.points[0]! - 100) === side);
    if (own.length === 0) return [];
    const { left, right } = boxOf(own);
    return inkOfSvg(`<path d="M${left - 1} 94.6 Q${(left + right) / 2} 98.6 ${right + 1} 94.6" stroke-width="3.6"/>`, { stroke: INK });
  });
};

const buildFigure = (spec: ICharacterSpec, wobble: number | undefined): IFigure => {
  const inks = inkOfSvg(character(spec), { wobble });
  const head = boxOf(inks.filter(({ part }) => HEAD_PARTS.has(part) && part !== "effect"));
  const lids = splitEyes(inks);
  const groups: IFigure["groups"] = [];
  for (const ink of inks) {
    const last = groups.at(-1);
    if (last?.part === ink.part) last.inks.push(ink);
    else groups.push({ part: ink.part, inks: [ink] });
  }
  const isHooded = spec.hat?.[0] === "bearhood" || spec.top[0] === "hoodie";
  const isCovered = COVERING_HATS.has(spec.hat?.[0] ?? "");
  const hairBack = inks.filter(ink => ink.part === "hair-back" && ink.fill?.toLowerCase() === spec.hair[1]?.toLowerCase());
  const isBoth = !!spec.both || !!spec.nibble;
  const isSkirt = SKIRTS.has(spec.bottom[0]) || LONG_TOPS.has(spec.top[0]);
  return {
    groups,
    head: inks.find(ink => ink.part === "head"),
    lids,
    hairBack,
    arms: isBoth ? ["front", "front"] : [spec.left ? "hold" : "down", spec.right ? "hold" : "down"],
    lifted: isBoth ? [] : [...liftedArmOf(inks, "l"), ...liftedArmOf(inks, "r")],
    pits: [pitOf(inks, "arm-l"), pitOf(inks, "arm-r")],
    isSkirt,
    coversShins: isSkirt || !SHORT_BOTTOMS.has(spec.bottom[0]),
    isNibbling: !!spec.nibble,
    isCollapsed: !!spec.collapsed,
    isCovered,
    crown: head.top,
    headReach: Math.max(100 - head.left, head.right - 100),
    hidesSeam: hairBack.length > 0 && !isHooded && !isCovered && spec.hair[0] !== "curly",
    hasShine: !isHooded && !isCovered && spec.hair[0] !== "buzz" && spec.hair[0] !== "curly",
  };
};

const figures = new Map<string, IFigure>();
const FIGURE_LIMIT = 40;

/** 같은 차림은 다시 읽지 않는다. 돌보기마다 얼굴과 손이 바뀌어서 최근 것만 남긴다. wobble은 선을 흔드는 폭이고 비우면 손그림처럼 흔든다 */
export const figureOf = (spec: ICharacterSpec, wobble?: number): IFigure => {
  const key = `${wobble}${JSON.stringify(spec)}`;
  const cached = figures.get(key);
  if (cached) {
    figures.delete(key);
    figures.set(key, cached);
    return cached;
  }
  const figure = buildFigure(spec, wobble);
  figures.set(key, figure);
  if (figures.size > FIGURE_LIMIT) figures.delete(figures.keys().next().value!);
  return figure;
};

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const ramp = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

const SHOULDER: IPoint = { x: 78, y: 135 };
// 소매가 몸통에 붙는 위쪽 끝. 여기서 겨드랑이까지 이은 선에 가까운 점은 팔을 들어도 거의 움직이지 않아서 어깨가 끊기지 않는다.
const SLEEVE_TOP: IPoint = { x: 82, y: 128 };
/** 팔을 이보다 높이 들면 손이 볼에 가려서 얼굴 앞에 그린다 */
const ARM_FRONT = 1.15;
/** 팔을 이보다 들면 휘지 않고 통째로 돌린다. 어깨를 붙들어 둔 채 휘면 소매가 접혀서 찢어진 것처럼 보인다 */
const ARM_LIFT = 0.8;
/** 팔꿈치를 이보다 굽혀도 통째로 그리는 팔로 바꾼다. 굽힌 팔은 손이 머리 옆으로 나와서 얼굴 뒤에 그린다 */
const ARM_FOLD = 0.25;
/** 팔꿈치가 놓이는 자리와 둥글게 굽는 폭의 반. 자리는 어깨에서 손까지의 길이에 곱한다 */
const ELBOW = 0.44;
const ELBOW_ROUND = 9;
/** 팔을 늘여도 그대로인 손과 소매 윗부분의 길이 */
const PALM = 8;
const CUFF = 4;
/** 팔을 이보다 들면 얼굴을 가로지르고 소매가 뒤집힌다 */
const ARM_LIMIT = 2;
/** 팔을 들 때 손에 든 물건이 따라 기우는 비율. 팔과 똑같이 돌리면 물건이 누워서 얼굴을 덮는다 */
const ITEM_FOLLOW = 0.15;
/** 눈을 이보다 감으면 눈동자를 지우고 감은 선을 긋는다 */
export const LID_AT = 0.35;
const HANDS: Record<TArm, IPoint> = {
  down: { x: 57.5, y: 163.5 },
  hold: { x: HOLD_HAND[0], y: HOLD_HAND[1] },
  front: { x: FRONT_HAND[0], y: FRONT_HAND[1] },
};
/** 두 손으로 든 것을 키우고 줄일 때의 가운데와 범위 */
const FRONT_CENTER: IPoint = { x: 100, y: 154 };
const FRONT_SCALE = [0.6, 1.25] as const;
const NIBBLE_SHIFT: IPoint = { x: NIBBLE_HAND[0] - FRONT_HAND[0], y: NIBBLE_HAND[1] - FRONT_HAND[1] };

const distanceToSleeve = (x: number, y: number, pit: IPoint) => {
  const vx = pit.x - SLEEVE_TOP.x;
  const vy = pit.y - SLEEVE_TOP.y;
  const t = clamp(((x - SLEEVE_TOP.x) * vx + (y - SLEEVE_TOP.y) * vy) / (vx * vx + vy * vy), 0, 1);
  return Math.hypot(x - SLEEVE_TOP.x - vx * t, y - SLEEVE_TOP.y - vy * t);
};

/** 팔의 한 점이 손을 얼마나 따라가는지. 어깨는 0, 손과 손끝 너머는 1이다 */
const armWeight = (x: number, y: number, hand: IPoint, pit: IPoint) => {
  const near = distanceToSleeve(x, y, pit);
  const long = Math.hypot(hand.x - SHOULDER.x, hand.y - SHOULDER.y);
  const [ax, ay] = [(hand.x - SHOULDER.x) / long, (hand.y - SHOULDER.y) / long];
  const along = (x - hand.x) * ax + (y - hand.y) * ay;
  const across = (y - hand.y) * ax - (x - hand.x) * ay;
  const far = Math.max(0, Math.hypot(Math.min(0, along), across) - 7);
  return near + far === 0 ? 0 : near / (near + far * 0.55);
};

// 머리는 공처럼 보고 옆을 보면 앞쪽 가운데일수록 많이 밀린다. 가장자리는 밀리지 않아서 머리 모양은 그대로다.
const TURN = 17;
const NOD = 11;
/** 눌린 뒷머리는 머리 가운데에서 이만큼 안쪽으로 모인다. 머리 너비의 반(67)보다 작아야 머리 뒤에 숨는다 */
const TUCK_WITHIN = 46;
/** 머리끈은 머리 앞에 그려서 안으로 다 들이면 얼굴 위에 뜬다. 머리 둘레까지만 들인다 */
const TUCK_TIE_WITHIN = 61;
/** 이 높이부터 아래의 뒷머리를 들인다 */
const TUCK_FROM = 38;
const bulge = (x: number, y: number) => {
  const nx = (x - HEAD_CENTER.x) / 67;
  const ny = (y - HEAD_CENTER.y) / 66;
  return Math.sqrt(Math.max(0, 1 - nx * nx)) * Math.sqrt(Math.max(0, 1 - ny * ny * 0.9));
};
/** 부위가 얼굴에서 앞으로 나온 정도. 음수는 머리 뒤에 있어서 반대로 밀린다 */
const DEPTH: Record<string, number> = {
  head: 0.12,
  cheek: 0.9,
  eye: 1,
  "eye-line": 1,
  mouth: 1.06,
  glasses: 1.1,
  "hair-front": 0.62,
  "hair-line": 0.62,
  "hood-front": 0.5,
  hat: 0.42,
  "hair-back": -0.35,
  "hair-tie": -0.35,
  // 모자 앞면과 바깥 선이 같은 그림이라 같이 밀려야 선이 두 겹으로 갈라지지 않는다.
  "hood-back": 0.5,
  effect: 0,
  food: 0.7,
};
const HEAD_PARTS = new Set(["hair-back", "hood-back", "ear", ...Object.keys(DEPTH).filter(part => part !== "food")]);

/**
 * 높이 든 팔의 한 점. 굵기와 손의 크기는 그대로 두고 소매만 늘인 뒤, 팔꿈치에서 fold만큼 위로 꺾는다.
 * fold가 0이면 손은 어깨에서 angle만큼 돌려 reach배 늘인 자리(armTo)에 놓인다
 */
const liftedAt = (x: number, y: number, hand: IPoint, angle: number, reach: number, fold: number): IPoint => {
  const long = Math.hypot(hand.x - SHOULDER.x, hand.y - SHOULDER.y);
  const [ax, ay] = [(hand.x - SHOULDER.x) / long, (hand.y - SHOULDER.y) / long];
  const [dx, dy] = [x - SHOULDER.x, y - SHOULDER.y];
  const along = dx * ax + dy * ay;
  const across = dy * ax - dx * ay;
  const full = long * reach;
  const wrist = long - PALM;
  const at = along <= CUFF ? along : along < wrist ? CUFF + ((along - CUFF) * (full - PALM - CUFF)) / (wrist - CUFF) : along + full - long;
  const from = full * ELBOW - ELBOW_ROUND;
  const turned = clamp((at - from) / (ELBOW_ROUND * 2), 0, 1) * fold;
  let [cx, cy] = [at, 0];
  if (fold > 0.001 && at > from) {
    const round = (ELBOW_ROUND * 2) / fold;
    const rest = Math.max(0, at - from - ELBOW_ROUND * 2);
    cx = from + round * Math.sin(turned) + rest * Math.cos(fold);
    cy = round * (1 - Math.cos(turned)) + rest * Math.sin(fold);
  }
  cx -= across * Math.sin(turned);
  cy += across * Math.cos(turned);
  const turn = Math.atan2(ay, ax) + angle;
  return { x: SHOULDER.x + cx * Math.cos(turn) - cy * Math.sin(turn), y: SHOULDER.y + cx * Math.sin(turn) + cy * Math.cos(turn) };
};

/** 두 손으로 든 물건에는 주먹이 붙어 있어서, 팔을 돌리지 않고 팔과 주먹과 물건을 같이 옮긴다 */
const liftOfBoth = (pose: IPose): IPoint => ({
  x: clamp((pose.armR - pose.armL) * 6, -7, 7),
  y: clamp((pose.armL + pose.armR) * -5, -13, 3),
});

const ARM_REST: IPoint = { x: HANDS.down.x - SHOULDER.x, y: HANDS.down.y - SHOULDER.y };

/** 팔을 늘이는 기본 한도. 이보다 길면 팔이 막대처럼 보여서, 닿지 않는 거리는 다가서거나 몸을 기울여 줄인다 */
export const ARM_REACH = 1.12;

/** 팔꿈치를 fold만큼 굽힌 팔의 손이 어깨에서 놓이는 자리. 굽히지 않은 팔의 방향을 x축으로 잰다. full은 늘인 팔의 길이다 */
const foldedHand = (full: number, fold: number): IPoint => {
  if (fold < 0.001) return { x: full, y: 0 };
  const from = full * ELBOW - ELBOW_ROUND;
  const round = (ELBOW_ROUND * 2) / fold;
  const rest = Math.max(0, full - from - ELBOW_ROUND * 2);
  return { x: from + round * Math.sin(fold) + rest * Math.cos(fold), y: round * (1 - Math.cos(fold)) + rest * Math.sin(fold) };
};

/**
 * 내린 팔의 손이 그림판의 (x, y)에 닿는 팔 각도와 길이. bend는 그때 허리를 민 폭이다.
 * 팔이 못 가는 쪽이면 가장 가까운 각도로 자르고, 길이는 max배까지만 늘인다.
 * fold를 주면 팔꿈치를 그만큼 굽힌 팔(liftedAt)로 닿는 값을 준다
 */
export const armTo = (isRight: boolean, x: number, y: number, bend = 0, max = ARM_REACH, fold = 0): { angle: number; reach: number } => {
  const straight = x - bend * ramp(186, 122, y);
  const dx = (isRight ? 200 - straight : straight) - SHOULDER.x;
  const dy = y - SHOULDER.y;
  const turn = Math.atan2(dy, dx) - Math.atan2(ARM_REST.y, ARM_REST.x);
  const angle = Math.atan2(Math.sin(turn), Math.cos(turn));
  const long = Math.hypot(ARM_REST.x, ARM_REST.y);
  const far = Math.hypot(dx, dy);
  // 굽힌 팔은 같은 길이로도 손이 덜 멀리 가서, 손이 그 거리에 놓이는 길이를 찾는다.
  let full = far;
  for (let n = 0; fold > 0 && n < 3; n += 1) {
    const hand = foldedHand(full, fold);
    full *= far / Math.hypot(hand.x, hand.y);
  }
  const reach = clamp(full / long, 0.8, max);
  const hand = foldedHand(long * reach, fold);
  // 몸 안쪽 위는 팔이 돌아가지 않는 쪽이라 가장 높이 든 것으로 본다.
  const raised = angle < -1.2 ? ARM_LIMIT : angle;
  return { angle: clamp(raised - Math.atan2(hand.y, hand.x), -0.5, ARM_LIMIT), reach };
};

/** 높이 들어서 lifted로 바꿔 그릴 팔. 이름은 원래 팔의 부위다 */
export const liftsOf = (figure: IFigure, pose: IPose) => {
  const lifts = new Map<string, { arm: IFigure["lifted"][number]; isInFront: boolean }>();
  for (const arm of figure.lifted) {
    const [angle, fold] = arm.part === "lift-r" ? [pose.armR, pose.foldR] : [pose.armL, pose.foldL];
    if (angle > ARM_LIFT || fold > ARM_FOLD) lifts.set(arm.part === "lift-r" ? "arm-r" : "arm-l", { arm, isInFront: angle > ARM_FRONT && fold <= ARM_FOLD });
  }
  return lifts;
};

/** 부위의 제어점을 자세에 맞춰 옮긴 뒤 화면에 놓는다 */
export const warpOf = (part: string, figure: IFigure, pose: IPose, place: IPlace): TWarp => {
  const isHead = HEAD_PARTS.has(part) && !figure.isCollapsed;
  const depth = DEPTH[part] ?? 0;
  const tiltCos = Math.cos(pose.tilt);
  const tiltSin = Math.sin(pose.tilt);
  const cos = Math.cos(place.angle) * place.scale;
  const sin = Math.sin(place.angle) * place.scale;
  const isBackHair = part === "hair-back" || part === "hair-tie";
  const isLeg = part === "leg-l" || part === "leg-r";
  const isLifted = part === "lift-l" || part === "lift-r";
  const isArm = part === "arm-l" || part === "arm-r" || isLifted;
  const isHeld = part === "held-l" || part === "held-r";
  const isRight = part === "arm-r" || part === "held-r" || part === "lift-r";
  const armPose = figure.arms[isRight ? 1 : 0];
  const hand = HANDS[armPose];
  const both = figure.arms[0] === "front" ? liftOfBoth(pose) : undefined;
  const armAngle = both ? 0 : Math.min(ARM_LIMIT, isRight ? pose.armR : pose.armL);
  const reach = both ? 1 : isRight ? pose.reachR : pose.reachL;
  const fold = both ? 0 : isRight ? pose.foldR : pose.foldL;
  const pit = figure.pits[isRight ? 1 : 0];
  const itemAngle = (isRight ? pose.itemR : pose.itemL) + armAngle * ITEM_FOLLOW;
  const itemCos = Math.cos(itemAngle);
  const itemSin = Math.sin(itemAngle);
  const boilAt = Math.floor(pose.time * 7) * 2.4;

  return (restX, restY, out) => {
    let x = restX;
    let y = restY;
    if (!figure.isCollapsed) {
      if (isArm || isHeld) {
        if (isRight) x = 200 - x;
        // 물건은 손을 따라 옮겨 가기만 하고 거의 세워 둔다.
        const ix = isHeld ? (x - hand.x) * pose.itemScale : 0;
        const iy = isHeld ? (y - hand.y) * pose.itemScale : 0;
        if (isHeld) ({ x, y } = hand);
        const w = isHeld ? 1 : armWeight(x, y, hand, pit);
        if (isLifted || isHeld) ({ x, y } = liftedAt(x, y, hand, armAngle, reach, fold));
        else {
          const angle = armAngle * w;
          // 어깨에서 통째로 키우면 팔이 굵어지고 손도 커진다. 든 팔(liftedAt)처럼 소매만 팔 방향으로 늘인다.
          const long = Math.hypot(hand.x - SHOULDER.x, hand.y - SHOULDER.y);
          const [ax, ay] = [(hand.x - SHOULDER.x) / long, (hand.y - SHOULDER.y) / long];
          const along = (x - SHOULDER.x) * ax + (y - SHOULDER.y) * ay;
          const across = (y - SHOULDER.y) * ax - (x - SHOULDER.x) * ay;
          const wrist = long - PALM;
          const full = long * reach;
          const stretched = along <= CUFF ? along : along < wrist ? CUFF + ((along - CUFF) * (full - PALM - CUFF)) / (wrist - CUFF) : along + full - long;
          // 소매가 몸통에 붙은 선은 늘이지 않아야 겨드랑이가 벌어지지 않는다.
          const at = along + (stretched - along) * w;
          const dx = ax * at - ay * across;
          const dy = ay * at + ax * across;
          x = SHOULDER.x + dx * Math.cos(angle) - dy * Math.sin(angle);
          y = SHOULDER.y + dx * Math.sin(angle) + dy * Math.cos(angle);
        }
        x += ix * itemCos - iy * itemSin;
        y += ix * itemSin + iy * itemCos;
        if (figure.isNibbling) {
          x += NIBBLE_SHIFT.x * w;
          y += NIBBLE_SHIFT.y * w;
        }
        if (both) {
          x += (isRight ? -both.x : both.x) * w;
          y += both.y * w;
        }
        if (isRight) x = 200 - x;
      } else if (isLeg || (part === "bottom" && !figure.isSkirt)) {
        // 바지는 한 장이라 가운데 솔기에서 두 다리의 움직임을 섞는다.
        const side = isLeg ? (part === "leg-l" ? 0 : 1) : ramp(95, 105, x);
        const w = ramp(164, 203, y);
        if (pose.sit > 0) {
          // 앉으면 정강이가 앞으로 접혀 짧아지고, 신발은 이쪽으로 나와서 조금 크고 벌어져 보인다.
          const out = side * 2 - 1;
          const middle = 100 + out * 14;
          const seatedX = isLeg ? middle + out * 9 + (x - middle) * 1.18 : x + out * 9 * w;
          const seatedY = isLeg ? (y < 195 ? 176 + (y - 172) * 0.22 : 181 + (y - 195) * 1.18) : 164 + (y - 164) * 0.6;
          x += (seatedX - x) * pose.sit;
          y += (seatedY - y) * pose.sit;
        }
        x += (pose.legL.x * (1 - side) + pose.legR.x * side) * w;
        y += (pose.legL.y * (1 - side) + pose.legR.y * side) * w;
      } else if (part === "food") {
        x = 100 + (x - 100) * pose.itemScale + pose.yaw * TURN * depth;
        y = 130 + (y - 130) * pose.itemScale;
      } else if (part === "effect") {
        const side = x < 100 ? -1 : 1;
        y += Math.sin(pose.time * 3.2 + side) * 2.2;
        x += Math.sin(pose.time * 2.3 + side) * 1.2;
      } else if (part === "back-effect") {
        const up = ramp(150, 0, y);
        x += Math.sin(pose.time * 9 + y * 0.07) * 7 * up;
        y -= (Math.sin(pose.time * 13 + x * 0.09) + 1) * 6 * up;
      }
      if (both && (part === "front" || part === "food")) {
        if (part === "front") {
          // 든 것에 주먹이 붙어 있어서 팔 끝과 어긋나지 않을 만큼만 키우고 줄인다.
          const scale = clamp(pose.itemScale, FRONT_SCALE[0], FRONT_SCALE[1]);
          x = FRONT_CENTER.x + (x - FRONT_CENTER.x) * scale;
          y = FRONT_CENTER.y + (y - FRONT_CENTER.y) * scale;
        }
        x += both.x;
        y += both.y;
      }
      if (part === "bottom" && figure.isSkirt) y -= Math.max(0, y - 164) * 0.32 * pose.sit;
      if (part === "torso" || part === "bottom") {
        x += pose.skirt * ramp(162, 190, y) * (figure.isSkirt || part === "torso" ? 1 : 0);
        x += pose.yaw * 4.5 * Math.sqrt(Math.max(0, 1 - ((x - 100) / 40) ** 2)) * ramp(190, 130, y);
      }
      if (isHead) {
        if (part === "ear") x += (x < 100 ? Math.min(0, pose.yaw) * -9 : -Math.max(0, pose.yaw) * 9) + pose.yaw * 1.5;
        else {
          // 모자에 눌린 정수리 머리는 모자와 같이 밀려야 모자 밖으로 삐져나오지 않는다.
          const under = isBackHair && figure.isCovered ? ramp(92, 56, y) : 0;
          const front = bulge(x, y) * (depth + (DEPTH.hat! - depth) * under);
          if (part === "eye") y = 94.5 + (y - 94.5) * pose.blink;
          else if (part === "mouth") {
            y = 108 + (y - 108) * pose.mouthOpen;
            x = 100 + (x - 100) * (1 + Math.max(0, pose.mouthOpen - 1) * 0.9);
          }
          // 옆을 볼수록 얼굴이 조금 좁아 보인다.
          if (part === "eye" || part === "eye-line" || part === "mouth") x = 100 + (x - 100) * (1 - 0.07 * pose.yaw * pose.yaw);
          if (under > 0) {
            x = 100 + (x - 100) * (1 - 0.13 * under);
            y += Math.max(0, 62 - y) * 0.5 * under;
          }
          x += pose.yaw * TURN * front;
          y += pose.pitch * NOD * front;
          if (part === "head") x += pose.yaw * 3 * ramp(96, 138, y);
        }
        if (isBackHair && pose.tuck !== 0) {
          const side = Math.sign(pose.tuck);
          const out = (x - HEAD_CENTER.x) * side - (part === "hair-tie" ? TUCK_TIE_WITHIN : TUCK_WITHIN);
          // 정수리 위로 묶은 머리는 상대 얼굴보다 높아서 그대로 둔다. 들이면 뿔처럼 찌그러진다.
          if (out > 0) x -= side * out * Math.min(1, Math.abs(pose.tuck)) * 0.9 * ramp(TUCK_FROM, TUCK_FROM + 28, y);
        }
        if (isBackHair) {
          const free = ramp(74, 176, y) + ramp(20, -10, y) * 0.6;
          x += pose.hairX * free;
          y += pose.hairY * free;
        } else if (part === "hair-front" || part === "hair-line") {
          const free = ramp(84, 150, y) * 0.8 + ramp(26, 0, y) * 0.5;
          x += pose.hairX * free;
          y += pose.hairY * free;
        } else if (part === "hat") {
          const free = ramp(14, -30, y) * 0.8;
          x += pose.hairX * free;
          y += pose.hairY * free;
        }
        const hx = x - NECK.x;
        const hy = y - NECK.y;
        x = NECK.x + hx * tiltCos - hy * tiltSin + pose.headX;
        y = NECK.y + hx * tiltSin + hy * tiltCos + pose.headY;
      }
      const above = ramp(186, 122, y);
      x += pose.bend * above;
      y -= pose.breath * 1.5 * above;
    }
    for (const pull of pose.pulls) {
      const d = ((x - pull.x) ** 2 + (y - pull.y) ** 2) / (pull.reach * pull.reach);
      const g = Math.exp(-d);
      x += pull.dx * g;
      y += pull.dy * g;
    }
    if (pose.boil > 0) {
      x += Math.sin(restX * 0.23 + restY * 0.31 + boilAt) * pose.boil;
      y += Math.sin(restY * 0.27 - restX * 0.19 + boilAt * 1.7) * pose.boil;
    }
    const lx = (x - place.anchorX) * place.stretchX;
    const ly = (y - place.anchorY) * place.stretchY;
    out.x = place.x + lx * cos - ly * sin;
    out.y = place.y + lx * sin + ly * cos;
  };
};

/** 이보다 작은 조각은 그늘을 넣어도 보이지 않아서 넘긴다 */
const SHADE_AREA = 420;
const SHADED = new Set(["torso", "arm-l", "arm-r", "bottom", "leg-l", "leg-r", "head", "ear", "hair-front", "hair-back", "hood-back", "hood-front", "hat", "held-l", "held-r", "front", "food"]);
const CLOTH_SHADE = "rgba(48, 38, 82, 0.13)";
const SKIN_SHADE = "rgba(226, 120, 92, 0.2)";
const LIGHT = "rgba(255, 255, 255, 0.24)";

const isLightColor = (hex: string | undefined) => !!hex && /^#[0-9a-f]{6}$/i.test(hex) && parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16) + parseInt(hex.slice(5, 7), 16) > 690;

const SHINE = inkOfSvg('<path d="M50 60 C56 43 73 31.5 94 29" stroke-width="5"/><path d="M103 28.8 C106.5 29 109 29.3 112 29.9" stroke-width="4.6"/>', { stroke: "#ffffff" });

/** 앞머리를 그리되, 뒷머리와 겹쳐 정수리에 남는 선은 얼굴 위와 뒷머리 바깥에서만 긋는다. 한 덩어리 머리로 보인다 */
const strokeHairWithoutSeam = (ctx: CanvasRenderingContext2D, figure: IFigure, inks: { ink: IInk; path: Path2D }[], pose: IPose, place: IPlace) => {
  const headWarp = warpOf("head", figure, pose, place);
  const corner = (x: number, y: number): IPoint => {
    const out = { x: 0, y: 0 };
    headWarp(x, y, out);
    return out;
  };
  const onFace = pathOf(figure.head!, headWarp);
  const below = [corner(-60, 96), corner(260, 96), corner(260, 320), corner(-60, 320)];
  onFace.moveTo(below[0]!.x, below[0]!.y);
  for (const { x, y } of below.slice(1)) onFace.lineTo(x, y);
  onFace.closePath();
  const outside = new Path2D();
  outside.rect(-FAR, -FAR, FAR * 2, FAR * 2);
  const backWarp = warpOf("hair-back", figure, pose, place);
  for (const back of figure.hairBack) outside.addPath(pathOf(back, backWarp));
  for (const [clip, rule] of [
    [onFace, "nonzero"],
    [outside, "evenodd"],
  ] as const) {
    ctx.save();
    ctx.clip(clip, rule);
    for (const { ink, path } of inks) {
      ctx.save();
      for (const under of ink.clip ?? []) ctx.clip(pathOf(under, warpOf("hair-front", figure, pose, place)), under.rule);
      strokeInk(ctx, ink, path, place.scale);
      ctx.restore();
    }
    ctx.restore();
  }
};

/** 베어 문 자리. 한 입마다 음식 위쪽부터 동그랗게 비운다 */
export const BITES: readonly (readonly [number, number, number])[] = [
  [92, 122, 7],
  [105, 122, 7.5],
  [98, 130, 7.5],
  [111, 131, 7.5],
  [87, 132, 7.5],
  [104, 138, 8],
];

const clipBites = (ctx: CanvasRenderingContext2D, bites: number, warp: TWarp, scale: number) => {
  const out = { x: 0, y: 0 };
  for (const [x, y, r] of BITES.slice(0, bites)) {
    warp(x, y, out);
    const rest = new Path2D();
    rest.rect(-FAR, -FAR, FAR * 2, FAR * 2);
    rest.arc(out.x, out.y, r * scale, 0, Math.PI * 2);
    ctx.clip(rest, "evenodd");
  }
};

export const drawFigure = (ctx: CanvasRenderingContext2D, figure: IFigure, pose: IPose, place: IPlace) => {
  const { scale } = place;
  const lifts = liftsOf(figure, pose);

  let headPath: Path2D | undefined;
  let bodyPaths: Path2D[] = [];

  const drawGroup = ({ part, inks }: IFigure["groups"][number]) => {
    const isShut = part === "eye" && pose.blink < LID_AT;
    const warp = warpOf(isShut ? "eye-line" : part, figure, pose, place);
    const drawn = (isShut ? figure.lids : inks).map(ink => ({ ink, path: pathOf(ink, warp) }));
    const isSkin = part === "head" || part === "ear" || part.startsWith("leg");

    if (part === "head" && figure.head) {
      // 머리가 몸통 위에 드리우는 그늘. 몸통을 다 그린 뒤, 머리를 그리기 전에 얹는다.
      const shadow = new Path2D();
      shadow.addPath(pathOf(figure.head, warpOf("head", figure, pose, place)), new DOMMatrix([1, 0, 0, 1, 0, 7 * scale]));
      ctx.save();
      const body = new Path2D();
      for (const path of bodyPaths) body.addPath(path);
      ctx.clip(body);
      ctx.fillStyle = "rgba(48, 38, 82, 0.16)";
      ctx.fill(shadow);
      ctx.restore();
    }

    ctx.save();
    if (part === "cheek" && headPath) ctx.clip(headPath);
    if (part === "food") clipBites(ctx, pose.bites, warp, scale);

    if (part === "hair-front" && headPath) {
      // 앞머리가 이마에 드리우는 그늘
      const shadow = new Path2D();
      for (const { ink, path } of drawn) if (ink.fill) shadow.addPath(path, new DOMMatrix([1, 0, 0, 1, 1.5 * scale, 5.5 * scale]));
      ctx.save();
      ctx.clip(headPath);
      ctx.fillStyle = "rgba(196, 98, 74, 0.24)";
      ctx.fill(shadow);
      ctx.restore();
    }

    const isSeamless = part === "hair-front" && figure.hidesSeam && !!figure.head;
    for (const { ink, path } of drawn) {
      if (ink.clip) {
        ctx.save();
        for (const clip of ink.clip) ctx.clip(pathOf(clip, warp), clip.rule);
      }
      fillInk(ctx, ink, path);
      if (ink.fill && ink.area > SHADE_AREA && SHADED.has(part) && ink.fillOpacity > 0.9) {
        shadePath(ctx, path, ink.rule, (part === "head" ? 7 : 4.2) * scale, isSkin && ink.fill !== "#ffffff" ? SKIN_SHADE : CLOTH_SHADE);
        // 오른팔은 왼쪽 가장자리가 어깨 솔기라서 빛을 넣으면 옷 한가운데에 밝은 금이 생긴다.
        if (part !== "head" && part !== "arm-r" && part !== "lift-r" && !isLightColor(ink.fill)) shadePath(ctx, path, ink.rule, -2.4 * scale, LIGHT);
      }
      if (!isSeamless) strokeInk(ctx, ink, path, scale);
      if (ink.clip) ctx.restore();
    }
    if (part === "hair-front" && figure.hasShine) {
      ctx.save();
      const hair = new Path2D();
      for (const { ink, path } of drawn) if (ink.fill) hair.addPath(path);
      ctx.clip(hair);
      for (const shine of SHINE) strokeInk(ctx, shine, pathOf(shine, warp), scale, 0.32);
      ctx.restore();
    }
    if (isSeamless) strokeHairWithoutSeam(ctx, figure, drawn, pose, place);
    ctx.restore();

    if (part === "head") headPath = drawn[0]?.path;
    if (part === "torso" || part.startsWith("arm") || part.startsWith("lift")) for (const { ink, path } of drawn) if (ink.fill && ink.area > SHADE_AREA) bodyPaths.push(path);
  };

  // 앉으면 앞으로 뻗은 신발이 옷자락 위로 올라온다.
  const isSeated = pose.sit > 0.5 && !figure.isCollapsed;
  const isLeg = (group: IFigure["groups"][number]) => group.part.startsWith("leg");
  for (const group of figure.groups) {
    if (isSeated && isLeg(group)) continue;
    const lift = lifts.get(group.part);
    if (lift?.isInFront) continue;
    drawGroup(lift?.arm ?? group);
    if (isSeated && group.part === "torso") for (const { part, inks } of figure.groups.filter(isLeg)) drawGroup({ part, inks: figure.coversShins ? inks.slice(1) : inks });
  }
  for (const { arm, isInFront } of lifts.values()) if (isInFront) drawGroup(arm);
  ctx.globalAlpha = 1;
};

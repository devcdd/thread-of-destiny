import { alongOf, arcOf, ARM_LIMIT, ARM_REST, downBones, ELBOW, elbowFor, ELBOW_ROUND, FOLD_LIMIT, foldedHand, forearmOf, HANDS, heldBones, liftedAt, PALM, SHOULDER } from "./armPose";
import { armAt, foreShapeOf, isOverlapped, limbOf, pullOf, rootOf, strokesOf, withoutHole, type IArm, type ILimb, type IStroke } from "./armShape";
import { ARM_POSES, CX, EYE, FRONT_CENTER as FRONT_AT, GROUND, KNEEL_DROP, HANDS as HANDS_AT, HEAD_CENTER as HEAD_AT, hy, M, MOUTH_Y, NECK as NECK_AT, NIBBLE_AT, SEAT_DROP, SEAT_FROM, SHOULDER as SHOULDER_AT, type TArmPose } from "./body.js";
import { boxOf, createClipper, FAR, fillInk, inkOfSvg, pathOf, strokeInk, type IBox, type IInk, type IPoint, type TWarp } from "./ink";
import { curledInks, type IHeldArt, type TGrip } from "./heldProp";
import { character, COVERING_HATS, faces, FIRE_BASE, lids, type ICharacterSpec } from "./parts.js";
import { seatedOf, seatedY, type ISeated, type TSeatKind } from "./seated";
import { armHang, armTurnOf, aroundBody, aroundHead, behindHead, footShift, girthOf, halfAt, headAhead, legIn, shoeOf, shoulderIn, TURN_SWAP, turnedOf, type IGirth } from "./turn";

/**
 * parts.js가 정면으로 그린 캐릭터를 관절이 있는 인형처럼 움직인다. 부위마다 제어점을 옮기는 방법만 다르고 그림은 그대로 쓴다.
 * 좌표는 parts.js의 200 x 220 그림판 기준이고, 발바닥이 y = 211이다. 몸의 치수와 관절 자리는 body.js에서 읽는다.
 */

export const GROUND_Y = GROUND;
/** 몸을 던지거나 거꾸로 들 때 돌아가는 중심 */
export const CENTER: IPoint = { x: 100, y: 116 };
const NECK: IPoint = { x: NECK_AT[0], y: NECK_AT[1] };
const HEAD_CENTER: IPoint = { x: HEAD_AT[0], y: HEAD_AT[1] };
const EYE_Y = EYE[1];
/** 갤러리가 팔과 다리가 움직인 폭을 잴 때 기준으로 삼는 자리 */
export const MEASURE = {
  shoulder: SHOULDER_AT,
  hand: HANDS_AT.down,
  hipY: SEAT_FROM,
  foot: [100 - M.ax, GROUND - M.footH * 0.7],
  ground: GROUND,
  top: 11,
  chin: M.chin,
} as const;

/** 한 점을 잡아당긴 만큼 둘레가 부드럽게 따라 늘어난다 */
export interface IPull {
  x: number;
  y: number;
  dx: number;
  dy: number;
  /** 따라 늘어나는 둘레의 크기 */
  reach: number;
}

/** 안무(routine.ts)가 손에 쥐여 준 물건. 차림으로 드는 물건(spec.left, spec.right)과 다르게 손을 따라 돌고, 손가락이 그 위를 덮는다 */
export interface IHeldProp {
  art: IHeldArt;
  isRight: boolean;
  /** 손이 내려져 있을 때를 0으로 본 각(rad). follow가 1이면 손과 같이 돌고 0이면 손이 돌아도 이 각을 지킨다 */
  angle: number;
  follow: number;
  scale: number;
  /** 손바닥 가운데에서 손끝 쪽(y)과 몸 쪽(x)으로 옮겨 쥐는 거리 */
  x: number;
  y: number;
  grip: TGrip;
}

/** 팔을 그리는 차례. 0이면 든 각도가 정하고, -1은 언제나 머리 뒤, 1은 얼굴 앞, 2는 1로 그린 다른 팔과 그 물건보다도 앞이다 */
export type TArmLayer = -1 | 0 | 1 | 2;

export interface IPose {
  /** 얼굴 방향. -1은 왼쪽, 1은 오른쪽이고 세로는 1이 아래다 */
  yaw: number;
  pitch: number;
  /**
   * 몸 전체가 돌아간 방향. -1은 왼쪽, 1은 오른쪽으로 돌아선 3/4 옆모습이고 0이면 정면이다. 머리도 같이 돌아서, yaw는 그 몸에서 고개만 더 돌린 것이다.
   * 가까운 팔다리는 몸 앞에, 먼 팔다리는 몸 뒤에 그린다
   */
  turn: number;
  /** 걸을 때 어깨와 골반이 서로 반대로 도는 정도. 어깨는 turn에 더하고 골반은 뺀다 */
  twist: number;
  /** 몸은 두고 머리만 더 돌리는 정도. turn에 더한다. 상대에게 기대면서 얼굴은 이쪽에 보이게 둘 때 쓴다 */
  headTurn: number;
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
  /** 팔꿈치를 굽히는 각(rad). 양수면 아래팔을 바깥으로 꺾어 올리고, 음수면 팔꿈치를 밖으로 뺀 채 아래팔을 몸 쪽으로 접는다 */
  foldL: number;
  foldR: number;
  /** 아래팔이 보이는 길이를 늘이고 줄이는 비율. 0이면 팔꿈치를 굽힌 각이 정하는 길이 그대로다 */
  foreL: number;
  foreR: number;
  /** 손가락을 오므린 정도. 1이면 물건을 쥔 손이다 */
  gripL: number;
  gripR: number;
  overL: TArmLayer;
  overR: TArmLayer;
  held: readonly IHeldProp[];
  /** 앞으로 숙여서 어깨와 머리가 내려온 높이. 허리 아래는 그대로고 팔은 길이를 지킨 채 어깨를 따라 내려온다 */
  bow: number;
  /** 발을 옮기는 거리 */
  legL: IPoint;
  legR: IPoint;
  /** 굽힌 무릎이 나가는 쪽. -1은 왼쪽, 1은 오른쪽이고 0이면 이쪽을 향해 들린다 */
  kneeL: number;
  kneeR: number;
  /** 돌아선 몸의 발을 굴리는 각(rad). 양수면 앞꿈치를 딛고 뒤꿈치를 들고, 음수면 뒤꿈치를 딛고 발끝을 든다 */
  rollL: number;
  rollR: number;
  /** 1이면 앉은 다리다 */
  sit: number;
  /** 1이면 바닥에 무릎을 꿇은 다리다. 의자에 앉을 때는 0이고, 1이면 sit보다 앞선다 */
  kneel: number;
  /** 머리카락과 치맛자락, 손에 든 물건이 늦게 따라오는 정도 */
  hairX: number;
  hairY: number;
  skirt: number;
  itemL: number;
  itemR: number;
  itemScale: number;
  /** 1이면 눈을 뜬 것, 0이면 감은 것 */
  blink: number;
  /** 웃거나 질끈 감은 눈의 선을 위아래로 편 정도. 0에 가까우면 납작해져서 뜬 눈과 이어진다 */
  lidLine: number;
  /** 눈동자가 쏠린 쪽. -1은 왼쪽과 위, 1은 오른쪽과 아래다 */
  gazeX: number;
  gazeY: number;
  /** 웃어서 아래 눈꺼풀과 볼이 올라온 정도 */
  squint: number;
  /** 눈썹을 올린 정도와, 안쪽 끝만 더 올린 정도. 음수면 내린다 */
  browUp: number;
  browIn: number;
  /** 입을 위아래로 벌린 정도. 1이 그려 둔 그대로다 */
  mouthOpen: number;
  /** 입의 너비. 1이 그려 둔 그대로다 */
  mouthWide: number;
  /** 입꼬리를 올린 정도 */
  grin: number;
  /** 음식을 베어 문 횟수 */
  bites: number;
  pulls: IPull[];
  /** 효과와 선 떨림에 쓰는 시각(초) */
  time: number;
  /** 선이 제자리에서 살아 움직이는 폭 */
  boil: number;
  /** 상대에게 머리를 기대서 그쪽 뒷머리가 눌린 정도. 양수면 오른쪽이 눌린다. 눌린 뒷머리는 머리 뒤로 숨어서 상대 얼굴을 가리지 않는다 */
  tuck: number;
  /** 두 팔로 상대의 몸을 감싸는 중인지. 켜면 먼 팔은 상대의 몸 뒤로, 가까운 팔은 상대의 몸 앞으로 지나간다(claspedArmOf) */
  isClasping: boolean;
}

export const restPose = (): IPose => ({
  yaw: 0,
  pitch: 0,
  turn: 0,
  twist: 0,
  headTurn: 0,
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
  foreL: 0,
  foreR: 0,
  gripL: 0,
  gripR: 0,
  overL: 0,
  overR: 0,
  held: [],
  bow: 0,
  legL: { x: 0, y: 0 },
  legR: { x: 0, y: 0 },
  kneeL: 0,
  kneeR: 0,
  rollL: 0,
  rollR: 0,
  sit: 0,
  kneel: 0,
  hairX: 0,
  hairY: 0,
  skirt: 0,
  itemL: 0,
  itemR: 0,
  itemScale: 1,
  blink: 1,
  lidLine: 1,
  gazeX: 0,
  gazeY: 0,
  squint: 0,
  browUp: 0,
  browIn: 0,
  mouthOpen: 1,
  mouthWide: 1,
  grin: 0,
  bites: 0,
  pulls: [],
  time: 0,
  boil: 0,
  tuck: 0,
  isClasping: false,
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

type TArm = TArmPose;

export interface IFigure {
  /** 그리는 순서대로 모은 부위 */
  groups: { part: string; inks: IInk[] }[];
  /** groups에서 움직일 때 쓰는 묶음. 팔(arm-l, arm-r)은 바깥선을 뺀 온전한 왼팔이고, 몸판에서는 팔이 붙은 선을 뺐다. 뺀 선은 자세마다 limb에서 새로 긋는다 */
  live: IFigure["groups"];
  /** 어깨에서 손까지 이어진 팔. 엎어진 그림에는 없다 */
  limb?: ILimb;
  head?: IInk;
  /** 뜬 눈이 감겼을 때 눈알 대신 긋는 선 */
  lids: IInk[];
  arms: readonly [TArm, TArm];
  skin: string;
  /** 몸을 돌리면 가까운 가랑이가 먼 가랑이를 가려야 해서 둘로 나눈 바지. 치마는 나누지 않아서 없다 */
  halves: () => { part: "bottom-l" | "bottom-r"; inks: IInk[] }[];
  /** 몸판과 하의의 높이마다 잰 너비 */
  girths: () => { torso: IGirth; bottom: IGirth };
  /** 앉거나 꿇으면 바꿔 그리는 하체. 구운 그림을 격자로 접으면 눌린 선이 끊기고 무릎이 납작해져서, 선을 접어 새로 긋는다 */
  seated: ISeated["seated"];
  /** 앉을 때 접히는 부위마다 접는 법 */
  folds: ISeated["folds"];
  /** 치마나 긴 옷이라 자락이 한 장으로 흔들린다. 긴 옷 밑에 바지를 입었으면 바지는 다리를 따라가야 해서 아니다 */
  isSkirt: boolean;
  isNibbling: boolean;
  isCollapsed: boolean;
  /** 뒤에서 본 모습. 이 그림의 왼쪽과 오른쪽도 화면에서 보이는 쪽이다 */
  isBack: boolean;
  /** 뒷모습에서 귀가 머리카락 밖으로 드러나는지 */
  showsEars: boolean;
  /** 정수리를 덮는 모자를 썼는지 */
  isCovered: boolean;
  /** 머리카락과 모자까지 더한 머리의 맨 위 */
  crown: number;
  /** 머리카락과 모자가 몸 가운데에서 옆으로 가장 멀리 나간 거리. 둘이 나란히 서면 덜 나온 쪽을 앞에 그려야 상대 얼굴을 덜 가린다 */
  headReach: number;
}

// towelwrap과 towel은 만나기에서 물에 들어갈 때만 입는 수건 차림이다.
const LONG_TOPS = new Set(["dress", "raincoat", "coat", "doublecoat", "trench", "duffle", "asym", "towelwrap"]);
const SKIRTS = new Set(["skirt", "checkskirt", "leatherskirt", "midiskirt", "denimskirt", "towel"]);

/** 선을 흔드는 폭의 기본값. 가는 선이라 이보다 흔들면 눈과 입이 뭉개진다 */
const WOBBLE = 0.2;

/** 바지를 가르는 금. 두 쪽이 가운데에서 조금 겹쳐야 사이가 비치지 않는다 */
const HALF_OVERLAP = 0.6;
/** 바지의 한쪽만 남기는 틀. 가운데 금이 가랑이를 따라 휘게 점을 촘촘히 찍는다 */
const halfClip = (isRight: boolean): IInk => {
  const inner = 100 + (isRight ? -HALF_OVERLAP : HALF_OVERLAP);
  const outer = isRight ? 170 : 30;
  const points = [outer, 80, ...Array.from({ length: 36 }, (_, i) => [inner, 80 + i * 4]).flat(), outer, 220];
  return { ...inkOfSvg('<path d="M0 0 L1 1 Z" fill="#000"/>')[0]!, points: Float32Array.from(cubicOf(points)), ops: [0, ...Array.from({ length: points.length / 2 - 1 }, () => 1), 2] };
};
/** 곧은 선을 IInk가 쓰는 3차 베지어로 적는다 */
const cubicOf = (line: number[]) => {
  const out = [line[0]!, line[1]!];
  for (let i = 2; i < line.length; i += 2) {
    const [x0, y0, x1, y1] = [line[i - 2]!, line[i - 1]!, line[i]!, line[i + 1]!];
    out.push(x0 + (x1 - x0) / 3, y0 + (y1 - y0) / 3, x0 + ((x1 - x0) * 2) / 3, y0 + ((y1 - y0) * 2) / 3, x1, y1);
  }
  return out;
};
/** 돌아선 몸에서만 쓰는 값은 처음 쓸 때 한 번만 셈한다 */
const once = <T>(make: () => T) => {
  let made: { value: T } | undefined;
  return () => (made ??= { value: make() }).value;
};
const halvesOf = (inks: IInk[]): ReturnType<IFigure["halves"]> =>
  (["bottom-l", "bottom-r"] as const).map(part => {
    const own = [halfClip(part === "bottom-r")];
    // 같은 틀로 잘린 선끼리는 clip을 나눠 써야 createClipper가 묶음으로 알아본다.
    const clips = new Map<IInk[] | undefined, IInk[]>([[undefined, own]]);
    return {
      part,
      inks: inks.map(ink => {
        const clip = clips.get(ink.clip) ?? [...ink.clip!, ...own];
        clips.set(ink.clip, clip);
        return { ...ink, clip };
      }),
    };
  });

/** 어깨를 덮은 깃과 이만큼 겹친 것은 깃과 함께 둔다 */
const COLLAR_SHARE = 0.25;
const overlapOf = (one: IBox, other: IBox) => {
  const [wide, high] = [Math.min(one.right, other.right) - Math.max(one.left, other.left), Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top)];
  return wide > 0 && high > 0 ? (wide * high) / Math.max(0.01, (one.right - one.left) * (one.bottom - one.top)) : 0;
};
/** 팔보다 나중에 그리는 앞섶과 단추는 가슴 앞으로 온 손을 덮어서 팔보다 먼저 그리게 옮긴다. 소매 위로 내려온 깃과 어깨끈은 남긴다 */
const underArms = (groups: IFigure["groups"], shoulder: number): IFigure["groups"] => {
  const chest = groups.findIndex(({ part }) => part === "torso");
  const arm = groups.findIndex(({ part }) => part === "arm-l" || part === "arm-r");
  if (chest < 0 || arm < chest) return groups;
  const [collars, early]: [IBox[], IInk[]] = [[], []];
  const placed = groups.map((group, n) => {
    if (n < arm || group.part !== "torso") return group;
    const late = group.inks.filter(ink => {
      const box = boxOf([ink]);
      const isCollar = box.left < shoulder || box.right > 200 - shoulder || collars.some(collar => overlapOf(box, collar) > COLLAR_SHARE);
      if (isCollar) collars.push(box);
      else early.push(ink);
      return isCollar;
    });
    return { ...group, inks: late };
  });
  // 팔 바로 앞의 몸판 묶음 끝에 붙여야 먼저 그린 몸판 위에 얹힌다.
  const last = placed.findLastIndex(({ part }, n) => n < arm && part === "torso");
  placed[last] = { ...placed[last]!, inks: [...placed[last]!.inks, ...early] };
  return placed.filter(({ inks }) => inks.length > 0);
};

const buildFigure = (spec: ICharacterSpec, wobble = WOBBLE): IFigure => {
  const inks = inkOfSvg(character(spec), { wobble });
  // 다른 면 안에 잘라 그린 무늬와 그늘은 보이는 자리보다 크게 그려 둔 것이고, 삐친 머리카락 한 올은 면이 없어서 머리 크기를 잴 때 뺀다.
  const head = boxOf(inks.filter(({ part, clip, fill }) => HEAD_PARTS.has(part) && part !== "effect" && !clip && fill));
  const eyes = inks.filter(ink => ink.part === "eye");
  const groups: IFigure["groups"] = [];
  for (const ink of inks) {
    const last = groups.at(-1);
    if (last?.part === ink.part) last.inks.push(ink);
    else groups.push({ part: ink.part, inks: [ink] });
  }
  const isSkirt = SKIRTS.has(spec.bottom[0]) || (LONG_TOPS.has(spec.top[0]) && (spec.bottom[0] === "none" || !inks.some(ink => ink.part === "bottom")));
  const bottoms = inks.filter(({ part }) => part === "bottom");
  const limb = spec.collapsed ? undefined : limbOf(spec, wobble, inks.filter(({ part }) => part === "torso"));
  const live = limb ? underArms(groups.map(({ part, inks: own }) => ({ part, inks: part === "torso" ? withoutHole(own, limb) : part === "arm-l" || part === "arm-r" ? limb.inks : own })), limb.hole.top.x) : groups;
  const one = (held: unknown): TArm => (held ? "hold" : "down");
  return {
    groups,
    head: inks.find(ink => ink.part === "head"),
    lids: lidsOf(eyes, spec, wobble),
    arms: spec.nibble ? ["nibble", "nibble"] : spec.both ? ["front", "front"] : [one(spec.left), one(spec.right)],
    skin: spec.skin ?? "#ffe3cf",
    live,
    limb,
    ...(spec.collapsed ? { seated: () => [], folds: {} } : seatedOf(live, SKIRTS.has(spec.bottom[0]), LONG_TOPS.has(spec.top[0]))),
    isSkirt,
    halves: once(() => (isSkirt || spec.collapsed ? [] : halvesOf(bottoms))),
    girths: once(() => ({ torso: girthOf(inks.filter(({ part }) => part === "torso")), bottom: girthOf(bottoms) })),
    isNibbling: !!spec.nibble,
    isCollapsed: !!spec.collapsed,
    isBack: !!spec.isBack,
    showsEars: inks.some(ink => ink.part === "ear-l"),
    isCovered: COVERING_HATS.has(spec.hat?.[0] ?? ""),
    crown: head.top,
    headReach: Math.max(100 - head.left, head.right - 100),
  };
};

/** 뒤에서 본 차림. 오른손에 든 것은 뒤에서 보면 화면 왼쪽에 있다. 보이지 않는 얼굴은 빼서 표정이 바뀌어도 같은 그림을 쓴다 */
export const rearOf = (spec: ICharacterSpec): ICharacterSpec => ({ ...spec, isBack: true, left: spec.right, right: spec.left, eyes: undefined, mouth: undefined, lashes: undefined, lash: undefined, flushed: undefined, nibble: undefined });

const FACE_PARTS = ["cheek", "eye", "eye-line", "mouth", "brow"];
const lidsOf = (eyes: IInk[], spec: ICharacterSpec, wobble?: number) => inkOfSvg(lids(eyes.some(ink => ink.points[0]! < CX), eyes.some(ink => ink.points[0]! > CX), !!spec.lashes), { wobble });
/** 몸은 그대로 두고 표정만 바꾼 인형. 온몸을 다시 읽으면 표정이 바뀌는 프레임이 끊긴다. plain은 얼굴을 적지 않은 같은 차림이라 얼굴 부위가 다 있다 */
const refaced = (plain: IFigure, spec: ICharacterSpec, wobble = WOBBLE): IFigure => {
  const own = inkOfSvg(faces(spec), { wobble });
  const put = (groups: IFigure["groups"]) => groups.map(group => (FACE_PARTS.includes(group.part) ? { part: group.part, inks: own.filter(({ part }) => part === group.part) } : group)).filter(({ inks }) => inks.length > 0);
  return { ...plain, groups: put(plain.groups), live: put(plain.live), lids: lidsOf(own.filter(({ part }) => part === "eye"), spec, wobble) };
};

const figures = new Map<string, IFigure>();
const FIGURE_LIMIT = 40;

/** 같은 차림은 다시 읽지 않는다. 돌보기마다 얼굴과 손이 바뀌어서 최근 것만 남긴다. wobble은 선을 흔드는 폭이고 비우면 손그림처럼 조금 흔든다 */
export const figureOf = (spec: ICharacterSpec, wobble?: number): IFigure => {
  // 키는 그림을 바꾸지 않아서, 키만 고쳤을 때 다시 읽지 않게 뺀다.
  const key = `${wobble}${JSON.stringify({ ...spec, height: undefined })}`;
  const cached = figures.get(key);
  if (cached) {
    figures.delete(key);
    figures.set(key, cached);
    return cached;
  }
  const isFaced = !spec.collapsed && !spec.isBack && (spec.eyes || spec.mouth || spec.flushed);
  const figure = isFaced ? refaced(figureOf({ ...spec, eyes: undefined, mouth: undefined, flushed: undefined }, wobble), spec, wobble) : buildFigure(spec, wobble);
  figures.set(key, figure);
  if (figures.size > FIGURE_LIMIT) figures.delete(figures.keys().next().value!);
  return figure;
};

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const ramp = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
/** 높이만 보고 정하는 값. 부위의 격자는 높이가 같은 점이 이어져 있어서 줄마다 한 번만 셈한다 */
const perRow = <T>(make: (y: number) => T) => {
  let at = NaN;
  let made!: T;
  return (y: number): T => {
    if (y !== at) {
      made = make(y);
      at = y;
    }
    return made;
  };
};

/** 팔을 이보다 높이 들면 손이 머리에 가려서 얼굴 앞에 그린다 */
const ARM_FRONT = 2.3;
/** 팔꿈치를 이보다 굽힌 팔은 손이 머리 옆으로 나와서 얼굴 뒤에 그린다 */
const ARM_FOLD = 0.12;
/** 굽힌 아래팔이 한 바퀴의 반을 넘게 돌아 손이 얼굴 쪽으로 오면 다시 얼굴 앞에 그린다 */
const ARM_RETURN = 3.25;
/** 팔을 들 때 손에 든 물건이 따라 기우는 비율. 팔과 똑같이 돌리면 물건이 누워서 얼굴을 덮는다 */
const ITEM_FOLLOW = 0.15;
/** 눈을 이보다 감으면 눈알을 지우고 감은 선을 긋는다 */
export const LID_AT = 0.42;
const pointOf = ([x, y]: readonly [number, number]): IPoint => ({ x, y });
/** 두 손으로 든 것을 키우고 줄일 때의 가운데와 범위 */
const FRONT_CENTER = pointOf(FRONT_AT);
const FRONT_SCALE = [0.6, 1.25] as const;
/** 입에 가져간 음식을 키우고 줄일 때의 가운데. 쥔 자리보다 조금 위다 */
const FOOD_CENTER: IPoint = { x: 100, y: NIBBLE_AT[1] - 8 };

// 머리는 공처럼 보고 옆을 보면 앞쪽 가운데일수록 많이 밀린다. 가장자리는 밀리지 않아서 머리 모양은 그대로다.
const TURN = 5.6;
const NOD = 4.4;
/** 눌린 뒷머리는 머리 가운데에서 이만큼 안쪽으로 모인다. 머리 너비의 반보다 작아야 머리 뒤에 숨는다 */
const TUCK_WITHIN = M.a * 0.7;
/** 머리끈은 머리 앞에 그려서 안으로 다 들이면 얼굴 위에 뜬다. 머리 둘레까지만 들인다 */
const TUCK_TIE_WITHIN = M.a * 0.95;
/** 이 높이부터 아래의 뒷머리를 들인다 */
const TUCK_FROM = 19;
/** 어깨 앞으로 내려온 머리는 얼굴 옆에 그려서 머리 둘레까지만 들인다. 관자놀이 위의 앞머리는 그대로 둔다 */
const TUCK_DRAPE_FROM = hy(0.3);
const bulge = (x: number, y: number) => {
  const nx = (x - HEAD_CENTER.x) / (M.a * 1.15);
  const ny = (y - HEAD_CENTER.y) / (M.h * 0.56);
  return Math.sqrt(Math.max(0, 1 - nx * nx)) * Math.sqrt(Math.max(0, 1 - ny * ny * 0.9));
};
/** 부위가 얼굴에서 앞으로 나온 정도. 음수는 머리 뒤에 있어서 반대로 밀린다 */
const DEPTH: Record<string, number> = {
  head: 0.12,
  cheek: 0.9,
  eye: 1,
  "eye-line": 1,
  brow: 1,
  mouth: 1.06,
  glasses: 1.1,
  "hair-front": 0.62,
  "hood-front": 0.5,
  hat: 0.42,
  "hair-back": -0.35,
  "hair-tie": -0.35,
  // 모자 앞면과 바깥 선이 같은 그림이라 같이 밀려야 선이 두 겹으로 갈라지지 않는다.
  "hood-back": 0.5,
  effect: 0,
  food: 0.7,
  "hair-rear": 0.5,
  "hood-rear": 0.5,
};
const HEAD_PARTS = new Set(["hair-back", "hood-back", "ear", "ear-l", "ear-r", ...Object.keys(DEPTH).filter(part => part !== "food")]);
/** 선이 살아 움직여도 그대로 두는 부위. 눈과 입이 떨리면 표정이 뭉개진다 */
const STILL_PARTS = new Set(["cheek", "eye", "eye-line", "brow", "mouth", "glasses"]);

/** 두 손으로 든 물건에는 주먹이 붙어 있어서, 팔을 돌리지 않고 팔과 주먹과 물건을 같이 옮긴다 */
const liftOfBoth = (pose: IPose): IPoint => ({
  x: clamp((pose.armR - pose.armL) * 4, -3.5, 3.5),
  y: clamp((pose.armL + pose.armR) * -7, -20, 4),
});

/** 팔을 늘이는 기본 한도. 이보다 길면 팔이 막대처럼 보여서, 닿지 않는 거리는 다가서거나 몸을 기울여 줄인다 */
export const ARM_REACH = 1.12;

/** 숨을 쉬고 허리를 밀 때 그 높이의 점이 따라가는 정도. 골반 아래는 0, 어깨 위는 1이다 */
export const aboveWaist = (y: number) => ramp(M.yc - 4, M.ys + 14, y);

/**
 * 내린 팔의 손이 그림판의 (x, y)에 닿는 팔 각도와 길이. bend는 그때 허리를 민 폭이다.
 * 팔이 못 가는 쪽이면 가장 가까운 각도로 자르고, 길이는 max배까지만 늘인다.
 * fold를 주면 팔꿈치를 그만큼 굽힌 팔(liftedAt)로 닿는 값을 준다. turn은 그때 몸이 돌아간 방향이다
 */
export const armTo = (isRight: boolean, x: number, y: number, bend = 0, max = ARM_REACH, fold = 0, turn = 0): { angle: number; reach: number } => {
  const straight = x - bend * aboveWaist(y);
  const dx = (isRight ? 200 - straight : straight) - SHOULDER.x - shoulderIn(turn);
  const dy = y - SHOULDER.y;
  const swung = Math.atan2(dy, dx) - Math.atan2(ARM_REST.y, ARM_REST.x);
  const angle = Math.atan2(Math.sin(swung), Math.cos(swung));
  const long = Math.hypot(ARM_REST.x, ARM_REST.y);
  const far = Math.hypot(dx, dy);
  // 굽힌 팔은 같은 길이로도 손이 덜 멀리 가서, 손이 그 거리에 놓이는 길이를 찾는다.
  let full = far;
  for (let n = 0; fold !== 0 && n < 3; n += 1) {
    const hand = foldedHand(full, fold, turn);
    full *= far / Math.hypot(hand.x, hand.y);
  }
  const reach = clamp(full / long, 0.8, max);
  const hand = foldedHand(long * reach, fold, turn);
  const isTurned = Math.abs(turn) > TURN_SWAP;
  // 정면에서 몸 안쪽은 팔이 돌아가지 않는 쪽이라 가장 높이 든 것으로 본다. 돌아선 몸에서는 팔이 앞뒤로 돌아서 안쪽으로도 간다.
  const raised = angle < -1.2 && !isTurned ? ARM_LIMIT : angle;
  return { angle: clamp(raised - Math.atan2(hand.y, hand.x) + armHang(turn), isTurned ? -ARM_LIMIT : -0.5, ARM_LIMIT), reach };
};

/**
 * 팔을 줄이지 않고 팔꿈치를 굽혀서 손이 그림판의 (x, y)에 닿는 팔 각도와 굽힘. bend는 그때 허리를 민 폭이다.
 * elbow가 "down"이면 팔꿈치를 내리고 아래팔을 바깥으로 세우고, "out"이면 팔꿈치를 밖으로 빼고 아래팔을 몸 쪽으로 접는다.
 * 팔을 다 펴도 닿지 않는 자리에는 max배까지 늘인 곧은 팔(armTo)을 준다.
 * turn은 그때 몸이 돌아간 방향이다. 돌아선 몸에서는 elbow와 상관없이 가는 쪽으로 굽힌다
 */
export const bendTo = (isRight: boolean, x: number, y: number, elbow: "down" | "out", bend = 0, max = ARM_REACH, turn = 0): { angle: number; reach: number; fold: number } => {
  const straight = x - bend * aboveWaist(y);
  const dx = (isRight ? 200 - straight : straight) - SHOULDER.x - shoulderIn(turn);
  const dy = y - SHOULDER.y;
  const far = Math.hypot(dx, dy);
  const long = Math.hypot(ARM_REST.x, ARM_REST.y);
  if (far >= long) return { ...armTo(isRight, x, y, bend, max, 0, turn), fold: 0 };
  // 돌아선 몸의 팔꿈치는 어느 쪽 팔이든 가는 쪽으로만 굽는다.
  const isTurned = Math.abs(turn) > TURN_SWAP;
  const isUp = isTurned ? isRight === turn > 0 : elbow === "down";
  let [open, shut] = [0, FOLD_LIMIT];
  for (let n = 0; n < 12; n += 1) {
    const middle = (open + shut) / 2;
    const hand = foldedHand(long, isTurned && !isUp ? -middle : middle, turn);
    if (Math.hypot(hand.x, hand.y) > far) open = middle;
    else shut = middle;
  }
  const fold = isUp ? open : -open;
  const hand = foldedHand(long, fold, turn);
  const swung = Math.atan2(dy, dx) - Math.atan2(ARM_REST.y, ARM_REST.x);
  // 어깨 위 안쪽은 팔을 바깥으로 돌려 올려야 닿는다.
  const raised = swung < -2.2 && !isTurned ? swung + Math.PI * 2 : swung;
  const angle = raised - Math.atan2(hand.y, hand.x) + armHang(turn);
  return { angle: isTurned ? Math.atan2(Math.sin(angle), Math.cos(angle)) : clamp(angle, -0.6, ARM_LIMIT), reach: 1, fold };
};

/** 어깨와 팔꿈치가 이보다 가깝거나 아래팔이 이보다 짧아 보이면 팔이 몸에서 떨어진 토막처럼 보인다 */
const FOREARM_MIN = 0.17;
const FOREARM_MAX = 1.9;
const ELBOW_OUT = 0.5;
const ELBOW_IN = -0.1;
/** 손을 얼굴까지 올릴 때는 어깨도 같이 들려서, 팔꿈치를 옮기지 않고 아래팔이 이만큼까지 길어 보여도 된다 */
const FOREARM_LONG = 1.16;

/** 이어서 움직이는 팔이 지난 프레임에 있던 모습. 각은 내린 팔에서 돌아간 각(rad)이다 */
export interface IArmTrail {
  /** 위팔과 아래팔이 돌아간 각 */
  raise: number;
  lay: number;
  /** 늦지 않았다면 아래팔이 돌아가 있었을 각 */
  aimed: number;
  /** 팔꿈치에서 손까지의 길이 */
  length: number;
  /** 팔이 막대로 접히지 않게 정한 데에서 팔꿈치를 옮겨 둔 각 */
  opened: number;
}
/** 지금 팔의 모습에서 이어 가는 첫 자취 */
export const trailOf = (raise: number, fold: number, reach: number, fore: number, turn: number): IArmTrail => {
  const long = Math.hypot(ARM_REST.x, ARM_REST.y);
  const plain = long * (reach - ELBOW) - ELBOW_ROUND - PALM;
  return { raise, lay: raise + fold, aimed: raise + fold, length: PALM + plain * forearmOf(fold, turn) * (1 + fore), opened: 0 };
};
/**
 * 팔이 손을 놓쳤을 때 따라붙는 빠르기. 위팔과 아래팔은 초당 rad, 길이는 초당 그림판 단위다.
 * 손이 팔꿈치 바로 옆을 지나면 풀이가 반대편으로 건너뛰는데, 사람 팔은 그 사이를 돌아가야 한다
 */
const ELBOW_SPEED = 14;
const FOREARM_SPEED = 18;
const FOREARM_SLIDE = 900;
/** 한 프레임에 이보다 많이 돌면 팔이 움직인 것이 아니라 풀이가 건너뛴 것이다(rad) */
const LEAP = 0.6;
/**
 * 지난 프레임의 팔꿈치(raise)에서 이어 갈 수 있는 데 가운데 wanted에 가장 가까운 팔꿈치. 아래팔이 너무 짧거나 길어 보이지 않는 데로만 다닌다.
 * 손에서 잰 거리만 맞추면 팔꿈치가 놓일 데가 두 군데라서, 이어져 있는 쪽을 따라가야 팔이 한 프레임에 뒤집히지 않는다
 */
const elbowNear = (wanted: number, raise: number, { toward, low, high, inmost }: { toward: number; low: number; high: number; inmost: number }) => {
  let own: readonly [from: number, to: number] = [inmost, ARM_LIMIT];
  let least = Infinity;
  for (const round of [-1, 0, 1])
    for (const side of [-1, 1]) {
      const base = toward + round * Math.PI * 2;
      const from = Math.max(side < 0 ? base - high : base + low, inmost);
      const to = Math.min(side < 0 ? base - low : base + high, ARM_LIMIT);
      // low가 0이면 두 쪽이 이어져 있어서 팔꿈치가 그 사이를 그대로 지나간다.
      const [start, end] = low < 0.001 ? [Math.max(base - high, inmost), Math.min(base + high, ARM_LIMIT)] : [from, to];
      const gap = Math.abs(clamp(raise, start, end) - raise);
      if (start > end || gap >= least) continue;
      own = [start, end];
      least = gap;
    }
  return clamp(wanted, own[0], own[1]);
};

/** 벌린 위팔과 아래팔의 사이를 이보다 좁히지 않는다(rad). 더 접히면 팔이 짧은 막대 하나로 보인다 */
const ELBOW_OPEN = 0.65;
/** 위팔을 이만큼까지만 벌리면 바짝 접어도 옆구리에 붙인 팔이라 자연스럽다 */
const ELBOW_TUCKED = 0.7;
/** 팔꿈치를 덜 접히는 데로 옮기는 빠르기(1/초). 바로 옮기면 한 프레임에 튄다 */
const ELBOW_EASE = 22;
/** wanted에 둔 팔꿈치가 바짝 접히면 덜 접히는 데까지 내린다. 손이 어깨를 지나 머리로 갈 때 팔꿈치가 먼저 내려갔다가 손을 따라 들린다 */
const openElbow = (wanted: number, toward: number, far: number, upper: number) => {
  if (wanted <= ELBOW_TUCKED) return wanted;
  const k = (upper * Math.sin(ELBOW_OPEN)) / Math.max(far, 1);
  if (k >= 1) return ELBOW_TUCKED;
  const [near, away] = [Math.asin(k) - ELBOW_OPEN, Math.PI - Math.asin(k) - ELBOW_OPEN];
  // 손과 어깨를 잇는 선의 아래와 위에서 팔꿈치가 충분히 벌어지는 데 가운데, 지금보다 낮고 가장 가까운 데를 고른다.
  const open = [[toward + near, toward + away], [toward - away, toward - near]].filter(([low]) => low! <= wanted).map(([, high]) => Math.min(wanted, high!));
  return Math.max(ELBOW_TUCKED, ...open);
};

/**
 * 팔꿈치를 elbow(내린 팔에서 바깥으로 든 각)에 두고 손이 그림판의 (x, y)에 꼭 닿는 팔. 두 손으로 물건을 다루거나 입에 가져갈 때 쓴다.
 * 이쪽을 향해 내민 아래팔은 짧아 보이게 해서, 손이 몸 가까이 와도 팔꿈치가 양옆으로 솟지 않는다.
 * 팔꿈치를 비우면 팔이 접힌 만큼 저절로 정하고, 팔을 다 펴도 닿지 않으면 max배까지 늘인 곧은 팔을 준다.
 * trail을 주면 지난 프레임의 팔에서 dt초만큼 이어서 움직이고 trail을 고쳐 적는다. 휘두르는 팔은 hurry로 더 빨리 돌린다. 팔이 못 따라가면 손이 잠깐 늦게 닿는다
 */
export const handTo = (isRight: boolean, x: number, y: number, { elbow, trail, dt = 0, hurry = 1, bend = 0, bow = 0, max = ARM_REACH, turn = 0 }: { elbow?: number; trail?: IArmTrail; dt?: number; hurry?: number; bend?: number; bow?: number; max?: number; turn?: number } = {}) => {
  const top = y - bow;
  const straight = x - bend * aboveWaist(top);
  const dx = (isRight ? 200 - straight : straight) - SHOULDER.x - shoulderIn(turn);
  const hang = armHang(turn);
  // 돌아선 몸에서는 팔이 앞뒤로 돌아서 몸을 가로질러도 팔꿈치가 꺾이지 않는다.
  const isTurned = Math.abs(turn) > TURN_SWAP;
  const inmost = isTurned ? -ARM_LIMIT : -0.9;
  const dy = top - SHOULDER.y;
  const far = Math.hypot(dx, dy);
  const long = Math.hypot(ARM_REST.x, ARM_REST.y);
  const rest = Math.atan2(ARM_REST.y, ARM_REST.x);
  const turnOf = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
  const aim = Math.atan2(dy, dx);
  // 몸 앞을 지나 반대쪽으로 간 손은 팔을 안쪽으로 돌린 것이지 머리 위로 넘긴 것이 아니다.
  const swung = turnOf(aim - rest);
  const toward = swung < -2.2 ? swung + Math.PI * 2 : swung;
  const isStraight = far >= long * 0.995;
  if (isStraight && (!trail || (Math.abs(turnOf(toward - trail.raise)) < ELBOW_SPEED * dt && Math.abs(turnOf(toward - trail.lay)) < FOREARM_SPEED * dt))) {
    const angle = clamp(toward, inmost, ARM_LIMIT);
    if (trail) Object.assign(trail, { raise: angle, lay: angle, aimed: angle, length: far - long * ELBOW, opened: 0 });
    return { angle: angle + hang, reach: clamp(far / long, 1, max), fold: 0, fore: 0 };
  }
  const upper = long * ELBOW;
  const fore = long - upper;
  const open = Math.acos(clamp((upper * upper + far * far - fore * fore) / (2 * upper * Math.max(far, 1)), -1, 1));
  // 아래팔이 짧아 보이지 않는 팔꿈치의 자리는 둘이다. 정한 데에서 가까운 쪽을 골라야 손이 어깨 위를 지날 때 팔꿈치가 뒤집히지 않는다.
  const sides = [toward + open, toward - open].map(turnOf).filter(each => each >= inmost && each <= ARM_LIMIT);
  const nearest = (wanted: number) => (sides.length ? sides.reduce((near, each) => (Math.abs(each - wanted) < Math.abs(near - wanted) ? each : near)) : toward);
  const apartAt = (raise: number) => Math.hypot(dx - upper * Math.cos(rest + raise), dy - upper * Math.sin(rest + raise));
  // 정하지 않은 팔꿈치는 몸에 붙인 것과 바깥으로 내민 것 가운데 손에서 먼 쪽에 둔다. 손과 겹치면 아래팔이 어디로 향할지 알 수 없다.
  // 돌아선 몸에서는 아래팔이 짧아 보이지 않아서, 팔꿈치를 가는 쪽의 반대로 뺀 자리가 하나로 정해진다.
  const back = turnOf(toward + (isRight === turn > 0 ? -open : open));
  let angle = elbow ?? (isTurned ? back : apartAt(ELBOW_IN) > apartAt(ELBOW_OUT) ? ELBOW_IN : ELBOW_OUT);
  if (trail) {
    const awayAt = (reach: number) => Math.acos(clamp((upper * upper + far * far - reach * reach) / (2 * upper * Math.max(far, 1)), -1, 1));
    // 팔이 다 펴질수록 아래팔을 늘이지 않아야 곧은 팔로 이어진다.
    const longest = fore * (1 + (FOREARM_LONG - 1) * (1 - ramp(long * 0.8, long * 0.99, far)));
    const open = angle < 0 ? -openElbow(-angle, -toward, far, upper) : openElbow(angle, toward, far, upper);
    trail.opened += (open - angle - trail.opened) * (1 - Math.exp(-ELBOW_EASE * dt));
    const meant = elbowNear(angle + trail.opened, trail.raise, { toward, low: awayAt(PALM + (fore - PALM) * FOREARM_MIN), high: awayAt(longest), inmost });
    angle = trail.raise + clamp(meant - trail.raise, -ELBOW_SPEED * hurry * dt, ELBOW_SPEED * hurry * dt);
  } else {
    if (apartAt(angle) > fore * FOREARM_LONG) angle = nearest(angle);
    angle = clamp(angle, inmost, ARM_LIMIT);
  }
  const along = { x: dx * Math.cos(rest + angle) + dy * Math.sin(rest + angle), y: dy * Math.cos(rest + angle) - dx * Math.sin(rest + angle) };
  const from = upper - ELBOW_ROUND;
  let fold = 0;
  let length = fore;
  const startOf = () => {
    const round = Math.abs(fold) < 0.001 ? undefined : arcOf(fold) / fold;
    return round === undefined ? { x: from + ELBOW_ROUND * 2, y: 0 } : { x: from + round * Math.sin(fold), y: round * (1 - Math.cos(fold)) };
  };
  // 팔꿈치는 점이 아니라 둥글게 굽어서, 굽힌 각에 따라 아래팔이 시작하는 자리가 조금씩 옮겨 간다.
  for (let n = 0; n < 6; n += 1) {
    const start = startOf();
    const next = Math.atan2(along.y - start.y, along.x - start.x);
    fold = clamp(Math.abs(next) > 2.6 && fold !== 0 && Math.sign(next) !== Math.sign(fold) ? next - Math.sign(next) * Math.PI * 2 : next, -Math.PI, Math.PI);
    length = Math.hypot(along.x - start.x, along.y - start.y);
  }
  if (trail) {
    const aimed = angle + fold;
    const moved = Math.abs(turnOf(aimed - trail.aimed));
    const sweep = FOREARM_SPEED * hurry * dt + (moved < LEAP ? moved : 0);
    const off = turnOf(aimed - trail.lay);
    fold = turnOf(trail.lay + clamp(off, -sweep, sweep) - angle);
    if (Math.abs(off) > sweep) {
      const start = startOf();
      const wanted = (along.x - start.x) * Math.cos(fold) + (along.y - start.y) * Math.sin(fold);
      length = clamp(clamp(wanted, trail.length - FOREARM_SLIDE * hurry * dt, trail.length + FOREARM_SLIDE * hurry * dt), PALM, fore * FOREARM_LONG);
    } else length = clamp(length, trail.length - FOREARM_SLIDE * 1.5 * hurry * dt, trail.length + FOREARM_SLIDE * 1.5 * hurry * dt);
    Object.assign(trail, { raise: angle, lay: angle + fold, aimed });
  }
  const whole = long - PALM - from - ELBOW_ROUND * 2;
  // 길이의 한도는 팔꿈치를 어느 쪽으로 접었든 같아야 팔이 다 접힌 채로 넘어갈 때 손이 튀지 않는다.
  const shown = clamp(length - PALM, whole * FOREARM_MIN, whole * FOREARM_MAX);
  if (trail) trail.length = PALM + shown;
  return { angle: angle + hang, reach: 1, fold, fore: shown / (whole * forearmOf(fold, turn)) - 1 };
};

/** 빈손으로 내린 팔의 손바닥 가운데가 그림판에서 놓인 자리와, 손끝이 아래에서 돌아간 각(rad). 오른손도 화면에서 도는 쪽 그대로다 */
export const palmOf = (pose: IPose, isRight: boolean): IPoint & { angle: number } => {
  const [angle, reach, fold, fore] = isRight ? [pose.armR, pose.reachR, pose.foldR, pose.foreR] : [pose.armL, pose.reachL, pose.foldL, pose.foreL];
  const { turn, inward, hang } = armTurnOf(pose, isRight);
  const at = (down: number) => {
    const point = liftedAt(HANDS.down.x, HANDS.down.y + down, HANDS.down, Math.min(ARM_LIMIT, angle) - hang, reach, fold, fore, 0, turn);
    point.x += inward;
    return { x: (isRight ? 200 - point.x : point.x) + pose.bend * aboveWaist(point.y), y: point.y + pose.bow };
  };
  const [palm, tip] = [at(0), at(3)];
  return { ...palm, angle: Math.atan2(palm.x - tip.x, tip.y - palm.y) };
};

/** 돌아선 몸에서 가까운 팔을 이보다 들면 머리 앞에 그린다 */
const ARM_ACROSS = 1.2;

/** 머리 앞에 그리는 팔. 높이 들었거나 안무가 차례를 앞으로 옮긴 것이고, 먼저 그리는 것부터 준다 */
export const frontArmsOf = (figure: IFigure, pose: IPose): ("arm-l" | "arm-r")[] => {
  if (!figure.limb || figure.arms.some(arm => arm === "front" || arm === "nibble")) return [];
  const isRaised = (isRight: boolean) => {
    const [angle, fold] = isRight ? [pose.armR, pose.foldR] : [pose.armL, pose.foldL];
    const { isFar } = armTurnOf(pose, isRight, figure.isBack);
    // 돌아선 몸에서 먼 팔은 들어도 몸 뒤에 있고, 가까운 팔은 어깨 위로 들면 머리 앞에 온다.
    if (isFar !== undefined) return !isFar && Math.abs(angle) > ARM_ACROSS;
    return Math.abs(fold) > ARM_FOLD ? angle + fold > ARM_RETURN : angle > ARM_FRONT;
  };
  return ([["arm-l", pose.overL], ["arm-r", pose.overR]] as const)
    // 뒷모습에서 얼굴 쪽으로 든 팔은 머리에 가린다.
    .filter(([part, layer]) => (layer === 0 ? !figure.isBack && isRaised(part === "arm-r") : layer > 0))
    .sort(([, a], [, b]) => a - b)
    .map(([part]) => part);
};

/** 뒤에서 보면 배 앞에 든 것이 몸에 가린다. 그때는 두 팔을 그 물건과 함께 몸통보다 먼저 그린다 */
const hidesFront = (figure: IFigure) => figure.isBack && figure.arms[0] === "front";
/** 그 팔을 몸통보다 먼저 그리는지. 그러면 팔이 붙은 선은 몸통의 가장자리가 된다 */
export const isArmBehind = (figure: IFigure, pose: IPose, isRight: boolean) =>
  hidesFront(figure) || (!!armTurnOf(pose, isRight, figure.isBack).isFar && !frontArmsOf(figure, pose).includes(isRight ? "arm-r" : "arm-l"));

/** 그릴 부위 하나. at은 IFigure의 live에서의 차례고, 둘로 나눈 바지에는 없다 */
export interface ILayer {
  part: string;
  inks: IInk[];
  at?: number;
}

/** 몸이 돌아선 만큼 부위를 그리는 차례를 바꾼다. 먼 팔, 먼 다리, 가까운 다리, 몸통, 가까운 팔 순서로 겹친다. GPU와 canvas 2D가 같이 쓴다 */
export const stackOf = (figure: IFigure, pose: IPose): ILayer[] => {
  const groups: ILayer[] = figure.live.map((group, at) => ({ ...group, at }));
  const isFarRight = armTurnOf(pose, true, figure.isBack).isFar;
  const hidden = hidesFront(figure) ? groups.filter(({ part }) => part === "arm-l" || part === "arm-r" || part === "front") : [];
  if (hidden.length > 0) groups.splice(0, groups.length, ...hidden, ...groups.filter(each => !hidden.includes(each)));
  if (isFarRight === undefined || figure.isCollapsed) return groups;
  const [far, near] = isFarRight ? ["r", "l"] : ["l", "r"];
  const isOn = (...parts: string[]) => groups.filter(({ part }) => parts.includes(part));
  const halves = pose.sit > 0.01 || pose.kneel > 0.01 ? [] : figure.halves();
  const half = (side: string) => halves.filter(({ part }) => part === `bottom-${side}`);
  const moved = new Set([...(hidden.length > 0 ? ["front"] : []), "arm-l", "arm-r", `held-${far}`, `ear-${far}`, "leg-l", "leg-r", ...(halves.length > 0 ? ["bottom"] : [])]);
  const rest = groups.filter(({ part }) => !moved.has(part));
  const behind = rest.findLastIndex(({ part }) => part === "back-effect" || part === "hair-back" || part === "hood-back") + 1;
  const chest = rest.findLastIndex(({ part }) => part === "torso") + 1;
  return [
    ...rest.slice(0, behind),
    ...(hidden.length > 0 ? hidden : isOn(`arm-${far}`, `held-${far}`)),
    ...isOn(`ear-${far}`),
    ...isOn(`leg-${far}`),
    ...half(far!),
    ...isOn(`leg-${near}`),
    ...half(near!),
    ...rest.slice(behind, chest),
    ...(hidden.length > 0 ? [] : isOn(`arm-${near}`)),
    ...rest.slice(chest),
  ];
};

/** 둘이 감싸 안을 때 한 사람을 나눠 그리는 층. far와 near는 그쪽 팔 하나이고 body는 먼 팔을 뺀 나머지다 */
export type TClaspLayer = "far" | "near" | "body";

/**
 * 상대를 감싸는 팔 가운데 멀거나 가까운 쪽. 감싸는 중이 아니거나 몸이 아직 정면이면 비어 있다.
 * 뒤에 선 사람부터 [앞사람의 먼 팔, 뒷사람, 앞사람의 나머지, 뒷사람의 가까운 팔] 순서로 그리면 두 사람의 팔이 서로의 등을 감는다
 */
export const claspedArmOf = (figure: IFigure, pose: IPose, layer: "far" | "near") => {
  const isFarRight = armTurnOf(pose, true, figure.isBack).isFar;
  if (!pose.isClasping || isFarRight === undefined || !figure.limb) return undefined;
  return isFarRight === (layer === "far") ? "r" : "l";
};
/** 그 층에 그 부위를 그리는지 */
export const isInClasp = (figure: IFigure, pose: IPose, layer: TClaspLayer | undefined) => {
  const side = layer && claspedArmOf(figure, pose, layer === "body" ? "far" : layer);
  const isArm = (part: string) => part === `arm-${side}` || part === `held-${side}`;
  if (!layer) return () => true;
  if (!side) return () => layer === "body";
  return (part: string) => isArm(part) === (layer !== "body");
};

/** 손에 쥔 물건과 그것을 덮는 손가락. isUnder면 팔보다 먼저 그려서 손 전체가 물건을 덮는다 */
export interface IHeldPiece {
  name: string;
  inks: IInk[];
  isUnder: boolean;
  warp: TWarp;
}

/** 한쪽 손에 쥔 것을 그리는 차례대로 돌려준다. GPU와 canvas 2D가 같이 쓴다 */
export const heldPiecesOf = ({ skin }: IFigure, pose: IPose, place: IPlace, part: string): IHeldPiece[] => {
  const isRight = part.endsWith("-r");
  const held = pose.held.filter(each => each.isRight === isRight);
  if (held.length === 0) return [];
  const palm = palmOf(pose, isRight);
  const side = isRight ? -1 : 1;
  const on = (angle: number, scaleX: number, scaleY: number, x: number, y: number): TWarp => {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const [palmCos, palmSin] = [Math.cos(palm.angle), Math.sin(palm.angle)];
    return (px, py, out) => {
      const [lx, ly] = [px * scaleX, py * scaleY];
      Object.assign(out, toStage(place, palm.x + x * palmCos - y * palmSin + lx * cos - ly * sin, palm.y + x * palmSin + y * palmCos + lx * sin + ly * cos));
    };
  };
  return held.flatMap(({ art, angle, follow, scale, x, y, grip }) => {
    const prop = { name: art.name, inks: art.inks, isUnder: grip === "cover", warp: on(palm.angle * follow + angle, scale, scale, x * side, y) };
    const fingers = curledInks(grip, skin);
    return fingers ? [prop, { name: `curl-${grip}`, inks: fingers, isUnder: false, warp: on(palm.angle, side, 1, 0, 0) }] : [prop];
  });
};

/** 이만큼 앉으면 접어 둔 그림(seated)으로 바꾼다. 거의 다 접힌 뒤라 모양이 튀지 않는다 */
const SEATED_AT = 0.97;
/** 바닥에 꿇는 중인지, 의자에 앉는 중인지. 서 있으면 비운다 */
export const seatKindOf = ({ sit, kneel }: IPose): TSeatKind | undefined => (kneel > 0.01 ? "knelt" : sit > 0.01 ? "sat" : undefined);
/** 앉아서 seated로 바꿔 그릴 하체. 열쇠는 대신하는 묶음의 차례(at)다 */
export const seatedPartsOf = (figure: IFigure, pose: IPose) => {
  const kind = seatKindOf(pose);
  const isDown = kind === "knelt" ? pose.kneel > SEATED_AT : pose.sit > SEATED_AT;
  return new Map(kind && isDown ? figure.seated(kind).map(each => [each.at, each] as const) : []);
};

/** 다리가 발을 따라 움직이기 시작하는 높이 */
const LEG_FROM = M.yc - 8;
/** 왼쪽 다리의 관절. 오른쪽은 뒤집어 쓴다 */
const HIP: IPoint = { x: 100 - M.hipX, y: M.yc - 2 };
const KNEE: IPoint = { x: 100 - M.kx, y: M.yk };
const ANKLE: IPoint = { x: 100 - M.ax, y: M.ya };
const [THIGH, SHIN] = [Math.hypot(KNEE.x - HIP.x, KNEE.y - HIP.y), Math.hypot(ANKLE.x - KNEE.x, ANKLE.y - KNEE.y)];
/** 무릎이 둥글게 굽는 폭의 반 */
const KNEE_ROUND = M.kn * 1.5;
/** 이쪽을 향해 든 무릎이 들린 발을 따라 올라오는 정도와 바깥으로 벌어지는 정도 */
const KNEE_UP = 0.82;
const KNEE_OUT = 0.16;
/** 들린 발이 정강이를 따라 기우는 정도 */
const TOE_DROP = 0.55;
/** 두 가랑이가 갈라지는 높이. 이 위에서는 가운데가 붙어 있다 */
const CROTCH_Y = M.yc + M.L * 0.05;
/** 치마와 긴 옷자락이 그 안의 다리를 따라가는 정도. 무릎 아래로 내려온 자락은 다리가 삐져나오지 않게 더 따라간다 */
const HEM_FOLLOW = [0.4, 0.75] as const;

const between = (from: IPoint, to: IPoint, t: number): IPoint => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
/** from에서 to로 가는 뼈가 세로에서 돌아간 각 */
const leanOf = (from: IPoint, to: IPoint) => Math.atan2(from.x - to.x, to.y - from.y);

interface ILegPose {
  foot: IPoint;
  knee: number;
  /** 골반이 돌아간 방향과 그때 이 다리가 오른다리인지 */
  turn: number;
  isRight: boolean;
  isBack: boolean;
  roll: number;
  /** 기운 몸에서 신발만 되세우는 각. 돌아서서 몸을 숙여도 신발 바닥은 바닥과 나란하다 */
  level: number;
}

/**
 * 발을 foot만큼 옮긴 왼쪽 다리. 오른다리는 좌우를 뒤집은 값을 받는다. 엉덩이와 발목 사이에서 무릎을 굽힌다.
 * knee가 0이면 무릎을 이쪽으로 들어 허벅지가 짧아 보이고, -1이나 1이면 그쪽 옆으로 굽힌다.
 * 돌려준 함수의 top은 다리가 시작되는 골반에서 그 점이 놓인 자리다
 */
const legOf = ({ foot, knee, turn, isRight, isBack, roll, level }: ILegPose) => {
  const { side, size } = turnedOf(turn);
  const inward = legIn(turn);
  const toe = isRight ? -side : side;
  const sole = shoeOf(size, toe, roll);
  const hip = { x: HIP.x + M.hipX * inward, y: HIP.y };
  const ankle = { x: ANKLE.x + M.ax * inward + foot.x + sole.ankle.x, y: ANKLE.y + foot.y + footShift(turn, isRight, isBack).y + sole.ankle.y };
  const lift = Math.max(0, ANKLE.y - ankle.y);
  const [dx, dy] = [ankle.x - hip.x, ankle.y - hip.y];
  const far = Math.hypot(dx, dy);
  const isStraight = far >= THIGH + SHIN;
  const along = isStraight ? (far * THIGH) / (THIGH + SHIN) : clamp((THIGH ** 2 + far ** 2 - SHIN ** 2) / (2 * far), 0, THIGH);
  const out = isStraight ? 0 : Math.sqrt(THIGH ** 2 - along ** 2) * Math.sign(knee);
  const aside = { x: hip.x + (dx * along + dy * out) / far, y: hip.y + (dy * along - dx * out) / far };
  const ahead = { x: KNEE.x + M.kx * inward + foot.x * (THIGH / (THIGH + SHIN)) - lift * KNEE_OUT, y: KNEE.y + (ankle.y - ANKLE.y) * KNEE_UP };
  const bent = between(ahead, aside, Math.min(1, Math.abs(knee)));
  const thighLean = leanOf(hip, bent) - leanOf(HIP, KNEE);
  const shinLean = leanOf(bent, ankle) - leanOf(KNEE, ANKLE);
  const drop = shinLean * TOE_DROP * Math.min(1, Math.abs(knee)) * ramp(1, 8, lift) * (1 - size) + level * Math.min(1, size * 4);
  const [dropCos, dropSin] = [Math.cos(drop), Math.sin(drop)];
  const rowAt = perRow(y => {
    const thighAt = (y - HIP.y) / (KNEE.y - HIP.y);
    const shinAt = (y - KNEE.y) / (ANKLE.y - KNEE.y);
    const w = ramp(KNEE.y - KNEE_ROUND, KNEE.y + KNEE_ROUND, y);
    const lean = thighLean + (shinLean - thighLean) * w;
    return {
      rest: (y < KNEE.y ? between(HIP, KNEE, thighAt) : between(KNEE, ANKLE, shinAt)).x,
      bone: between(between(hip, bent, thighAt), between(bent, ankle, shinAt), w),
      cos: Math.cos(lean),
      sin: Math.sin(lean),
      shoe: ramp(ANKLE.y - 5, ANKLE.y + 1, y),
      shown: ramp(LEG_FROM, M.yc + 12, y),
    };
  });
  return (x: number, y: number, top: IPoint): IPoint => {
    const row = rowAt(y);
    if (row.shown === 0) return top;
    const across = x - row.rest;
    const leg = { x: row.bone.x + across * row.cos, y: row.bone.y + across * row.sin };
    if (row.shoe === 0) return between(top, leg, row.shown);
    const turned = sole.at(x - ANKLE.x, y - ANKLE.y);
    const [fx, fy] = [turned.x - sole.ankle.x, turned.y - sole.ankle.y];
    const shoe = { x: ankle.x + fx * dropCos - fy * dropSin, y: ankle.y + fx * dropSin + fy * dropCos };
    return between(top, between(leg, shoe, row.shoe), row.shown);
  };
};
/** 모자가 머리카락을 누르는 높이. 이 위의 뒷머리는 모자와 같이 움직인다 */
const HAT_BRIM = HEAD_CENTER.y - M.h * 0.12;

/** 다 돌아섰을 때 두 손으로 배 앞에 든 것이 도는 쪽으로 나가는 거리 */
const FRONT_AHEAD = 7;
/** 돌아선 몸의 치마와 긴 옷자락이 앞뒤로 벌어진 다리를 따라가는 정도 */
const TURNED_HEM = 0.85;
/** 두 손으로 물건을 든 먼 팔의 팔꿈치가 다 돌아섰을 때 안으로 들어가는 비율 */
const FAR_ELBOW = 0.95;
/** 목둘레는 목을 감싸고 있어서 가슴보다 덜 돈다. 그 비율이다 */
const COLLAR_TURN = 0.45;
/** 팔을 들 때 소매 밑이 당기는 옆선을 재는 높이. 겨드랑이에서 이만큼 아래다 */
const SIDE_BELOW = 13;
const mirrored = ({ x, y }: IPoint, isRight: boolean): IPoint => ({ x: isRight ? 200 - x : x, y });

/** 허리를 밀고 숙이고 숨 쉬는 것과 잡아당긴 것, 선 떨림을 얹어 화면에 놓는다. 몸에 붙은 부위는 모두 마지막에 이것을 거친다 */
const settlerOf = (pose: IPose, place: IPlace, { isStanding, isBowed, boil }: { isStanding: boolean; isBowed: boolean; boil: number }) => {
  const cos = Math.cos(place.angle) * place.scale;
  const sin = Math.sin(place.angle) * place.scale;
  const boilAt = Math.floor(pose.time * 7) * 2.4;
  return (restX: number, restY: number, atX: number, atY: number, out: IPoint) => {
    let x = atX;
    let y = atY;
    if (isStanding) {
      const above = aboveWaist(y);
      x += pose.bend * above;
      y += pose.bow * (isBowed ? 1 : above) - pose.breath * above;
    }
    for (const pull of pose.pulls) {
      const d = ((x - pull.x) ** 2 + (y - pull.y) ** 2) / (pull.reach * pull.reach);
      const g = Math.exp(-d);
      x += pull.dx * g;
      y += pull.dy * g;
    }
    if (boil > 0) {
      x += Math.sin(restX * 0.23 + restY * 0.31 + boilAt) * boil;
      y += Math.sin(restY * 0.27 - restX * 0.19 + boilAt * 1.7) * boil;
    }
    const lx = (x - place.anchorX) * place.stretchX;
    const ly = (y - place.anchorY) * place.stretchY;
    out.x = place.x + lx * cos - ly * sin;
    out.y = place.y + lx * sin + ly * cos;
  };
};

/** 그 높이의 몸통이 돌아간 만큼 x를 옮기는 함수 */
const turnerOf = (girth: IGirth, pose: IPose, hipTurn: number, isBack: boolean) => {
  // 등은 몸이 향하는 쪽의 반대로 밀린다.
  const way = isBack ? -1 : 1;
  const [chest, hips] = [turnedOf((pose.turn + pose.twist) * way), turnedOf(hipTurn * way)];
  const rowAt = perRow(y => {
    const collar = COLLAR_TURN + (1 - COLLAR_TURN) * ramp(M.ys - 2, M.ys + 14, y);
    return { half: halfAt(girth, y), up: ramp(M.yh, M.ys + 10, y), chest: { slim: chest.slim, shift: chest.shift * collar } };
  });
  return (x: number, y: number) => {
    const row = rowAt(y);
    const low = aroundBody(x, row.half, hips);
    return low + (aroundBody(x, row.half, row.chest) - low) * row.up;
  };
};
/** 앉거나 꿇은 채 다 돌았을 때 무릎이 도는 쪽으로 가는 거리와, 발이 그보다 덜 가는 비율 */
const LAP_TURN = 6.5;
const LAP_FOOT = 0.5;
/** 어깨와 골반이 따로 돈다. 앉거나 꿇은 하체는 접어 둔 그림이 정면뿐이라 돌리지 않는다 */
const hipTurnOf = (pose: IPose) => (pose.turn - pose.twist) * (1 - Math.max(clamp(pose.sit, 0, 1), clamp(pose.kneel, 0, 1)));
/** 고개를 돌릴 때 가슴이 조금 따라가는 거리 */
const chestYawOf = (pose: IPose, isBack: boolean) => {
  const upAt = perRow(y => ramp(M.yc - 4, M.ys + 2, y));
  return (x: number, y: number) => pose.yaw * (isBack ? -1.6 : 1.6) * Math.sqrt(Math.max(0, 1 - ((x - 100) / (M.sw * 1.2)) ** 2)) * upAt(y);
};

/** 두 손으로 든 것이 놓이는 거리. 가슴이나 입 앞에 있어서 도는 쪽으로 나간다 */
const bothShiftOf = (figure: IFigure, pose: IPose): IPoint | undefined => {
  if (figure.arms[0] !== "front" && figure.arms[0] !== "nibble") return undefined;
  const { x, y } = liftOfBoth(pose);
  const chest = turnedOf(pose.turn + pose.twist);
  return { x: x + (figure.isNibbling ? aroundHead("mouth", 100, MOUTH_Y, turnedOf(pose.turn + pose.headTurn)) - 100 : chest.side * chest.size * FRONT_AHEAD), y };
};

/** 두 손으로 든 것과 거기에 붙은 주먹을 같이 키우고 줄이는 배율. 먹는 것은 따로 줄어들어서 주먹의 크기와 자리가 그대로다 */
const frontScaleOf = (figure: IFigure, pose: IPose) => (figure.isNibbling ? 1 : clamp(pose.itemScale, FRONT_SCALE[0], FRONT_SCALE[1]));
/** 두 손으로 든 것이 옮겨 가면 팔꿈치가 따라가는 정도 */
const BOTH_ELBOW = { x: 0.45, y: 0.35 };

/** 주먹을 물건과 함께 그리는 팔에서 손목부터 주먹 가운데까지의 거리 */
const FIST_LONG = Math.hypot(HANDS.hold.x - ARM_POSES.hold.wrist[0], HANDS.hold.y - ARM_POSES.hold.wrist[1]);

/** 몸이 다 돌았을 때 물건을 든 가까운 손이 도는 쪽으로 나오는 거리. 정면에서는 손이 어깨 바깥에 있어서 그대로 두면 물건이 등 뒤에 온다 */
const HOLD_AHEAD = { x: 43, y: 6 };
/** 그때 팔꿈치가 손을 따라 나오는 정도 */
const HOLD_ELBOW = 0.5;
/** 그때 물건을 앞으로 기울이는 각(rad). 바깥으로 기울여 그린 물건이 얼굴을 가리지 않게 한다 */
const HOLD_TILT = 0.4;
/** 왼팔 좌표로 잰다. 안쪽이 양수다 */
const holdAheadOf = (pose: IPose, isRight: boolean): IPoint => {
  const size = clamp((pose.turn + pose.twist) * (isRight ? -1 : 1), 0, 1);
  return { x: HOLD_AHEAD.x * size, y: HOLD_AHEAD.y * size };
};

/** 앞뒤가 바뀐 먼 팔이 몸 뒤의 모양으로 다 옮겨 갈 때까지 더 도는 정도 */
const FAR_SPAN = 0.4;

/** 이 자세의 팔 한쪽. 왼팔 좌표로 잰다 */
export const armOf = (figure: IFigure, pose: IPose, isRight: boolean): IArm | undefined => {
  const { limb } = figure;
  if (!limb) return undefined;
  const { turn, inward, hang, isFar: isAway } = armTurnOf(pose, isRight, figure.isBack);
  // 먼 팔도 몸 앞에 그릴 때는 어깨의 솔기에서 시작한다. 몸 뒤로 간 뿌리는 몸판이 가리는 것을 믿고 어깨 관절까지 들어와 있다.
  const isFar = isAway && isArmBehind(figure, pose, isRight);
  const kind = figure.arms[isRight ? 1 : 0];
  const shoulder = { x: SHOULDER.x + inward, y: SHOULDER.y };
  const [angle, reach, fold, fore, grip] = isRight ? [pose.armR, pose.reachR, pose.foldR, pose.foreR, pose.gripR] : [pose.armL, pose.reachL, pose.foldL, pose.foreL, pose.gripL];
  const raise = Math.min(ARM_LIMIT, angle) - hang;
  const size = Math.min(1, Math.abs(turn));
  const away = isFar ? ramp(TURN_SWAP, TURN_SWAP + FAR_SPAN, Math.abs(pose.turn)) : 0;
  const bonesOf = () => {
    if (kind === "down") return downBones(shoulder, raise, reach, fold, fore, grip, turn);
    const rest = { shoulder: SHOULDER, elbow: { x: ARM_POSES[kind].elbow[0], y: ARM_POSES[kind].elbow[1] }, wrist: HANDS[kind] };
    const both = bothShiftOf(figure, pose);
    const held = frontScaleOf(figure, pose);
    const fist = both ? { x: FRONT_CENTER.x + (rest.wrist.x - FRONT_CENTER.x) * held + (isRight ? -both.x : both.x), y: FRONT_CENTER.y + (rest.wrist.y - FRONT_CENTER.y) * held + both.y } : liftedAt(rest.wrist.x, rest.wrist.y, rest.wrist, raise, reach, fold, fore, grip, turn);
    if (!both) fist.x += inward;
    // 가슴이나 입 앞에서 짧아 보이는 아래팔은 길이를 지켜 굽히면 손을 조금만 들어도 팔꿈치가 몸 가운데로 말려 든다.
    const elbow = both ? { x: rest.elbow.x + (fist.x - rest.wrist.x + inward) * BOTH_ELBOW.x, y: rest.elbow.y + (fist.y - rest.wrist.y) * BOTH_ELBOW.y } : elbowFor(shoulder, fist, rest);
    if (isFar) {
      // 먼 팔은 몸 너머에 있어서 밖으로 벌린 팔꿈치가 거의 보이지 않는다.
      const line = shoulder.x + (fist.x - shoulder.x) * clamp((elbow.y - shoulder.y) / (fist.y - shoulder.y || 1), 0, 1);
      elbow.x = line + (elbow.x - line) * (1 - FAR_ELBOW * away);
    }
    if (!both) {
      const ahead = holdAheadOf(pose, isRight);
      fist.x += ahead.x;
      fist.y += ahead.y;
      elbow.x += ahead.x * HOLD_ELBOW;
    }
    const long = Math.hypot(fist.x - elbow.x, fist.y - elbow.y) || 1;
    return heldBones(shoulder, elbow, { x: fist.x + ((elbow.x - fist.x) * FIST_LONG) / long, y: fist.y + ((elbow.y - fist.y) * FIST_LONG) / long });
  };
  const turner = turn === 0 && pose.turn === 0 ? undefined : turnerOf(figure.girths().torso, pose, hipTurnOf(pose), figure.isBack);
  const chestYaw = chestYawOf(pose, figure.isBack);
  const placed = (point: IPoint): IPoint => {
    const own = isRight ? 200 - point.x : point.x;
    const turned = turner ? turner(own, point.y) : own;
    const x = turned + chestYaw(turned, point.y);
    return { x: isRight ? 200 - x : x, y: point.y };
  };
  const waist = limb.hole.pit.y + SIDE_BELOW;
  const side = placed({ x: 100 - halfAt(figure.girths().torso, waist), y: waist });
  const bones = { ...bonesOf(), elbow: limb.elbow };
  return { limb, bones, hasHand: kind === "down", root: rootOf(limb, bones, { hole: { top: placed(limb.hole.top), pit: placed(limb.hole.pit) }, side: shoulder.x - side.x, size, isFar: !!isFar, away }) };
};

/** 쉬는 왼팔의 (along, across)를 화면에 놓는다. 오른팔도 같은 값을 받는다 */
export const armPlacer = (pose: IPose, place: IPlace, isRight: boolean) => {
  const settle = settlerOf(pose, place, { isStanding: true, isBowed: true, boil: pose.boil * 0.6 });
  return ({ x, y }: IPoint, out: IPoint) => settle(isRight ? 200 - x : x, y, isRight ? 200 - x : x, y, out);
};

/** 눈동자가 가장 멀리 쏠리는 거리. 눈 너비와 눈 높이를 1로 잡는다 */
const GAZE_REACH = [0.19, 0.16] as const;
/** 눈동자는 모양을 지킨 채 옮기고, 눈의 테두리에 가까울수록 덜 옮겨서 눈매는 그대로 남긴다 */
const within = (full: number, edge: number, v: number) => clamp((edge - Math.abs(v)) / (edge - full), 0, 1);
/** 눈 한 점을 눈길과 눈웃음에 맞춰 옮긴다 */
const gazedAt = ({ gazeX, gazeY, squint }: IPose, x: number, y: number): IPoint => {
  const u = (x - CX - (x < CX ? -M.ecx : M.ecx)) / M.ew;
  const v = (y - EYE_Y) / M.eh;
  const k = within(0.29, 0.54, u) * within(0.32, 0.6, v);
  return { x: x + gazeX * GAZE_REACH[0] * M.ew * k, y: y + (gazeY * GAZE_REACH[1] * k - Math.max(0, v) * 0.5 * squint) * M.eh };
};
/** 눈썹 안쪽 끝은 바깥쪽보다 더 오르내린다 */
const browedAt = ({ browUp, browIn }: IPose, x: number, y: number) => y - (browUp + browIn * clamp(0.5 - (Math.abs(x - CX) - M.ecx) / M.ew, 0, 1)) * M.eh;
/** 미소는 입꼬리로 갈수록 더 올라간다 */
const GRIN = { half: M.a * 0.085, up: 0.95, wide: 0.22 };

/** 부위의 제어점을 자세에 맞춰 옮긴 뒤 화면에 놓는다 */
export const warpOf = (part: string, figure: IFigure, pose: IPose, place: IPlace): TWarp => {
  const isHead = HEAD_PARTS.has(part) && !figure.isCollapsed;
  // 뒤통수는 고개를 돌리는 쪽의 반대로 밀린다.
  const depth = (DEPTH[part] ?? 0) * (figure.isBack ? -1 : 1);
  const tiltCos = Math.cos(pose.tilt);
  const tiltSin = Math.sin(pose.tilt);
  const isBackHair = part === "hair-back" || part === "hair-tie";
  const isEar = part === "ear" || part === "ear-l" || part === "ear-r";
  const isSat = part.startsWith("sat");
  const isKnelt = part.startsWith("knelt");
  const isLeg = part === "leg-l" || part === "leg-r" || part === "sat-l" || part === "sat-r";
  const isArm = part === "arm-l" || part === "arm-r";
  const isHeld = part === "held-l" || part === "held-r";
  const isRight = part === "arm-r" || part === "held-r";
  const isRightSide = part.endsWith("-r");
  const isFace = part === "eye" || part === "eye-line" || part === "brow" || part === "mouth";
  const isHalf = part === "bottom-l" || part === "bottom-r";
  const isBottom = part === "bottom" || part === "sat-bottom" || isHalf;
  const isCloth = part === "torso" || part === "bottom" || isHalf;
  const kneel = clamp(pose.kneel, 0, 1);
  const folds = pose.sit > 0 || kneel > 0 ? figure.folds[part] : undefined;
  const chestTurn = pose.turn + pose.twist;
  const hipTurn = hipTurnOf(pose);
  const isTurned = (chestTurn !== 0 || hipTurn !== 0) && !figure.isCollapsed;
  const [hips, heading] = [turnedOf(hipTurn), turnedOf(pose.turn + pose.headTurn)];
  const isTorso = part === "torso" || part.endsWith("-torso");
  const isWorn = isCloth || isTorso || part.endsWith("-bottom");
  const turnedX = isTurned && (isCloth || part === "neck") ? turnerOf(figure.girths()[isCloth && part !== "torso" ? "bottom" : "torso"], pose, hipTurn, figure.isBack) : (x: number) => x;
  const chestYaw = chestYawOf(pose, figure.isBack);
  const arm = isArm && !figure.isCollapsed ? armOf(figure, pose, isRight)! : undefined;
  /** 몸판을 당기는 두 팔 */
  const pullers = isTorso && !figure.isCollapsed ? { left: armOf(figure, pose, false)!, right: armOf(figure, pose, true)! } : undefined;
  const armTurn = armTurnOf(pose, isRight);
  const hand = HANDS[figure.arms[isRight ? 1 : 0]];
  const both = bothShiftOf(figure, pose);
  const ahead = holdAheadOf(pose, isRight);
  const armAngle = both ? 0 : Math.min(ARM_LIMIT, isRight ? pose.armR : pose.armL) - armTurn.hang;
  const [reach, fold, fore, grip] = both ? [1, 0, 0, 0] : isRight ? [pose.reachR, pose.foldR, pose.foreR, pose.gripR] : [pose.reachL, pose.foldL, pose.foreL, pose.gripL];
  /** 숙일 때 눌리지 않고 어깨와 같이 통째로 내려오는 부위 */
  const isBowed = isArm || isHeld || isHead || part === "neck" || part === "front" || part === "food";
  const itemAngle = (isRight ? pose.itemR : pose.itemL) + armAngle * ITEM_FOLLOW + (ahead.x / HOLD_AHEAD.x) * HOLD_TILT;
  const itemCos = Math.cos(itemAngle);
  const itemSin = Math.sin(itemAngle);
  const gathered = legIn(hipTurn);
  const movedLegs = [
    legOf({ foot: pose.legL, knee: pose.kneeL, turn: hipTurn, isRight: false, isBack: figure.isBack, roll: pose.rollL, level: -place.angle }),
    legOf({ foot: { x: -pose.legR.x, y: pose.legR.y }, knee: -pose.kneeR, turn: hipTurn, isRight: true, isBack: figure.isBack, roll: pose.rollR, level: place.angle }),
  ] as const;
  /** 그 자리의 점이 한쪽 다리를 따라 옮겨 가는 거리. 앉으면 허벅지가 이쪽을 향해서 무릎을 굽히지 않고 발만큼 통째로 옮긴다 */
  const shiftOf = (isRightLeg: boolean, x: number, y: number): IPoint => {
    const foot = isRightLeg ? pose.legR : pose.legL;
    const w = ramp(LEG_FROM, isSat ? seatedY(GROUND - 8) : GROUND - 8, y);
    const seated = { x: foot.x * w, y: foot.y * w };
    if (isSat) return seated;
    const restX = isRightLeg ? 200 - x : x;
    const topX = !isTurned ? restX : isBottom ? (isRightLeg ? 200 - turnedX(x, y) : turnedX(x, y)) : restX + M.hipX * gathered;
    const moved = movedLegs[isRightLeg ? 1 : 0](restX, y, { x: topX, y });
    return between({ x: (isRightLeg ? 200 - moved.x : moved.x) - x, y: moved.y - y }, seated, clamp(pose.sit, 0, 1));
  };
  /** 옷자락이 따라갈 두 다리의 자리와 자락이 따라가는 정도 */
  const hemAt = perRow(y => {
    const [left, right] = [shiftOf(false, KNEE.x, y), shiftOf(true, 200 - KNEE.x, y)];
    const hem = HEM_FOLLOW[0] + (HEM_FOLLOW[1] - HEM_FOLLOW[0]) * ramp(M.yk - 12, M.yk + 12, y);
    if (!isTurned) return { left, right, ahead: right, behind: left, hem };
    // 돌아서느라 가운데로 모인 것은 빼고 걸음으로 벌어진 것만 본다. 앞선 다리는 앞자락을, 뒤에 남은 다리는 뒷자락을 민다.
    left.x -= M.kx * gathered;
    right.x += M.kx * gathered;
    const [ahead, behind] = left.x * hips.side > right.x * hips.side ? [left, right] : [right, left];
    // 허리는 몸통을 따라 이미 돌았으니 그 아래 자락만 다리에 밀린다.
    return { left, right, ahead, behind, hem: hem + (TURNED_HEM * ramp(M.yc - 6, M.yc + 22, y) - hem) * hips.size };
  });
  const crotchY = isSat ? seatedY(CROTCH_Y) : CROTCH_Y;
  const lap = isLeg || isWorn || isBottom || isKnelt ? clamp(pose.turn, -1, 1) * LAP_TURN * Math.max(clamp(pose.sit, 0, 1), kneel) : 0;
  const lapY = seatedY(M.yk) + (GROUND - KNEEL_DROP - seatedY(M.yk)) * kneel;
  const lapAt = perRow(y => lap * ramp(M.yh - 6, lapY, y) * (1 - LAP_FOOT * ramp(lapY, GROUND - SEAT_DROP, y)));
  const settle = settlerOf(pose, place, { isStanding: !figure.isCollapsed, isBowed, boil: STILL_PARTS.has(part) ? 0 : pose.boil * 0.6 });

  return (restX, restY, out) => {
    let x = restX;
    let y = restY;
    if (!figure.isCollapsed) {
      if (isArm) ({ x, y } = mirrored(armAt(arm!, ...alongOf(isRight ? 200 - x : x, y)), isRight));
      else if (isHeld) {
        if (isRight) x = 200 - x;
        // 물건은 손을 따라 옮겨 가기만 하고 거의 세워 둔다.
        const ix = (x - hand.x) * pose.itemScale;
        const iy = (y - hand.y) * pose.itemScale;
        ({ x, y } = liftedAt(hand.x, hand.y, hand, armAngle, reach, fold, fore, grip, chestTurn));
        x += armTurn.inward + ahead.x + ix * itemCos - iy * itemSin;
        y += ahead.y + ix * itemSin + iy * itemCos;
        if (isRight) x = 200 - x;
      } else if (isLeg || (isBottom && !figure.isSkirt)) {
        const isRightLeg = isLeg || isHalf ? isRightSide : x > 100;
        // 바지는 한 장이라 가랑이 위에서 두 다리의 움직임을 섞어야 가운데 솔기가 벌어지지 않는다.
        const joined = isLeg ? 0 : 0.5 * ramp(12, 0, Math.abs(x - 100)) * ramp(crotchY + 9, crotchY, y);
        const own = shiftOf(isRightLeg, x, y);
        const moved = joined > 0 ? between(own, shiftOf(!isRightLeg, x, y), joined) : own;
        x += moved.x;
        y += moved.y;
      } else if (isCloth && y > LEG_FROM) {
        const { left, right, ahead, behind, hem } = hemAt(y);
        let moved = between(left, right, ramp(86, 114, x));
        if (isTurned) {
          moved = between(moved, between(behind, ahead, ramp(-14, 14, (x - 100) * hips.side)), hips.size);
          x = turnedX(x, y);
        }
        const follow = hem * (1 - clamp(pose.sit, 0, 1)) * (1 - kneel);
        x += moved.x * follow;
        y += moved.y * follow * 0.6;
      } else if (isCloth && isTurned) x = turnedX(x, y);
      // 목의 밑동은 가슴과 같이 좁아져야 어깨 밖으로 나오지 않는다.
      else if (part === "neck" && isTurned) x += (turnedX(x, y) - x) * ramp(M.ys - M.nl, M.ys, y);
      else if (part === "food") {
        x = FOOD_CENTER.x + (x - FOOD_CENTER.x) * pose.itemScale + pose.yaw * TURN * depth;
        y = FOOD_CENTER.y + (y - FOOD_CENTER.y) * pose.itemScale;
      } else if (part === "effect") {
        const side = x < 100 ? -1 : 1;
        y += Math.sin(pose.time * 3.2 + side);
        x += Math.sin(pose.time * 2.3 + side) * 0.55;
      } else if (part === "back-effect") {
        const up = ramp(FIRE_BASE, FIRE_BASE - 64, y);
        x += Math.sin(pose.time * 9 + y * 0.16) * 3 * up;
        y -= (Math.sin(pose.time * 13 + x * 0.2) + 1) * 2.6 * up;
      }
      if (both && (part === "front" || part === "food")) {
        if (part === "front") {
          const scale = frontScaleOf(figure, pose);
          x = FRONT_CENTER.x + (x - FRONT_CENTER.x) * scale;
          y = FRONT_CENTER.y + (y - FRONT_CENTER.y) * scale;
        }
        x += both.x;
        y += both.y;
      }
      if (folds) {
        const side = part === "leg-l" || (isCloth && x < CX) ? -1 : 1;
        const seat = folds.sit(x, y, side);
        const floor = kneel > 0 ? folds.kneel(x, y, side) : seat;
        x += (seat.x - x) * pose.sit * (1 - kneel) + (floor.x - x) * kneel;
        y += (seat.y - y) * pose.sit * (1 - kneel) + (floor.y - y) * kneel;
      }
      // 앉은 다리는 정면 그림뿐이라, 이쪽으로 나온 무릎을 도는 쪽으로 보내서 허벅지가 비스듬히 놓인 것처럼 보인다.
      if (lap !== 0) x += lapAt(y);
      if (isWorn) {
        // 꿇은 자락은 바닥과 무릎에 눌려서 흔들리지 않는다.
        const sway = isKnelt ? 0 : isSat ? ramp(M.yh + 3, seatedY(M.yk - 8), restY) : ramp(M.yh + 3, M.yk - 8, restY) * (1 - kneel);
        if (figure.isSkirt || isTorso) x += pose.skirt * 0.6 * sway;
        x += chestYaw(x, y);
      }
      if (pullers) {
        const [left, right] = [pullOf(pullers.left, restX, restY), pullOf(pullers.right, 200 - restX, restY)];
        x = x + left.x - right.x;
        y = y + left.y + right.y;
      }
      if (part === "neck") {
        // 목은 턱 밑에서는 머리를, 어깨에서는 몸을 따라가야 고개를 기울여도 끊기지 않는다.
        const up = ramp(M.ys + 1, M.chin, y);
        const hx = x - NECK.x;
        const hy = y - NECK.y;
        x += (NECK.x + hx * tiltCos - hy * tiltSin + pose.headX + headAhead(heading) - x) * up;
        y += (NECK.y + hx * tiltSin + hy * tiltCos + pose.headY - y) * up;
      }
      if (part === "eye") ({ x, y } = gazedAt(pose, x, y));
      else if (part === "brow") y = browedAt(pose, x, y);
      else if (part === "cheek") y -= pose.squint;
      else if (part === "mouth") {
        y -= pose.grin * GRIN.up * Math.min(2, ((x - CX) / GRIN.half) ** 2);
        x = CX + (x - CX) * (1 + GRIN.wide * pose.grin) * pose.mouthWide;
      }
      if (isHead) {
        if (isTurned) x = figure.isBack ? behindHead(part, x, y, heading, figure.showsEars) : aroundHead(part, x, y, heading);
        if (isEar && figure.isBack) x -= pose.yaw * 1.5;
        else if (isEar) x += (x < 100 ? Math.min(0, pose.yaw) * -3 : -Math.max(0, pose.yaw) * 3) + pose.yaw * 0.5;
        else {
          // 모자에 눌린 정수리 머리는 모자와 같이 밀려야 모자 밖으로 삐져나오지 않는다.
          const under = isBackHair && figure.isCovered ? ramp(HAT_BRIM + 12, HAT_BRIM, y) : 0;
          const front = bulge(x, y) * (depth + (DEPTH.hat! - depth) * under);
          if (part === "eye") y = EYE_Y + (y - EYE_Y) * pose.blink;
          else if (part === "eye-line") y = EYE_Y + (y - EYE_Y) * (1 + (pose.lidLine - 1) * within(0.7, 1, (y - EYE_Y) / M.eh));
          else if (part === "mouth") {
            y = MOUTH_Y + (y - MOUTH_Y) * pose.mouthOpen;
            x = 100 + (x - 100) * (1 + Math.max(0, pose.mouthOpen - 1) * 0.9);
          }
          // 옆을 볼수록 얼굴이 조금 좁아 보인다.
          if (isFace) x = 100 + (x - 100) * (1 - 0.07 * pose.yaw * pose.yaw);
          if (under > 0) {
            x = 100 + (x - 100) * (1 - 0.13 * under);
            y += Math.max(0, HAT_BRIM + 2 - y) * 0.5 * under;
          }
          x += pose.yaw * TURN * front;
          y += pose.pitch * NOD * front;
          if (part === "head") x += pose.yaw * ramp(M.chin - 15, M.chin, y);
        }
        if (isBackHair && pose.tuck !== 0) {
          const side = Math.sign(pose.tuck);
          const out = (x - HEAD_CENTER.x) * side - (part === "hair-tie" ? TUCK_TIE_WITHIN : TUCK_WITHIN);
          // 정수리 위로 묶은 머리는 상대 얼굴보다 높아서 그대로 둔다. 들이면 뿔처럼 찌그러진다.
          if (out > 0) x -= side * out * Math.min(1, Math.abs(pose.tuck)) * 0.9 * ramp(TUCK_FROM, TUCK_FROM + 10, y);
        }
        if (part === "hair-front" && pose.tuck !== 0) {
          const side = Math.sign(pose.tuck);
          const out = (x - HEAD_CENTER.x) * side - M.a;
          const k = Math.min(1, Math.abs(pose.tuck));
          if (out > 0) x -= side * out * k * 0.9 * ramp(TUCK_DRAPE_FROM, TUCK_DRAPE_FROM + 12, y);
          // 옆으로만 들이면 어깨 앞의 머리가 가는 줄 하나로 매달려 보여서, 턱 아래는 길이도 줄인다.
          y -= Math.max(0, y - M.chin + 4) * 0.95 * k * ramp(-M.a * 0.6, -M.a * 0.3, out);
        }
        if (isBackHair || part === "hair-rear") {
          const free = ramp(M.chin - 10, M.chin + 55, y) + ramp(13, 2, y) * 0.6;
          x += pose.hairX * free;
          y += pose.hairY * free;
        } else if (part === "hair-front") {
          // 어깨 앞으로 내려온 머리의 끝은 뒷머리의 끝과 같은 폭으로 흔들려야 둘이 벌어지지 않는다.
          const free = ramp(EYE_Y, M.chin + 15, y) * 0.8 + ramp(M.chin + 15, M.chin + 55, y) * 0.2 + ramp(14, 5, y) * 0.5;
          x += pose.hairX * free;
          y += pose.hairY * free;
        } else if (part === "hat") {
          const free = ramp(10, -6, y) * 0.8;
          x += pose.hairX * free;
          y += pose.hairY * free;
        }
        const hx = x - NECK.x;
        const hy = y - NECK.y;
        x = NECK.x + hx * tiltCos - hy * tiltSin + pose.headX;
        y = NECK.y + hx * tiltSin + hy * tiltCos + pose.headY;
      }
    }
    settle(restX, restY, x, y, out);
  };
};

/** 이보다 작은 조각은 머리 그늘을 받을 만한 면이 아니다 */
const BODY_AREA = 60;
/** 머리가 몸에(뒷모습에서는 뒷머리가 등에), 앞머리가 이마에 드리우는 그늘이 내려오는 폭과 색. GPU의 부위 그늘(gpu/figure.ts의 CASTS)과 맞춘다 */
const HEAD_CAST = 2.2;
const FRINGE_CAST = 1.8;
const HEAD_CAST_COLOR = "rgba(48, 38, 82, 0.14)";
const FRINGE_CAST_COLOR = "rgba(196, 98, 74, 0.2)";

const BITE_SCALE = 0.44;
/** 베어 문 자리. 한 입마다 음식 위쪽부터 동그랗게 비운다 */
export const BITES: readonly (readonly [number, number, number])[] = (
  [
    [-8, -27, 7],
    [5, -27, 7.5],
    [-2, -19, 7.5],
    [11, -18, 7.5],
    [-13, -17, 7.5],
    [4, -11, 8],
  ] as const
).map(([x, y, r]) => [100 + x * BITE_SCALE, NIBBLE_AT[1] + y * BITE_SCALE, r * BITE_SCALE] as const);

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

const movedBy = (path: Path2D, dx: number, dy: number) => {
  const moved = new Path2D();
  moved.addPath(path, new DOMMatrix([1, 0, 0, 1, dx, dy]));
  return moved;
};

/** 굵기가 바뀌는 데마다 나눠 긋는다 */
const drawStrokes = (ctx: CanvasRenderingContext2D, strokes: IStroke[], put: (point: IPoint, out: IPoint) => void, scale: number) => {
  ctx.lineCap = ctx.lineJoin = "round";
  for (const { points, widths, color, alpha } of strokes) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    const spots = points.map(point => {
      const out = { x: 0, y: 0 };
      put(point, out);
      return out;
    });
    for (let i = 1; i < spots.length; ) {
      const width = widths[i]!;
      ctx.beginPath();
      ctx.moveTo(spots[i - 1]!.x, spots[i - 1]!.y);
      while (i < spots.length && Math.abs(widths[i]! - width) < 0.01) {
        ctx.lineTo(spots[i]!.x, spots[i]!.y);
        i += 1;
      }
      ctx.lineWidth = width * scale;
      if (width > 0.02) ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
};

/** GPU를 못 쓰는 기기와 멈춘 그림의 안전망이다. 그려 넣은 그늘은 그림에 들어 있어서, 여기서는 머리와 앞머리가 드리우는 그늘만 얹는다 */
export const drawFigure = (ctx: CanvasRenderingContext2D, figure: IFigure, pose: IPose, place: IPlace, layer?: TClaspLayer) => {
  const { scale } = place;
  const isShown = isInClasp(figure, pose, layer);
  if ((layer === "far" || layer === "near") && !claspedArmOf(figure, pose, layer)) return;
  const inFront = frontArmsOf(figure, pose);
  const seated = seatedPartsOf(figure, pose);

  let headPath: Path2D | undefined;
  const bodyPaths: Path2D[] = [];

  const drawGroup = ({ part, inks }: IFigure["groups"][number]) => {
    const isShut = part === "eye" && pose.blink < LID_AT;
    const warp = warpOf(isShut ? "eye-line" : part, figure, pose, place);
    const drawn = (isShut ? figure.lids : inks).map(ink => ({ ink, path: pathOf(ink, warp) }));

    if (part === "hair-rear" || part === "hood-rear") {
      ctx.save();
      const [body, hair] = [new Path2D(), new Path2D()];
      for (const path of bodyPaths) body.addPath(path);
      for (const { ink, path } of drawn) if (ink.fill && !ink.clip) hair.addPath(movedBy(path, 0, HEAD_CAST * scale));
      ctx.clip(body);
      ctx.fillStyle = HEAD_CAST_COLOR;
      ctx.fill(hair);
      ctx.restore();
    }
    if (part === "head" && figure.head) {
      // 몸통과 목을 다 그린 뒤, 머리를 그리기 전에 얹는다.
      ctx.save();
      const body = new Path2D();
      for (const path of bodyPaths) body.addPath(path);
      ctx.clip(body);
      ctx.fillStyle = HEAD_CAST_COLOR;
      ctx.fill(movedBy(pathOf(figure.head, warp), 0, HEAD_CAST * scale));
      ctx.restore();
    }

    ctx.save();
    if (part === "cheek" && headPath) ctx.clip(headPath);
    if (part === "food") clipBites(ctx, pose.bites, warp, scale);

    if ((part === "hair-front" || part === "hood-front") && headPath) {
      // 무늬와 윤기는 머리카락 면 안에 잘라 그린 것이라 그늘의 모양으로 치지 않는다.
      const shadow = new Path2D();
      for (const { ink, path } of drawn) if (ink.fill && !ink.clip && ink.fillOpacity > 0.9) shadow.addPath(movedBy(path, 0.5 * scale, FRINGE_CAST * scale));
      ctx.save();
      ctx.clip(headPath);
      ctx.fillStyle = FRINGE_CAST_COLOR;
      ctx.fill(shadow, "nonzero");
      ctx.restore();
    }

    const clipTo = createClipper(ctx, warp);
    for (const { ink, path } of drawn) {
      clipTo(ink.clip);
      fillInk(ctx, ink, path);
      strokeInk(ctx, ink, path, scale);
    }
    clipTo(undefined);
    ctx.restore();

    if (part === "head") headPath = drawn[0]?.path;
    if (part.endsWith("torso") || part === "neck") for (const { ink, path } of drawn) if (ink.fill && !ink.clip && ink.area > BODY_AREA) bodyPaths.push(path);
  };

  const drawHeld = ({ inks, warp }: IHeldPiece) => {
    ctx.save();
    const clipTo = createClipper(ctx, warp);
    for (const ink of inks) {
      const path = pathOf(ink, warp);
      clipTo(ink.clip);
      fillInk(ctx, ink, path);
      strokeInk(ctx, ink, path, scale);
    }
    clipTo(undefined);
    ctx.restore();
  };
  const [left, right] = [armOf(figure, pose, false), armOf(figure, pose, true)];
  const drawLimb = (arm: IArm, isRight: boolean) => {
    const putArm = armPlacer(pose, place, isRight);
    const warp: TWarp = (x, y, out) => putArm(armAt(arm, ...alongOf(x, y)), out);
    const fillAll = () => {
      const clipTo = createClipper(ctx, warp);
      for (const ink of arm.limb.inks) {
        if (ink.material === "hand" && !arm.hasHand) continue;
        const path = pathOf(ink, warp);
        clipTo(ink.clip);
        fillInk(ctx, ink, path);
        strokeInk(ctx, ink, path, scale);
        if (ink.fill && !ink.clip && ink.area > BODY_AREA) bodyPaths.push(path);
      }
      clipTo(undefined);
    };
    const { side, seam, upper, fore } = strokesOf(arm);
    ctx.save();
    drawStrokes(ctx, side, putArm, scale);
    fillAll();
    drawStrokes(ctx, isArmBehind(figure, pose, isRight) ? upper : [...seam, ...upper], putArm, scale);
    if (isOverlapped(arm)) {
      ctx.save();
      const shape = new Path2D();
      for (const [n, point] of foreShapeOf(arm).entries()) {
        const at = { x: 0, y: 0 };
        putArm(point, at);
        if (n === 0) shape.moveTo(at.x, at.y);
        else shape.lineTo(at.x, at.y);
      }
      ctx.clip(shape);
      fillAll();
      ctx.restore();
    }
    drawStrokes(ctx, fore, putArm, scale);
    ctx.restore();
  };
  const drawArm = (part: string) => {
    const isRight = part === "arm-r";
    const arm = isRight ? right : left;
    const held = heldPiecesOf(figure, pose, place, part);
    for (const piece of held) if (piece.isUnder) drawHeld(piece);
    if (arm) drawLimb(arm, isRight);
    for (const piece of held) if (!piece.isUnder) drawHeld(piece);
  };

  let hasChest = false;
  for (const { at, ...group } of stackOf(figure, pose)) {
    if (!isShown(group.part)) continue;
    if (group.part === "arm-l" || group.part === "arm-r") {
      if (!inFront.includes(group.part)) drawArm(group.part);
      continue;
    }
    drawGroup((at === undefined ? undefined : seated.get(at)) ?? group);
    if (group.part !== "torso" || hasChest) continue;
    hasChest = true;
    for (const [arm, isRight] of [[left, false], [right, true]] as const) if (arm && isArmBehind(figure, pose, isRight)) drawStrokes(ctx, strokesOf(arm).seam, armPlacer(pose, place, isRight), scale);
  }
  for (const part of inFront) if (isShown(part)) drawArm(part);
  ctx.globalAlpha = 1;
};

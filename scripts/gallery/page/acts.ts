import { CHEER_VARIANTS, DUO_GAP, FIDGET_AFTER, FIDGET_SECONDS, HOP_BESIDE, ROUGH_LAND, LINK_GAP, strideSeconds, type IWorld, type TAct, type TActor } from "@/features/pet/actor";
import { CHEEK, CX, hy } from "@/features/pet/body.js";
import type { TPetAction } from "@/features/pet/api";
import type { IPoint } from "@/features/pet/ink";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { statureOf } from "@/features/pet/stature";
import { cellWidth, type IBoard } from "./board";
import { passTime, reseed, rest } from "./clock";
import { lifeClips } from "./life";
import { type TLooks, type TWho, wornLooks } from "./looks";
import { roomOf, type ICrop, type TStudio } from "./studio";
import { WORLD } from "./world";

/** 동작을 장면으로 만든다. 판에는 시간 순서로 늘어놓고, 움직임 보기(reel.ts)에서는 같은 장면을 실제 속도로 돌린다 */

/** 판 한 줄에 놓는 칸 수. 따로 정하지 않으면 동작마다 이만큼 찍는다 */
export const PER_ROW = 8;
export const TICK = 1 / 60;
const GROUND = 296;

type TPet = TStudio["pet"];

/** 한 동작을 처음부터 돌리는 장면 */
export interface IScene {
  /** frames장을 찍을 때(초) */
  timesFor: (frames: number) => number[];
  /** 처음부터 끝까지 한 번 보는 데 드는 시간(초) */
  seconds: number;
  /** 시작하고 지난 시간(초) */
  readonly time: number;
  /** 앱의 무대가 스스로 도는 장면이라, 멈춰 둔 시각도 같이 돌려야 한다 */
  usesClock: boolean;
  step: (dt: number) => void;
  /** into를 주면 새 canvas를 만들지 않고 거기에 그린다 */
  shoot: (into?: HTMLCanvasElement) => HTMLCanvasElement;
  close: () => void;
}

export interface IClip {
  id: string;
  label: string;
  /** --rows로 고를 때만 찍는다 */
  isExtra?: boolean;
  /** cell은 그림 한 칸의 폭(CSS px)이고 looks는 세울 차림이다 */
  open: (studio: TStudio, who: TWho, cell: number, looks?: TLooks) => IScene;
}

/** 같이 도는 장면들을 dt만큼 흐르게 한다 */
export const advance = (scenes: IScene[], dt: number) => {
  if (scenes.some(scene => scene.usesClock)) passTime(dt * 1000);
  for (const scene of scenes) scene.step(dt);
};

const secondsText = (seconds: number) => `${seconds.toFixed(2)}초`;

interface ISpan {
  times: IScene["timesFor"];
  seconds: number;
}
/** 처음과 끝을 넣어 고르게 나눈 때 */
const evenly = (seconds: number): ISpan => ({ seconds, times: frames => Array.from({ length: frames }, (_, i) => (seconds * i) / (frames - 1)) });
/** 빠르기가 붙은 뒤의 한 걸음을 나눈 때. 걸음의 빠르기는 actor.ts의 gait가 정한다. 움직임 보기에서는 걷기 시작해서 세 걸음까지 본다 */
const strideSpan = (pace: number, from = 0.7): ISpan => {
  const seconds = strideSeconds(pace);
  return { seconds: from + seconds * 3, times: frames => Array.from({ length: frames }, (_, i) => from + (seconds * i) / frames) };
};

type TCareAct = "eat" | "sleep" | "stroll" | "hug" | "pat" | "listen" | "love";
type TDuetAct = "embrace" | "kiss" | "blush" | "five" | "caress" | "petted";
/** 놀 것을 쓰는 안무(perform)는 장소가 있어야 해서 meets.ts의 meet-act 판에서 본다 */
type TSoloAct = Exclude<TAct, TCareAct | "full" | "savor" | "shy" | "bask" | TDuetAct | "perform">;

const createCast = (studio: TStudio) => {
  const marks = studio.pet.createMarks();
  const world: IWorld = { ...WORLD, emit: marks.emit };
  const faced = (spec: ICharacterSpec, actor: TActor): ICharacterSpec => {
    const look = actor.wear({ ...spec, name: "", ...(actor.face ? studio.pet.FACES[actor.face] : {}), ...(actor.isDuet ? studio.pet.EMPTY_HANDS : {}) }, actor.face);
    return actor.isBack ? studio.pet.rearOf(look) : look;
  };
  return { marks, world, faced };
};

/** 뛰기 전에 납작해질 때 양갈래가 옆으로 가장 멀리 나간다 */
const SOLO_CROP: ICrop = { left: 134, top: 70, width: 232, height: 242 };
/** 들어 올리거나 던지면 머리 위로 한참 올라간다 */
const TOUCH_CROP: ICrop = { left: 110, top: 0, width: 280, height: 312 };

type TDuring = (actor: TActor, time: number, world: IWorld) => void;

interface ISoloRow {
  id: string;
  label: string;
  span: (actor: TActor) => ISpan;
  start: (actor: TActor) => void;
  /** 손가락으로 만지는 것처럼, 도는 동안 프레임마다 더 할 일을 만든다 */
  touch?: () => TDuring;
  x?: number;
  /** 서 있는 바닥의 앞뒤 자리 */
  from?: number;
  /** 바닥에 찬 물의 깊이 */
  depth?: number;
  crop?: ICrop;
  /** 앱에서 이 동작을 할 때 짓고 있는 얼굴 */
  look?: Partial<ICharacterSpec>;
  /** 카메라가 캐릭터를 따라간다 */
  follows?: boolean;
  /** 만나기처럼 화면 안쪽으로 걸을 때 뒷모습으로 그린다 */
  showsBack?: boolean;
  /** 스스로 다음에 할 일을 고르게 둔다 */
  isFree?: boolean;
}

const soloClip = ({ id, label, start, span, touch, x = 250, from = GROUND, depth, crop: view = SOLO_CROP, look, follows, showsBack, isFree }: ISoloRow): IClip => ({
  id,
  label,
  open(studio, who, cell, looks = wornLooks(who)) {
    const ratio = (cell * devicePixelRatio) / view.width;
    reseed();
    const { marks, world, faced } = createCast(studio);
    if (depth) world.depthAt = () => depth;
    world.showsBack = showsBack;
    const actor = studio.pet.createActor({ x, ground: from });
    actor.setStature(statureOf(looks[who].height));
    actor.setDriven(!isFree);
    actor.update(TICK, world);
    start(actor);
    const room = roomOf(studio, { ...view, left: -20, width: 760 }, ratio);
    const during = touch?.();
    const { times, seconds } = span(actor);
    let time = 0;
    return {
      timesFor: times,
      seconds,
      usesClock: false,
      get time() {
        return time;
      },
      step(dt) {
        time += dt;
        during?.(actor, time, world);
        actor.update(dt, world);
        marks.update(dt);
      },
      shoot(into) {
        const crop = follows ? { ...view, left: (touch ? actor.place.x : actor.x) - view.width / 2 } : view;
        return studio.shoot(crop, ratio, { actor, room, marks, spec: faced({ ...looks[who], ...look }, actor), time, isStill: false }, into);
      },
      close() {},
    };
  },
});

const SOLO: Record<TSoloAct, string> = {
  wave: "손 흔들기",
  hop: "폴짝",
  dance: "춤",
  cheer: "만세",
  show: "새 옷 보여 주기",
  land: "착지",
  yawn: "하품",
  look: "두리번",
  sit: "앉기",
  hungry: "배고픔",
  sulk: "삐짐",
  admire: "구경",
  stroke: "만지기",
  reach: "손 뻗기",
};

/** 만나기의 놀 것 대신 손을 뻗어 볼 자리(캐릭터 그림판). 고양이 머리와 나무줄기쯤이다 */
const AIM: Partial<Record<TSoloAct, readonly [x: number, y: number]>> = { stroke: [160, 118], reach: [166, 70] };

const lookOf = (pet: TPet, act: TSoloAct) => {
  const gauge = { hungry: "fullness", sulk: "happiness" }[act as string];
  return pet.GAUGES.find(({ key }) => key === gauge)?.face;
};

const soloRowOf = (pet: TPet, act: TSoloAct): ISoloRow =>
  act === "sit"
    ? // 바닥에 앉았다가 일어나는 것까지 본다. 앉는 높이는 petStage의 FLOOR_SEAT다.
      { id: act, label: `${SOLO[act]} sit`, start: actor => actor.sitAt({ x: 250, ground: GROUND, lift: -9 }, 1.8), span: () => evenly(3.6) }
    : { id: act, label: `${SOLO[act]} ${act}`, look: lookOf(pet, act), start: actor => actor.begin(act, undefined, 1, undefined, onFigure(...AIM[act] ?? [100, 211])), span: actor => evenly(actor.actLeft) };

const moodClips = (pet: TPet) => [
  ...(["wave", "hop", "dance", "cheer", "show", "land"] as const).map(act => soloClip(soloRowOf(pet, act))),
  soloClip({ id: "beside-hop", label: "상대 곁에서 그쪽 팔을 접는 폴짝", start: actor => actor.begin("hop", undefined, 1, undefined, undefined, HOP_BESIDE), span: actor => evenly(actor.actLeft) }),
  ...Array.from({ length: CHEER_VARIANTS - 1 }, (_, i) =>
    soloClip({ ...soloRowOf(pet, "cheer"), id: `cheer${i + 1}`, label: `만세 cheer ${i + 1}`, start: actor => actor.begin("cheer", undefined, 1, undefined, undefined, i + 1) }),
  ),
  soloClip({ id: "adore", label: "빈손으로 하는 사랑해 love", start: actor => actor.begin("love"), span: actor => evenly(actor.actLeft) }),
  soloClip({ id: "rough", label: "어지러운 채로 떨어진 착지 land", start: actor => actor.begin("land", ROUGH_LAND), span: () => evenly(ROUGH_LAND + 0.2) }),
  soloClip({ id: "talk", label: "옆의 상대에게 말하기 talk", start: actor => actor.talk(1), span: () => evenly(1.9) }),
];

/** 가만히 서 있을 때 하는 몸짓. 배우가 무작위로 고르는 것을 난수를 정해 주어 하나씩 불러낸다 */
const fidgetClips = () =>
  Object.entries(FIDGET_SECONDS).map(([name, seconds], i, all) =>
    soloClip({
      id: name,
      label: `가만히 있을 때 ${name}`,
      start: () => {},
      span: () => afterStart(FIDGET_AFTER, FIDGET_AFTER + seconds + 0.3),
      touch: () => (_, __, world) => void (world.random = () => (i + 0.5) / all.length),
    }),
  );

const idleClips = (pet: TPet) => [
  ...(["yawn", "look", "sit", "hungry", "sulk", "admire", "stroke", "reach"] as const).map(act => soloClip(soloRowOf(pet, act))),
  soloClip({ id: "chair", label: "옆의 의자로 옮겨 앉기", x: 220, start: actor => actor.sitAt({ x: 260, ground: GROUND - 6, lift: 24 }, 1.4), span: () => evenly(3.6) }),
  ...fidgetClips(),
  soloClip({ id: "rest", label: "가만히 서 있기", start: () => {}, span: () => evenly(6) }),
  soloClip({ id: "roam", label: "혼자 놀기", x: 250, follows: true, isFree: true, start: () => {}, span: () => evenly(14) }),
];

/** 앞뒤로 걷는 것을 볼 때 서는 바닥의 뒤쪽과 앞쪽 */
const [BACK, FRONT] = [262, 318];
/** 카메라를 세워 두고 걷는 길을 다 비추는 칸 */
const STILL_CROP: ICrop = { left: 130, top: 110, width: 300, height: 202 };
/** from초부터 to초까지 고르게 나눈 때 */
const afterStart = (from: number, to: number): ISpan => ({ seconds: to, times: frames => Array.from({ length: frames }, (_, i) => from + ((to - from) * i) / (frames - 1)) });

const walkClips = () => [
  soloClip({ id: "walk", label: "걷기 시작해서 멈출 때까지", x: 150, follows: true, start: actor => actor.walkTo({ x: 240, ground: GROUND }), span: () => evenly(2.4) }),
  soloClip({ id: "step", label: "옆으로 걷는 한 걸음", x: 150, follows: true, start: actor => actor.walkTo({ x: 600, ground: GROUND }), span: () => strideSpan(56) }),
  soloClip({ id: "hurry", label: "뛰어가는 한 걸음", x: 150, follows: true, start: actor => actor.walkTo({ x: 600, ground: GROUND }, undefined, true), span: () => strideSpan(118, 1) }),
  soloClip({ id: "drive", label: "만나기에서 조이스틱으로 걷는 한 걸음", x: 150, follows: true, start: actor => actor.steer(1, 0, 150), span: () => strideSpan(150) }),
  // 카메라를 세워 두면 디딘 발이 바닥에서 미끄러지는지 마룻장과 견줘 볼 수 있다.
  soloClip({ id: "planted", label: "카메라를 세우고 본 걸음(디딘 발이 미끄러지는지)", x: 190, crop: STILL_CROP, start: actor => actor.walkTo({ x: 400, ground: GROUND }), span: () => afterStart(1.1, 1.1 + strideSeconds(56)) }),
  soloClip({ id: "plantedRun", label: "카메라를 세우고 본 뛰기(디딘 발이 미끄러지는지)", x: 90, crop: STILL_CROP, start: actor => actor.steer(1, 0, 150), span: () => afterStart(0.7, 0.7 + strideSeconds(150)) }),
  soloClip({ id: "driveFront", label: "만나기에서 앞으로 걷는 한 걸음", x: 250, from: BACK, start: actor => actor.steer(0, 1, 110), span: () => afterStart(0.3, 0.3 + strideSeconds(110)) }),
  soloClip({ id: "driveBack", label: "만나기에서 뒤로 걷는 한 걸음", x: 250, from: FRONT, start: actor => actor.steer(0, -1, 110), span: () => afterStart(0.3, 0.3 + strideSeconds(110)) }),
  soloClip({ id: "diagonalFront", label: "대각선 앞으로 걷는 한 걸음", x: 150, from: BACK, follows: true, start: actor => actor.steer(0.7, 0.7, 130), span: () => afterStart(0.3, 0.3 + strideSeconds(130)) }),
  soloClip({ id: "diagonalBack", label: "대각선 뒤로 걷는 한 걸음", x: 350, from: FRONT, follows: true, start: actor => actor.steer(-0.7, -0.7, 130), span: () => afterStart(0.3, 0.3 + strideSeconds(130)) }),
  soloClip({ id: "start", label: "조이스틱으로 걷기 시작할 때", x: 190, crop: STILL_CROP, start: actor => actor.steer(1, 0, 150), span: () => evenly(0.6) }),
  soloClip({ id: "stop", label: "조이스틱을 놓고 멈출 때", x: 90, crop: STILL_CROP, start: actor => actor.steer(1, 0, 150), touch: () => (actor, time) => void (time > 0.9 && time < 0.94 && actor.steer(0, 0, 150)), span: () => afterStart(0.86, 1.7) }),
  soloClip({
    id: "spin",
    label: "만나기에서 앞으로 걷다가 뒤로 돌아설 때",
    showsBack: true,
    x: 250,
    from: BACK,
    start: actor => actor.steer(0, 1, 110),
    touch: () => (actor, time) => actor.steer(0, time < 0.6 ? 1 : -1, 110),
    span: () => afterStart(0.6, 1.1),
  }),
  soloClip({
    id: "umbrella",
    label: "우산을 받친 채 방향을 뒤집을 때",
    x: 130,
    crop: STILL_CROP,
    start: actor => {
      actor.setShelter(1);
      actor.steer(1, 0, 110);
    },
    touch: () => (actor, time) => actor.steer(time < 0.9 ? 1 : -1, 0, 110),
    span: () => afterStart(0.84, 1.7),
  }),
  soloClip({
    id: "umbrellaBack",
    label: "우산을 받친 채 앞으로 걷다가 뒤로 돌아설 때",
    showsBack: true,
    x: 250,
    from: BACK,
    start: actor => {
      actor.setShelter(1);
      actor.steer(0, 1, 110);
    },
    touch: () => (actor, time) => actor.steer(0, time < 0.6 ? 1 : -1, 110),
    span: () => afterStart(0.54, 1.4),
  }),
  soloClip({
    id: "reverse",
    label: "방향을 뒤집을 때",
    x: 130,
    crop: STILL_CROP,
    start: actor => actor.steer(1, 0, 150),
    touch: () => (actor, time) => actor.steer(time < 0.9 ? 1 : -1, 0, 150),
    span: () => afterStart(0.84, 1.5),
  }),
  soloClip({ id: "wade", label: "물속에서 걷는 한 걸음", x: 150, follows: true, depth: 22, start: actor => actor.steer(1, 0, 150), span: () => strideSpan(110) }),
  pairClip({
    id: "link",
    label: "만나기에서 손잡고 걷는 한 걸음",
    gap: LINK_GAP,
    gapFrom: "LINK_GAP",
    matePhase: 2.2,
    follows: true,
    span: () => strideSpan(150),
    start(lead, mate) {
      const apart = mate.x - lead.x;
      lead.setLink(1, lead.stature < mate.stature, apart / lead.place.scale, mate.stature / lead.stature);
      mate.setLink(-1, mate.stature < lead.stature, apart / mate.place.scale, lead.stature / mate.stature);
      for (const actor of [lead, mate]) actor.steer(1, 0, 150);
    },
  }),
];

/** 가만히 선 기준 키 캐릭터의 그림판에서 한 점이 방에 놓이는 자리 */
const onFigure = (x: number, y: number): IPoint => {
  const scale = WORLD.scaleAt(GROUND);
  return { x: 250 + (x - 100) * scale, y: GROUND + (y - 211) * scale };
};
const eased = (v: number) => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};

/** 손가락이 지나는 길을 따라 잡고 끌고 놓는다. path는 기준 키에서 잰 자리이고, 비어 있는 때는 손을 뗀 것이다 */
const fingerOn = (path: (time: number) => IPoint | undefined) => (): TDuring => {
  let start: IPoint | undefined;
  return (actor, time, world) => {
    const point = path(time);
    const at = point && { x: 250 + (point.x - 250) * actor.stature, y: GROUND + (point.y - GROUND) * actor.stature };
    const now = time * 1000;
    if (at && !start) {
      start = at;
      actor.grab(at.x, at.y, now);
    } else if (at) actor.drag(at.x, at.y, now, world);
    else if (start) {
      // 콕 누르고 뗀 것은 petStage처럼 그 자리를 움푹 들어가게 한다.
      if (actor.release(now, world) === "tap") actor.dent(start.x, start.y);
      start = undefined;
    }
  };
};

const touchClips = () => {
  const [cheek, crown] = [onFigure(CX * 2 - CHEEK[0], CHEEK[1]), onFigure(CX, hy(0.2))];
  const rows: ISoloRow[] = [
    { id: "tap", label: "콕 누르기", start: () => {}, span: () => evenly(1.4), touch: fingerOn(t => (t > 0.2 && t < 0.28 ? cheek : undefined)) },
    {
      id: "pinch",
      label: "볼 당기기",
      start: () => {},
      span: () => evenly(2.6),
      touch: fingerOn(t => (t > 0.3 && t < 1.5 ? { x: cheek.x + 20 * eased((t - 0.3) / 0.45), y: cheek.y - 4 * eased((t - 0.3) / 0.45) } : undefined)),
    },
    {
      id: "lift",
      label: "들었다가 내려놓기",
      crop: TOUCH_CROP,
      follows: true,
      start: () => {},
      span: () => evenly(3.6),
      touch: fingerOn(t => {
        if (t < 0.3 || t > 2.5) return undefined;
        const up = eased((t - 0.3) / 0.5) * (1 - eased((t - 1.7) / 0.7));
        return { x: crown.x + 46 * Math.sin((t - 0.8) * 3.2) * eased((t - 0.8) / 0.3) * (1 - eased((t - 1.6) / 0.4)), y: crown.y - 96 * up };
      }),
    },
    {
      id: "throw",
      label: "들어서 던지기",
      crop: TOUCH_CROP,
      follows: true,
      start: () => {},
      span: () => evenly(4.6),
      touch: fingerOn(t => {
        if (t < 0.3 || t > 1.16) return undefined;
        const fling = eased((t - 1) / 0.16);
        return { x: crown.x - 30 * eased((t - 0.7) / 0.3) + 150 * fling, y: crown.y - 80 * eased((t - 0.3) / 0.4) - 60 * fling };
      }),
    },
  ];
  return rows.map(soloClip);
};

/** 만나기에서 둘이 할 때 떨어져 서는 거리는 meetStage의 DUO_GAP이고, 손을 잡고 걸을 때는 actor의 LINK_GAP이다 */
export const DUETS: { id: string; label: string; acts: readonly [TDuetAct, TDuetAct]; gap: number }[] = [
  { id: "embrace", label: "안아주기", acts: ["embrace", "embrace"], gap: DUO_GAP.embrace },
  { id: "kiss", label: "뽀뽀", acts: ["kiss", "blush"], gap: DUO_GAP.kiss },
  { id: "caress", label: "쓰다듬기", acts: ["caress", "petted"], gap: DUO_GAP.stroke },
  { id: "five", label: "하이파이브", acts: ["five", "five"], gap: DUO_GAP.five },
];
const DUET_CROP: ICrop = { left: 90, top: 32, width: 320, height: 280 };

interface IPairRow {
  id: string;
  label: string;
  gap: number;
  /** 서는 거리를 바꾼 시안은 그 값을 actor.ts에서 내보낸다. 그 이름을 적으면 시안의 값으로 세운다 */
  gapFrom?: string;
  /** 뒤따르는 쪽이 걸음을 시작하는 때. 둘의 발이 똑같이 움직이지 않게 한다 */
  matePhase?: number;
  span: (lead: TActor) => ISpan;
  start: (lead: TActor, mate: TActor) => void;
  follows?: boolean;
}

const playDuo = (acts: readonly [TDuetAct, TDuetAct], lead: TActor, mate: TActor, variant: number) => {
  lead.begin(acts[0], undefined, 1, { x: mate.x, ground: mate.ground, place: mate.place, isLead: true, variant });
  mate.begin(acts[1], undefined, -1, { x: lead.x, ground: lead.ground, place: lead.place, isLead: false, variant });
};

function pairClip({ id, label, gap, gapFrom, matePhase, span, start, follows }: IPairRow): IClip {
  return {
    id,
    label,
    open(studio, who, cell, looks = wornLooks(who)) {
      const ratio = (cell * devicePixelRatio) / DUET_CROP.width;
      reseed();
      const { marks, world, faced } = createCast(studio);
      // 몸을 늘인 시안은 rig.ts에서 FIGURE_SCALE을 내보내고 같은 방에서도 더 작게 놓인다. 서는 거리도 그만큼 줄인다.
      const figureScale = (studio.pet as { FIGURE_SCALE?: number }).FIGURE_SCALE ?? 1;
      const apart = (gapFrom ? (studio.pet as unknown as Record<string, number | undefined>)[gapFrom] : undefined) ?? gap;
      const statures = [looks[who], looks.mate].map(({ height }) => statureOf(height));
      const half = (apart * WORLD.scaleAt(GROUND) * figureScale * (statures[0]! + statures[1]!)) / 4;
      const [lead, mate] = [
        { x: 250 - half, ground: GROUND },
        { x: 250 + half, ground: GROUND, phase: matePhase },
      ].map(at => studio.pet.createActor(at)) as [TActor, TActor];
      for (const [i, actor] of [lead, mate].entries()) {
        actor.setStature(statures[i]!);
        actor.setDriven(true);
        actor.update(TICK, world);
      }
      start(lead, mate);
      const room = roomOf(studio, follows ? { ...DUET_CROP, left: -20, width: 900 } : DUET_CROP, ratio);
      const { times, seconds } = span(lead);
      let time = 0;
      return {
        timesFor: times,
        seconds,
        usesClock: false,
        get time() {
          return time;
        },
        step(dt) {
          time += dt;
          lead.update(dt, world);
          mate.update(dt, world);
          marks.update(dt);
        },
        shoot(into) {
          const crop = follows ? { ...DUET_CROP, left: (lead.x + mate.x) / 2 - DUET_CROP.width / 2 } : DUET_CROP;
          return studio.shoot(crop, ratio, { actor: lead, mate, spec: faced(looks[who], lead), mateSpec: faced(looks.mate, mate), isShared: true, room, marks, time, isStill: false }, into);
        },
        close() {},
      };
    },
  };
}

/** variants를 주면 변주를 앞에서 그만큼만 만든다 */
const variantClips = (pet: TPet, picked: typeof DUETS, variants?: number) =>
  picked.flatMap(({ id, label, acts, gap }) =>
    Array.from({ length: variants ?? pet.DUET_VARIANTS[id as "embrace"] }, (_, variant) =>
      pairClip({ id: `${id}${variant + 1}`, label: `${label} ${acts.join(", ")} ${variant + 1}번째`, gap, start: (lead, mate) => playDuo(acts, lead, mate, variant), span: lead => evenly(lead.actLeft) }),
    ),
  );

const duetClips = (pet: TPet) => [
  ...variantClips(pet, DUETS),
  // 앱에서는 상대 옆으로 걸어가서 시작한다. 걷다가 동작으로 넘어가는 이음매를 본다.
  pairClip({
    id: "approach",
    label: "걸어가서 안아주기",
    gap: DUO_GAP.embrace + 90,
    span: () => evenly(5),
    start: (lead, mate) => lead.walkTo({ x: mate.x - (DUO_GAP.embrace * (lead.place.scale + mate.place.scale)) / 2, ground: GROUND }, () => playDuo(["embrace", "embrace"], lead, mate, 0)),
  }),
];

const CARES: Record<TPetAction, string> = {
  feed: "밥 주기 eat",
  snack: "간식 주기 eat",
  sleep: "재우기 sleep",
  walk: "산책가기 stroll",
  hug: "안아주기 hug",
  pat: "쓰다듬기 pat",
  sing: "노래 불러주기 listen",
  love: "사랑해 love",
};
const CARE_VIEW = { width: 250, top: 14, height: 316 };
/** 손과 얼굴이 어떻게 만나는지 볼 때 쓰는 가까운 칸 */
const CARE_CLOSE = { width: 128, top: 98, height: 214 };
/** 돌보기가 끝나고 이어서 하는 여운까지 찍는 시간(초) */
const CARE_TAIL = 1.5;

interface ICareRow {
  id: string;
  label: string;
  action: TPetAction;
  /** ACTIONS에서 고르는 몇 번째 차림(음식)인지 */
  pose?: number;
  stats?: { fullness: number; energy: number; happiness: number };
  view?: typeof CARE_VIEW;
  /** 이어서 누르는 때(초) */
  again?: readonly number[];
  isStill?: boolean;
  isNight?: boolean;
}

/** 돌보기는 장면이 바뀌고 침대가 올라오는 것까지 petStage가 맡아서, 앱의 무대를 그대로 돌리며 찍는다 */
const careClip = ({ id, label, action, pose = 0, stats = { fullness: 70, energy: 70, happiness: 70 }, view = CARE_VIEW, again = [], isStill = false, isNight }: ICareRow): IClip => ({
  id,
  label,
  open(studio, who, cell, looks = wornLooks(who)) {
    const zoom = cell / view.width;
    const nothing = () => {};
    reseed();
    const { pet, painter } = studio;
    const own = document.createElement("canvas");
    const stage = pet.createPetStage(own, { onTap: nothing, onRub: nothing, onSay: nothing, onHaptic: nothing, onAnchor: nothing }, isStill);
    if (studio.kind === "gpu") stage.replacePainter(painter, nothing);
    stage.resize(cell, Math.round(view.height * zoom), { zoom, top: -view.top * zoom }, "fitting");
    const info = pet.ACTIONS.find(each => each.action === action)!;
    const spec = looks[who];
    const input = { spec, home: pet.DEFAULT_HOME, scene: "room" as const, weather: isNight === undefined ? null : ({ kind: "clear", night: isNight, tempC: 18 } as const), mate: looks.mate, stats, staysPut: false, isWaiting: false };
    const press = (key: number) => stage.set({ ...input, spec: { ...spec, ...info.poses[pose] }, scene: info.scene ?? "room", reaction: { action, key, ms: info.ms } });
    stage.set(input);
    passTime(200);
    press(1);
    const over = (again.at(-1) ?? 0) + info.ms / 1000;
    const span = evenly(over + CARE_TAIL);
    let time = 0;
    let isOver = false;
    return {
      timesFor: span.times,
      seconds: span.seconds + 0.6,
      usesClock: true,
      get time() {
        return time;
      },
      step(dt) {
        time += dt;
        for (const [i, at] of again.entries()) if (time >= at && time - dt < at) press(i + 2);
        if (isOver || time < over) return;
        isOver = true;
        stage.set(input);
      },
      shoot: into => studio.snap(studio.kind === "gpu" ? studio.canvas : own, into),
      close: () => stage.destroy(),
    };
  },
});

const careClips = () => (Object.entries(CARES) as [TPetAction, string][]).map(([action, label]) => careClip({ id: action, label, action }));

/** 가까이서 본 돌보기. 음식마다, 게이지가 낮을 때, 이어서 누를 때, 움직임을 줄였을 때다 */
const careCloseClips = (pet: TPet) => {
  const low = { fullness: 15, energy: 15, happiness: 15 };
  return [
    ...(Object.entries(CARES) as [TPetAction, string][]).filter(([action]) => action !== "feed" && action !== "snack").map(([action, label]) => careClip({ id: action, label, action, view: CARE_CLOSE })),
    ...(["feed", "snack"] as const).flatMap(action =>
      pet.ACTIONS.find(each => each.action === action)!.poses.map((food, pose) => careClip({ id: food.right![0], label: `${CARES[action]} · ${food.right![0]}`, action, pose, view: CARE_CLOSE })),
    ),
    ...(["feed", "sleep", "pat", "hug"] as const).map(action => careClip({ id: `low-${action}`, label: `${CARES[action]} · 게이지가 낮을 때`, action, stats: low, view: CARE_CLOSE })),
    ...(["pat", "hug", "love"] as const).map(action => careClip({ id: `again-${action}`, label: `${CARES[action]} · 0.5초와 1.2초에 이어서 누를 때`, action, again: [0.5, 1.2], view: CARE_CLOSE })),
    ...(Object.entries(CARES) as [TPetAction, string][]).map(([action, label]) => careClip({ id: `still-${action}`, label: `${label} · 움직임 줄이기`, action, isStill: true, view: CARE_CLOSE })),
    careClip({ id: "night-pat", label: "쓰다듬기 · 밤", action: "pat", isNight: true, view: CARE_CLOSE }),
  ];
};

/** 동작 판의 이름은 찍은 파일의 이름이기도 하다 */
export const ACT_SHEETS = {
  "act-care": { title: "돌보기", clips: careClips },
  "act-care-close": { title: "가까이서 본 돌보기", clips: careCloseClips },
  "act-mood": { title: "혼자 하는 동작: 신날 때와 반응", clips: moodClips },
  "act-idle": { title: "혼자 하는 동작: 한가할 때와 기분", clips: idleClips },
  "act-walk": { title: "걷기", clips: walkClips },
  "act-touch": { title: "손으로 만질 때", clips: touchClips },
  "act-duet": { title: "둘이 하는 동작", clips: duetClips },
  "act-life": { title: "혼자 지내기: 가구를 쓰는 모습", clips: lifeClips },
} satisfies Record<string, { title: string; clips: (pet: TPet) => IClip[] }>;

export type TActSheet = keyof typeof ACT_SHEETS;

/** `act-duet/embrace1`처럼 판과 줄의 이름으로 부르는 동작 */
export const clipNames = (pet: TPet) => (Object.keys(ACT_SHEETS) as TActSheet[]).flatMap(sheet => ACT_SHEETS[sheet].clips(pet).map(({ id, label }) => ({ name: `${sheet}/${id}`, label })));

export const clipOf = (pet: TPet, name: string) => {
  const [sheet, id] = name.split("/");
  const clip = ACT_SHEETS[sheet as TActSheet]?.clips(pet).find(each => each.id === id);
  if (!clip) throw new Error(`없는 동작이에요: ${name}`);
  return clip;
};

const paintClips = async (board: IBoard, clips: IClip[], looks = board.looks) => {
  for (const clip of clips) {
    if (board.rows ? !board.rows.includes(clip.id) : clip.isExtra) continue;
    board.section(clip.label);
    for (const studio of board.studios) {
      const scene = clip.open(studio, board.who, cellWidth(PER_ROW), looks);
      let time = 0;
      for (const [i, at] of scene.timesFor(board.frames).entries()) {
        for (; time < at - 1e-6; time += TICK) advance([scene], Math.min(TICK, at - time));
        board.add(studio, `${clip.id}/${i}`, secondsText(scene.time), scene.shoot());
        await rest();
      }
      scene.close();
    }
  }
};

export const paintActs = (sheet: TActSheet) => async (board: IBoard) => {
  const { title, clips } = ACT_SHEETS[sheet];
  board.title(title);
  // 줄은 지금 코드의 목록으로 만든다.
  await paintClips(board, clips(board.studios[0]!.pet));
};

/** 시안 판(drafts.ts)이 동작 몇 줄만 골라 다른 차림으로 찍을 때 쓰는 줄. times는 찍을 때를 그대로 적는다 */
export interface IRow extends Omit<ISoloRow, "span"> {
  times: (actor: TActor) => number[];
}

const spanOf = (times: number[]): ISpan => ({ seconds: times.at(-1) ?? 0, times: () => times });

export const strideOf = (pace: number, from = 0.7) => () => strideSpan(pace, from).times(PER_ROW);

export const soloRow = (board: IBoard, act: TSoloAct): IRow => {
  const { span, ...row } = soloRowOf(board.studios[0]!.pet, act);
  return { ...row, times: actor => span(actor).times(PER_ROW) };
};

export const paintSolo = (board: IBoard, rows: IRow[], looks = board.looks) =>
  paintClips(
    board,
    rows.map(({ times, ...row }) => soloClip({ ...row, span: actor => spanOf(times(actor)) })),
    looks,
  );

export const paintDuets = (board: IBoard, picked: typeof DUETS, looks = board.looks, variants?: number) => paintClips(board, variantClips(board.studios[0]!.pet, picked, variants), looks);

import type { IWorld, TAct, TActor } from "@/features/pet/actor";
import type { TPetAction } from "@/features/pet/api";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { cellWidth, type IBoard } from "./board";
import { passTime, reseed, rest } from "./clock";
import { MOVING, type TWho } from "./looks";
import { roomOf, type ICrop, type TStudio } from "./studio";
import { WORLD } from "./world";

/** 동작을 시간 순서로 늘어놓는 판 */

const FRAMES = 8;
const TICK = 1 / 60;
const GROUND = 296;

const secondsText = (seconds: number) => `${seconds.toFixed(2)}초`;
/** 처음과 끝을 넣어 고르게 나눈 때 */
const evenly = (seconds: number) => Array.from({ length: FRAMES }, (_, i) => (seconds * i) / (FRAMES - 1));

type TCareAct = "eat" | "sleep" | "stroll" | "hug" | "pat" | "listen" | "love";
type TDuetAct = "embrace" | "kiss" | "blush" | "five" | "caress" | "petted";
type TSoloAct = Exclude<TAct, TCareAct | TDuetAct>;

export interface IRow {
  id: string;
  label: string;
  /** 시작하고 나서 이만큼 지난 때마다 한 장씩 찍는다 */
  times: (actor: TActor) => number[];
  start: (actor: TActor) => void;
  x?: number;
  /** 앱에서 이 동작을 할 때 짓고 있는 얼굴 */
  look?: Partial<ICharacterSpec>;
  /** 카메라가 캐릭터를 따라간다 */
  follows?: boolean;
}

const createCast = (studio: TStudio) => {
  const marks = studio.pet.createMarks();
  const world: IWorld = { ...WORLD, emit: marks.emit };
  const faced = (spec: ICharacterSpec, actor: TActor): ICharacterSpec => ({ ...spec, name: "", ...(actor.face ? studio.pet.FACES[actor.face] : {}), ...(actor.act === "kiss" ? { eyes: "smile", mouth: "open" } : {}) });
  return { marks, world, faced };
};

/** 캐릭터를 times까지 움직이면서 그때마다 찍는다 */
const play = async (times: number[], step: (dt: number) => void, snap: (i: number) => void) => {
  let time = 0;
  for (const [i, at] of times.entries()) {
    for (; time < at - 1e-6; time += TICK) step(Math.min(TICK, at - time));
    snap(i);
    await rest();
  }
};

/** 뛰기 전에 납작해질 때 양갈래가 옆으로 가장 멀리 나간다 */
const SOLO_CROP: ICrop = { left: 134, top: 70, width: 232, height: 242 };

/** looks는 세울 차림이다 */
export const paintSolo = async (board: IBoard, rows: IRow[], looks = MOVING) => {
  const ratio = (cellWidth(FRAMES) * devicePixelRatio) / SOLO_CROP.width;
  for (const { id, label, start, times, x = 250, look, follows } of rows) {
    board.section(label);
    for (const studio of board.studios) {
      reseed();
      const { marks, world, faced } = createCast(studio);
      const actor = studio.pet.createActor({ x, ground: GROUND });
      actor.setDriven(true);
      actor.update(TICK, world);
      start(actor);
      const wide = { ...SOLO_CROP, left: -20, width: 760 };
      const room = roomOf(studio, wide, ratio);
      let time = 0;
      await play(
        times(actor),
        dt => {
          time += dt;
          actor.update(dt, world);
          marks.update(dt);
        },
        i => {
          const crop = follows ? { ...SOLO_CROP, left: actor.x - SOLO_CROP.width / 2 } : SOLO_CROP;
          board.add(studio, `${id}/${i}`, secondsText(time), studio.shoot(crop, ratio, { actor, room, marks, spec: faced({ ...looks[board.who], ...look }, actor), time, isStill: false }));
        },
      );
    }
  }
};

const SOLO: Record<TSoloAct, string> = {
  wave: "손 흔들기",
  hop: "폴짝",
  dance: "춤",
  cheer: "만세",
  show: "새 옷 보여 주기",
  land: "착지",
  poked: "콕 찔림",
  yawn: "하품",
  look: "두리번",
  sit: "앉기",
  hungry: "배고픔",
  sulk: "삐짐",
  admire: "구경",
  stroke: "만지기",
};

const lookOf = (board: IBoard, act: TSoloAct) => {
  const gauge = { hungry: "fullness", sulk: "happiness" }[act as string];
  return board.studios[0]!.pet.GAUGES.find(({ key }) => key === gauge)?.face;
};

export const soloRow = (board: IBoard, act: TSoloAct): IRow =>
  act === "sit"
    ? // 바닥에 뛰어 앉았다가 일어나는 것까지 본다. 앉는 높이는 petStage의 FLOOR_SEAT다.
      { id: act, label: `${SOLO[act]} sit`, start: actor => actor.sitAt({ x: 250, ground: GROUND, lift: -9 }, 1.8), times: () => evenly(2.7) }
    : { id: act, label: `${SOLO[act]} ${act}`, look: lookOf(board, act), start: actor => actor.begin(act), times: actor => evenly(actor.actLeft) };

export const paintMoodActs = async (board: IBoard) => {
  board.title("혼자 하는 동작: 신날 때와 반응");
  await paintSolo(board, (["wave", "hop", "dance", "cheer", "show", "land", "poked"] as const).map(act => soloRow(board, act)));
};
export const paintIdleActs = async (board: IBoard) => {
  board.title("혼자 하는 동작: 한가할 때와 기분");
  await paintSolo(board, (["yawn", "look", "sit", "hungry", "sulk", "admire", "stroke"] as const).map(act => soloRow(board, act)));
};

/** 빠르기가 붙은 뒤의 한 걸음을 나눈 때. 걸음의 빠르기는 actor.ts의 gait가 정한다 */
export const strideOf = (pace: number, from = 0.7) => {
  const seconds = (Math.PI * 2) / (7 + pace * 0.07);
  return () => Array.from({ length: FRAMES }, (_, i) => from + (seconds * i) / FRAMES);
};

export const paintWalks = async (board: IBoard) => {
  board.title("걷기");
  await paintSolo(board, [
    { id: "walk", label: "걷기 시작해서 멈출 때까지", x: 150, follows: true, start: actor => actor.walkTo({ x: 240, ground: GROUND }), times: () => evenly(2.4) },
    { id: "step", label: "옆으로 걷는 한 걸음", x: 150, follows: true, start: actor => actor.walkTo({ x: 600, ground: GROUND }), times: strideOf(56) },
    { id: "hurry", label: "뛰어가는 한 걸음", x: 150, follows: true, start: actor => actor.walkTo({ x: 600, ground: GROUND }, undefined, true), times: strideOf(118, 1) },
    { id: "drive", label: "만나기에서 조이스틱으로 걷는 한 걸음", x: 150, follows: true, start: actor => actor.steer(1, 0, 150), times: strideOf(150) },
    { id: "driveBack", label: "만나기에서 뒤로 걷는 한 걸음", x: 250, start: actor => actor.steer(0, -1, 150), times: strideOf(150) },
  ]);
};

/** 만나기에서 둘이 할 때 떨어져 서는 거리는 meetStage의 DUO_GAP이다 */
export const DUETS: { id: string; label: string; acts: readonly [TDuetAct, TDuetAct]; gap: number }[] = [
  { id: "embrace", label: "안아주기", acts: ["embrace", "embrace"], gap: 122 },
  { id: "kiss", label: "뽀뽀", acts: ["kiss", "blush"], gap: 126 },
  { id: "caress", label: "쓰다듬기", acts: ["caress", "petted"], gap: 126 },
  { id: "five", label: "하이파이브", acts: ["five", "five"], gap: 162 },
];
const DUET_CROP: ICrop = { left: 90, top: 32, width: 320, height: 280 };

export const paintDuets = async (board: IBoard, picked: typeof DUETS, looks = MOVING, variants?: number) => {
  const ratio = (cellWidth(FRAMES) * devicePixelRatio) / DUET_CROP.width;
  const mateWho: TWho = board.who === "male" ? "female" : "male";
  for (const { id, label, acts, gap } of picked)
    for (let variant = 0; variant < (variants ?? board.studios[0]!.pet.DUET_VARIANTS[id as "embrace"]); variant++) {
      board.section(`${label} ${acts.join(", ")} ${variant + 1}번째`);
      for (const studio of board.studios) {
        reseed();
        const { marks, world, faced } = createCast(studio);
        // 몸을 늘인 시안은 rig.ts에서 FIGURE_SCALE을 내보내고 같은 방에서도 더 작게 놓인다. 서는 거리도 그만큼 줄인다.
        const figureScale = (studio.pet as { FIGURE_SCALE?: number }).FIGURE_SCALE ?? 1;
        const half = (gap * WORLD.scaleAt(GROUND) * figureScale) / 2;
        const [lead, mate] = [250 - half, 250 + half].map(x => studio.pet.createActor({ x, ground: GROUND })) as [TActor, TActor];
        for (const actor of [lead, mate]) {
          actor.setDriven(true);
          actor.update(TICK, world);
        }
        lead.begin(acts[0], undefined, 1, { x: mate.x, ground: mate.ground, place: mate.place, isLead: true, variant });
        mate.begin(acts[1], undefined, -1, { x: lead.x, ground: lead.ground, place: lead.place, isLead: false, variant });
        const room = roomOf(studio, DUET_CROP, ratio);
        let time = 0;
        await play(
          evenly(lead.actLeft),
          dt => {
            time += dt;
            lead.update(dt, world);
            mate.update(dt, world);
            marks.update(dt);
          },
          i => {
            const spec = faced(looks[board.who], lead);
            const mateSpec = faced(looks[mateWho], mate);
            board.add(studio, `${id}${variant + 1}/${i}`, secondsText(time), studio.shoot(DUET_CROP, ratio, { actor: lead, mate, spec, mateSpec, isShared: true, room, marks, time, isStill: false }));
          },
        );
      }
    }
};

export const paintDuetActs = async (board: IBoard) => {
  board.title("둘이 하는 동작");
  await paintDuets(board, DUETS);
};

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
/** 돌보기가 끝나고 이어서 하는 동작까지 찍는 시간(초) */
const CARE_TAIL = 0.6;

/** 돌보기는 장면이 바뀌고 침대가 올라오는 것까지 petStage가 맡아서, 앱의 무대를 그대로 돌리며 찍는다 */
export const paintCares = async (board: IBoard) => {
  board.title("돌보기");
  const zoom = cellWidth(FRAMES) / CARE_VIEW.width;
  const nothing = () => {};
  for (const [action, label] of Object.entries(CARES) as [TPetAction, string][]) {
    board.section(label);
    for (const studio of board.studios) {
      reseed();
      const { pet, painter } = studio;
      const own = document.createElement("canvas");
      const stage = pet.createPetStage(own, { onTap: nothing, onRub: nothing, onSay: nothing, onHaptic: nothing, onAnchor: nothing }, false);
      if (studio.kind === "gpu") stage.replacePainter(painter, nothing);
      stage.resize(cellWidth(FRAMES), Math.round(CARE_VIEW.height * zoom), { zoom, top: -CARE_VIEW.top * zoom }, false);
      const info = pet.ACTIONS.find(each => each.action === action)!;
      const spec = MOVING[board.who];
      const input = { spec, home: pet.DEFAULT_HOME, scene: "room" as const, weather: null, mate: MOVING[board.who === "male" ? "female" : "male"], stats: { fullness: 70, energy: 70, happiness: 70 }, staysPut: false, isWaiting: false };
      stage.set(input);
      passTime(200);
      stage.set({ ...input, spec: { ...spec, ...info.poses[0] }, scene: info.scene ?? "room", reaction: { action, key: 1, ms: info.ms } });
      let time = 0;
      let isOver = false;
      await play(
        evenly(info.ms / 1000 + CARE_TAIL),
        dt => {
          time += dt;
          passTime(dt * 1000);
          if (isOver || time < info.ms / 1000) return;
          isOver = true;
          stage.set(input);
        },
        i => board.add(studio, `${action}/${i}`, secondsText(time), studio.snap(studio.kind === "gpu" ? studio.canvas : own)),
      );
      stage.destroy();
    }
  }
};

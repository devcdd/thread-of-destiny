import { describe, expect, it } from "vitest";
import { createActor, type IMindset, type IWorld, type TMark } from "@/features/pet/actor";
import { HANDS } from "@/features/pet/body.js";
import { DEFAULT_HOME, FURNITURE_LABELS, FURNITURE_ZONES } from "@/features/pet/home";
import { figureOf, toStage, warpOf } from "@/features/pet/rig";
import { HOME_ROOM, homeItemsFrom } from "@/features/pet/room/homePlan";
import { createRoomPainter } from "@/features/pet/room/roomPainter";
import { statureOf } from "@/features/pet/stature";
import { USES } from "./furniture";
import { createHomeLife } from "./homeLife";

const DT = 1 / 30;
const NAMES = Object.keys(FURNITURE_LABELS);
const START = { x: 180, ground: 296 };
const PROPS = { hair: ["bang", "#3a312b"], top: ["tee", "#ffffff"], bottom: ["jeans", "#5b6b8c"] } as const;

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

const live = (furniture: string[], { hour = 14, weather = "clear", mind = {}, height = 173, seed = 7 }: { hour?: number; weather?: string; mind?: Partial<IMindset>; height?: number; seed?: number } = {}) => {
  const painter = createRoomPainter(HOME_ROOM);
  const home = { ...DEFAULT_HOME, furniture };
  const place = (names: string[]) => painter.set({ look: home, items: homeItemsFrom({ ...home, furniture: names }, null) }, { kind: weather as "clear", night: hour > 18 || hour < 6, golden: false }, false);
  place(furniture);
  const life = createHomeLife(painter, { ...HOME_ROOM, weather: () => weather, now: () => new Date(2027, 0, 2, hour) });
  const marks: TMark[] = [];
  const sent: string[] = [];
  const world: IWorld = { left: -10, right: 370, back: 264, front: 318, top: 0, scaleAt: ground => 0.83 * (0.9 + (0.1 * (ground - 264)) / 48), emit: mark => marks.push(mark), say: line => sent.push(line), haptic: kind => sent.push(kind), life, hasMusic: false, random: seeded(seed) };
  const actor = createActor(START);
  actor.setStature(statureOf(height));
  actor.setMind({ fullness: 80, energy: 80, happiness: 80, staysPut: false, isDown: false, ...mind });
  const run = (seconds: number, each: (t: number) => void = () => {}) => {
    for (let t = 0; t < seconds; t += DT) {
      world.hasMusic = painter.hasMusic;
      actor.update(DT, world);
      painter.update(DT, world);
      each(t);
    }
  };
  return { painter, place, life, world, actor, marks, sent, run };
};

const tally = ({ life, run }: ReturnType<typeof live>, seconds: number) => {
  const counts = new Map<string, number>();
  let last = life.past[0];
  run(seconds, () => {
    if (life.past[0] === last) return;
    last = life.past[0];
    counts.set(last!.key, (counts.get(last!.key) ?? 0) + 1);
  });
  return counts;
};

describe("homeLife", () => {
  it.each(["a", "b"])("debug %s", k => {
    const room = k === "a" ? ["sofa", "turntable", "shelf", "plant", "lamp", "rug", "clock", "frame", "garland", "tulips"] : ["piano", "retrotv", "fridge", "monstera", "books", "snowglobe", "dart", "calendar", "mobile", "birdcage", "washi"];
    const it = live(room);
    let quiet = 0, n = 0, walking = 0;
    const counts = new Map<string, number>();
    let last = it.life.past[0];
    it.run(1800, () => {
      n++;
      if (!it.actor.act && !it.actor.isWalking || it.actor.isCalm) quiet++;
      if (it.actor.isWalking) walking++;
      if (it.life.past[0] !== last) { last = it.life.past[0]; counts.set(last!.key, (counts.get(last!.key) ?? 0) + 1); }
    });
    console.log(k, (quiet / n).toFixed(2), (walking / n).toFixed(2), [...counts].sort((a, b) => b[1] - a[1]).map(x => x.join(":")).join(", "), it.sent);
  });
});
void [HANDS, FURNITURE_ZONES, figureOf, toStage, warpOf, USES, NAMES, PROPS, tally];

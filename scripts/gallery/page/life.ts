import type { IErrand, IWorld } from "@/features/pet/actor";
import { statureOf } from "@/features/pet/stature";
import { type IClip, TICK } from "./acts";
import { reseed } from "./clock";
import { wornLooks } from "./looks";
import { houseOf, type ICrop, type TStudio } from "./studio";
import { WORLD } from "./world";

/** 혼자 지내는 캐릭터가 가구를 쓰는 모습. 앱과 같은 규칙(homeLife.ts)으로 할 일을 받아서, 가구 앞에 서는 데부터 쉬는 데까지 찍는다 */

const NARROW = { width: 176, height: 214, top: 104 };
/** 벽과 천장에 거는 것은 위까지 보여야 눈길이 맞는지 안다 */
const TALL = { width: 216, height: 290, top: 28 };

/** 앞에 night-를 붙이면 밤의 방이다 */
const NIGHT = "night-";

const lifeClip = (id: string, label: string, furniture: string[], key: string): IClip => ({
  id,
  label,
  open(studio: TStudio, who, cell, looks = wornLooks(who)) {
    reseed();
    const { pet } = studio;
    const isNight = id.startsWith(NIGHT);
    const isTall = furniture.some(name => ["wall", "ceiling"].includes(pet.placeOf(name))) || key.startsWith("window");
    const view = isTall ? TALL : NARROW;
    const ratio = (cell * devicePixelRatio) / view.width;
    const home = pet.furnishedOf({ ...pet.DEFAULT_HOME, furniture }, null);
    const wide: ICrop = { left: -96, top: view.top, width: 656, height: view.height };
    const { house, parts } = houseOf(studio, wide, ratio, home, isNight);
    const marks = pet.createMarks();
    const life = pet.createHomeLife(house, { ...pet.HOME_ROOM, weather: () => "clear", now: () => new Date(2027, 0, 2, isNight ? 22 : 14) });
    let isGiven = false;
    let started: number | undefined;
    const actor = pet.createActor({ x: 180, ground: 290 });
    const stature = statureOf(looks[who].height);
    actor.setStature(stature);
    const world: IWorld = { ...WORLD, left: -26, right: 400, emit: marks.emit };
    const errand = (): IErrand => {
      const found = life.optionsOf({ x: actor.x, ground: actor.ground, stature, mind: { fullness: 80, energy: 80, happiness: 80, staysPut: false, isDown: false } }, world).find(each => each.key === key);
      if (!found) throw new Error(`${key}는 지금 할 수 없어요`);
      return found.errand();
    };
    world.life = {
      next() {
        if (isGiven) return { side: 1, rest: 99 };
        isGiven = true;
        return errand();
      },
    };
    let time = 0;
    const step = (dt: number) => {
      time += dt;
      world.hasMusic = house.hasMusic;
      actor.update(dt, world);
      house.update(dt, world);
      marks.update(dt);
    };
    // 걸어가는 동안은 건너뛰고, 하기 시작한 때부터 찍는다.
    while (started === undefined && time < 20) {
      step(TICK);
      if (actor.act) started = time;
    }
    const seconds = Math.min(actor.actLeft, 24) + 0.9;
    const left = actor.x - view.width / 2;
    time = 0;
    return {
      timesFor: frames => Array.from({ length: frames }, (_, i) => (seconds * i) / (frames - 1)),
      seconds,
      usesClock: false,
      get time() {
        return time;
      },
      step,
      shoot: into =>
        studio.shoot({ left, ...view }, ratio, { ...parts, placed: house.placedOnGpu(true), actor, marks, spec: actor.wear({ ...looks[who], name: "", ...(actor.show ? pet.EMPTY_HANDS : {}), ...(actor.face ? pet.FACES[actor.face] : {}) }, actor.face), time, darkness: isNight ? 0.34 : 0, isStill: false, windows: [0] }, into),
      close() {},
    };
  },
});

const ALONE: Record<string, string> = { stretch: "기지개", hum: "콧노래", dust: "먼지 털기", tidy: "옷매무새", "window 0": "창밖 보기", "sit rest": "바닥에 앉아 쉬기", "sit read": "바닥에 앉아 읽기", "sit drink": "바닥에 앉아 마시기", "sit doze": "바닥에 앉아 졸기" };

export const lifeClips = ({ USES, FURNITURE_LABELS }: TStudio["pet"]): IClip[] => {
  const rows: [id: string, label: string, furniture: string[], key: string][] = [
    ...Object.entries(ALONE).map(([key, label]): [string, string, string[], string] => [key.replace(" ", "-"), label, [], key]),
    ...["sofa", "beanbag", "armchair", "heartrug"].flatMap(name => ["rest", "read", "drink", "doze"].map((each): [string, string, string[], string] => [`${name}-${each}`, `${FURNITURE_LABELS[name]} ${each}`, [name], `sit ${each}`])),
    ["retrotv-watch", "텔레비전 보기", ["retrotv"], "tv"],
    ...Object.entries(USES).flatMap(([name, uses]) => uses.map(({ kind }): [string, string, string[], string] => [`${name}-${kind}`, `${FURNITURE_LABELS[name]} ${kind}`, [name], `${kind} ${name}`])),
  ];
  const seen = new Set<string>();
  return rows.flatMap(([id, ...rest]) => {
    // 가구마다 다 찍으면 판이 너무 길어져서, 하는 일마다 처음 나온 가구만 기본으로 찍는다.
    const kind = id.split("-").slice(1).join() || id;
    const isExtra = seen.has(kind);
    seen.add(kind);
    return [{ ...lifeClip(id, ...rest), isExtra }, { ...lifeClip(`${NIGHT}${id}`, ...rest), isExtra: true }];
  });
};

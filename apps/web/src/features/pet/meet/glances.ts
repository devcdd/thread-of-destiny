import type { TActor } from "@/features/pet/actor";
import { GROUND, HEAD_CENTER } from "@/features/pet/body.js";
import { dice } from "@/features/pet/expression";

/**
 * 만나기에서 둘이 가까이 있으면 가끔 눈을 맞추고 웃거나 수줍게 피하고, 혼자 서 있으면 둘레의 볼 것을 쳐다본다.
 * 눈길은 이 화면에서만 정하고 상대 화면에 보내지 않는다
 */

/** 눈을 맞추고 나서 다음까지, 둘레를 보고 나서 다음까지 쉬는 시간(초)의 [가장 짧은 것, 더해질 폭] */
const PAIR_REST = [5, 7] as const;
const SIGHT_REST = [4, 6] as const;
/** 만나자마자 눈을 맞추면 인사와 겹친다 */
const FIRST_LOOK = 2.5;
/** 둘레의 볼 것을 보는 거리. 캐릭터 배율을 곱해 쓴다 */
const SIGHT_REACH = 420;
/** 키가 다르면 눈으로 올려다보거나 내려다본다. 이 차이(캐릭터 키의 비율)에서 눈동자가 끝까지 간다 */
const TALL_SPAN = 0.45;

export interface ISight {
  x: number;
  y: number;
}

interface IGlanceCue {
  me: TActor;
  /** 가까이 있는 상대. 멀거나 없으면 비운다 */
  mate?: TActor;
  /** 둘레에 있는 놀 것과 동물 */
  sights: () => ISight[];
}

/** 딴 데 정신을 팔지 않고 서거나 앉거나 걷고 있는지 */
const isQuiet = (actor: TActor) => actor.mode === "free" && !actor.isBack && !actor.show && !actor.onlooking && !actor.isDuet && (!actor.act || actor.act === "sit");

/** actor가 other의 얼굴을 본다. 서 있으면 고개까지 돌리고, 걷거나 앉아 있으면 눈만 돌린다 */
export const lookAtFace = (actor: TActor, other: TActor, seconds: number) => {
  const { x, y, scale } = other.place;
  if (!actor.act && !actor.isWalking) actor.lookAt(x, y - (GROUND - HEAD_CENTER[1]) * scale, seconds);
  actor.glance(Math.sign(x - actor.place.x) * 0.85, seconds, (actor.stature - other.stature) / TALL_SPAN);
};

/** 만나기를 연 횟수. 열 때마다 눈을 맞추는 차례가 다르다 */
let opened = 7;

export const createGlances = (seed = opened++) => {
  const random = dice(seed);
  let time = 0;
  let beats: { at: number; act: () => void }[] = [];
  let pairAt: number | undefined;
  let sightAt = 3;
  const after = ([min, spread]: readonly [number, number]) => time + min + random() * spread;

  const meetEyes = (me: TActor, mate: TActor) => {
    const [first, second] = random() < 0.5 ? [me, mate] : [mate, me];
    const begin = time;
    const beat = (at: number, act: () => void) => beats.push({ at: begin + at, act });
    beat(0, () => lookAtFace(first, second, 2.4));
    // 셋에 하나는 상대가 눈치채지 못해서 혼자 보고 웃는다.
    if (random() < 0.33) return beat(0.5, () => first.flash("smile", 1.7));
    beat(0.5, () => lookAtFace(second, first, 1.9));
    beat(0.85, () => second.flash("smile", 1.4));
    beat(1, () => first.flash(random() < 0.5 ? "tender" : "smile", 1.1));
    if (random() < 0.6) beat(1.75, () => (random() < 0.5 ? first : second).flash("shy", 1.3));
  };

  return {
    step(dt: number, { me, mate, sights }: IGlanceCue) {
      time += dt;
      if (!mate) {
        pairAt = undefined;
        beats = [];
      } else if (!isQuiet(me) || !isQuiet(mate)) {
        beats = [];
        pairAt = Math.max(pairAt ?? 0, time + 1.2);
      } else {
        pairAt ??= time + FIRST_LOOK;
        if (time > pairAt) {
          meetEyes(me, mate);
          pairAt = after(PAIR_REST);
          sightAt = Math.max(sightAt, time + 3);
        }
        for (const { at, act } of beats) if (time >= at) act();
        beats = beats.filter(({ at }) => time < at);
      }
      if (me.act || me.isWalking || me.onlooking || me.mode !== "free") sightAt = Math.max(sightAt, time + 2);
      else if (time > sightAt) {
        sightAt = after(SIGHT_REST);
        const seen = sights().filter(({ x, y }) => Math.hypot(x - me.place.x, y - me.place.y) < SIGHT_REACH * me.place.scale);
        const sight = seen[Math.floor(random() * seen.length)];
        if (sight) me.lookAt(sight.x, sight.y, 1.2 + random());
      }
    },
  };
};

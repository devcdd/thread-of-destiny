import { clamp, ease, springTo, type ISpring } from "@/features/pet/timing";
import { seeded } from "@/features/pet/meet/random";
import { distanceOf, type ISpotAt } from "@/features/pet/meet/venues";

/** 동물의 마음. 숨쉬고 깜빡이고 딴짓을 하고, 다가온 사람을 쳐다보고, 쓰다듬으면 좋아한다. 그림은 모르고 얼마나 그러한지만 알려 준다 */

/** 가끔 하는 딴짓. 이름은 동물마다 다르다 */
export interface IIdle {
  name: string;
  seconds: number;
}

export interface IMindPlan {
  /** 동물마다 달라야 박자가 겹치지 않는다 */
  seed: number;
  idles: readonly IIdle[];
  /** 딴짓과 딴짓 사이의 시간(초) */
  rest?: readonly [min: number, max: number];
  /** 한 번 숨쉬는 데 드는 시간(초) */
  breath?: number;
  /** 움직임 줄이기. 딴짓을 하지 않고 숨도 쉬지 않는다 */
  isStill?: boolean;
}

/** 쓰다듬는 시간을 따로 주지 않았을 때의 값(초). 안무 없이 하는 stroke 동작이 손을 대고 있는 시간이다 */
export const PET_SECONDS = 1.5;
/** 손을 뗀 뒤에도 기분이 좋은 시간(초) */
const GLAD_SECONDS = 2.8;
/** 이만큼 가까이 온 사람을 쳐다본다 */
const NOTICE = 190;
/** 손이 한 번 쓸고 돌아오는 시간(초). 안무의 손과 동물의 머리가 이 박자로 같이 움직인다 */
export const RUB_SECONDS = 0.8;
const BLINK = 0.17;

export interface IMood {
  /** 저마다 엇갈린 시각(초) */
  readonly time: number;
  /** -1에서 1까지. 1이 들이마신 때다 */
  readonly breath: number;
  /** 0이면 눈을 떴고 1이면 감았다 */
  readonly lid: number;
  /** 쳐다보는 쪽. -1이 왼쪽, 1이 오른쪽 끝이다 */
  readonly look: number;
  /** 사람이 가까이 있는 정도 */
  readonly near: number;
  /** 지금 쓰다듬는 정도와 손이 있는 쪽, 손이 오가는 정도(-1에서 1) */
  readonly pet: number;
  readonly side: -1 | 1;
  readonly rub: number;
  /** 쓰다듬는 동안과 그 뒤에 기분이 좋은 정도 */
  readonly glad: number;
  /** 그 딴짓을 하는 정도(0에서 1). 들어가고 나올 때 천천히 바뀐다 */
  doing: (name: string) => number;
  /** 그 딴짓을 시작한 뒤 지난 시간(초) */
  since: (name: string) => number;
}

export const createMind = ({ seed, idles, rest = [3.5, 9], breath = 2.6, isStill = false }: IMindPlan) => {
  const random = seeded(seed * 131 + 17);
  const between = (min: number, max: number) => min + random() * (max - min);
  const offset = random() * 10;
  let time = offset;
  let blinkIn = between(0.6, 4);
  let blinking = 1;
  let idleIn = between(1, rest[1]);
  let idle: IIdle | undefined;
  let idleAge = 0;
  let petLeft = 0;
  let petAge = 0;
  let waiting = 0;
  let gladLeft = 0;
  let side: -1 | 1 = 1;
  const look: ISpring = { p: 0, v: 0 };
  const near: ISpring = { p: 0, v: 0 };
  const pet: ISpring = { p: 0, v: 0 };
  const glad: ISpring = { p: 0, v: 0 };
  /** 아무도 없을 때 둘러보는 쪽 */
  let wander = 0;
  let wanderIn = between(1, 5);

  return {
    get time() {
      return time;
    },
    get breath() {
      return isStill ? 0 : Math.sin(((time - offset * 0.3) / breath) * Math.PI * 2);
    },
    get lid() {
      const blink = blinking < 1 ? Math.sin(blinking * Math.PI) : 0;
      return clamp(Math.max(blink, pet.p * 1.1, glad.p * 0.45), 0, 1);
    },
    get look() {
      return clamp(look.p, -1, 1);
    },
    get near() {
      return clamp(near.p, 0, 1);
    },
    get pet() {
      return clamp(pet.p, 0, 1);
    },
    get side() {
      return side;
    },
    get rub() {
      return Math.sin((petAge / RUB_SECONDS) * Math.PI * 2) * clamp(pet.p, 0, 1);
    },
    get glad() {
      return clamp(glad.p, 0, 1);
    },
    doing(name: string) {
      if (idle?.name !== name) return 0;
      return ease(idleAge / 0.28) * ease((idle.seconds - idleAge) / 0.34);
    },
    since: (name: string) => (idle?.name === name ? idleAge : 0),
    get isPetted() {
      return petLeft > 0;
    },
    /** 딴짓을 하고 있는지. 걷는 동물이 걸음을 멈출 때 본다 */
    get isIdling() {
      return !!idle;
    },
    /** 쓰다듬기 시작했다. seconds 동안 손이 닿아 있는 것으로 본다 */
    stroke(seconds: number, from: -1 | 1) {
      if (petLeft <= 0) petAge = 0;
      petLeft = Math.max(petLeft, seconds);
      gladLeft = petLeft + GLAD_SECONDS;
      side = from;
      // 하던 딴짓은 바로 끊지 않고 마무리한다.
      if (idle) idleAge = Math.max(idleAge, idle.seconds - 0.3);
    },
    /** 사람이 손을 내밀고 있다. 하던 딴짓을 마무리하고 기다린다. 프레임마다 부른다 */
    greet() {
      waiting = 0.2;
      if (idle) idleAge = Math.max(idleAge, idle.seconds - 0.3);
    },
    /** at은 동물이 있는 자리고 people은 같은 장소에 있는 사람들이다 */
    update(dt: number, at: ISpotAt, people: readonly ISpotAt[]) {
      time += dt;
      petAge += dt;
      petLeft = Math.max(0, petLeft - dt);
      waiting -= dt;
      gladLeft = Math.max(0, gladLeft - dt);
      blinking += dt / BLINK;
      blinkIn -= dt;
      if (blinkIn <= 0) {
        blinking = 0;
        // 가끔 두 번 잇달아 깜빡인다.
        blinkIn = random() < 0.18 ? 0.3 : between(2.2, 5.6);
      }
      let closest: ISpotAt | undefined;
      for (const each of people) if (distanceOf(each, at) < NOTICE && (!closest || distanceOf(each, at) < distanceOf(closest, at))) closest = each;
      if (!isStill) {
        wanderIn -= dt;
        if (wanderIn <= 0) {
          wander = between(-0.8, 0.8);
          wanderIn = between(2.5, 6);
        }
        idleAge += dt;
        if (idle && idleAge >= idle.seconds) {
          idle = undefined;
          idleIn = between(...rest);
        }
        if (!idle && petLeft <= 0 && waiting <= 0 && gladLeft < GLAD_SECONDS * 0.4) {
          idleIn -= dt;
          if (idleIn <= 0 && idles.length) {
            idle = idles[Math.floor(random() * idles.length)]!;
            idleAge = 0;
          }
        }
      }
      const isBusy = !!idle && petLeft <= 0;
      springTo(look, closest && !isBusy ? clamp((closest.x - at.x) / 46, -1, 1) : isBusy ? 0 : wander, 1.5, 0.95, dt);
      springTo(near, closest ? 1 : 0, 1.3, 1, dt);
      springTo(pet, petLeft > 0 ? 1 : 0, 2.4, 0.9, dt);
      springTo(glad, gladLeft > 0 ? 1 : 0, petLeft > 0 ? 2 : 0.8, 1, dt);
    },
    /** 쓰다듬는 사람이 선 쪽. 가장 가까운 사람을 그 사람으로 본다 */
    sideOf(at: ISpotAt, people: readonly ISpotAt[]): -1 | 1 {
      let closest = people[0];
      for (const each of people) if (distanceOf(each, at) < distanceOf(closest!, at)) closest = each;
      return closest && closest.x > at.x ? 1 : -1;
    },
  };
};
export type TMind = ReturnType<typeof createMind>;

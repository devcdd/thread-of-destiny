import { armFaultOf, type TArmFault } from "@/features/pet/armFaults";
import { BODY_HALF, type TActor } from "@/features/pet/actor";
import { ARM_POSES, HANDS, HEAD_CENTER, M } from "@/features/pet/body.js";
import type { IPoint } from "@/features/pet/ink";
import type { IStageFrame } from "@/features/pet/painter";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { advance, clipNames, clipOf, TICK } from "./acts";
import { rest } from "./clock";
import type { TLooks, TWho } from "./looks";
import type { TStudio } from "./studio";

/** 동작을 60분의 1초마다 돌리면서 손끝, 팔꿈치, 발목, 머리가 그려진 자리를 재고, 빠르기가 한 프레임에 확 바뀌는 데를 찾는다. 그림은 그리지 않는다 */

const PARTS = {
  handL: ["arm-l", HANDS.down],
  handR: ["arm-r", HANDS.down],
  elbowL: ["arm-l", ARM_POSES.down.elbow],
  elbowR: ["arm-r", ARM_POSES.down.elbow],
  footL: ["leg-l", [100 - M.ax, M.ya]],
  footR: ["leg-r", [100 - M.ax, M.ya]],
  head: ["head", HEAD_CENTER],
  hip: ["bottom", [100, M.yh]],
} as const satisfies Record<string, readonly [part: string, at: readonly number[]]>;
type TJoint = keyof typeof PARTS;
const JOINTS = Object.keys(PARTS) as TJoint[];

interface ISample {
  time: number;
  act: string;
  /** 캐릭터 좌표로 잰 자리. 배율이 달라도 같은 크기로 견준다 */
  at: Record<TJoint, IPoint>;
  /** 팔을 몸보다 앞이나 뒤에 그리는 차례 */
  layers: string;
  /** 팔의 각도와 팔꿈치를 굽힌 각. 튄 까닭을 볼 때 쓴다 */
  arms: number[];
  /** 그 프레임의 왼팔과 오른팔이 얼굴을 가리거나 접힌 막대처럼 겹쳤는지 */
  faults: Record<"L" | "R", TArmFault | undefined>;
}

/** 팔 하나가 그렇게 보인 동안 */
export interface IPassage {
  clip: string;
  who: string;
  hand: "L" | "R";
  act: string;
  fault: TArmFault;
  from: number;
  seconds: number;
}
/** 빠르기가 한 프레임에 바뀐 만큼(size)과, 그 프레임에만 앞뒤 프레임보다 더 간 거리(pop). pop이 크면 빠른 것이 아니라 순간이동한 것이다 */
export interface IJolt {
  clip: string;
  who: string;
  joint: string;
  time: number;
  act: string;
  size: number;
  pop: number;
}
export interface ISwing {
  clip: string;
  who: string;
  /** 빈손이 가장 높이 올라간 높이(어깨에서 잰 캐릭터 좌표, 위가 양수)와 옆으로 가장 멀리 나간 거리 */
  high: number;
  wide: number;
  /** 가장 빠른 손의 빠르기(캐릭터 좌표/초) */
  fast: number;
}

const sampleOf = (pet: TStudio["pet"], actor: TActor, spec: ICharacterSpec, time: number, floor: IPoint): ISample => {
  const figure = pet.figureOf(actor.isBack ? pet.rearOf(spec) : spec);
  const { pose, place } = actor;
  const at = {} as Record<TJoint, IPoint>;
  for (const joint of JOINTS) {
    const [part, [x, y]] = PARTS[joint];
    const isRight = part.endsWith("-r");
    const out = { x: 0, y: 0 };
    pet.warpOf(part, figure, pose, place)(isRight ? 200 - x! : x!, y!, out);
    at[joint] = { x: (out.x - floor.x) / place.scale, y: (out.y - floor.y) / place.scale };
  }
  const front = pet.frontArmsOf(figure, pose).join("+");
  return { time, act: `${actor.act ?? (actor.isWalking ? "걷기" : "서기")}${actor.isBack ? " 뒤" : ""}`, at, layers: front, arms: [pose.armL, pose.foldL, pose.foreL, pose.armR, pose.foldR, pose.foreR, pose.turn], faults: { L: armFaultOf(pet, figure, pose, place, false), R: armFaultOf(pet, figure, pose, place, true) } };
};

const farOf = (a: IPoint, b: IPoint) => Math.hypot(a.x - b.x, a.y - b.y);
/** 앞뒤가 바뀌면 왼쪽과 오른쪽 이름이 바뀌는데, 우산을 든 팔은 바뀌지 않는다. 바뀌는 순간에 이름 대신 가까운 쪽으로 잇는다 */
const createPairing = () => {
  let was: { sample: ISample; isBack: boolean } | undefined;
  let crossed: Record<"hand" | "foot", boolean> = { hand: false, foot: false };
  return (sample: ISample, isBack: boolean): ISample => {
    const at = { ...sample.at };
    const swap = (names: readonly ("hand" | "elbow" | "foot")[]) => {
      for (const name of names) [at[`${name}L`], at[`${name}R`]] = [at[`${name}R`], at[`${name}L`]];
    };
    for (const names of [["hand", "elbow"], ["foot"]] as const) {
      const [lead] = names;
      if (crossed[lead]) swap(names);
      if (!was || was.isBack === isBack) continue;
      const before = was.sample.at;
      const [left, right] = [`${lead}L`, `${lead}R`] as const;
      if (farOf(at[left], before[left]) + farOf(at[right], before[right]) <= farOf(at[right], before[left]) + farOf(at[left], before[right])) continue;
      swap(names);
      crossed = { ...crossed, [lead]: !crossed[lead] };
    }
    const sampled = { ...sample, at };
    was = { sample: sampled, isBack };
    return sampled;
  };
};

const TOP = 3;
/** 한 줄을 처음부터 끝까지 돌려서 잰다 */
const measureClip = (studio: TStudio, who: TWho, looks: TLooks, name: string) => {
  let frame: IStageFrame | undefined;
  const { painter } = studio;
  Object.assign(painter, { resize: () => {}, draw: (next: IStageFrame) => ((frame = next), true) });
  const scene = clipOf(studio.pet, name).open(studio, who, 40, looks);
  const canvas = document.createElement("canvas");
  const tracks = { lead: [] as ISample[], mate: [] as ISample[] };
  const pairings = { lead: createPairing(), mate: createPairing() };
  const take = () => {
    if (!scene.usesClock) scene.shoot(canvas);
    if (!frame?.spec) return;
    const origin = { x: 0, y: 0 };
    tracks.lead.push(pairings.lead(sampleOf(studio.pet, frame.actor, frame.spec, scene.time, origin), frame.actor.isBack));
    if (frame.isShared && frame.mateSpec) tracks.mate.push(pairings.mate(sampleOf(studio.pet, frame.mate, frame.mateSpec, scene.time, origin), frame.mate.isBack));
  };
  take();
  while (scene.time < scene.seconds) {
    advance([scene], TICK);
    take();
  }
  scene.close();
  const jolts: IJolt[] = [];
  const swings: ISwing[] = [];
  const passages: IPassage[] = [];
  for (const [side, samples] of Object.entries(tracks)) {
    for (const hand of ["L", "R"] as const) {
      let open: IPassage | undefined;
      for (const { time, act, faults } of samples) {
        const fault = faults[hand];
        if (!fault || open?.fault !== fault || open.act !== act) open = undefined;
        if (!fault) continue;
        if (!open) passages.push((open = { clip: name, who: side, hand, act, fault, from: time, seconds: 0 }));
        open.seconds += TICK;
      }
    }
    if (samples.length < 4) continue;
    for (const joint of JOINTS) {
      // 팔과 머리는 몸에 대고 재야, 장면이 바뀌면서 몸이 통째로 옮겨 간 것이 섞이지 않는다.
      const isOwn = joint !== "hip" && !joint.startsWith("foot");
      const spots = samples.map(({ at }) => (isOwn ? { x: at[joint].x - at.hip.x, y: at[joint].y - at.hip.y } : at[joint]));
      const steps = spots.slice(1).map((now, i) => Math.hypot(now.x - spots[i]!.x, now.y - spots[i]!.y));
      const sizes = spots.slice(2).map((c, i): IJolt => {
        const [a, b] = [spots[i]!, spots[i + 1]!];
        return { clip: name, who: side, joint, time: samples[i + 2]!.time, act: samples[i + 2]!.act, size: Math.hypot(a.x - 2 * b.x + c.x, a.y - 2 * b.y + c.y), pop: steps[i + 1]! - Math.max(steps[i]!, steps[i + 2] ?? 0) };
      });
      const kept: IJolt[] = [];
      for (const each of sizes.sort((a, b) => b.size + 2 * b.pop - a.size - 2 * a.pop)) if (kept.length < TOP && kept.every(other => Math.abs(other.time - each.time) > 0.12)) kept.push(each);
      jolts.push(...kept);
    }
    const flips = samples.slice(1).flatMap((now, i) => (now.layers === samples[i]!.layers ? [] : [`${now.time.toFixed(2)} ${samples[i]!.layers || "없음"}>${now.layers || "없음"}`]));
    const hands = samples.flatMap(({ at }, i) =>
      (["L", "R"] as const).map(hand => {
        const [point, was] = [at[`hand${hand}`], samples[i - 1]?.at[`hand${hand}`]];
        return { high: at.hip.y - point.y - (M.yh - M.ys), wide: Math.abs(point.x - at.hip.x), fast: was ? Math.hypot(point.x - was.x, point.y - was.y) / TICK : 0 };
      }),
    );
    swings.push({ clip: name, who: side, ...(flips.length ? { flips } : {}), high: Math.max(...hands.map(each => each.high)), wide: Math.max(...hands.map(each => each.wide)) - BODY_HALF, fast: Math.max(...hands.map(each => each.fast)) });
  }
  return { jolts, swings, passages, tracks };
};

/** names의 줄을 모두 잰다. 줄 대신 판의 이름을 적으면 그 판의 줄을 다 잰다 */
export const measureJolts = (studio: TStudio, who: TWho, looks: TLooks) => async (names: string[], keepsTracks: boolean) => {
  const all = clipNames(studio.pet).map(({ name }) => name);
  const picked = names.flatMap(name => (name.includes("/") ? [name] : all.filter(each => each.startsWith(`${name}/`) && !each.includes("/night-"))));
  const found = [];
  for (const name of picked) {
    try {
      const { tracks, ...measured } = measureClip(studio, who, looks, name);
      found.push({ name, ...measured, ...(keepsTracks ? { tracks } : {}) });
    } catch (error) {
      // 가구가 없거나 벽이 막혀서 지금 할 수 없는 일이 섞여 있어도 나머지는 잰다.
      found.push({ name, jolts: [], swings: [], passages: [], skipped: String(error) });
    }
    await rest();
  }
  return found;
};

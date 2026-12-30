import { CENTER, GROUND_Y, restPose, toRest, toStage, type IPlace, type IPose } from "./rig";
import type { IPoint } from "./ink";

/**
 * 방 안의 캐릭터 한 명이 움직이는 규칙. 혼자 서성이고, 손에 잡히면 늘어나다 들리고, 놓으면 떨어진다.
 * 그림은 모르고 자세(IPose)와 자리(IPlace)만 계산해서 canvas 없이 시험할 수 있다. 길이는 방 그림(360 x 330) 단위다.
 */

const GRAVITY = 2300;
/** 이만큼 잡아당기기 전에는 발이 바닥에 붙은 채 몸만 늘어난다. 캐릭터 그림판 단위다. 볼을 옆으로 당기며 놀 수 있게 옆으로는 더 늘어난다 */
const LIFT_AT = { up: 34, aside: 68 };
const MAX_THROW = 1500;
const MAX_PULL = 58;
/** 몸이 바닥에 닿는지 볼 때 쓰는 둘레 점 */
const HULL: readonly IPoint[] = [
  { x: 76, y: 210 },
  { x: 124, y: 210 },
  { x: 40, y: 122 },
  { x: 160, y: 122 },
  { x: 35, y: 84 },
  { x: 165, y: 84 },
  { x: 60, y: 34 },
  { x: 140, y: 34 },
  { x: 100, y: 22 },
];

export interface ISpring {
  p: number;
  v: number;
}

const spring = (p = 0): ISpring => ({ p, v: 0 });

/** hz만큼 빠르게 target으로 간다. zeta가 1보다 작으면 지나쳤다 돌아오며 출렁인다 */
export const springTo = (s: ISpring, target: number, hz: number, zeta: number, dt: number) => {
  const w = hz * Math.PI * 2;
  // 반만 앞질러 계산해서 프레임이 끊겨 dt가 커져도 튀지 않는다.
  const f = 1 + 2 * dt * zeta * w;
  const det = 1 / (f + dt * dt * w * w);
  const p = (f * s.p + dt * s.v + dt * dt * w * w * target) * det;
  s.v = (s.v + dt * w * w * (target - s.p)) * det;
  s.p = p;
};

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const ease = (v: number) => {
  const t = clamp(v, 0, 1);
  return t * t * (3 - 2 * t);
};
const wrap = (angle: number) => {
  const turn = (angle + Math.PI) % (Math.PI * 2);
  return (turn < 0 ? turn + Math.PI * 2 : turn) - Math.PI;
};

export type TMark = "heart" | "note" | "sparkle" | "star" | "flower" | "sleep" | "crumb" | "dust" | "sweat" | "bubble" | "question" | "surprise" | "leaf";

export type TFace = "surprised" | "dizzy" | "ouch" | "pinched" | "happy" | "sleepy" | "crying";

export interface IWorld {
  /** 캐릭터가 설 수 있는 바닥 범위. back이 벽 쪽, front가 화면 쪽이다 */
  left: number;
  right: number;
  back: number;
  front: number;
  top: number;
  /** 멀리 설수록 작아지는 배율 */
  scaleAt: (ground: number) => number;
  emit: (mark: TMark, x: number, y: number, options?: { vx?: number; vy?: number; color?: string; size?: number }) => void;
  say: (line: string) => void;
  haptic: (kind: "light" | "medium" | "heavy" | "soft" | "rigid" | "selection") => void;
  /** 혼자 있을 때 갈 만한 곳. 가구 앞이나 위다 */
  spots: ISpot[];
  /** 음악이 나오면 춤춘다 */
  hasMusic: boolean;
  random: () => number;
  /** 연못이나 가구처럼 설 수 없는 곳이 있는 바닥에서, 가려는 자리와 가장 가까운 설 수 있는 자리를 돌려준다. 없으면 바닥 범위만 지킨다 */
  fit?: (x: number, ground: number) => { x: number; ground: number };
}

export interface ISpot {
  x: number;
  ground: number;
  /** 가구 위에 앉는 높이. 없으면 앞에 서서 본다 */
  seat?: number;
  faces: -1 | 1;
  act: TAct;
  /** 다 가서 할 일을 시작할 때 가구도 같이 움직이게 부른다 */
  onArrive?: () => void;
}

export type TAct =
  | "wave"
  | "hop"
  | "dance"
  | "yawn"
  | "look"
  | "sit"
  | "hungry"
  | "sulk"
  | "admire"
  | "show"
  | "land"
  | "eat"
  | "pat"
  | "hug"
  | "love"
  | "listen"
  | "stroll"
  | "sleep"
  | "poked"
  | "cheer"
  | "embrace"
  | "kiss"
  | "blush"
  | "five"
  | "stroke";

/** 돌보기는 화면(PetPage)이 정한 시간만큼 하고, 나머지는 여기 적은 시간(초)만큼 한다 */
const ACT_SECONDS: Record<TAct, number> = {
  wave: 1.9,
  hop: 0.9,
  dance: 3.2,
  yawn: 2.2,
  look: 2.4,
  sit: 6.5,
  hungry: 2.4,
  sulk: 2.6,
  admire: 2.6,
  show: 1.2,
  land: 0.45,
  eat: 2.2,
  pat: 2,
  hug: 2.2,
  love: 2.4,
  listen: 3,
  stroll: 3.8,
  sleep: 4.2,
  poked: 0.9,
  cheer: 1.4,
  embrace: 2.4,
  kiss: 1.5,
  blush: 1.7,
  five: 1.1,
  stroke: 2,
};

export interface IMindset {
  fullness: number;
  energy: number;
  happiness: number;
  /** 꾸미는 동안처럼 돌아다니지 않고 앞을 보고 서 있게 한다 */
  staysPut: boolean;
  /** 엎어져 있어서 스스로 움직이지 않는다 */
  isDown: boolean;
}

/** 손에 든 것. each는 두 손에 하나씩, both는 두 손으로 든 큰 물건 하나다 */
export type THolding = "none" | "left" | "right" | "each" | "both";

interface IGrab {
  /** 잡힌 자리. 캐릭터 그림판 좌표다 */
  at: IPoint;
  pointer: IPoint;
  start: IPoint;
  samples: { x: number; y: number; t: number }[];
  heldFor: number;
  /** 쓰다듬듯 좌우로 문지른 횟수를 센다 */
  rubs: number;
  rubFrom: number;
  rubSide: number;
}

interface IJump {
  fromX: number;
  fromGround: number;
  fromLift: number;
  x: number;
  ground: number;
  lift: number;
  height: number;
  t: number;
  seconds: number;
  then?: () => void;
}

const CHANNELS = {
  yaw: [2.6, 0.8],
  pitch: [2.6, 0.8],
  tilt: [2.4, 0.55],
  headX: [3, 0.6],
  headY: [3.4, 0.5],
  bend: [2.4, 0.5],
  armL: [3.6, 0.45],
  armR: [3.6, 0.45],
  reachL: [4, 0.7],
  reachR: [4, 0.7],
  legLx: [7, 0.7],
  legLy: [7, 0.7],
  legRx: [7, 0.7],
  legRy: [7, 0.7],
  sit: [5, 0.75],
  hairX: [2.1, 0.22],
  hairY: [2.4, 0.3],
  skirt: [2.3, 0.22],
  itemL: [1.9, 0.18],
  itemR: [1.9, 0.18],
  itemScale: [4, 0.42],
  mouth: [7, 0.7],
  stretch: [3.8, 0.24],
  sway: [2.4, 0.5],
} as const satisfies Record<string, readonly [number, number]>;

type TChannel = keyof typeof CHANNELS;

const REST: Record<TChannel, number> = {
  yaw: 0,
  pitch: 0,
  tilt: 0,
  headX: 0,
  headY: 0,
  bend: 0,
  armL: 0,
  armR: 0,
  reachL: 1,
  reachR: 1,
  legLx: 0,
  legLy: 0,
  legRx: 0,
  legRy: 0,
  sit: 0,
  hairX: 0,
  hairY: 0,
  skirt: 0,
  itemL: 0,
  itemR: 0,
  itemScale: 1,
  mouth: 1,
  stretch: 0,
  sway: 0,
};

/** 산책할 때 배경이 흘러가는 빠르기. 발걸음도 여기에 맞춘다 */
export const STROLL_PACE = 66;

const pick = <T,>(list: readonly T[], random: () => number) => list[Math.floor(random() * list.length)]!;

export type TActorMode = "free" | "pinched" | "held" | "air" | "fallen";

/** phase는 걸음을 시작하는 때다. 둘이 나란히 걸을 때 발이 똑같이 움직이지 않게 다르게 준다 */
export const createActor = (start: { x: number; ground: number; phase?: number }) => {
  const channels = Object.fromEntries(Object.keys(CHANNELS).map(key => [key, spring(REST[key as TChannel])])) as Record<TChannel, ISpring>;
  const target: Record<TChannel, number> = { ...REST };
  const pose: IPose = restPose();
  const place: IPlace = { anchorX: 100, anchorY: GROUND_Y, x: start.x, y: start.ground, angle: 0, scale: 0.8, stretchX: 1, stretchY: 1 };

  let mode: TActorMode = "free";
  let time = 0;
  let { x, ground } = start;
  /** 바닥에서 뜬 높이. 소파에 앉거나 폴짝 뛸 때 쓴다 */
  let lift = 0;
  let vx = 0;
  let vy = 0;
  let spin = 0;
  let speed = 0;
  let phase = start.phase ?? 0;
  let isSeated = false;
  let act: { name: TAct; t: number; seconds: number; side: -1 | 1 } | undefined;
  let goal: { x: number; ground: number; then?: () => void; isHurry?: boolean; pace?: number; stuckFor: number } | undefined;
  /** 조이스틱으로 미는 방향과 가장 빠를 때의 빠르기. 크기가 1보다 작으면 그만큼 천천히 걷는다 */
  let drive: { x: number; y: number; pace: number } | undefined;
  let heading = { x: 1, y: 0 };
  /** 스스로 돌아다니지 않고 시키는 대로만 움직인다 */
  let isDriven = false;
  /** 손을 잡은 상대가 있는 쪽. 그쪽 팔을 내민다 */
  let link: -1 | 0 | 1 = 0;
  let jump: IJump | undefined;
  let grab: IGrab | undefined;
  let second: { at: IPoint; pointer: IPoint } | undefined;
  /** 놓은 뒤 출렁이며 돌아오는 자국 */
  let wobble: { at: IPoint; x: ISpring; y: ISpring; reach: number } | undefined;
  let idleFor = 0;
  let nextIdle = 1.6;
  let blinkAt = 2;
  /** 1이면 눈을 뜬 것, 0이면 감은 것 */
  let lid = 1;
  let dizzy = 0;
  let shaken = 0;
  let ouchFor = 0;
  let fallenFor = 0;
  let bites = 0;
  let gaze: { x: number; y: number; until: number } | undefined;
  let mind: IMindset = { fullness: 80, energy: 80, happiness: 80, staysPut: false, isDown: false };
  let holding: THolding = "none";
  let isStill = false;
  let lastSpotX: number | undefined;

  const setAnchor = (anchorX: number, anchorY: number) => {
    const p = toStage(place, anchorX, anchorY);
    Object.assign(place, { anchorX, anchorY, x: p.x, y: p.y });
  };

  /** 기운 채 착지했거나 뛰는 중에 잡혀서 발이 떠 있으면 바닥까지 내린다 */
  const comeDown = (seconds: number) => {
    if (lift !== 0 && !isSeated) jumpTo({ x, ground, lift: 0 }, 0, seconds);
  };

  const standUp = (world: IWorld) => {
    setAnchor(100, GROUND_Y);
    x = clamp(place.x, world.left, world.right);
    lift = Math.max(0, ground - place.y);
    channels.sway.p = wrap(place.angle);
    channels.sway.v = spin;
    mode = "free";
    vx = vy = spin = 0;
    idleFor = 0;
    nextIdle = 1.4;
    comeDown(0.14);
  };

  const begin = (name: TAct, seconds = ACT_SECONDS[name], side: -1 | 1 = 1) => {
    act = { name, t: 0, seconds, side };
    goal = drive = undefined;
    idleFor = 0;
    if (name === "eat") {
      bites = 0;
      channels.itemScale.p = 0.2;
    }
    if (name === "hug" || name === "love") channels.itemScale.p = 0.3;
    if (name !== "sit") isSeated = false;
  };

  const jumpTo = (to: { x: number; ground: number; lift: number }, height: number, seconds: number, then?: () => void) => {
    jump = { fromX: x, fromGround: ground, fromLift: lift, ...to, height, t: 0, seconds, then };
    goal = undefined;
  };

  /** pace를 주면 그 빠르기로 걷는다. 넓은 맵에서는 방에서 걷던 빠르기로 한참 걸린다 */
  const walkTo = (to: { x: number; ground: number }, then?: () => void, isHurry = false, pace?: number) => {
    act = undefined;
    isSeated = false;
    drive = undefined;
    const next = { ...to, then, isHurry, pace, stuckFor: 0 };
    if (lift !== 0) return jumpTo({ x, ground: Math.max(ground, to.ground), lift: 0 }, 14, 0.38, () => (goal = next));
    goal = next;
  };

  const fitted = (world: IWorld, toX: number, toGround: number) =>
    world.fit ? world.fit(toX, toGround) : { x: clamp(toX, world.left, world.right), ground: clamp(toGround, world.back, world.front) };

  const head = () => toStage(place, 100, 12);
  const mouth = () => toStage(place, 100 + pose.yaw * 16, 108);

  /** 지난 프레임과 이번 프레임 사이에 t초를 지났는지 */
  const passed = (at: number, dt: number) => !!act && act.t >= at && act.t - dt < at;
  const every = (gap: number, dt: number) => !!act && Math.floor(act.t / gap) !== Math.floor((act.t - dt) / gap);

  const stepAct = (dt: number, world: IWorld) => {
    if (!act) return;
    act.t += dt;
    const { name, t, seconds, side } = act;
    const left = seconds - t;
    const fade = clamp(t / 0.2, 0, 1) * clamp(left / 0.25, 0, 1);
    const at = head();
    const floatAt = () => ({ x: at.x + (world.random() - 0.5) * 90 * place.scale, y: at.y + (30 + world.random() * 40) * place.scale });

    switch (name) {
      case "wave": {
        const swing = Math.sin(t * 15);
        if (holding === "both") {
          // 두 손이 다 차 있으면 든 물건을 좌우로 흔들어 인사한다.
          target.armL = (0.6 + swing * 0.5) * fade;
          target.armR = (0.6 - swing * 0.5) * fade;
          target.tilt = Math.sin(t * 7.5) * 0.08 * fade;
          break;
        }
        const isLeft = holding === "right";
        const lean = isLeft ? -1 : 1;
        // 팔이 볼 앞뒤를 오가며 깜빡이지 않게 ARM_FRONT보다 늘 높이 들고 흔든다.
        target[isLeft ? "armL" : "armR"] = (1.42 + swing * 0.2) * fade;
        target[isLeft ? "reachL" : "reachR"] = 1 + 0.5 * fade;
        target.tilt = 0.09 * lean * fade;
        target.bend = -3 * lean * fade;
        break;
      }
      case "cheer":
      case "hop":
      case "show": {
        // 뛰기 전에 무릎을 굽히듯 납작해졌다가 튀어 오른다.
        const isCrouching = t < 0.16 || (name === "cheer" && t > 0.62 && t < 0.76);
        if (isCrouching) target.stretch = -0.17;
        if (passed(0.18, dt)) jumpTo({ x, ground, lift: 0 }, name === "show" ? 15 : 24, 0.44, () => (channels.stretch.v -= 1.8));
        const up = clamp((t - 0.14) / 0.12, 0, 1) * clamp(left / 0.2, 0, 1);
        target.armL = target.armR = t < 0.16 ? -0.16 : 0.92 * up;
        target.reachL = target.reachR = 1 + 0.3 * up;
        if (name === "show" && passed(0.45, dt)) for (const dx of [-46, 44]) world.emit("sparkle", at.x + dx * place.scale, at.y + 26 * place.scale);
        if (name === "cheer" && passed(0.76, dt)) jumpTo({ x, ground, lift: 0 }, 24, 0.44, () => (channels.stretch.v -= 1.8));
        break;
      }
      case "dance": {
        const beat = t * Math.PI * 2 * 1.05;
        target.sway = Math.sin(beat) * 0.09 * fade;
        target.tilt = Math.sin(beat + 0.6) * 0.13 * fade;
        target.stretch = Math.abs(Math.sin(beat)) * 0.07 * fade - 0.02;
        target.armL = (0.5 + Math.sin(beat) * 0.55) * fade;
        target.armR = (0.5 - Math.sin(beat) * 0.55) * fade;
        target.legLy = Math.max(0, Math.sin(beat)) * -7 * fade;
        target.legRy = Math.max(0, -Math.sin(beat)) * -7 * fade;
        target.yaw = Math.sin(beat * 0.5) * 0.45 * fade;
        if (every(0.75, dt)) world.emit("note", at.x + (world.random() - 0.5) * 110 * place.scale, at.y + 14);
        break;
      }
      case "yawn": {
        // 숨을 들이쉬며 천천히 기지개를 켰다가 내쉬면서 툭 내려온다.
        const up = ease(t / 0.75) * (1 - ease((t - 1.4) / 0.3));
        const after = ease((t - 1.45) / 0.2) * clamp(left / 0.3, 0, 1);
        target.armL = target.armR = 1.32 * up + Math.sin(t * 24) * 0.03 * up;
        target.reachL = target.reachR = 1 + 0.42 * up;
        target.stretch = 0.09 * up - 0.05 * after;
        target.pitch = -0.6 * up + 0.35 * after;
        target.tilt = 0.07 * up;
        target.mouth = 0.3 + up;
        break;
      }
      case "look":
        target.yaw = Math.sin((t / seconds) * Math.PI * 2) * 0.95;
        target.pitch = -0.25 * fade;
        break;
      case "hungry":
        target.pitch = 0.55 * fade;
        target.armL = target.armR = -0.2 * fade;
        target.headY = 3 * fade;
        target.stretch = -0.03 + Math.sin(t * 9) * 0.012;
        if (passed(0.5, dt)) world.say("꼬르륵…");
        break;
      case "sulk":
        target.yaw = -0.95 * side * fade;
        target.pitch = -0.2 * fade;
        target.legRy = Math.max(0, Math.sin(t * 13)) * -7 * fade;
        target.sway = 0.03 * side * fade;
        break;
      case "admire":
        target.yaw = 0.85 * side * fade;
        target.pitch = 0.15 * fade;
        target.bend = 7 * side * fade;
        target.tilt = Math.sin(t * 5) * 0.05 * fade;
        if (passed(0.9, dt)) world.emit(world.random() < 0.5 ? "heart" : "sparkle", at.x, at.y - 4);
        break;
      case "sit": {
        const kick = Math.sin(t * 5.4) * 2.4;
        target.sit = 1;
        target.legLy = kick;
        target.legRy = -kick;
        target.tilt = Math.sin(t * 1.5) * 0.05;
        target.stretch = -0.03;
        break;
      }
      case "land":
        target.stretch = -0.16 * clamp(left / 0.3, 0, 1);
        target.armL = target.armR = 0.8 * fade;
        target.legLx = -5 * fade;
        target.legRx = 5 * fade;
        break;
      case "poked":
        target.stretch = -0.05 * fade;
        target.tilt = -0.12 * side * fade;
        target.yaw = 0.4 * side * fade;
        break;
      case "eat": {
        const chew = [0.42, 0.78, 1.12, 1.46, 1.72].filter(at => at < seconds - 0.25);
        for (const [i, when] of chew.entries())
          if (passed(when, dt)) {
            bites = i + 1;
            channels.headY.v += 34;
            channels.stretch.v -= 0.7;
            const from = mouth();
            for (let n = 0; n < 4; n++) world.emit("crumb", from.x + (n - 1.5) * 4, from.y + 6, { vx: (world.random() - 0.5) * 90, vy: -40 - world.random() * 60 });
          }
        // 베어 물기 직전에 입을 크게 벌리고, 그 사이에는 오물오물 씹는다.
        const next = chew.find(at => at > t);
        target.mouth = next !== undefined && next - t < 0.15 ? 1.2 : 0.5 + Math.sin(t * 22) * 0.2;
        target.pitch = 0.28 * fade;
        target.tilt = Math.sin(t * 8.5) * 0.035;
        target.itemScale = left < 0.32 ? 0 : 1;
        target.legLy = Math.max(0, Math.sin(t * 9)) * -3;
        target.legRy = Math.max(0, -Math.sin(t * 9)) * -3;
        if (passed(seconds - 0.3, dt)) for (const dx of [-52, 50]) world.emit("sparkle", at.x + dx * place.scale, at.y + 40 * place.scale);
        break;
      }
      case "pat": {
        const stroke = Math.sin(t * 9.5);
        target.tilt = stroke * 0.1 * fade;
        target.headX = stroke * 3.2 * fade;
        target.stretch = -0.06 * fade;
        target.pitch = 0.2 * fade;
        if (every(0.62, dt)) world.emit(world.random() < 0.6 ? "heart" : "note", floatAt().x, floatAt().y);
        break;
      }
      case "hug": {
        const squeeze = Math.max(0, Math.sin(t * 5.6));
        target.stretch = (0.1 - squeeze * 0.17) * fade;
        target.sway = Math.sin(t * 2.8) * 0.07 * fade;
        target.tilt = Math.sin(t * 2.8 + 0.5) * 0.09 * fade;
        target.itemScale = 1 + squeeze * 0.14;
        if (every(0.3, dt)) world.emit("heart", floatAt().x, floatAt().y, { size: 0.8 + world.random() * 0.6 });
        break;
      }
      case "love": {
        const thump = Math.max(0, Math.sin(t * 8.4)) ** 3;
        target.itemScale = 1.05 + thump * 0.3;
        target.stretch = 0.02 + thump * 0.05;
        target.tilt = Math.sin(t * 4.2) * 0.08 * fade;
        if (every(0.16, dt)) {
          // 얼굴을 가리지 않게 양옆으로 퍼진다.
          const out = world.random() < 0.5 ? -1 : 1;
          world.emit("heart", place.x + out * 48 * place.scale, place.y - 70 * place.scale, { vx: out * (50 + world.random() * 130), vy: -110 - world.random() * 90, size: 0.7 + world.random() * 0.8 });
        }
        break;
      }
      case "listen": {
        const beat = t * Math.PI * 2 * 0.72;
        const kick = Math.sin(beat * 2) * 3;
        target.sway = Math.sin(beat) * 0.05;
        target.tilt = Math.sin(beat + 0.5) * 0.14;
        target.sit = 1;
        target.legLy = kick;
        target.legRy = -kick;
        target.armL = 0.25 + Math.sin(beat) * 0.25;
        target.armR = 0.25 - Math.sin(beat) * 0.25;
        break;
      }
      case "stroll":
        target.yaw = 0.8;
        break;
      case "embrace": {
        // side는 상대가 있는 쪽이다. 그쪽 팔을 크게 벌려 감싸고 몸을 기댄다.
        const squeeze = Math.max(0, Math.sin(t * 5.6));
        const [near, far, reach] = side > 0 ? (["armR", "armL", "reachR"] as const) : (["armL", "armR", "reachL"] as const);
        target[near] = (0.95 + squeeze * 0.12) * fade;
        target[far] = 0.5 * fade;
        target[reach] = 1 + 0.35 * fade;
        target.bend = 7 * side * fade;
        target.tilt = 0.12 * side * fade;
        target.yaw = 0.75 * side * fade;
        target.stretch = (0.04 - squeeze * 0.1) * fade;
        if (every(0.34, dt)) world.emit("heart", floatAt().x, floatAt().y, { size: 0.8 + world.random() * 0.6 });
        break;
      }
      case "kiss": {
        const lean = ease(t / 0.35) * (1 - ease((t - 0.75) / 0.3));
        target.bend = 10 * side * lean;
        target.yaw = 0.95 * side * Math.min(1, lean * 1.4);
        target.tilt = 0.15 * side * lean;
        target.headX = 5 * side * lean;
        target.mouth = 1 - 0.6 * lean;
        if (passed(0.5, dt)) {
          const from = mouth();
          world.emit("heart", from.x + 18 * side * place.scale, from.y - 10 * place.scale, { vy: -64, size: 1.1 });
          world.haptic("soft");
        }
        if (t > 0.9) target.stretch = Math.sin((t - 0.9) * 14) * 0.04 * clamp(left / 0.3, 0, 1);
        break;
      }
      case "blush": {
        target.tilt = Math.sin(t * 11) * 0.07 * fade;
        target.stretch = (-0.05 + Math.max(0, Math.sin(t * 5.5)) * 0.04) * fade;
        target.pitch = 0.18 * fade;
        target.armL = target.armR = 0.2 * fade;
        if (every(0.4, dt)) world.emit("heart", floatAt().x, floatAt().y, { size: 0.7 + world.random() * 0.5 });
        break;
      }
      case "stroke": {
        const [arm, reach] = side > 0 ? (["armR", "reachR"] as const) : (["armL", "reachL"] as const);
        target[arm] = (0.92 + Math.sin(t * 9.5) * 0.1) * fade;
        target[reach] = 1 + 0.42 * fade;
        target.yaw = 0.7 * side * fade;
        target.bend = 3.5 * side * fade;
        break;
      }
      case "five": {
        const up = ease(t / 0.22) * (1 - ease((t - 0.5) / 0.25));
        const [arm, reach] = side > 0 ? (["armR", "reachR"] as const) : (["armL", "reachL"] as const);
        target[arm] = 1.05 * up;
        target[reach] = 1 + 0.45 * up;
        target.yaw = 0.6 * side * fade;
        target.bend = 4 * side * up;
        if (passed(0.3, dt)) channels.stretch.v += 1.6;
        if (passed(0.55, dt)) jumpTo({ x, ground, lift: 0 }, 16, 0.36, () => (channels.stretch.v -= 1.4));
        break;
      }
      case "sleep":
        target.pitch = -0.1;
        break;
    }
    if (t >= seconds) {
      const wasSitting = name === "sit";
      act = undefined;
      nextIdle = 0.9 + world.random() * 1.6;
      if (wasSitting && lift !== 0) {
        isSeated = false;
        jumpTo({ x, ground: Math.min(world.front, ground + 5), lift: 0 }, 16, 0.4, () => (channels.stretch.v -= 1.4));
      }
    }
  };

  /**
   * 뒤뚱뒤뚱 걷는 걸음. 몸이 정면을 보고 있어서 다리를 앞뒤로 엇갈리는 대신 한 발씩 들고, 디딘 발 쪽으로 몸을 기울인다.
   * towardX와 towardY는 나아가는 방향이고, 몸이 튀어 오른 높이를 돌려준다
   */
  const gait = (dt: number, pace: number, towardX: number, towardY: number) => {
    const cadence = 7 + pace * 0.07;
    phase += cadence * dt;
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    // 바닥을 디딘 발은 몸이 나아간 만큼 뒤로 밀려야 미끄러져 보이지 않는다.
    const stride = Math.min(10, pace / (cadence * place.scale));
    // 가운데로 모이는 쪽은 반만 옮긴다. 그대로 옮기면 두 신발이 겹쳐 하나로 보인다.
    const left = s * stride * towardX;
    const inward = left > 0 ? 0.5 : 1;
    target.legLx = left * inward;
    target.legRx = -left * inward;
    target.legLy = Math.max(0, c) * -8.5 + s * stride * 0.5 * towardY;
    target.legRy = Math.max(0, -c) * -8.5 - s * stride * 0.5 * towardY;
    // 용수철이 늦게 따라오는 만큼 앞당겨서, 발을 가장 높이 들었을 때 몸이 가장 많이 기운다.
    const roll = Math.cos(phase + cadence * 0.09);
    const swing = Math.cos(phase + cadence * 0.045);
    target.sway = roll * 0.045;
    target.tilt = roll * -0.028;
    const spread = clamp(0.1 + pace * 0.0035, 0.2, 0.5);
    target.armL = spread + swing * 0.18;
    target.armR = spread - swing * 0.18;
    target.bend = 2.5 * towardX;
    target.stretch = Math.abs(c) * 0.035 - 0.012;
    return Math.abs(c) * (2.6 + pace * 0.016);
  };

  const stepWalk = (dt: number, world: IWorld) => {
    if (!goal) return 0;
    const dx = goal.x - x;
    // 바닥은 비스듬히 누워 보여서 앞뒤로는 옆보다 짧게 걸어도 같은 거리다.
    const dy = (goal.ground - ground) * 1.8;
    const distance = Math.hypot(dx, dy);
    const isTired = mind.energy < 35 || mind.fullness < 20;
    const top = goal.pace ?? (goal.isHurry ? 118 : isTired ? 34 : 56);
    speed += clamp(Math.min(top, distance * 3.4 + 12) - speed, -260 * dt, Math.max(170, top * 2.2) * dt);
    if (distance < 1.5) {
      const { then } = goal;
      goal = undefined;
      speed = 0;
      nextIdle = 0.7 + world.random() * 1.8;
      idleFor = 0;
      then?.();
      return 0;
    }
    const step = Math.min(distance, speed * dt);
    const next = fitted(world, x + (dx / distance) * step, ground + ((dy / distance) * step) / 1.8);
    // 막힌 데로 계속 걸으면 제자리걸음을 해서, 잠깐 버티다 그만둔다.
    goal.stuckFor = Math.hypot(next.x - x, (next.ground - ground) * 1.8) < step * 0.3 ? goal.stuckFor + dt : 0;
    ({ x, ground } = next);
    if (goal.stuckFor > 0.3) {
      goal = undefined;
      speed = 0;
      return 0;
    }
    const bob = gait(dt, speed, dx / distance, dy / distance);
    target.yaw = clamp(dx / 14, -0.9, 0.9);
    target.pitch = dy < -6 ? -0.2 : 0;
    if (isTired) target.pitch = 0.45;
    return bob;
  };

  /** 조이스틱이 미는 쪽으로 걷는다. 손을 떼면 미끄러지지 않고 금방 선다 */
  const stepDrive = (dt: number, world: IWorld) => {
    const push = drive!;
    const size = Math.min(1, Math.hypot(push.x, push.y));
    if (size > 0.01) heading = { x: push.x / Math.hypot(push.x, push.y), y: push.y / Math.hypot(push.x, push.y) };
    speed += clamp(push.pace * size - speed, -1100 * dt, 640 * dt);
    if (size <= 0.01 && speed < 6) {
      drive = undefined;
      speed = 0;
      nextIdle = 2 + world.random() * 2;
      return 0;
    }
    ({ x, ground } = fitted(world, x + heading.x * speed * dt, ground + (heading.y * speed * dt) / 1.8));
    idleFor = 0;
    const bob = gait(dt, speed, heading.x, heading.y);
    target.yaw = clamp(heading.x * 0.9, -0.9, 0.9);
    target.pitch = heading.y < -0.5 ? -0.2 : 0;
    return bob;
  };

  /** 가만히 있는 시간이 차면 다음에 할 일을 고른다 */
  const think = (world: IWorld) => {
    if (mind.isDown || isStill || isDriven) return;
    if (mind.staysPut) {
      const middle = (world.left + world.right) / 2;
      if (Math.abs(x - middle) > 12) return walkTo({ x: middle, ground: Math.max(ground, 290) }, undefined, true);
      nextIdle = 3 + world.random() * 3;
      begin(pick(["look", "wave"] as const, world.random));
      return;
    }
    if (world.hasMusic) return begin("dance");
    const roll = world.random();
    if (mind.fullness <= 25 && roll < 0.35) return begin("hungry");
    if (mind.energy <= 30 && roll < 0.35) return begin("yawn");
    if (mind.happiness <= 20 && roll < 0.35) return begin("sulk", undefined, world.random() < 0.5 ? -1 : 1);
    // 같은 가구만 되풀이해서 찾아가지 않는다.
    const spots = world.spots.filter(each => each.x !== lastSpotX);
    if (roll < 0.34 && spots.length > 0) {
      const spot = pick(spots, world.random);
      lastSpotX = spot.x;
      walkTo(spot, () => {
        spot.onArrive?.();
        if (spot.seat === undefined) return begin(spot.act, undefined, spot.faces);
        jumpTo({ x: spot.x, ground: spot.ground, lift: spot.seat }, 24, 0.5, () => {
          spot.onArrive?.();
          channels.stretch.v -= 2;
          isSeated = true;
          begin("sit", 5 + world.random() * 5);
        });
      });
      return;
    }
    if (roll < 0.72) {
      const reach = 60 + world.random() * 130;
      const toX = clamp(x + (world.random() < 0.5 ? -1 : 1) * reach, world.left + 14, world.right - 14);
      walkTo({ x: Math.abs(toX - x) < 30 ? clamp(world.left + world.right - x, world.left, world.right) : toX, ground: world.back + (0.35 + world.random() * 0.6) * (world.front - world.back) });
      return;
    }
    begin(pick(mind.happiness > 60 ? (["wave", "hop", "look", "dance", "look"] as const) : (["look", "yawn", "look"] as const), world.random));
  };

  const lowest = () => HULL.reduce((most, point) => {
    const p = toStage(place, point.x, point.y);
    return p.y > most.y ? p : most;
  }, { x: 0, y: -Infinity });

  const bump = (impact: number, world: IWorld) => {
    channels.stretch.v -= Math.min(5.5, impact / 190);
    world.haptic(impact > 900 ? "heavy" : impact > 520 ? "medium" : "light");
  };

  const startAir = (nextVx: number, nextVy: number, nextSpin: number) => {
    setAnchor(CENTER.x, CENTER.y);
    mode = "air";
    act = goal = jump = undefined;
    isSeated = false;
    vx = nextVx;
    vy = nextVy;
    spin = nextSpin;
  };

  const stepHeld = (dt: number, world: IWorld) => {
    const g = grab!;
    g.heldFor += dt;
    const beforeVx = vx;
    const beforeVy = vy;
    const px: ISpring = { p: place.x, v: vx };
    const py: ISpring = { p: place.y, v: vy };
    springTo(px, g.pointer.x, 6.5, 0.72, dt);
    springTo(py, g.pointer.y, 6.5, 0.72, dt);
    place.x = px.p;
    place.y = py.p;
    vx = px.v;
    vy = py.v;
    const ax = clamp((vx - beforeVx) / dt, -9000, 9000);
    const ay = clamp((vy - beforeVy) / dt, -9000, 9000);

    // 잡힌 점에 매달린 흔들이. psi는 아래에서 잰 무게중심의 각이다.
    const armX = CENTER.x - place.anchorX;
    const armY = CENTER.y - place.anchorY;
    const length = Math.max(34, Math.hypot(armX, armY)) * place.scale;
    const psi = Math.atan2(armX, armY) - place.angle;
    const pull = (-ax * Math.cos(psi) - (GRAVITY - ay) * Math.sin(psi)) / length;
    spin += -clamp(pull, -260, 260) * dt * 0.62;
    spin *= Math.exp(-dt * 2.7);
    spin = clamp(spin, -16, 16);
    place.angle += spin * dt;

    shaken = shaken * Math.exp(-dt * 0.9) + (Math.abs(spin) * 0.16 + Math.hypot(ax, ay) / 24000) * dt * 2.2;
    if (Math.abs(wrap(place.angle)) > 2.2) shaken += dt * 0.4;
    if (shaken > 2.3 && dizzy <= 0) {
      dizzy = 2.4;
      world.say(pick(["어질어질…", "으으, 어지러워"], world.random));
    }
    const low = lowest();
    if (low.y > ground) ground = Math.min(world.front, low.y);
  };

  const stepAir = (dt: number, world: IWorld) => {
    vy += GRAVITY * dt;
    place.x += vx * dt;
    place.y += vy * dt;
    place.angle += spin * dt;
    // 고양이처럼 발부터 떨어지려고 몸을 돌린다. 세게 돌던 중이면 다 못 돌고 넘어진다.
    spin += -wrap(place.angle) * 26 * dt - spin * 0.7 * dt;
    const margin = 46 * place.scale;
    if (place.x < world.left - margin || place.x > world.right + margin) {
      place.x = clamp(place.x, world.left - margin, world.right + margin);
      if (Math.abs(vx) > 160) {
        bump(Math.abs(vx) * 0.7, world);
        for (let i = 0; i < 3; i++) world.emit("star", place.x + Math.sign(vx) * 44, place.y - 30 + i * 18, { vx: -Math.sign(vx) * 60 });
        ouchFor = 0.7;
      }
      vx *= -0.55;
      spin *= -0.6;
    }
    if (place.y < world.top) {
      place.y = world.top;
      if (vy < -200) bump(-vy * 0.6, world);
      vy = Math.abs(vy) * 0.35;
    }
    const low = lowest();
    if (low.y < ground || vy < 0) return;
    place.y -= low.y - ground;
    const impact = vy;
    bump(impact, world);
    for (const side of [-1, 1]) world.emit("dust", low.x + side * 20, ground - 3, { vx: side * (30 + impact * 0.05) });
    if (impact > 520) {
      vy = -impact * 0.34;
      vx *= 0.62;
      spin = spin * 0.55 + ((place.x - low.x) / 40) * 2.4;
      return;
    }
    if (Math.abs(wrap(place.angle)) < 0.85) {
      const isRough = ouchFor > 0 || shaken > 1.4;
      standUp(world);
      begin("land");
      if (isRough) dizzy = Math.max(dizzy, 1.3);
      return;
    }
    mode = "fallen";
    fallenFor = 0;
    dizzy = Math.max(dizzy, 1.9);
    ouchFor = 1.1;
    world.say(pick(["아야야…", "철푸덕!", "아이고 머리야"], world.random));
    for (let i = 0; i < 4; i++) world.emit("star", place.x + (i - 1.5) * 24, place.y - 20 - (i % 2) * 12, { vx: (i - 1.5) * 20, vy: -60 });
  };

  const stepFallen = (dt: number) => {
    fallenFor += dt;
    const flat = wrap(place.angle) > 0 ? Math.PI / 2 : -Math.PI / 2;
    const angle: ISpring = { p: wrap(place.angle), v: spin };
    springTo(angle, flat, 2.4, 0.42, dt);
    place.angle = angle.p;
    spin = angle.v;
    vx *= Math.exp(-dt * 6);
    place.x += vx * dt;
    place.y += ground - lowest().y;
    target.legLy = Math.sin(time * 7) * 3;
    target.legRy = -Math.sin(time * 7) * 3;
    if (fallenFor > 1.15) startAir(0, -430, -Math.sign(place.angle) * 3.6);
  };

  /** 거꾸로 들거나 휘두를 때 팔다리와 머리카락이 실제 아래쪽으로 늘어진다 */
  const dangle = (ax: number, ay: number, struggle: number) => {
    const gx = -ax;
    const gy = GRAVITY - ay;
    const size = Math.max(1, Math.hypot(gx, gy));
    const cos = Math.cos(place.angle);
    const sin = Math.sin(place.angle);
    const downX = (gx * cos + gy * sin) / size;
    const downY = (-gx * sin + gy * cos) / size;
    const kick = Math.sin(time * 11) * struggle;
    target.legLx = downX * 20 - 2;
    target.legRx = downX * 20 + 2;
    target.legLy = downY * 7 + kick * 6;
    target.legRy = downY * 7 - kick * 6;
    const raise = (1 - downY) * 0.85;
    target.armL = raise - downX * 0.9 + 0.2 + (0.5 + Math.sin(time * 13) * 0.35) * struggle;
    target.armR = raise + downX * 0.9 + 0.2 + (0.5 - Math.sin(time * 13) * 0.35) * struggle;
    target.reachL = target.reachR = 1.06 + 0.2 * struggle;
    target.hairX = downX * 24;
    target.hairY = (downY - 1) * 18;
    target.skirt = downX * 16;
    target.itemL = -downX * 0.9;
    target.itemR = -downX * 0.9;
    target.headX = downX * 5;
    target.tilt = -downX * 0.12;
  };

  /** 물건을 든 팔은 조금만 들고 옆으로 뺀다. 빈손처럼 높이 들면 물건이 얼굴을 덮는다 */
  const steadyHands = () => {
    const steady = (arm: "armL" | "armR", reach: "reachL" | "reachR") => {
      target[reach] = 1 + Math.max(0, target[arm]) * 0.25;
      target[arm] = clamp(target[arm] * 0.45, -0.12, 0.6);
    };
    if (holding === "left" || holding === "each") steady("armL", "reachL");
    if (holding === "right" || holding === "each") steady("armR", "reachR");
  };

  const updatePulls = (dt: number) => {
    pose.pulls = [];
    if (grab) {
      const p = toRest(place, grab.pointer.x, grab.pointer.y);
      const dx = p.x - grab.at.x;
      const dy = p.y - grab.at.y;
      const size = Math.hypot(dx, dy);
      const k = size > MAX_PULL ? MAX_PULL / size : 1;
      pose.pulls.push({ x: grab.at.x, y: grab.at.y, dx: dx * k, dy: dy * k, reach: 34 });
    }
    if (second && grab) {
      const p = toRest(place, second.pointer.x, second.pointer.y);
      const dx = clamp(p.x - second.at.x, -60, 60);
      const dy = clamp(p.y - second.at.y, -60, 60);
      pose.pulls.push({ x: second.at.x, y: second.at.y, dx, dy, reach: 34 });
    }
    if (wobble) {
      springTo(wobble.x, 0, 4.6, 0.13, dt);
      springTo(wobble.y, 0, 4.6, 0.13, dt);
      pose.pulls.push({ x: wobble.at.x, y: wobble.at.y, dx: wobble.x.p, dy: wobble.y.p, reach: wobble.reach });
      if (Math.abs(wobble.x.p) + Math.abs(wobble.y.p) + (Math.abs(wobble.x.v) + Math.abs(wobble.y.v)) * 0.02 < 0.12) wobble = undefined;
    }
  };

  const snapBack = () => {
    const pull = pose.pulls[0];
    if (!grab || !pull) return;
    wobble = { at: grab.at, x: { p: pull.dx, v: 0 }, y: { p: pull.dy, v: 0 }, reach: pull.reach };
  };

  const step = (dt: number, world: IWorld) => {
    time += dt;
    Object.assign(target, REST);
    dizzy = Math.max(0, dizzy - dt);
    ouchFor = Math.max(0, ouchFor - dt);
    const beforeX = place.x;
    const beforeY = place.y;
    const wasVx = vx;
    const wasVy = vy;
    let bob = 0;

    if (mode === "held") {
      stepHeld(dt, world);
      dangle((vx - wasVx) / dt, (vy - wasVy) / dt, clamp(1.5 - grab!.heldFor * 0.6, 0.12, 1));
    } else if (mode === "air") {
      stepAir(dt, world);
      if (mode === "air") {
        dangle(0, GRAVITY * 0.7, 0.8);
        target.stretch = clamp(Math.abs(vy) / 5200, 0, 0.16);
      }
    } else if (mode === "fallen") stepFallen(dt);

    if (mode === "free" || mode === "pinched") {
      if (mode === "pinched") {
        // 잡아당기는 쪽으로 몸이 끌려간다.
        const pull = pose.pulls[0];
        if (pull && !mind.isDown) {
          target.bend = clamp(pull.dx * 0.16, -7, 7);
          target.sway = clamp(pull.dx * 0.003, -0.12, 0.12);
          target.stretch = clamp(-pull.dy * 0.0026, -0.09, 0.1);
          target.yaw = clamp(pull.dx * 0.012, -0.5, 0.5);
        }
      } else if (jump) {
        jump.t += dt;
        const t = clamp(jump.t / jump.seconds, 0, 1);
        x = jump.fromX + (jump.x - jump.fromX) * t;
        ground = jump.fromGround + (jump.ground - jump.fromGround) * t;
        lift = jump.fromLift + (jump.lift - jump.fromLift) * t + jump.height * 4 * t * (1 - t);
        target.stretch = t < 0.5 ? 0.09 : 0.02;
        target.legLy = target.legRy = -5 * Math.sin(t * Math.PI);
        if (act) stepAct(dt, world);
        else target.yaw = clamp((jump.x - jump.fromX) / 60, -0.7, 0.7);
        if (jump && t >= 1) {
          const { then } = jump;
          lift = jump.lift;
          jump = undefined;
          then?.();
        }
      } else if (drive) bob = stepDrive(dt, world);
      else if (act) {
        if (act.name === "stroll") bob = gait(dt, STROLL_PACE, 1, 0);
        stepAct(dt, world);
      } else if (goal) bob = stepWalk(dt, world);
      else {
        idleFor += dt;
        if (!isStill) {
          target.bend = Math.sin(time * 0.9) * 1.3;
          target.tilt = Math.sin(time * 0.7) * 0.022;
        }
        if (gaze && time < gaze.until) {
          target.yaw = clamp((gaze.x - x) / 110, -0.95, 0.95);
          target.pitch = clamp((gaze.y - (ground - 100)) / 150, -0.8, 0.8);
        }
        if (idleFor > nextIdle) think(world);
      }
      springTo(channels.sway, target.sway, 2.4, 0.5, dt);
      const scale = world.scaleAt(ground);
      Object.assign(place, { anchorX: 100, anchorY: GROUND_Y, x, y: ground - lift - bob * scale, angle: channels.sway.p, scale });
      vx = (place.x - beforeX) / dt;
      vy = (place.y - beforeY) / dt;
      target.hairX = clamp(-vx * 0.07, -12, 12);
      target.hairY = clamp(-vy * 0.02, -7, 7);
      target.skirt = clamp(-vx * 0.05, -8, 8);
      target.itemL = clamp(vx * 0.004, -0.35, 0.35);
      target.itemR = target.itemL;
    } else place.scale = world.scaleAt(ground);

    if (isSeated && act?.name !== "sit") isSeated = false;
    if (link !== 0 && mode === "free" && !act && !jump) {
      target[link > 0 ? "armR" : "armL"] = 0.46;
      target[link > 0 ? "reachR" : "reachL"] = 1.14;
    }
    steadyHands();

    for (const key of Object.keys(CHANNELS) as TChannel[]) {
      if (key === "sway") continue;
      const [hz, zeta] = CHANNELS[key];
      springTo(channels[key], target[key], hz, zeta, dt);
    }
    // 납작해지면 옆으로 퍼지고 길어지면 홀쭉해져서 부피가 같아 보인다.
    const stretch = clamp(channels.stretch.p, -0.34, 0.34);
    place.stretchY = 1 + stretch;
    place.stretchX = 1 - stretch * 0.72;

    // 가끔 두 번 잇달아 깜빡인다.
    if (time > blinkAt) blinkAt = time + (world.random() < 0.18 ? 0.3 : 2.2 + world.random() * 3.6);
    const isTurning = Math.abs(channels.yaw.v) > 7;
    const isShut = (blinkAt - time < 0.08 && !isStill) || isTurning;
    lid = clamp(lid + (isShut ? -dt / 0.05 : dt / 0.1), 0, 1);
    pose.breath = isStill ? 0 : (Math.sin(time * (mind.energy < 30 ? 1.7 : 2.5)) + 1) / 2;
    Object.assign(pose, {
      yaw: clamp(channels.yaw.p, -1.1, 1.1),
      pitch: channels.pitch.p,
      tilt: channels.tilt.p,
      headX: channels.headX.p,
      headY: channels.headY.p,
      bend: channels.bend.p,
      armL: channels.armL.p,
      armR: channels.armR.p,
      reachL: channels.reachL.p,
      reachR: channels.reachR.p,
      legL: { x: channels.legLx.p, y: channels.legLy.p },
      legR: { x: channels.legRx.p, y: channels.legRy.p },
      sit: clamp(channels.sit.p, 0, 1),
      hairX: channels.hairX.p,
      hairY: channels.hairY.p,
      skirt: channels.skirt.p,
      itemL: channels.itemL.p,
      itemR: channels.itemR.p,
      itemScale: Math.max(0, channels.itemScale.p),
      blink: lid,
      mouthOpen: clamp(channels.mouth.p, 0.1, 1.5),
      bites,
      time,
    });
    updatePulls(dt);
  };

  /** 프레임이 끊겨도 같은 결과가 나오게 잘게 나눠 계산한다 */
  const update = (seconds: number, world: IWorld) => {
    let left = Math.min(seconds, 0.1);
    while (left > 0.0001) {
      const dt = Math.min(left, 1 / 120);
      step(dt, world);
      left -= dt;
    }
  };

  const velocityOf = (g: IGrab, now: number) => {
    const recent = g.samples.filter(sample => now - sample.t <= 90);
    const first = recent[0];
    const last = recent.at(-1);
    if (!first || !last || last.t - first.t < 8) return { x: 0, y: 0 };
    const seconds = (last.t - first.t) / 1000;
    const v = { x: (last.x - first.x) / seconds, y: (last.y - first.y) / seconds };
    const size = Math.hypot(v.x, v.y);
    const k = size > MAX_THROW ? MAX_THROW / size : 1;
    return { x: v.x * k, y: v.y * k };
  };

  return {
    pose,
    place,
    update,
    get mode() {
      return mode;
    },
    get act() {
      return act?.name;
    },
    get actTime() {
      return act?.t ?? 0;
    },
    get actLeft() {
      return act ? act.seconds - act.t : 0;
    },
    get ground() {
      return ground;
    },
    get isSeated() {
      return isSeated;
    },
    get isWalking() {
      return !!goal || !!drive;
    },
    /** 지금 걷는 빠르기. 서 있으면 0이다 */
    get speed() {
      return goal || drive ? speed : 0;
    },
    /** 출렁이거나 어지러운 것처럼 만진 뒤의 움직임이 남아 있는지 */
    get isLively() {
      return !!jump || !!wobble || dizzy > 0 || ouchFor > 0 || Math.abs(channels.stretch.v) > 0.2 || Math.abs(channels.sway.v) > 0.2;
    },
    /** 모든 관절이 멈췄는지. 움직임 줄이기에서 그리기를 쉬어도 되는지 볼 때 쓴다 */
    get isAtRest() {
      return !this.isLively && !(gaze && time < gaze.until) && Object.values(channels).every(channel => Math.abs(channel.v) < 0.04);
    },
    get lift() {
      return mode === "free" || mode === "pinched" ? lift : Math.max(0, ground - lowest().y);
    },
    /** 지금 몸에 일어난 일 때문에 잠깐 바꿔 짓는 얼굴 */
    get face(): TFace | undefined {
      if (mode === "fallen") return fallenFor < 0.5 ? "ouch" : "dizzy";
      if (ouchFor > 0) return "ouch";
      if (dizzy > 0) return "dizzy";
      if (mode === "pinched" && pose.pulls[0] && Math.hypot(pose.pulls[0].dx, pose.pulls[0].dy) > 7) return grab && grab.rubs >= 2 ? "happy" : "pinched";
      if (mode === "held") return mind.isDown ? "crying" : grab!.heldFor < 2.6 ? "surprised" : undefined;
      if (mode === "air") return mind.isDown ? "crying" : "surprised";
      if (act?.name === "land" || act?.name === "cheer" || act?.name === "dance" || act?.name === "show") return "happy";
      if (act?.name === "embrace" || act?.name === "blush" || act?.name === "five") return "happy";
      if (act?.name === "yawn") return "sleepy";
      return undefined;
    },
    setMind(next: IMindset) {
      mind = next;
      if (next.isDown) {
        act = goal = undefined;
      }
    },
    setHolding(next: THolding) {
      holding = next;
    },
    /** 손에 다시 든 물건이 작게 나타나 제 크기로 커진다 */
    popItem() {
      channels.itemScale.p = 0.2;
    },
    setStill(next: boolean) {
      isStill = next;
    },
    begin,
    /** 하던 행동을 처음으로 되돌리지 않고 지금부터 seconds만큼 더 이어 간다. 연타할 때 쓴다 */
    extend(seconds: number) {
      if (act) act.seconds = act.t + seconds;
    },
    /** 붙잡혀서 멈춰 있던 행동을 이어서 하지 않게 버린다 */
    dropAct() {
      act = undefined;
    },
    walkTo,
    jumpTo,
    /** 조이스틱이 미는 방향(화면에서 오른쪽과 아래가 양수)과 가장 빠를 때의 빠르기를 넘긴다. 밀기 시작하면 하던 행동을 멈추고, 앉아 있었으면 일어난다 */
    steer(dx: number, dy: number, pace: number) {
      const isPushing = Math.hypot(dx, dy) > 0.01;
      if (!isPushing) {
        if (drive) drive = { x: 0, y: 0, pace };
        return;
      }
      if (mode !== "free") return;
      if (!drive) {
        act = goal = undefined;
        if (isSeated || lift !== 0) {
          isSeated = false;
          if (!jump) jumpTo({ x, ground, lift: 0 }, 12, 0.26);
        }
      }
      drive = { x: dx, y: dy, pace };
    },
    setDriven(next: boolean) {
      isDriven = next;
    },
    /** 의자나 바닥 자리로 폴짝 뛰어 앉는다. seconds가 지나거나 조이스틱을 밀면 일어난다 */
    sitAt(to: { x: number; ground: number; lift: number }, seconds: number) {
      act = drive = undefined;
      jumpTo(to, 22, 0.42, () => {
        channels.stretch.v -= 2;
        isSeated = true;
        begin("sit", seconds);
      });
    },
    /** 손을 잡은 상대가 있는 쪽을 알린다. 0이면 손을 놓는다 */
    setLink(side: -1 | 0 | 1) {
      link = side;
    },
    /** 돌보기가 시작되면 하던 일을 멈추고 바로 바닥에 선다 */
    settle(world: IWorld) {
      if (mode !== "free") {
        place.angle = 0;
        standUp(world);
      }
      grab = second = undefined;
      act = goal = jump = drive = undefined;
      isSeated = false;
      dizzy = ouchFor = shaken = 0;
      speed = 0;
      if (lift !== 0) jumpTo({ x, ground, lift: 0 }, 10, 0.28);
    },
    /** 걷는 범위가 바뀌어서 그 밖에 서 있게 되면 안으로 폴짝 들어온다. isSoft가 아니면 바로 옮긴다 */
    keepInside(world: IWorld, isSoft: boolean) {
      if (mode !== "free" || isSeated) return;
      const inside = (at: { x: number; ground: number }) => ({ x: clamp(at.x, world.left, world.right), ground: clamp(at.ground, world.back, world.front) });
      if (goal) Object.assign(goal, inside(goal));
      // 의자로 뛰는 중이면 내려앉을 자리를 옮기지 않는다.
      if (jump) return void (jump.lift === 0 && Object.assign(jump, inside(jump)));
      const next = inside({ x, ground });
      if (isSoft && Math.hypot(next.x - x, next.ground - ground) > 4) jumpTo({ ...next, lift: 0 }, 12, 0.4);
      else ({ x, ground } = next);
    },
    moveTo(nextX: number, nextGround: number, nextLift = 0) {
      x = nextX;
      ground = nextGround;
      lift = nextLift;
      jump = undefined;
    },
    lookAt(px: number, py: number, seconds = 1.6) {
      gaze = { x: px, y: py, until: time + seconds };
      if (!act && !goal && mode === "free") idleFor = Math.min(idleFor, nextIdle - seconds);
    },
    contains(px: number, py: number) {
      const p = toRest(place, px, py);
      const inHead = ((p.x - 100) / 74) ** 2 + ((p.y - 84) / 72) ** 2 < 1;
      return inHead || (Math.abs(p.x - 100) < 56 && p.y > 110 && p.y < 222);
    },
    get isGrabbed() {
      return !!grab;
    },
    grab(px: number, py: number, now: number) {
      if (mode === "fallen" || mode === "air") {
        // 떨어지는 중에 다시 받아 든다.
        const at = toRest(place, px, py);
        grab = { at, pointer: { x: px, y: py }, start: { x: px, y: py }, samples: [{ x: px, y: py, t: now }], heldFor: 0.6, rubs: 0, rubFrom: px, rubSide: 0 };
        setAnchor(at.x, at.y);
        mode = "held";
        return;
      }
      grab = { at: toRest(place, px, py), pointer: { x: px, y: py }, start: { x: px, y: py }, samples: [{ x: px, y: py, t: now }], heldFor: 0, rubs: 0, rubFrom: px, rubSide: 0 };
      wobble = undefined;
      goal = jump = drive = undefined;
      speed = 0;
      mode = "pinched";
    },
    /** 두 번째 손가락으로 다른 곳을 같이 잡는다. 양 볼을 벌리거나 모을 수 있다 */
    grabSecond(px: number, py: number) {
      if (grab) second = { at: toRest(place, px, py), pointer: { x: px, y: py } };
    },
    dragSecond(px: number, py: number) {
      if (second) second.pointer = { x: px, y: py };
    },
    releaseSecond() {
      second = undefined;
      channels.stretch.v += 1.2;
    },
    /** 손가락을 따라간다. 바닥에서 들렸으면 lifted, 좌우로 문질러 쓰다듬었으면 rubbed를 돌려준다 */
    drag(px: number, py: number, now: number, world: IWorld): "lifted" | "rubbed" | undefined {
      if (!grab) return undefined;
      grab.pointer = { x: px, y: py };
      grab.samples = [...grab.samples.filter(sample => now - sample.t <= 120), { x: px, y: py, t: now }];
      if (mode !== "pinched") return undefined;
      const side = Math.sign(px - grab.rubFrom);
      if (Math.abs(px - grab.rubFrom) > 9) {
        const isTurn = side !== grab.rubSide && grab.rubSide !== 0;
        grab.rubSide = side;
        grab.rubFrom = px;
        if (isTurn && grab.at.y < 136) {
          grab.rubs++;
          if (grab.rubs % 2 === 0) return "rubbed";
        }
      }
      const p = toRest(place, px, py);
      const up = Math.max(0, grab.at.y - p.y) / LIFT_AT.up;
      // 아래로 누르면 바닥에 막혀 납작해질 뿐 들리지 않는다.
      const aside = Math.abs(p.x - grab.at.x) / LIFT_AT.aside;
      if (second || (grab.rubs >= 1 && up < 1) || Math.hypot(up, aside) < 1) return undefined;
      setAnchor(grab.at.x, grab.at.y);
      mode = "held";
      act = undefined;
      isSeated = false;
      lift = 0;
      shaken = 0;
      // 바닥에서 뽁 하고 떨어지는 순간 몸이 한 번 출렁인다.
      channels.stretch.v += 3.2;
      spin = channels.sway.v;
      world.haptic("medium");
      return "lifted";
    },
    /** 손을 뗀다. 거의 움직이지 않았으면 tap이다 */
    release(now: number, world: IWorld): "tap" | "dropped" | "thrown" | "placed" | "snapped" | undefined {
      if (!grab) return undefined;
      const g = grab;
      const moved = Math.hypot(g.pointer.x - g.start.x, g.pointer.y - g.start.y);
      if (mode === "pinched") {
        snapBack();
        grab = second = undefined;
        mode = "free";
        idleFor = 0;
        comeDown(0.16);
        if (moved < 8 && g.rubs === 0) return "tap";
        channels.stretch.v += 1.4;
        return "snapped";
      }
      const v = velocityOf(g, now);
      snapBack();
      grab = second = undefined;
      const low = lowest().y;
      const throwSpeed = Math.hypot(v.x, v.y);
      const isUpright = Math.abs(wrap(place.angle)) < 0.7;
      if (throwSpeed < 140 && low >= world.back && isUpright) {
        ground = clamp(low, world.back, world.front);
        standUp(world);
        begin("land");
        return "placed";
      }
      startAir(v.x, v.y, spin + clamp(v.x / 260, -5, 5));
      return throwSpeed > 520 ? "thrown" : "dropped";
    },
    /** 콕 누른 자리가 움푹 들어갔다 나온다 */
    dent(px: number, py: number) {
      const at = toRest(place, px, py);
      const dx = CENTER.x - at.x;
      const dy = 90 - at.y;
      const size = Math.max(1, Math.hypot(dx, dy));
      wobble = { at, x: { p: (dx / size) * 13, v: 0 }, y: { p: (dy / size) * 13 + 4, v: 0 }, reach: 30 };
      channels.tilt.v += at.x < 100 ? 1.8 : -1.8;
    },
    /** 옷을 갈아입거나 놀랐을 때 몸을 한 번 튕긴다 */
    jolt(amount: number) {
      channels.stretch.v += amount;
    },
  };
};

export type TActor = ReturnType<typeof createActor>;
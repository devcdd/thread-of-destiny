import { M } from "./body.js";
import type { IPoint } from "./ink";
import { clamp, ease } from "./timing";

/**
 * 두 발을 바닥의 한 자리에 디디며 걷는 걸음. 디딘 발은 화면의 그 자리에 붙어 있고, 든 발은 몸이 갈 자리를 앞질러 가서 디딘다.
 * 길이와 빠르기는 캐릭터 그림판 단위이고, 화면의 자리는 scale을 곱한 방 단위다. 바닥은 누워 보여서 앞뒤로는 DEPTH배 짧게 움직인다
 */

/** 앞뒤로 간 거리가 화면에서 눌려 보이는 비율 */
const DEPTH = 1.8;
/** 이 빠르기부터 뛰기 시작해서 여기에서 다 뛴다 */
const RUN = [95, 165] as const;
/** 걸음 한 바퀴에서 발이 바닥에 있는 비율. 0.5보다 크면 두 발이 같이 닿는 때가 있고, 작으면 두 발이 다 뜨는 때가 있다 */
const DOWN = { walk: 0.62, run: 0.4 };
/** 든 발이 가장 높이 뜨는 높이 */
const LIFT = { walk: 6, run: 17 };
/** 떼기 직전에 뒤꿈치가 들린 각과, 디디는 순간에 발끝이 들린 각(rad) */
const PUSH = { walk: 0.62, run: 0.95 };
const STRIKE = { walk: -0.36, run: -0.12 };
/** 디딘 발이 몸에서 이보다 멀어지면 걸음을 재촉하고, 이보다는 더 멀어지지 않는다 */
const FAR = [25, 36] as const;
/** 한 번에 이보다 멀리 옮겨 갔으면 걸은 것이 아니라 자리를 옮긴 것이다 */
const JUMPED = 40;
/** 멈춘 뒤 발 하나를 제자리로 모으는 시간(초)과, 모으지 않고 둬도 되는 거리 */
const GATHER_SECONDS = 0.15;
const GATHERED = 1.5;
/** 다 내딛지 못한 발이 바닥으로 내려오는 빠르기. 그림판 단위/초다 */
const LANDING = 150;
/** 옆으로 걸을 때 두 발이 한 줄에 가까워지는 정도 */
const NARROW = 0.6;

/** 뛰는 정도와 몸짓의 크기가 1초에 바뀌는 한도 */
const EASE_IN = 7;

const nearer = (from: number, to: number, step: number) => from + clamp(to - from, -step, step);
const mix = (from: number, to: number, k: number) => from + (to - from) * k;
const smooth = (from: number, to: number, v: number) => ease(clamp((v - from) / (to - from), 0, 1));

/** 1초에 떼는 걸음 수. 느릴 때는 걸음을 크게 떼고 빨라질수록 걸음도 잦아진다. 앞뒤로 걸을 때는 다리가 길고 짧아 보여서 걸음을 줄이고 더 자주 뗀다 */
const stepsPerSecond = (pace: number, aside = 1) => (1.4 + pace * 0.0105) * (1 + 0.25 * (1 - aside));
/** pace(방 단위)로 걸을 때 두 발을 한 번씩 내딛는 데 드는 시간(초). scale은 그 자리에서 캐릭터가 그려지는 배율이다 */
export const strideSeconds = (pace: number, scale = 0.8) => 2 / stepsPerSecond(pace / scale);

export interface IFoot {
  /** 발바닥이 닿아 있거나 지나는 바닥의 자리. 방 단위다 */
  x: number;
  ground: number;
  /** 바닥에서 뜬 높이와 발을 굴리는 각(rig의 roll) */
  lift: number;
  roll: number;
  isDown: boolean;
}

interface IMovingFoot extends IFoot {
  /** 발을 뗀 때의 자리. 몸에서 잰 거리라서 몸이 가는 동안 같이 간다 */
  from: IPoint & { lift: number; roll: number; t: number };
}

/** 이번 프레임에 몸이 놓인 자리. slide는 산책처럼 몸은 그대로고 바닥이 흘러갈 때 바닥이 밀려난 거리다 */
export interface IGround {
  x: number;
  ground: number;
  scale: number;
  slide?: number;
}

export interface IStride {
  /** 걸음 한 바퀴에서 지금의 때. 0이면 왼발이, 0.5면 오른발이 앞에 닿는다 */
  phase: number;
  /** 뛰는 정도. 0이면 걷고 1이면 뛴다 */
  run: number;
  /** 막 떼거나 멎을 때 작아지는 몸짓의 크기 */
  size: number;
  /** 선 높이에서 몸이 떠오른 높이 */
  bob: number;
}

/** isRightFirst면 서 있다가 걸을 때 오른발부터 뗀다 */
export const createGait = (isRightFirst = false) => {
  let phase = 0;
  let isWalking = false;
  /** 뛰는 정도와 몸짓의 크기. 걷는 빠르기를 조금 늦게 따라간다 */
  let run = 0;
  let size = 0.25;
  /** 발을 디딘 자리에 두는 동안이다. 멈춰서 두 발을 다 모으면 꺼진다 */
  let isPlanted = false;
  let gathering: { foot: 0 | 1; t: number } | undefined;
  let last: IPoint | undefined;
  const feet = [-1, 1].map((): IMovingFoot => ({ x: 0, ground: 0, lift: 0, roll: 0, isDown: true, from: { x: 0, y: 0, lift: 0, roll: 0, t: 0 } })) as [IMovingFoot, IMovingFoot];
  /** 발을 디딜 때마다 하나씩 는다 */
  let falls = 0;
  let fallen: IFoot = feet[0];

  const sideOf = (foot: number) => (foot === 0 ? -M.ax : M.ax);
  const stand = ({ x, ground, scale }: IGround) => {
    for (const [i, foot] of feet.entries()) Object.assign(foot, { x: x + sideOf(i) * scale, ground, lift: 0, roll: 0, isDown: true });
  };
  const release = (foot: IMovingFoot, at: IGround, t: number) => {
    foot.isDown = false;
    foot.from = { x: (foot.x - at.x) / at.scale, y: (foot.ground - at.ground) / at.scale, lift: foot.lift, roll: foot.roll, t };
  };
  /** 처음 걷거나 멀리 옮겨졌으면 두 발을 몸 밑에 두고 시작한다 */
  const follow = (at: IGround) => {
    if (!isPlanted || !last || Math.hypot(at.x - last.x, at.ground - last.y) > JUMPED) {
      stand(at);
      isWalking = false;
      gathering = undefined;
    }
    isPlanted = true;
    last = { x: at.x, y: at.ground };
    if (at.slide) for (const foot of feet) if (foot.isDown) foot.x -= at.slide;
  };

  /** velocity(방 단위/초)로 걷는다. 몸은 이미 at까지 옮겨 간 뒤다 */
  const walk = (dt: number, at: IGround, velocity: { x: number; ground: number }): IStride => {
    follow(at);
    if (!isWalking) [run, size] = [0, 0.25];
    const [vx, vy] = [velocity.x / at.scale, velocity.ground / at.scale];
    const pace = Math.hypot(vx, vy * DEPTH);
    const aside = pace > 0 ? Math.abs(vx) / pace : 1;
    // 벽에 막히거나 손을 떼면 빠르기가 한 프레임에 바뀐다. 든 발의 높이까지 같이 바뀌면 발이 바닥으로 순간이동한다.
    run = nearer(run, smooth(RUN[0], RUN[1], pace), dt * EASE_IN);
    size = nearer(size, clamp(pace / 45, 0.25, 1), dt * EASE_IN);
    const down = mix(DOWN.walk, DOWN.run, run);
    const cycles = stepsPerSecond(pace, aside) / 2;
    if (!isWalking) {
      // 들려 있거나 뒤에 남은 발부터 뗀다.
      const behind = ((feet[0].x - feet[1].x) / at.scale + M.ax * 2) * Math.sign(vx);
      const isRight = feet[0].isDown !== feet[1].isDown ? !feet[1].isDown : Math.abs(behind) > 4 ? behind > 0 : isRightFirst;
      phase = (down + (isRight ? 0.5 : 0)) % 1;
      isWalking = true;
      gathering = undefined;
    }
    const stretched = Math.max(...feet.map(foot => (foot.isDown ? Math.hypot(foot.x - at.x, foot.ground - at.ground) / at.scale : 0)));
    phase = (phase + cycles * dt * (1 + 3 * clamp((stretched - FAR[0]) / (FAR[1] - FAR[0]), 0, 1))) % 1;
    const air = (1 - down) / cycles;
    const reach = down / cycles / 2;
    for (const [i, foot] of feet.entries()) {
      const own = (phase + i * 0.5) % 1;
      const isStretched = foot.isDown && Math.hypot(foot.x - at.x, foot.ground - at.ground) / at.scale > FAR[1];
      if (own < down && !isStretched) {
        if (!foot.isDown) {
          foot.isDown = true;
          falls += 1;
          fallen = foot;
        }
        // 갑자기 느려지면 다 내딛지 못한 발이 허공에 있다. 한 프레임에 내려놓지 않고 그 자리에서 바닥으로 내린다.
        foot.lift = Math.max(0, foot.lift - LANDING * dt);
        const t = own / down;
        // 디디면 발끝이 금방 내려오고, 떼기 전에는 뒤꿈치부터 들린다.
        const strike = mix(STRIKE.walk, STRIKE.run, run) * (1 - smooth(0, 0.2, t));
        const wanted = (t < 0.4 ? strike : mix(PUSH.walk, PUSH.run, run) * smooth(0.5, 1, t) ** 1.4) * size;
        foot.roll += (wanted - foot.roll) * Math.min(1, dt * 40);
        continue;
      }
      const t = clamp((own - down) / (1 - down), 0, 1);
      if (foot.isDown) release(foot, at, isStretched && own < down ? 0 : t);
      const { from } = foot;
      const k = own < down ? 0 : clamp((t - from.t) / Math.max(0.05, 1 - from.t), 0, 1);
      const side = sideOf(i) * (1 - NARROW * aside);
      const to = { x: vx * reach + side, y: vy * reach };
      // 떼고 디딜 때 발이 바닥과 같은 빠르기로 뒤로 밀려야 튀지 않는다.
      const [leave, land] = [(k ** 3 - 2 * k * k + k) * air * mix(0.25, 0.55, run), (k ** 3 - k * k) * air * 0.5];
      const e = k * k * (3 - 2 * k);
      const back = leave + land;
      foot.x = at.x + (mix(from.x, to.x, e) - vx * back) * at.scale;
      foot.ground = at.ground + (mix(from.y, to.y, e) - vy * back) * at.scale;
      foot.lift = from.lift * (1 - e) + mix(LIFT.walk, LIFT.run, run) * size * Math.sin(Math.PI * k ** 0.85);
      foot.roll = mix(from.roll, mix(STRIKE.walk, STRIKE.run, run) * size, smooth(0.15 + 0.3 * run, 0.9, k));
    }
    // 걸을 때는 두 발이 닿은 직후에 가장 낮고 발을 바꾼 뒤에 가장 높다. 뛸 때는 한 발로 눌러 디딜 때 가장 낮고 두 발이 뜬 동안 가장 높다.
    const half = Math.min(FAR[0], pace * reach);
    const drop = M.L - Math.sqrt(M.L ** 2 - half ** 2);
    const swing = Math.cos(4 * Math.PI * (phase - mix(0.375, 0.45, run)));
    return { phase, run, size, bob: (mix(1.7, 3.8, run) * swing - 0.4) * size - drop * mix(0.9, 0.55, run) };
  };

  /** 멈춘 뒤 두 발을 한 발씩 몸 밑으로 모은다. isTurning이면 다 모은 뒤에도 몸이 정면으로 돌아올 때까지 발을 그 자리에 둔다. 더 둘 것이 없으면 false다 */
  const gather = (dt: number, at: IGround, isTurning = false) => {
    if (!isPlanted) return false;
    follow(at);
    isWalking = false;
    const offOf = (i: number) => Math.hypot(at.x + sideOf(i) * at.scale - feet[i]!.x, at.ground - feet[i]!.ground) / at.scale;
    if (!gathering) {
      const next = feet[0].isDown !== feet[1].isDown ? (feet[0].isDown ? 1 : 0) : offOf(0) > offOf(1) ? 0 : 1;
      if (feet[next].isDown && offOf(next) < GATHERED) {
        for (const foot of feet) foot.roll *= Math.exp(-dt * 20);
        if (!isTurning && feet.every(foot => Math.abs(foot.roll) < 0.02)) isPlanted = false;
        return isPlanted;
      }
      release(feet[next], at, 0);
      gathering = { foot: next, t: 0 };
    }
    gathering.t += dt / GATHER_SECONDS;
    const foot = feet[gathering.foot];
    const { from } = foot;
    const k = clamp(gathering.t, 0, 1);
    const e = ease(k);
    const side = sideOf(gathering.foot);
    foot.x = at.x + mix(from.x, side, e) * at.scale;
    foot.ground = at.ground + mix(from.y, 0, e) * at.scale;
    foot.lift = from.lift * (1 - e) + Math.min(5, 1 + Math.abs(from.x - side) * 0.2) * Math.sin(Math.PI * k);
    for (const each of feet) each.roll += (0 - each.roll) * Math.min(1, dt * 20);
    if (k === 1) {
      Object.assign(foot, { lift: 0, isDown: true });
      falls += 1;
      fallen = foot;
      gathering = undefined;
    }
    return true;
  };

  return {
    walk,
    gather,
    /** 몸이 등을 보이거나 다시 앞을 보면 화면의 왼발과 오른발이 바뀐다. 디딘 자리와 걸음의 때는 그대로 이어진다 */
    swapFeet() {
      const [left, right] = feet.map(foot => ({ ...foot })) as [IMovingFoot, IMovingFoot];
      Object.assign(feet[0], right);
      Object.assign(feet[1], left);
      fallen = fallen === feet[0] ? feet[1] : feet[0];
      phase = (phase + 0.5) % 1;
      if (gathering) gathering.foot = gathering.foot === 0 ? 1 : 0;
    },
    /** 들리거나 앉아서 발이 바닥을 떠났다 */
    reset() {
      isPlanted = isWalking = false;
      gathering = undefined;
    },
    get isPlanted() {
      return isPlanted;
    },
    feet: feet as readonly [IFoot, IFoot],
    /** 지금까지 발을 디딘 횟수와 마지막으로 디딘 발 */
    get falls() {
      return falls;
    },
    get fallen(): IFoot {
      return fallen;
    },
  };
};

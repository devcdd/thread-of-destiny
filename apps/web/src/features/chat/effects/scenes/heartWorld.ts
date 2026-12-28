import { clamp, lerp, random, smooth, TAU, times, type TRgb } from "./scene";

/** 겉면의 재질. 셰이더의 KIND 값과 순서가 같다 */
export const MATERIAL = { candy: 0, pearl: 1, metal: 2, jelly: 3 } as const;
type TMaterial = (typeof MATERIAL)[keyof typeof MATERIAL];

export interface IHeart {
  /** 자리(CSS px). 원점은 보이는 화면의 가운데이고 y는 위, z는 보는 사람 쪽이다 */
  at: [number, number, number];
  speed: [number, number, number];
  radius: number;
  /** 좌우, 위아래, 옆으로 기운 각도와 그 빠르기 */
  turn: [number, number, number];
  spin: [number, number, number];
  /** 부딪혀 눌린 방향과 정도, 되돌아오는 빠르기 */
  axis: [number, number, number];
  squash: number;
  squashSpeed: number;
  color: TRgb;
  material: TMaterial;
  seed: number;
  /** 떠오르는 빠르기의 배율과 머물 자리 */
  lift: number;
  home: number;
}

/** 두 하트를 잇는 붉은 실. 점을 이어 놓고 서로의 간격만 지키게 하면 실처럼 늘어진다 */
export interface IThread {
  from: IHeart;
  to: IHeart;
  length: number;
  points: Float32Array;
  before: Float32Array;
}

const NODES = 24;
const STEP = 1 / 120;
/** 두 하트가 실에 끌리기 시작하는 때와 맞닿는 때(초) */
export const PULL = 2.35;
export const MEET = 3.15;
const BEAT_SECONDS = 0.94;

/** 만난 두 하트가 함께 두근거리는 정도(0~1). 한 번에 두 번씩 뛴다 */
export const beatAt = (time: number) => {
  const phase = ((time - MEET - 0.55) / BEAT_SECONDS) % 1;
  const thump = Math.exp(-(((phase - 0.1) / 0.06) ** 2)) + 0.55 * Math.exp(-(((phase - 0.33) / 0.07) ** 2));
  return time > MEET + 0.55 && time < 6.4 ? thump * (1 - smooth(5.5, 6.2, time)) : 0;
};

export const RED: TRgb = [0.86, 0.009, 0.04];
export const ROSE: TRgb = [0.96, 0.075, 0.21];
export const PINK: TRgb = [1, 0.29, 0.44];
const PALE: TRgb = [1, 0.6, 0.66];
const LOOKS: readonly (readonly [TRgb, TMaterial])[] = [
  [RED, MATERIAL.candy],
  [PINK, MATERIAL.jelly],
  [ROSE, MATERIAL.candy],
  [PALE, MATERIAL.pearl],
  [RED, MATERIAL.jelly],
  [PINK, MATERIAL.candy],
  [[1, 0.56, 0.43], MATERIAL.metal],
  [ROSE, MATERIAL.jelly],
  [PALE, MATERIAL.pearl],
];

export const makeBody = (at: [number, number, number], radius: number, [color, material]: readonly [TRgb, TMaterial], lift = 1): IHeart => ({
  at,
  speed: [0, 0, 0],
  radius,
  turn: [random(-0.6, 0.6), random(-0.15, 0.15), random(-0.35, 0.35)],
  spin: [0, 0, 0],
  axis: [0, 1, 0],
  squash: 0,
  squashSpeed: 0,
  color,
  material,
  seed: Math.random() * TAU,
  lift,
  home: at[0],
});

/** 실이 묶이는 하트 아래 끝 */
const tailOf = ({ at, radius, turn }: IHeart): [number, number, number] => [at[0] + Math.sin(turn[2]) * radius * 0.96, at[1] - Math.cos(turn[2]) * radius * 0.96, at[2]];

const makeThread = (from: IHeart, to: IHeart, length: number): IThread => {
  const [a, b] = [tailOf(from), tailOf(to)];
  const points = new Float32Array(times(NODES, index => a.map((value, axis) => lerp(value, b[axis]!, index / (NODES - 1)))).flat());
  return { from, to, length, points, before: points.slice() };
};

/** 떠오르며 서로 부딪히는 하트들. 시각을 잘게 나눠 풀어서 프레임이 빠져도 같은 길을 간다 */
export class HeartWorld {
  readonly hearts: IHeart[] = [];
  /** 두 하트가 만날 때 튀어나오는 작은 하트. 서로 부딪히지 않는다 */
  readonly bits: IHeart[] = [];
  readonly threads: IThread[] = [];
  /** 두 주인공 하트의 크기. 실의 굵기도 여기에 맞춘다 */
  readonly hero: number;
  private time = 0;

  constructor(
    private readonly width: number,
    private readonly height: number,
  ) {
    const unit = Math.min(width, height * 0.62);
    const floor = -height / 2;
    const hero = unit * 0.185;
    this.hero = hero;
    const reach = Math.min(width * 0.26, hero * 1.95);
    const left = makeBody([-reach, floor - hero * 1.6, 20], hero, [PINK, MATERIAL.candy]);
    const right = makeBody([reach, floor - hero * 2.3, 20], hero, [RED, MATERIAL.candy]);
    this.hearts.push(left, right);
    this.threads.push(makeThread(left, right, unit * 0.86));

    const count = Math.round(clamp((width * height) / 17000, 14, 30));
    times(count, index => {
      const radius = unit * (index % 4 === 0 ? random(0.095, 0.115) : random(0.045, 0.08));
      const lane = ((index * 0.618 + random(-0.08, 0.08)) % 1) - 0.5;
      const depth = random(-190, 50);
      this.hearts.push(makeBody([lane * (width * 1.04), floor - radius - (index / count) * height * 1.02 - random(0, 60), depth], radius, LOOKS[index % LOOKS.length]!, random(0.86, 1.16)));
    });
    // 작은 하트도 두 쌍은 실로 잇는다.
    for (const [a, b] of [
      [3, 5],
      [6, 9],
    ] as const) {
      const [from, to] = [this.hearts[a]!, this.hearts[b]!];
      to.at = [clamp(from.at[0] + unit * 0.24 * (from.at[0] > 0 ? -1 : 1), -width * 0.46, width * 0.46), from.at[1] - unit * random(0.02, 0.14), from.at[2]];
      to.home = to.at[0];
      to.lift = from.lift;
      this.threads.push(makeThread(from, to, unit * 0.36));
    }
  }

  advance(time: number) {
    if (time < this.time) return;
    while (this.time + STEP <= time) {
      this.time += STEP;
      this.step(this.time);
    }
  }

  private step(time: number) {
    const { width, height, hearts, bits, threads } = this;
    const [left, right] = hearts as [IHeart, IHeart];
    // 빠르게 솟아 화면을 채우고, 한동안 머물다가, 마지막에 한꺼번에 날아오른다.
    const rise = height * (lerp(0.56, 0.055, smooth(0.5, 2.5, time)) + 1.05 * smooth(5.5, 7.2, time));

    hearts.forEach((heart, index) => {
      const { at, speed, turn, spin, seed, lift } = heart;
      const isHero = index < 2;
      if (isHero) heart.radius = this.hero * (1 + 0.055 * beatAt(time));
      const sign = index === 0 ? -1 : 1;
      const sway = Math.sin(time * 0.7 + seed);
      if (isHero) {
        const near = smooth(PULL, MEET, time);
        const gap = lerp(Math.min(width * 0.255, this.hero * 1.9), this.hero * 0.93, near ** 1.6);
        const goalY = lerp(-height * 0.62, height * 0.055, smooth(0.15, 2.3, time)) + Math.sin(time * 1.1 + index) * 5 + height * 0.95 * smooth(5.7, 7.4, time) ** 1.5;
        speed[0] += (150 * (sign * gap - at[0]) - 19 * speed[0]) * STEP;
        speed[1] += (90 * (goalY - at[1]) - 17 * speed[1]) * STEP;
        speed[2] += (40 * (24 - at[2]) - 10 * speed[2]) * STEP;
      } else {
        speed[0] += (1.6 * (heart.home + sway * 16 - at[0]) - 1.5 * speed[0]) * STEP;
        speed[1] += 3.2 * (rise * lift + sway * 5 - speed[1]) * STEP;
        speed[2] -= 1.6 * speed[2] * STEP;
      }
      const lean = isHero ? sign * lerp(0.1, 0.2, smooth(PULL, MEET + 0.3, time)) : sway * 0.24;
      const goals = [Math.sin(time * 0.62 + seed * 2) * (isHero ? 0.24 : 0.55) - (isHero ? sign * 0.22 : 0), Math.sin(time * 0.5 + seed * 3) * 0.14, lean - speed[0] * 0.0012] as const;
      goals.forEach((goal, axis) => {
        spin[axis]! += (14 * (goal - turn[axis]!) - 4.2 * spin[axis]!) * STEP;
        turn[axis]! += spin[axis]! * STEP;
      });
      // 눌렸다가 말랑하게 되튀는 정도
      heart.squashSpeed += (-520 * heart.squash - 13 * heart.squashSpeed) * STEP;
      heart.squash += heart.squashSpeed * STEP;
      for (let axis = 0; axis < 3; axis += 1) at[axis]! += speed[axis]! * STEP;
    });

    this.collide();
    threads.forEach((thread, index) => this.pull(thread, index === 0 ? lerp(1, 0.62, smooth(PULL, MEET, time)) : 1));

    if (time >= MEET && bits.length === 0) this.pop(left, right);
    for (const bit of bits) {
      const drag = Math.exp(-2.6 * STEP);
      for (let axis = 0; axis < 3; axis += 1) {
        bit.speed[axis]! *= drag;
        bit.at[axis]! += bit.speed[axis]! * STEP;
        bit.spin[axis]! += (-26 * bit.turn[axis]! - 3.4 * bit.spin[axis]!) * STEP;
        bit.turn[axis]! += bit.spin[axis]! * STEP;
      }
      bit.speed[1] += (rise * 1.7 + 46) * 2.6 * STEP;
    }
  }

  private collide() {
    const { hearts } = this;
    for (let i = 0; i < hearts.length; i += 1) {
      for (let j = i + 1; j < hearts.length; j += 1) {
        const [a, b] = [hearts[i]!, hearts[j]!];
        const away = [b.at[0] - a.at[0], b.at[1] - a.at[1], b.at[2] - a.at[2]] as const;
        const distance = Math.hypot(...away) || 1;
        const reach = (a.radius + b.radius) * 0.96;
        if (distance >= reach) continue;
        const [ma, mb] = [a.radius ** 3, b.radius ** 3];
        const [shareA, shareB] = [mb / (ma + mb), ma / (ma + mb)];
        const normal = away.map(value => value / distance) as [number, number, number];
        const closing = (a.speed[0] - b.speed[0]) * normal[0] + (a.speed[1] - b.speed[1]) * normal[1] + (a.speed[2] - b.speed[2]) * normal[2];
        for (let axis = 0; axis < 3; axis += 1) {
          const fix = (reach - distance) * normal[axis]! * 0.25;
          a.at[axis]! -= fix * shareA;
          b.at[axis]! += fix * shareB;
          if (closing <= 0) continue;
          a.speed[axis]! -= closing * 1.35 * normal[axis]! * shareA;
          b.speed[axis]! += closing * 1.35 * normal[axis]! * shareB;
        }
        if (closing < 6) continue;
        for (const [heart, share] of [
          [a, shareA],
          [b, shareB],
        ] as const) {
          heart.axis = normal;
          heart.squashSpeed -= clamp((closing / heart.radius) * 1.9 * (0.4 + share), 0, 6.5);
          heart.spin[0] += normal[2] * closing * 0.01 + random(-0.4, 0.4);
          heart.spin[2] -= normal[0] * closing * 0.006 * share;
        }
      }
    }
  }

  private pull({ from, to, length, points, before }: IThread, ratio: number) {
    const rest = (length * ratio) / (NODES - 1);
    for (let index = 0; index < points.length; index += 1) {
      const now = points[index]!;
      points[index] = now + (now - before[index]!) * 0.988 - (index % 3 === 1 ? 520 * STEP * STEP : 0);
      before[index] = now;
    }
    const ends = [tailOf(from), tailOf(to)] as const;
    for (let round = 0; round < 14; round += 1) {
      for (let axis = 0; axis < 3; axis += 1) {
        points[axis] = ends[0][axis]!;
        points[(NODES - 1) * 3 + axis] = ends[1][axis]!;
      }
      for (let index = 0; index < (NODES - 1) * 3; index += 3) {
        const gap = [points[index + 3]! - points[index]!, points[index + 4]! - points[index + 1]!, points[index + 5]! - points[index + 2]!] as const;
        const distance = Math.hypot(...gap) || 1;
        const fix = ((distance - rest) / distance) * 0.5;
        for (let axis = 0; axis < 3; axis += 1) {
          points[index + axis]! += gap[axis]! * fix;
          points[index + 3 + axis]! -= gap[axis]! * fix;
        }
      }
    }
    // 실이 팽팽해지면 두 하트를 서로 당긴다.
    const [a, b] = ends;
    const span = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
    const over = Math.max(span - length * ratio, 0);
    if (over === 0) return;
    for (let axis = 0; axis < 3; axis += 1) {
      const force = ((b[axis]! - a[axis]!) / span) * over * 60 * STEP;
      from.speed[axis]! += force;
      to.speed[axis]! -= force;
    }
  }

  private pop(left: IHeart, right: IHeart) {
    const center = left.at.map((value, axis) => (value + right.at[axis]!) / 2) as [number, number, number];
    times(20, index => {
      const angle = (index / 20) * TAU + random(-0.12, 0.12);
      const bit = makeBody([center[0], center[1] + left.radius * 0.25, center[2] + left.radius * 0.5], left.radius * random(0.09, 0.2), LOOKS[index % LOOKS.length]!);
      const power = left.radius * random(5.5, 9.5);
      bit.speed = [Math.cos(angle) * power, Math.sin(angle) * power, random(-60, 190)];
      bit.spin = [random(-9, 9), random(-3, 3), random(-7, 7)];
      this.bits.push(bit);
    });
  }
}

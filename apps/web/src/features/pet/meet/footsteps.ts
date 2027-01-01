import { strideSeconds, type TActor } from "@/features/pet/actor";
import { M } from "@/features/pet/body.js";
import type { TSurface } from "./groundPainter";
import type { ISceneView } from "./venuePieces";
import type { TVenueId } from "./venueIds";

/**
 * 바깥 장소를 걸을 때 발밑에서 일어나는 일. 모래와 눈에는 발자국이 남았다가 지워지고, 풀밭에서는 풀잎이, 돌바닥에서는 먼지가 인다.
 * 캐릭터보다 먼저 그려서 발뒤꿈치 뒤로 피어오른다
 */

interface IStepLook {
  /** 피어오르는 먼지의 색(r, g, b) */
  puff?: string;
  /** 발자국의 그늘과 볕 드는 가장자리 */
  print?: { shade: string; rim: string; life: number };
  /** 튀어 오르는 풀잎이나 꽃잎 */
  bits?: readonly string[];
}

const LOOKS: Record<TSurface, IStepLook> = {
  grass: { bits: ["#5fa04f", "#86bf5a", "#a9d66b"] },
  sand: { puff: "247, 226, 178", print: { shade: "146, 98, 44", rim: "255, 246, 214", life: 9 } },
  snow: { puff: "255, 255, 255", print: { shade: "92, 116, 178", rim: "255, 255, 255", life: 14 } },
  stone: { puff: "236, 224, 204" },
  deck: {},
  flagstone: { bits: ["#6f9a52", "#93b868"] },
  scallop: { puff: "250, 232, 226" },
};
/** 바닥에 떨어져 있던 것이 같이 날리는 장소 */
const LITTER: Partial<Record<TVenueId, readonly string[]>> = {
  blossom: ["#ffc9d8", "#ffe1ea", "#f7a8bf", "#86bf5a"],
  spa: ["#f0a04b", "#e8794a", "#f6cf5f"],
};

interface IPrint {
  x: number;
  y: number;
  size: number;
  age: number;
}

interface IFleck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  life: number;
  /** 없으면 먼지다 */
  color?: string;
  angle: number;
}

/** 두 발 사이의 반(캐릭터 좌표) */
const HALF_STANCE = M.ax;
const PRINT_LIMIT = 60;
const FLECK_LIMIT = 50;

let puffDot: HTMLCanvasElement | undefined;
let puffColor = "";
/** 가장자리가 풀린 먼지 한 점. 한 장소에서는 색이 하나라 한 장만 들고 있는다 */
const puffOf = (color: string) => {
  if (puffDot && puffColor === color) return puffDot;
  puffDot ??= document.createElement("canvas");
  puffDot.width = puffDot.height = 48;
  puffColor = color;
  const ctx = puffDot.getContext("2d")!;
  for (const [x, y, r, alpha] of [[24, 27, 20, 0.55], [16, 25, 13, 0.6], [32, 24, 12, 0.6], [23, 17, 12, 0.75]] as const) {
    const fade = ctx.createRadialGradient(x - r * 0.2, y - r * 0.3, 0, x, y, r);
    fade.addColorStop(0, `rgba(${color}, ${alpha})`);
    fade.addColorStop(0.55, `rgba(${color}, ${alpha * 0.6})`);
    fade.addColorStop(1, `rgba(${color}, 0)`);
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 48, 48);
  }
  return puffDot;
};

export const createFootsteps = (random: () => number = Math.random) => {
  let look: IStepLook = {};
  let prints: IPrint[] = [];
  let flecks: IFleck[] = [];
  /** 캐릭터마다 마지막으로 본 자리와 다음 발을 디딜 때까지 걸은 거리 */
  const walkers: { x: number; ground: number; walked: number; side: 1 | -1; lift: number }[] = [];

  /** 발을 디딘 자리에서 튄다. dx는 나아가는 방향이라 먼지는 그 반대로 밀린다 */
  const kickUp = (x: number, y: number, size: number, dx: number, count: number) => {
    const { puff, bits } = look;
    if (puff) for (let i = 0; i < count; i++) flecks.push({ x: x + (random() - 0.5) * 8 * size, y: y - 2 * size, vx: -dx * 16 + (random() - 0.5) * 22, vy: -8 - random() * 14, size: size * (0.5 + random() * 0.35), age: 0, life: 0.45 + random() * 0.25, angle: 0 });
    if (bits)
      for (let i = 0; i < count + 1; i++)
        flecks.push({ x: x + (random() - 0.5) * 14 * size, y: y - 1, vx: -dx * 22 + (random() - 0.5) * 60, vy: -46 - random() * 52, size: size * (0.7 + random() * 0.6), age: 0, life: 0.42 + random() * 0.3, color: bits[Math.floor(random() * bits.length)]!, angle: random() * 6 });
    if (flecks.length > FLECK_LIMIT) flecks = flecks.slice(-FLECK_LIMIT);
  };

  return {
    get isBusy() {
      return flecks.length > 0;
    },
    /** 장소를 옮기면 남은 발자국을 지운다. 집 안은 surface가 없어서 아무것도 일지 않는다 */
    enter(id: TVenueId, surface: TSurface | undefined) {
      look = surface ? { ...LOOKS[surface], ...(LITTER[id] ? { bits: LITTER[id] } : {}) } : {};
      prints = [];
      flecks = [];
      walkers.length = 0;
    },
    /** 캐릭터가 움직인 만큼 발을 디딘다. slot은 캐릭터마다 하나씩 쓰는 번호다 */
    follow(slot: number, { x, ground, lift, speed, isWalking, isSeated, place: { scale } }: TActor) {
      const last = walkers[slot];
      const moved = last ? Math.hypot(x - last.x, (ground - last.ground) * 1.8) : 0;
      // 문을 지나 들어오거나 받은 자리로 옮겨진 것은 걸은 것이 아니다.
      if (!last || moved > 60) {
        walkers[slot] = { x, ground, walked: 0, side: 1, lift: 0 };
        return;
      }
      const dx = moved > 0.01 ? (x - last.x) / moved : 0;
      if (isWalking && !isSeated && speed > 20) {
        last.walked += moved;
        // actor의 gait가 한 발을 디디는 동안 나아가는 거리와 같다.
        const pace = (speed * strideSeconds(speed)) / 2;
        if (last.walked >= pace) {
          last.walked = 0;
          last.side = last.side === 1 ? -1 : 1;
          const at = x + last.side * HALF_STANCE * scale;
          if (look.print) {
            prints.push({ x: at, y: ground - 1, size: scale, age: 0 });
            if (prints.length > PRINT_LIMIT) prints.shift();
          }
          if (speed > 60 || random() < 0.4) kickUp(at, ground, scale, dx, 1);
        }
      }
      if (last.lift > 14 && lift <= 3 && !isSeated) for (const side of [-1, 1]) kickUp(x + side * HALF_STANCE * scale, ground, scale * 1.15, -side, 2);
      last.lift = lift <= 3 ? 0 : Math.max(last.lift, lift);
      last.x = x;
      last.ground = ground;
    },
    update(dt: number) {
      for (const print of prints) print.age += dt;
      if (look.print) prints = prints.filter(({ age }) => age < look.print!.life);
      for (const fleck of flecks) {
        fleck.age += dt;
        if (fleck.color) {
          fleck.vy += 250 * dt;
          fleck.angle += fleck.vx * 0.12 * dt;
        } else {
          fleck.vx *= Math.exp(-dt * 3);
          fleck.vy *= Math.exp(-dt * 2);
        }
        fleck.x += fleck.vx * dt;
        fleck.y += fleck.vy * dt;
      }
      flecks = flecks.filter(({ age, life }) => age < life);
    },
    draw(ctx: CanvasRenderingContext2D, view: ISceneView) {
      const { print, puff } = look;
      const isNear = (x: number) => x > view.left - 20 && x < view.right + 20;
      if (print)
        for (const { x, y, size, age } of prints) {
          if (!isNear(x)) continue;
          const alpha = Math.min(1, (1 - age / print.life) * 2.2);
          ctx.fillStyle = `rgba(${print.rim}, ${alpha * 0.75})`;
          ctx.beginPath();
          ctx.ellipse(x - 0.8 * size, y + 1.5 * size, 6.6 * size, 3.4 * size, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(${print.shade}, ${alpha * 0.5})`;
          ctx.beginPath();
          ctx.ellipse(x, y, 5.9 * size, 2.8 * size, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      for (const { x, y, size, age, life, color, angle } of flecks) {
        if (!isNear(x)) continue;
        const t = age / life;
        if (color) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(angle);
          ctx.globalAlpha = Math.min(1, (1 - t) * 2.4);
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.ellipse(0, 0, 3.6 * size, 1.5 * size, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (puff) {
          const r = 30 * size * (0.45 + t * 0.75);
          ctx.globalAlpha = (1 - t) * 0.85;
          ctx.drawImage(puffOf(puff), x - r, y - r * 1.1, r * 2, r * 2);
        }
        ctx.globalAlpha = 1;
      }
    },
  };
};

export type TFootsteps = ReturnType<typeof createFootsteps>;

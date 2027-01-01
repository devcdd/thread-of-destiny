import type { TMark } from "./actor";
import { HEART_GLINT, HEART_PATH } from "./heartPath";

/** 잉크 선. 색은 index.css의 --game-line-day와 같고, 굵기는 표시와 같이 커지고 작아져서 작게 찍어도 면을 덮지 않는다 */
const LINE = { color: "#6b4a3c", width: 1.5 };

/** 표시를 이루는 조각. 면이나 획 하나다 */
interface IPiece {
  d: string;
  /** 획의 굵기. 면에 주면 모서리가 그만큼 둥글어진다 */
  width?: number;
  isStroke?: boolean;
  /** 비우면 표시의 색이다 */
  color?: string;
  alpha?: number;
}

/** body는 겹쳐도 한 덩어리로 보고 바깥에만 잉크 선을 두른다. over는 그 위에 선 없이 얹는다 */
interface IArt {
  body?: readonly IPiece[];
  over?: readonly IPiece[];
}

const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 1 ${r * 2} 0a${r} ${r} 0 1 1 ${-r * 2} 0Z`;
const PUFF = "M-8 3c-1-5 4-7 6-5 1-5 8-4 8 0 4-1 5 6 1 7H-5c-2 0-3-1-3-2Z";

/** 캐릭터 둘레로 떠오르거나 튀는 작은 표시. 가운데가 원점이고 24칸 안에 그린다 */
const ART: Record<TMark, IArt> = {
  heart: { body: [{ d: HEART_PATH }], over: [{ d: HEART_GLINT, isStroke: true, width: 1.7, color: "#ffffff", alpha: 0.8 }] },
  note: { body: [{ d: "M-6.5 6.7A4.4 3.5-20 1 1 1.7 3.7A4.4 3.5-20 1 1-6.5 6.7Z" }, { d: "M1.4 4.6V-8.2c1.3 2.8 5.2 3.6 4.8 7.8", isStroke: true, width: 2.3 }] },
  sparkle: { body: [{ d: "M0-8.6C1.1-3.4 3.4-1.1 8.6 0 3.4 1.1 1.1 3.4 0 8.6-1.1 3.4-3.4 1.1-8.6 0-3.4-1.1-1.1-3.4 0-8.6Z", width: 1.4 }] },
  star: { body: [{ d: "M0-8.4 2.6-3.2 8.3-2.5 4.1 1.5 5.2 7.2 0 4.4-5.2 7.2-4.1 1.5-8.3-2.5-2.6-3.2Z", width: 1.8 }] },
  flower: {
    body: [[0, -5.6], [5.3, -1.7], [3.3, 4.5], [-3.3, 4.5], [-5.3, -1.7]].map(([x, y]) => ({ d: circle(x!, y!, 3.9) })),
    over: [{ d: circle(0, 0, 3.1), color: LINE.color }, { d: circle(0, 0, 2.1), color: "#fff1b8" }],
  },
  sleep: { body: [{ d: "M-5.4-6H5.4L-5.4 6H5.4", isStroke: true, width: 2.8 }] },
  crumb: { body: [{ d: circle(0, 0, 3.4) }] },
  // 먼지와 방울은 단단한 물건이 아니라서 잉크 선 대신 옅은 선을 두른다.
  dust: { over: [{ d: PUFF }, { d: PUFF, isStroke: true, width: 1.1, color: "#cdb9a3" }] },
  sweat: { body: [{ d: "M0-8.6C-3.6-2-4.8 1.8-3.3 5.2c1.4 2.9 5.2 2.9 6.6 0C4.8 1.8 3.6-2 0-8.6Z" }] },
  bubble: {
    over: [
      { d: circle(0, 0, 6), alpha: 0.55 },
      { d: circle(0, 0, 6), isStroke: true, width: 1.1, color: "#6fa9cf" },
      { d: circle(-2.3, -2.4, 1.2), color: "#ffffff" },
    ],
  },
  question: { body: [{ d: "M-4-3.8c0-5 8.4-5 8.2.2-.2 3-4.1 3-4.1 6.2M.1 7.6v.2", isStroke: true, width: 2.9 }] },
  surprise: { body: [{ d: "M0-8.2v8.8M0 7.6v.2", isStroke: true, width: 3.3 }] },
  leaf: { body: [{ d: "M-8 6C-7-4 0-8 8-8c0 9-6 15-16 14Z" }], over: [{ d: "M-6.6 5.2C-3 1-.2-1.8 3.6-4.2", isStroke: true, width: 1.2, color: LINE.color }] },
  pop: { body: [{ d: "M0-10.5 2-5.1 6.7-8.4 5.1-2.9 10.8-2.5 6.2.9 9.8 5.3 4.1 4.4 4.3 10.2 0 6.3-4.3 10.2-4.1 4.4-9.8 5.3-6.2.9-10.8-2.5-5.1-2.9-6.7-8.4-2-5.1Z" }], over: [{ d: circle(0, 0, 3.4), color: "#ffffff" }] },
};

const COLORS: Record<TMark, readonly string[]> = {
  heart: ["#e8695a", "#f47c8f", "#f7a8b8"],
  note: ["#f3a6b8", "#8fb4e3", "#b9a4e6", "#f6cf5f", "#9ccf9a"],
  sparkle: ["#f6cf5f", "#ffe08a", "#ffffff"],
  star: ["#f6cf5f"],
  flower: ["#f7b2c4", "#b9a4e6", "#fff6ec", "#f6cf5f"],
  sleep: ["#ffffff", "#cfe0ff"],
  crumb: ["#e2b07a", "#f0d0a0", "#ffffff"],
  dust: ["#fffaf2"],
  sweat: ["#bfe3f5"],
  bubble: ["#eef7fd"],
  question: ["#ffffff"],
  surprise: ["#f6cf5f"],
  leaf: ["#9ccf9a", "#7fbf82"],
  pop: ["#ffd76b"],
};

/** 구운 그림 한 장이 덮는 폭. 24칸 그림의 바깥에 두른 선까지 들어간다 */
export const MARK_SPAN = 28;
/** 한 칸을 굽는 화소 수. 크게 찍히는 표시가 3배 화면에서도 흐려지지 않는 값이다 */
const BAKED_RATIO = 4.5;

const lay = (ctx: CanvasRenderingContext2D, { d, width = 0, isStroke }: IPiece, color: string, around = 0) => {
  const path = new Path2D(d);
  ctx.fillStyle = ctx.strokeStyle = color;
  if (!isStroke) ctx.fill(path);
  const wide = width + around * 2;
  if (wide === 0) return;
  ctx.lineWidth = wide;
  ctx.stroke(path);
};

const baked = new Map<string, HTMLCanvasElement>();
/** 표시를 색마다 한 번만 굽는다. 가운데가 그림의 한가운데다. GPU와 canvas 2D가 같은 그림을 찍는다 */
export const markImage = (mark: TMark, color: string) => {
  const key = mark + color;
  const cached = baked.get(key);
  if (cached) return cached;
  const image = document.createElement("canvas");
  image.width = image.height = MARK_SPAN * BAKED_RATIO;
  const ctx = image.getContext("2d")!;
  ctx.scale(BAKED_RATIO, BAKED_RATIO);
  ctx.translate(MARK_SPAN / 2, MARK_SPAN / 2);
  ctx.lineCap = ctx.lineJoin = "round";
  const { body = [], over = [] } = ART[mark];
  for (const piece of body) lay(ctx, piece, LINE.color, LINE.width);
  for (const piece of [...body, ...over]) {
    ctx.globalAlpha = piece.alpha ?? 1;
    lay(ctx, piece, piece.color ?? color);
  }
  baked.set(key, image);
  return image;
};

interface IMarkState {
  mark: TMark;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  age: number;
  life: number;
  phase: number;
}

/** 지금 화면에 보일 표시 하나. angle은 라디안이다 */
export interface IShownMark extends Pick<IMarkState, "mark" | "color" | "x" | "y" | "size"> {
  angle: number;
  alpha: number;
}

// 가벼운 표시는 떠오르고, 부스러기와 별은 떨어진다.
const LIFE: Partial<Record<TMark, number>> = { crumb: 0.7, dust: 0.55, star: 0.9, sweat: 0.8, sleep: 2.1, bubble: 1.5, question: 1.1, surprise: 0.8, pop: 0.3 };
const FALLS = new Set<TMark>(["crumb", "star", "sweat", "leaf"]);

/** canvas 2D에 표시 하나를 찍는다 */
export const stampMark = (ctx: CanvasRenderingContext2D, { mark, color, x, y, angle, size, alpha }: IShownMark) => {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha *= alpha;
  // 구운 것보다 훨씬 작게 찍으면 가는 선이 군데군데 끊긴다.
  ctx.imageSmoothingQuality = "medium";
  const wide = MARK_SPAN * size;
  ctx.drawImage(markImage(mark, color), -wide / 2, -wide / 2, wide, wide);
  ctx.restore();
};

export const createMarks = (random: () => number = Math.random) => {
  let marks: IMarkState[] = [];
  return {
    get isBusy() {
      return marks.length > 0;
    },
    emit(mark: TMark, x: number, y: number, { vx, vy, color, size = 1, life }: { vx?: number; vy?: number; color?: string; size?: number; life?: number } = {}) {
      const colors = COLORS[mark];
      marks.push({
        mark,
        x,
        y,
        vx: vx ?? (random() - 0.5) * 26,
        vy: vy ?? (FALLS.has(mark) ? -70 : mark === "dust" ? -12 : -46),
        size,
        color: color ?? colors[Math.floor(random() * colors.length)]!,
        age: 0,
        life: life ?? LIFE[mark] ?? 1.5,
        phase: random() * 6,
      });
      // 연타해도 화면이 표시로 덮이지 않게 오래된 것부터 뺀다.
      if (marks.length > 70) marks = marks.slice(-70);
    },
    update(dt: number) {
      for (const mark of marks) {
        mark.age += dt;
        if (FALLS.has(mark.mark)) mark.vy += (mark.mark === "leaf" ? 120 : 520) * dt;
        else {
          mark.vx *= Math.exp(-dt * 1.6);
          mark.vy += (-38 - mark.vy) * Math.min(1, dt * 1.8);
        }
        mark.x += (mark.vx + Math.sin(mark.age * 4 + mark.phase) * (FALLS.has(mark.mark) ? 0 : 12)) * dt;
        mark.y += mark.vy * dt;
      }
      marks = marks.filter(mark => mark.age < mark.life);
    },
    /** 표시마다 지금 놓일 자리와 크기, 진하기를 넘긴다 */
    each(visit: (mark: IShownMark) => void) {
      for (const { mark, color, x, y, age, life, phase, size } of marks) {
        const t = age / life;
        const pop = t < 0.14 ? (t / 0.14) * 1.25 : t < 0.24 ? 1.25 - ((t - 0.14) / 0.1) * 0.25 : 1;
        visit({
          mark,
          color,
          x,
          y,
          angle: Math.sin(age * 3.4 + phase) * 0.2 + (mark === "star" || mark === "leaf" ? age * 3 : 0),
          size: size * pop * (mark === "dust" ? 0.8 + t * 0.9 : mark === "sleep" ? 0.7 + t * 0.7 : 0.9),
          alpha: Math.min(1, (1 - t) * 3.2),
        });
      }
    },
    draw(ctx: CanvasRenderingContext2D) {
      this.each(mark => stampMark(ctx, mark));
    },
  };
};

export type TMarks = ReturnType<typeof createMarks>;

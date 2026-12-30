import { inkOfSvg, type IInk } from "./ink";
import { sculpt } from "./meet/sculpt";
import type { TMark } from "./actor";

/** 캐릭터 둘레로 떠오르거나 튀는 작은 표시. 24 x 24 그림이고 가운데가 (12, 12)다 */
const ART: Record<TMark, string> = {
  heart: '<path d="M12 21c-5.4-3.8-9-7.2-9-11.4 0-3 2.2-5.1 4.9-5.1 1.8 0 3.2 1 4.1 2.6.9-1.6 2.3-2.6 4.1-2.6 2.7 0 4.9 2.1 4.9 5.1 0 4.2-3.6 7.6-9 11.4Z" fill="currentColor"/><path d="M6.6 9.4c.2-1.4 1-2 2-2.1" stroke="#ffffff" stroke-width="1.8" opacity="0.85"/>',
  note: '<path d="M13.4 16.4V3.6c1.4 2.8 5.4 3.6 5 8" stroke-width="4.4"/><ellipse cx="9.6" cy="17.2" rx="4.4" ry="3.5" transform="rotate(-20 9.6 17.2)" fill="currentColor" stroke-width="1.8"/><path d="M13.4 16.4V3.6c1.4 2.8 5.4 3.6 5 8" stroke="currentColor" stroke-width="2"/>',
  sparkle: '<path d="M12 2.5c.7 5 2.6 8 9.5 9.5-6.9 1.5-8.8 4.5-9.5 9.5-.7-5-2.6-8-9.5-9.5 6.9-1.5 8.8-4.5 9.5-9.5Z" fill="currentColor"/>',
  star: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.4 6.6 19.5l1.2-6L3.3 9.3l6.1-.7Z" fill="currentColor"/>',
  flower: '<g fill="currentColor"><circle cx="12" cy="6.4" r="3.9"/><circle cx="17.3" cy="10.3" r="3.9"/><circle cx="15.3" cy="16.5" r="3.9"/><circle cx="8.7" cy="16.5" r="3.9"/><circle cx="6.7" cy="10.3" r="3.9"/></g><circle cx="12" cy="12" r="3" fill="#fff6c8"/>',
  sleep: '<path d="M6 5.5h12L6 18.5h12" stroke-width="6"/><path d="M6 5.5h12L6 18.5h12" stroke="currentColor" stroke-width="2.8"/>',
  crumb: '<circle cx="12" cy="12" r="4" fill="currentColor" stroke-width="1.6"/>',
  dust: '<path d="M4 15c-1-5 4-7 6-5 1-5 8-4 8 0 4-1 5 6 1 7H7c-2 0-3-1-3-2Z" fill="#ffffff" stroke="#8b857c" stroke-width="1.6"/>',
  sweat: '<path d="M12 3C8 10 7 14 8.6 17.4c1.5 3 5.6 3 7 0C17 14 15.6 10 12 3Z" fill="#bfe3f5" stroke="#5ba7d6"/>',
  bubble: '<circle cx="12" cy="12" r="6" fill="#eef7fd" fill-opacity="0.8" stroke="#6fa9cf" stroke-width="1.6"/><path d="M9 10.4c.4-1.2 1.2-1.8 2.2-2" stroke="#ffffff" stroke-width="1.6"/>',
  question: '<path d="M8 8.4c0-5 8.6-5 8.4.2-.2 3-4.2 3-4.2 6.4M12.2 19.6v.2" stroke-width="6.4"/><path d="M8 8.4c0-5 8.6-5 8.4.2-.2 3-4.2 3-4.2 6.4M12.2 19.6v.2" stroke="currentColor" stroke-width="3"/>',
  surprise: '<path d="M12 4v9.6M12 19.4v.2" stroke-width="7"/><path d="M12 4v9.6M12 19.4v.2" stroke="currentColor" stroke-width="3.4"/>',
  leaf: '<path d="M4 18C5 8 12 4 20 4c0 9-6 15-16 14Z" fill="currentColor"/><path d="M5 17.5C9 13 13 9.6 17 7" stroke-width="1.4"/>',
  pop: '<path d="M12 1.5l2 5.4 4.7-3.3-1.6 5.5 5.7.4-4.6 3.4 3.6 4.4-5.7-.9.2 5.8-4.3-3.9-4.3 3.9.2-5.8-5.7.9 3.6-4.4L1.2 9.5l5.7-.4-1.6-5.5L10 6.9Z" fill="currentColor"/><circle cx="12" cy="12" r="3.4" fill="#ffffff" stroke-width="0"/>',
};

const COLORS: Record<TMark, readonly string[]> = {
  heart: ["#e8695a", "#f47c8f", "#f7a8b8"],
  note: ["#f3a6b8", "#8fb4e3", "#b9a4e6", "#f6cf5f", "#9ccf9a"],
  sparkle: ["#f6cf5f", "#ffe08a", "#ffffff"],
  star: ["#f6cf5f"],
  flower: ["#f7b2c4", "#b9a4e6", "#fff6ec", "#f6cf5f"],
  sleep: ["#ffffff", "#cfe0ff"],
  crumb: ["#e2b07a", "#f0d0a0", "#ffffff"],
  dust: ["#ffffff"],
  sweat: ["#bfe3f5"],
  bubble: ["#eef7fd"],
  question: ["#ffffff"],
  surprise: ["#f6cf5f"],
  leaf: ["#9ccf9a", "#7fbf82"],
  pop: ["#ffd76b"],
};

const inks = new Map<string, IInk[]>();
/** 표시를 색마다 한 번만 읽는다 */
export const markInks = (mark: TMark, color: string, wobble = 0.6) => {
  const key = `${mark}${color}${wobble}`;
  const cached = inks.get(key);
  if (cached) return cached;
  const made = inkOfSvg(ART[mark].replaceAll("currentColor", color), { width: 2.2, wobble });
  inks.set(key, made);
  return made;
};

/** 표시 한 칸(24)을 구울 화소 수의 배율. 1.4배까지 커지고 화면 배율은 3배까지라 넉넉히 잡는다 */
const BAKED_RATIO = 3.4;
const baked = new Map<string, ReturnType<typeof sculpt>>();
/** canvas 2D에 찍을 표시. GPU로 그릴 때처럼 볼록하게 한 번만 굽는다 */
const bakedMark = (mark: TMark, color: string) => {
  const key = mark + color;
  const cached = baked.get(key);
  if (cached) return cached;
  const made = sculpt(markInks(mark, color, 0), BAKED_RATIO, { sunFrom: [-0.46, -0.62, 0.635], roundness: 4.5, isPlain: true });
  baked.set(key, made);
  return made;
};

/** 구운 표시 하나를 가운데가 (x, y)에 오게 찍는다. wide는 그림 좌표의 폭이다 */
export const stampMark = (ctx: CanvasRenderingContext2D, mark: TMark, color: string, x: number, y: number, wide: number) => {
  const { box, image } = bakedMark(mark, color);
  const k = wide / 24;
  ctx.drawImage(image, x + (box.left - 12) * k, y + (box.top - 12) * k, (box.right - box.left) * k, (box.bottom - box.top) * k);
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
      this.each(({ mark, color, x, y, angle, size, alpha }) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.scale(size, size);
        ctx.globalAlpha *= alpha;
        const { box, image } = bakedMark(mark, color);
        ctx.drawImage(image, box.left - 12, box.top - 12, box.right - box.left, box.bottom - box.top);
        ctx.restore();
      });
    },
  };
};

export type TMarks = ReturnType<typeof createMarks>;

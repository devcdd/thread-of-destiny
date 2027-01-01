import { GLINT } from "./bits";
import { createPen, lineOf, partsOf, type IPart } from "./puppet";
import type { IInk } from "@/features/pet/ink";

/** 날아다니는 것. 날개는 어깨를 축으로 눌러서 퍼덕이고, 쉬지 않고 움직여서 마음(mind)은 없다 */

type TStamp = (inks: IInk[]) => void;

interface IBirdLook {
  back: string;
  belly: string;
  wing: string;
  tip: string;
  beak: string;
}

const SHOULDER = [2, -4] as const;

const birdOf = ({ back, belly, wing, tip, beak }: IBirdLook) =>
  partsOf(1, () => {
    const Wing = ({ fill }: { fill: string }) => (
      <>
        <path d="M7 -4 C6 -12 0 -18 -6 -21 C-12 -25 -19 -27 -26 -27 C-25 -23.6 -21 -20 -17 -17.6 C-13 -11 -9 -6 -5 -1.6 C-3 1.6 6 1 7 -4 Z" fill={fill} />
        <path d="M-13 -25 C-17 -26.4 -22 -27 -26 -27 C-25 -23.6 -21 -20 -17 -17.6 C-16 -20 -14.6 -22.6 -13 -25 Z" fill={tip} stroke="none" />
      </>
    );
    return {
      far: [<Wing key="far" fill={belly} />, ...SHOULDER],
      body: [
        <g key="body">
          <path d="M-24 -4.6 C-17 -4.4 -10 -6 -4 -7.6 C2 -9 6 -9.6 9.6 -9.4 C14 -9 16 -5.6 15 -2.4 C13 2.6 3 5 -6 3 C-11 2 -14 0.8 -16 0.6 C-19 1.6 -22 1.6 -25 1 C-23 -0.8 -23 -2.6 -24 -4.6 Z" fill={back} />
          <path d="M14.4 -1.6 C11 3 2 4.6 -6 2.8 C-10 1.8 -12.6 1 -15 0.6 C-6 0.6 6 1 14.4 -1.6 Z" fill={belly} stroke="none" />
          <path d="M15 -6.6 C18 -6.6 21 -4.8 21.4 -3 C19.4 -2.4 17 -2.4 15.2 -2.8 Z" fill={beak} />
          <ellipse cx="11.4" cy="-5.8" rx="1.3" ry="1.5" fill="#3b2a27" stroke="none" />
          <ellipse cx="11" cy="-6.4" rx="0.45" ry="0.5" fill={GLINT} stroke="none" />
        </g>,
      ],
      near: [<Wing key="near" fill={wing} />, ...SHOULDER],
    };
  });

const BIRDS = {
  gull: birdOf({ back: "#fdfaf4", belly: "#dfe3ea", wing: "#b4c0d1", tip: "#555c72", beak: "#f2bd58" }),
  bluebird: birdOf({ back: "#8fb4dd", belly: "#f8ead6", wing: "#729bcc", tip: "#4f74a8", beak: "#e8ab58" }),
};
export type TBirdId = keyof typeof BIRDS;

/** 날개가 옆에서 보이는 만큼. 수평일 때도 얇은 두께는 남긴다 */
const thick = (flap: number) => (Math.abs(flap) < 0.14 ? Math.sign(flap || 1) * 0.14 : flap);

/** 하늘을 나는 새. 몸통 가운데가 (x, y)이고 오른쪽으로 난다. flap은 -1부터 1까지고 클수록 날개를 치켜든다 */
export const drawBird = (ctx: CanvasRenderingContext2D, stamp: TStamp, id: TBirdId, x: number, y: number, k: number, flap: number) => {
  const p = BIRDS[id]();
  ctx.save();
  ctx.translate(x, y + flap * 1.8 * k);
  ctx.scale(k, k);
  ctx.rotate(-0.08);
  const pen = createPen(ctx, 1, stamp);
  // 날개 끝은 어깨보다 조금 늦게 따라온다.
  pen.put(p.far, { x: 4, sx: 0.9, sy: thick(flap * 0.86), turn: 0.2 });
  pen.put(p.body);
  pen.put(p.near, { sy: thick(flap), turn: -0.06 });
  ctx.restore();
};

/** 몇 번 치고 나면 날개를 편 채 미끄러진다 */
export const flapOf = (time: number, seed: number) => {
  const beat = (time + seed * 1.7) % 5.2;
  const glide = beat > 2.6 ? Math.min(1, (beat - 2.6) / 0.4, (5.2 - beat) / 0.4) : 0;
  return Math.sin(time * 9 + seed * 1.7) * (1 - glide) + 0.42 * glide;
};

/** 날개를 편 폭이 선 캐릭터 키의 십분의 일쯤이다. 실제로는 더 작지만 날갯짓이 보일 만큼 키웠다 */
const BUTTERFLY_K = 0.2;
/** 날개를 편 폭(장소 좌표) */
export const BUTTERFLY_SPAN = 52 * BUTTERFLY_K;

const butterflyOf = (color: string) =>
  partsOf(BUTTERFLY_K, () => {
    const Wing = ({ flip }: { flip: number }) => (
      <g transform={`scale(${flip} 1)`}>
        <path d="M1 2 C10 1 17 5 17 11 C17 17 11 20 6.6 16 C3.6 13 1.6 8 1 2 Z" fill={color} />
        <path d="M1 0 C4 -11 14 -20 23 -19 C27 -18 26 -9 21 -4 C16 1 7 3 1 1 Z" fill={color} />
        <path d="M20.6 -18.8 C25 -19.4 26.6 -14 23.6 -7.6 C22.6 -11 21.6 -15 20.6 -18.8 Z" fill="#6b5045" fillOpacity={0.85} stroke="none" />
        <path d="M3 -1 C8 -5 13 -9 18 -14 M4 -0.4 C9 -2 14 -4 19 -7 M4 5 C8 8 10 11 12 15" fill="none" strokeWidth={lineOf(BUTTERFLY_K) * 0.55} />
      </g>
    );
    return {
      left: [<Wing key="left" flip={-1} />],
      right: [<Wing key="right" flip={1} />],
      body: [
        <g key="body">
          <path d="M-0.6 -7 C-2 -11 -4 -13.6 -6.4 -14.6 M0.6 -7 C2 -11 4 -13.6 6.4 -14.6" fill="none" strokeWidth={lineOf(BUTTERFLY_K) * 0.8} />
          <path d="M0 -8 C2.2 -7.6 2.4 -4 1.8 0 C1.6 6 1 11 0 13 C-1 11 -1.6 6 -1.8 0 C-2.4 -4 -2.2 -7.6 0 -8 Z" fill="#6b4c40" />
        </g>,
      ],
    };
  });

const SWARM = new Map<string, () => Record<"left" | "right" | "body", IPart>>();

/** 나비 한 마리. fold는 0이면 날개를 폈고 1이면 접었다. turn만큼 나는 쪽으로 기운다 */
export const drawButterfly = (ctx: CanvasRenderingContext2D, stamp: TStamp, color: string, x: number, y: number, fold: number, turn: number) => {
  let parts = SWARM.get(color);
  if (!parts) SWARM.set(color, (parts = butterflyOf(color)));
  const p = parts();
  const wide = 1 - 0.78 * fold;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  const pen = createPen(ctx, BUTTERFLY_K, stamp);
  pen.put(p.left, { sx: wide * 0.86, turn: fold * 0.16 });
  pen.put(p.right, { sx: wide, turn: -fold * 0.16 });
  pen.put(p.body);
  ctx.restore();
};

const FISH_K = 0.56;

const fishOf = (color: string, belly: string) =>
  partsOf(FISH_K, () => ({
    tail: [<path key="tail" d="M-14 0 C-19 -7 -25 -11 -30 -11.4 C-28.6 -6 -28 -3 -28 0 C-28 3 -28.6 6 -30 11.4 C-25 11 -19 7 -14 0 Z" fill={color} />, -15, 0],
    body: [
      <g key="body">
        <path d="M-7 -7 C-3 -14 5 -15 11 -12 L10 -6 Z M-3 7 C-2 11.6 2 13 5.6 11.6 L6 6 Z" fill={color} />
        <path d="M-18 0 C-11 -9 2 -11.6 12 -8.4 C18 -6.4 22 -3 24 0 C22 3.4 18 6.6 12 8.2 C2 10.8 -11 8.6 -18 0 Z" fill={color} />
        <path d="M-16 1.6 C-8 4.6 8 4.4 23 1.4 C20.6 4.6 17 6.8 12 8.2 C2 10.8 -9.6 8.8 -16 1.6 Z" fill={belly} stroke="none" />
        <path d="M10.6 -6.6 C8 -3 8 3 10.6 6.4 M2 -5 c1.6 1.4 1.6 3 0 4.4 M-4 -4.6 c1.6 1.4 1.6 3 0 4.4 M-10 -3 c1.4 1.2 1.4 2.4 0 3.6" fill="none" strokeWidth={lineOf(FISH_K) * 0.8} />
        <ellipse cx="16" cy="-2.4" rx="2.3" ry="2.5" fill={GLINT} />
        <ellipse cx="16.5" cy="-2.3" rx="1.4" ry="1.6" fill="#3b2a27" stroke="none" />
        <path d="M22.4 0.4 C21 1.4 20 1.8 18.8 1.8" fill="none" strokeWidth={lineOf(FISH_K) * 0.8} />
      </g>,
    ],
  }));

const FISHES = [fishOf("#e8ad62", "#fbeacb"), fishOf("#8fabcf", "#eef1f4"), fishOf("#e6a9ae", "#fbe9e2")];
export const FISH_COUNT = FISHES.length;

/** 물 밖으로 튀어 오른 물고기. 가운데가 (0, 0)이고 오른쪽을 본다. flick은 꼬리를 친 정도다 */
export const drawFish = (ctx: CanvasRenderingContext2D, stamp: TStamp, index: number, flick: number) => {
  const p = FISHES[index]!();
  const pen = createPen(ctx, FISH_K, stamp);
  pen.put(p.tail, { turn: flick * 0.5, sx: 1 - Math.abs(flick) * 0.2 });
  pen.put(p.body, { turn: -flick * 0.05 });
};

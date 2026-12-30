import type { ReactNode } from "react";
import { FURNITURE_ZONES, type TFurnitureZone } from "@/features/pet/home";

/**
 * 방에 놓는 오브제 그림. 좌표는 자리 기준점에서 잰다. 서 있는 것은 밑변 가운데, 벽에 거는 것은 가운데, 매다는 것은 천장 선이 (0, 0)이다.
 * data-part를 단 조각은 stageRoom이 저마다 움직인다
 */

/** 자리 기준점. 방 그림(360 x 330) 좌표다 */
export const ZONE_ANCHORS: Record<TFurnitureZone, readonly [number, number]> = {
  sill: [97, 153],
  under: [102, 242],
  wall: [202, 90],
  art: [292, 80],
  ceiling: [204, 1],
  corner: [340, 0],
  stand: [40, 208],
  shelf: [268, 209],
  green: [318, 208],
  rug: [180, 289],
  left: [56, 300],
  right: [300, 300],
};

const HEART = "M0 10 c-8-5-13-9-13-15 0-4 3-7 6-7 3 0 5 2 7 5 2-3 4-5 7-5 3 0 6 3 6 7 0 6-5 10-13 15Z";
const STAR = "M0 -10 l3 6.4 7 .8 -5.2 4.7 1.5 6.9 -6.3 -3.6 -6.3 3.6 1.5 -6.9 -5.2 -4.7 7 -.8 Z";

/** 올리브 나무의 잎. 가장자리 잎부터 그려서 가운데 잎이 위로 온다 */
const OLIVE_LEAVES = Array.from({ length: 46 }, (_, index) => {
  const angle = index * 2.4;
  const away = Math.sqrt(1 - (index + 0.5) / 46);
  return {
    x: +(Math.cos(angle) * away * 24 - 1).toFixed(1),
    y: +(Math.sin(angle) * away * 15.5 - 62).toFixed(1),
    turn: +((angle * 180) / Math.PI + 90 + Math.sin(index * 3.7) * 40).toFixed(1),
    fill: ["#a9c79a", "#8fb585", "#c2d8ae"][index % 3],
  };
});

const Heart = ({ x, y, k = 1, fill = "#e8695a", turn = 0, line = 2 }: { x: number; y: number; k?: number; fill?: string; turn?: number; line?: number }) => (
  <path d={HEART} transform={`translate(${x} ${y}) rotate(${turn}) scale(${k})`} fill={fill} strokeWidth={line / k} />
);
const Star = ({ x, y, k = 1, fill = "#f6cf5f", turn = 0, line = 2 }: { x: number; y: number; k?: number; fill?: string; turn?: number; line?: number }) => (
  <path d={STAR} transform={`translate(${x} ${y}) rotate(${turn}) scale(${k})`} fill={fill} strokeWidth={line / k} />
);
/** 심지 끝이 (x, y)인 촛불 */
const Flame = ({ x, y, k = 1, part = "flame" }: { x: number; y: number; k?: number; part?: string }) => (
  <g data-part={part}>
    <path d="M0 0 C-5 -3 -3.4 -8 0 -13 C3.4 -8 5 -3 0 0 Z" transform={`translate(${x} ${y}) scale(${k})`} fill="#ffb84d" strokeWidth={1.8 / k} />
  </g>
);
const Tulip = ({ x, y, k = 1, fill, turn = 0 }: { x: number; y: number; k?: number; fill: string; turn?: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${k})`} strokeWidth={1.7 / k}>
    <path d="M0 1.4 C-7.6 1.4 -9.4 -6 -6.8 -13 C-2.4 -10.4 0 -5 0 1.4 Z M0 1.4 C7.6 1.4 9.4 -6 6.8 -13 C2.4 -10.4 0 -5 0 1.4 Z" fill={fill} />
    <path d="M0 1.6 C-5.6 0 -5.4 -9 0 -14.6 C5.4 -9 5.6 0 0 1.6 Z" fill={fill} />
    <path d="M-1.6 -3 C-2 -6 -1.2 -8.6 0 -10.4" stroke="#ffffff" strokeOpacity={0.55} strokeWidth={1.5} />
  </g>
);
const Daisy = ({ x, y, k = 1, fill = "#ffffff" }: { x: number; y: number; k?: number; fill?: string }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`} strokeWidth={1.6 / k}>
    {[0, 72, 144, 216, 288].map(r => (
      <ellipse key={r} cx="0" cy="-5.4" rx="3.6" ry="4.6" fill={fill} transform={`rotate(${r})`} />
    ))}
    <circle cx="0" cy="0" r="2.8" fill="#f6cf5f" />
  </g>
);
/** 회전목마의 말. 등에 꽂힌 봉이 x다 */
const Pony = ({ x, y, fill }: { x: number; y: number; fill: string }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M0 -16 V11" stroke="#d9a63a" strokeWidth={2} />
    <path d="M-7 3 v6 M-3.6 4 v5 M3 4 v5 M6.4 3 v6" strokeWidth={2.4} />
    <path d="M-8 4 C-9 -1 -5 -3 0 -2.4 C2 -3 3 -7 4 -9.6 L6 -12 L7 -9.4 C10 -8.6 12 -6 11.4 -4 C10 -2.8 8.6 -3.6 7.6 -4 C8 -1 8.4 2 7.4 4 C3 5.6 -4 5.6 -8 4 Z" fill={fill} strokeWidth={1.8} />
    <path d="M-8 0 c-3 0 -4 3 -3 6" strokeWidth={1.8} />
  </g>
);
/** 줄기에 붙은 자리가 (0, 0)이고 끝이 위를 보는 찢어진 잎 */
const MonsteraLeaf = ({ x, y, k = 1, turn = 0, fill }: { x: number; y: number; k?: number; turn?: number; fill: string }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${k})`}>
    <path d="M0 0 C-3 4 -9 4 -12 0 C-14 -3 -14 -6 -13 -8 L-6 -8 L-13 -13 C-13 -16 -11 -19 -9 -21 L-4 -15 L-5.6 -24 C-3 -26 -1 -28 0 -30 C1 -28 3 -26 5.6 -24 L4 -15 L9 -21 C11 -19 13 -16 13 -13 L6 -8 L13 -8 C14 -6 14 -3 12 0 C9 4 3 4 0 0 Z" fill={fill} strokeWidth={2.2 / k} />
    <path d="M0 -1 V-22" strokeWidth={1.4 / k} strokeOpacity={0.55} />
  </g>
);
/** 이삭의 잔털. 좌우로 번갈아 뻗고 가운데가 가장 길다 */
const PLUME_HAIRS = Array.from({ length: 34 }, (_, index) => {
  const rise = index / 33;
  const reach = (index % 2 ? 1 : -1) * 9.4 * Math.sin(Math.PI * (0.16 + rise * 0.72));
  return `M0 ${(-1 - rise * 28).toFixed(1)} q${(reach * 0.55).toFixed(1)} -1.6 ${reach.toFixed(1)} -${(5.4 + rise * 2).toFixed(1)}`;
});
const Plume = ({ x, y, k = 1, turn = 0 }: { x: number; y: number; k?: number; turn?: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${k})`}>
    <path d="M0 1 C-8 -5 -9.4 -16 -5 -26 C-3.4 -30 -1.4 -32 0 -34 C1.4 -32 3.4 -30 5 -26 C9.4 -16 8 -5 0 1 Z" fill="#e6cfa4" stroke="#c4a06c" strokeWidth={1.6} />
    <path d={PLUME_HAIRS.join(" ")} stroke="#c4a06c" strokeWidth={2.6} strokeOpacity={0.55} />
    <path d={PLUME_HAIRS.join(" ")} stroke="#fbeed2" strokeWidth={1.5} />
  </g>
);
const Crane = ({ y, fill, isLeft }: { y: number; fill: string; isLeft: boolean }) => (
  <g transform={`translate(0 ${y}) scale(${isLeft ? -1 : 1} 1)`} fill={fill} strokeWidth={1.8}>
    <path d="M-4 3 L-16 -4 L-1 -1 Z" /><path d="M5 3 L12 -8 L17 -4.4 L13 -3.6 L4 7 Z" /><path d="M-6 2 L6 1 L1 9 Z" /><path d="M-3 5 L-7 -13 L6 2 Z" />
  </g>
);

/** 창틀에 올리는 작은 것 */
const SILL: Record<string, ReactNode> = {
  mushroom: (
    <>
      <circle data-part="glow" cx="0" cy="-26" r="25" fill="#ffe2a8" opacity="0.5" stroke="none" />
      <path d="M-9 0 C-11.4 -7 -8 -14 -6 -21 L6 -21 C8 -14 11.4 -7 9 0 C4 1.8 -4 1.8 -9 0 Z" fill="#fff6ec" strokeWidth={2.4} />
      <path d="M-16 -18.4 C-12 -14.6 12 -14.6 16 -18.4 C10 -22 -10 -22 -16 -18.4 Z" fill="#f6dcc2" strokeWidth={1.8} />
      <path d="M-9 -20 l-2.4 3.4 M-3.4 -21 l-1 5 M3.4 -21 l1 5 M9 -20 l2.4 3.4" stroke="#d9b594" strokeWidth={1.3} />
      <path d="M-23 -19 C-26 -34 -12 -43 0 -43 C12 -43 26 -34 23 -19 C21 -15.6 16 -17.6 13 -19.6 C6 -21.8 -6 -21.8 -13 -19.6 C-16 -17.6 -21 -15.6 -23 -19 Z" fill="#e8695a" strokeWidth={2.6} />
      <path d="M-16 -30 C-16 -34 -10 -35 -8.6 -31 C-8 -27.4 -14.6 -26 -16 -30 Z M-1 -37.4 C0 -41 8 -41 8 -36.4 C8 -32.4 0 -33 -1 -37.4 Z M11 -27 C11 -31 17.4 -31 18 -27 C18 -23.4 12.4 -23 11 -27 Z M-3.4 -26 C-3 -29 3 -29 3 -25.6 C2.6 -22.8 -3 -23 -3.4 -26 Z" fill="#fff6ec" stroke="none" />
      <path d="M-14 -37.6 C-11 -39.6 -8 -40.6 -5.4 -41" stroke="#ffb3a4" strokeWidth={2.4} />
    </>
  ),
  lava: (
    <>
      <path d="M-7 -13 C-12 -22 -8 -36 -4.6 -44 L4.6 -44 C8 -36 12 -22 7 -13 Z" fill="#fbd3dd" strokeWidth={2.6} />
      <g data-part="blob" fill="#e8695a" stroke="none">
        <ellipse cx="-1.4" cy="-19.6" rx="5" ry="3.8" /><circle cx="1.8" cy="-29" r="3.3" /><circle cx="-1" cy="-37.4" r="2.1" />
      </g>
      <path d="M-10.5 0 C-9.6 -5 -8 -9 -7 -13 L7 -13 C8 -9 9.6 -5 10.5 0 C4 1.8 -4 1.8 -10.5 0 Z" fill="#b9bcc6" strokeWidth={2.6} />
      <path d="M-4.6 -44 C-4 -47 -3.2 -49 -2.6 -51 L2.6 -51 C3.2 -49 4 -47 4.6 -44 Z" fill="#b9bcc6" strokeWidth={2.4} />
    </>
  ),
  snowglobe: (
    <>
      <circle cx="0" cy="-26" r="18" fill="#dff0fb" />
      <path d="M-16.4 -19 C-9 -23 9 -22 16.4 -19 C14 -11 7 -8.4 0 -8.4 C-7 -8.4 -14 -11 -16.4 -19 Z" fill="#ffffff" stroke="none" />
      <path d="M-8 -28 L-1.6 -34.6 L4.8 -28 M-6 -28 v9 h9 v-9" fill="#e8695a" strokeWidth={1.8} />
      <path d="M9.4 -18 v-3 M9.4 -33 l5 11.6 h-10 Z" fill="#9ccf9a" strokeWidth={1.8} />
      <g data-part="snow" fill="#ffffff" stroke="#9db4c8" strokeWidth={0.7}>
        <circle cx="-10" cy="-31" r="1.6" /><circle cx="-3" cy="-39" r="1.5" /><circle cx="6" cy="-38" r="1.7" /><circle cx="-11" cy="-23" r="1.3" /><circle cx="3" cy="-24" r="1.4" /><circle cx="13" cy="-30" r="1.4" />
      </g>
      <path d="M-11 -35 c1.6 -3 3.6 -4.6 6 -5.6" stroke="#ffffff" strokeWidth={2.4} />
      <path d="M-16 0 C-16 -4 -14.4 -8 -12 -11 C-5 -8.6 5 -8.6 12 -11 C14.4 -8 16 -4 16 0 C6 2 -6 2 -16 0 Z" fill="#c9966b" />
    </>
  ),
  musicbox: (
    <>
      <path d="M0 -10 V-34" strokeWidth={3.4} />
      <g data-part="spin">
        <Pony x={-10} y={-21} fill="#ffffff" /><Pony x={10} y={-22} fill="#c9b8f0" />
      </g>
      <path d="M-20 -31 C-13 -34 -4 -44 0 -48 C4 -44 13 -34 20 -31 C12 -26.6 -12 -26.6 -20 -31 Z" fill="#fff6ec" strokeWidth={2.6} />
      <path d="M-11 -35.6 C-6 -38.6 -2 -43.4 0 -47 L-3 -28 L-10.6 -28.9 Z M11 -35.6 C6 -38.6 2 -43.4 0 -47 L3 -28 L10.6 -28.9 Z" fill="#e8695a" stroke="none" />
      <path d="M-20 -31 C-12 -26.6 12 -26.6 20 -31" strokeWidth={2.6} />
      <circle cx="0" cy="-49" r="2.8" fill="#f6cf5f" strokeWidth={1.8} />
      <path d="M-18 0 C-18.6 -4 -18 -8 -16 -11 L16 -11 C18 -8 18.6 -4 18 0 C6 2 -6 2 -18 0 Z" fill="#f7b2c4" />
      <path d="M-17.6 -5 C-6 -3.4 6 -3.4 17.6 -5" stroke="#fff6ec" strokeWidth={2} />
    </>
  ),
  candles: (
    <>
      <path d="M-13 -34 v-3 M0 -24 v-3 M13 -17 v-3" strokeWidth={1.8} />
      <Flame x={-13} y={-36} k={0.8} part="flame" /><Flame x={0} y={-26} k={0.8} part="flame-b" /><Flame x={13} y={-19} k={0.8} part="flame-c" />
      <path d="M-18.4 -3 C-19 -14 -19 -24 -18.4 -33 C-15 -35 -11 -35 -7.6 -33 C-7 -24 -7 -14 -7.6 -3 Z" fill="#b9a4e6" strokeWidth={2.4} />
      <path d="M-18.4 -25 L-7.6 -30 M-18.4 -17 L-7.6 -22 M-18.4 -9 L-7.6 -14" strokeWidth={1.6} strokeOpacity={0.5} />
      <path d="M-5.6 -3 C-6 -10 -6 -17 -5.6 -23 C-2 -25 2 -25 5.6 -23 C6 -17 6 -10 5.6 -3 Z" fill="#fff6ec" strokeWidth={2.4} />
      <path d="M7.4 -3 C7 -8 7 -12 7.4 -16 C11 -18 15 -18 18.6 -16 C19 -12 19 -8 18.6 -3 Z" fill="#f7b2c4" strokeWidth={2.4} />
      <path d="M-23 -4 C-10 -2 10 -2 23 -4 C22 1 16 2 0 2 C-16 2 -22 1 -23 -4 Z" fill="#e8b97a" strokeWidth={2.4} />
    </>
  ),
  tulips: (
    <>
      <path d="M-3 -18 C-5 -25 -9 -28 -12 -32 M0 -18 C0 -26 1 -32 0 -37 M3 -18 C5 -24 9 -27 12 -30" stroke="#5f9a5c" strokeWidth={2.4} />
      <path d="M3 -20 C9 -20 13 -24 14 -20 C12 -15 7 -14 3 -17 Z" fill="#9ccf9a" strokeWidth={1.8} />
      <Tulip x={-13} y={-31} k={0.86} fill="#f7b2c4" turn={-18} /><Tulip x={13} y={-29} k={0.86} fill="#f6cf5f" turn={20} /><Tulip x={0} y={-36} k={0.95} fill="#e8695a" />
      <path d="M-9 0 C-16 -4 -14 -13 -7 -16 L-7.6 -20 L7.6 -20 L7 -16 C14 -13 16 -4 9 0 C3 1.6 -3 1.6 -9 0 Z" fill="#8fb4e3" />
      <path d="M-9 -9 c.4 -2 1.6 -3 3 -3.6" stroke="#ffffff" strokeWidth={2.2} />
    </>
  ),
  berryvase: (
    <>
      <path d="M-5 -26 C-6 -32 -9 -34 -11 -37 M1 -26 C1 -33 2 -36 2 -40 M5 -26 C7 -30 10 -32 13 -34" stroke="#5f9a5c" strokeWidth={2.2} />
      <Daisy x={-11} y={-38} k={0.8} /><Daisy x={2} y={-42} k={0.86} fill="#f7b2c4" /><Daisy x={13} y={-35} k={0.78} />
      <path d="M-15 -19 C-16 -9 -7 0 0 1 C7 0 16 -9 15 -19 C13 -27 -13 -27 -15 -19 Z" fill="#e8695a" />
      <path d="M-14 -22 C-9 -29 9 -29 14 -22 L8.6 -18.4 L4.6 -22 L0 -17.6 L-4.6 -22 L-8.6 -18.4 Z" fill="#9ccf9a" strokeWidth={2.2} />
      <path d="M-9 -12 v1.6 M-3 -8 v1.6 M4 -12 v1.6 M9 -9.4 v1.6 M0 -3.4 v1.2" stroke="#fff0c2" strokeWidth={2.2} />
    </>
  ),
  luckycat: (
    <>
      <g data-part="paw">
        <path d="M8 -14 C14 -18 16 -26 15.6 -32 C12.6 -35 12.8 -42 17.6 -43 C23 -43.4 25.4 -38 23.4 -34 C24.6 -24 20 -12 12 -8 Z" fill="#ffffff" strokeWidth={2.6} />
        <path d="M17 -39.6 v3.4 M20.6 -39.6 v3.4" strokeWidth={1.5} />
      </g>
      <path d="M-13 0 C-17 -9 -14 -20 -8 -22 L8 -22 C14 -20 17 -9 13 0 C5 2 -5 2 -13 0 Z" fill="#ffffff" />
      <path d="M-14 -29 C-15 -35 -15 -40 -13 -45 L-6.6 -40.6 C-3 -42 3 -42 6.6 -40.6 L13 -45 C15 -40 15 -35 14 -29 C12 -20 -12 -20 -14 -29 Z" fill="#ffffff" />
      <path d="M-12.4 -42 l3.6 2.4 -3.4 2.4 Z M12.4 -42 l-3.6 2.4 3.4 2.4 Z" fill="#f7b2c4" stroke="none" />
      <path d="M-9.6 -31 c1.6 -2.4 4 -2.4 5.6 0 M4 -31 c1.6 -2.4 4 -2.4 5.6 0 M-2.6 -28 c.6 1.4 2 1.4 2.6 0 c.6 1.4 2 1.4 2.6 0" strokeWidth={1.8} /><path d="M-1.4 -29.6 h2.8 l-1.4 1.6 Z" fill="#f08a9c" strokeWidth={0.9} /><ellipse cx="-9.6" cy="-27.2" rx="2.4" ry="1.5" fill="#f79aa6" opacity="0.7" stroke="none" /><ellipse cx="9.6" cy="-27.2" rx="2.4" ry="1.5" fill="#f79aa6" opacity="0.7" stroke="none" />
      <path d="M-10 -21.4 C-4 -18.6 4 -18.6 10 -21.4" stroke="#e8695a" strokeWidth={3.4} />
      <circle cx="0" cy="-17.6" r="2.8" fill="#f6cf5f" strokeWidth={1.6} />
      <path d="M-6 -12 C-2 -13 2 -13 6 -12 C7 -8 7 -5 6 -2 C2 -1 -2 -1 -6 -2 C-7 -5 -7 -8 -6 -12 Z" fill="#f6cf5f" strokeWidth={2} />
      <path d="M0 -9.4 v4.8" strokeWidth={1.8} />
    </>
  ),
  cassette: (
    <>
      <path d="M-13 -27 C-13 -36 13 -36 13 -27" strokeWidth={3.4} />
      <path d="M17 -27 L23 -42" strokeWidth={2} /><circle cx="23" cy="-42.6" r="1.6" fill="#2d2b28" stroke="none" />
      <path d="M-23 -1 C-24 -9 -24 -18 -23 -26 C-8 -27.6 8 -27.6 23 -26 C24 -18 24 -9 23 -1 C8 .6 -8 .6 -23 -1 Z" fill="#e8695a" />
      <circle cx="-14" cy="-10.6" r="6.4" fill="#fff6ec" strokeWidth={2.2} /><circle cx="-14" cy="-10.6" r="2.2" fill="#2d2b28" stroke="none" />
      <circle cx="14" cy="-10.6" r="6.4" fill="#fff6ec" strokeWidth={2.2} /><circle cx="14" cy="-10.6" r="2.2" fill="#2d2b28" stroke="none" />
      <path d="M-5 -15 h10 v9 h-10 Z" fill="#dff0fb" strokeWidth={1.8} /><path d="M-2 -10.4 h.1 M2 -10.4 h.1" strokeWidth={2.6} />
      <path d="M-17 -21.6 h11 M0 -21.6 h.1 M5 -21.6 h.1 M10 -21.6 h.1 M15 -21.6 h.1" stroke="#fff6ec" strokeWidth={2.8} />
    </>
  ),
  cacti: (
    <>
      <path d="M-20 -10 C-21 -20 -18 -27 -14.6 -27 C-11 -27 -8.4 -20 -9.4 -10 Z" fill="#9ccf9a" strokeWidth={2.4} />
      <path d="M-17 -20 v2 M-12.6 -21 v2 M-15 -14.6 v2" stroke="#fff6ec" strokeWidth={1.8} />
      <path d="M-3.6 -10 C-4 -22 -3.6 -32 0 -34 C3.6 -32 4 -22 3.6 -10 Z M-3.6 -18 C-9 -18 -9 -23 -7.6 -27 M3.6 -21 C9 -21 9 -26 7.6 -30" fill="#7fb77c" strokeWidth={2.4} />
      <Daisy x={0} y={-36} k={0.5} fill="#f7b2c4" />
      <circle cx="15" cy="-16" r="6.8" fill="#a8ddb0" strokeWidth={2.4} />
      <path d="M12.4 -20.6 C10.6 -17 10.8 -14 12 -10.6 M17.6 -20.6 C19.4 -17 19.2 -14 18 -10.6" strokeWidth={1.5} strokeOpacity={0.6} />
      <path d="M-21.6 -11 h13.6 l-1.8 11 h-10 Z" fill="#e8a27a" strokeWidth={2.4} />
      <path d="M-6.8 -11 h13.6 l-1.8 11 h-10 Z" fill="#fff6ec" strokeWidth={2.4} />
      <path d="M8.2 -11 h13.6 l-1.8 11 h-10 Z" fill="#8fb4e3" strokeWidth={2.4} />
    </>
  ),
  glassdome: (
    <>
      <path d="M-14 -5 C-15 -18 -16 -46 0 -47 C16 -46 15 -18 14 -5 Z" fill="#dff0fb" fillOpacity={0.7} stroke="none" />
      <path d="M0 -5 C1 -13 -1 -19 0 -25" stroke="#5f9a5c" strokeWidth={2.6} />
      <path d="M0 -12 C5 -17 9 -16 10 -13 C7 -9 3 -9 0 -11 Z M0 -17 C-5 -21 -8 -20 -9 -17 C-6 -14 -3 -14 0 -16 Z" fill="#9ccf9a" strokeWidth={1.6} />
      <path d="M-8 -28 C-9 -34 -5 -39 0 -39 C5 -39 9 -34 8 -28 C5 -22 -5 -22 -8 -28 Z" fill="#e8695a" strokeWidth={2.2} />
      <path d="M-4 -29 C-4 -33.6 0 -35.6 2.6 -33.6 C5 -31 3 -27.6 .4 -28.4 C-1.4 -29.4 -.6 -31.6 .8 -31.4" strokeWidth={1.7} />
      <path d="M-10 -5.6 c1 -3 5 -3 6 0 Z M5 -5.6 c1 -2.4 4 -2.4 5 0 Z" fill="#e8695a" strokeWidth={1.5} />
      <path d="M-14 -5 C-15 -18 -16 -46 0 -47 C16 -46 15 -18 14 -5" strokeWidth={2.6} />
      <path d="M-10.4 -22 C-10.4 -31 -9 -37 -5.6 -41" stroke="#ffffff" strokeWidth={2.4} />
      <circle cx="0" cy="-49.4" r="2.6" fill="#f6cf5f" strokeWidth={1.8} />
      <path d="M-18 -5 C-6 -3.4 6 -3.4 18 -5 L16.6 1 C6 2.4 -6 2.4 -16.6 1 Z" fill="#c9966b" strokeWidth={2.6} />
    </>
  ),
};

/** 창문 아래 바닥에 두는 것. 왼쪽 앞에 놓인 큰 가구 뒤로 보인다 */
const UNDER: Record<string, ReactNode> = {
  gumball: (
    <>
      <path d="M-15 0 L-10 -7 H10 L15 0 C5 2 -5 2 -15 0 Z" fill="#b9bcc6" strokeWidth={2.6} />
      <path d="M-13 -7 C-14 -15 -12 -23 -9 -27 L9 -27 C12 -23 14 -15 13 -7 C5 -5.6 -5 -5.6 -13 -7 Z" fill="#e8695a" />
      <path d="M-5 -13 h10 v6 h-10 Z" fill="#2d2b28" strokeWidth={2} /><circle cx="0" cy="-19.4" r="3.4" fill="#f6cf5f" strokeWidth={1.8} /><path d="M-1.8 -19.4 h3.6" strokeWidth={1.6} />
      <circle cx="0" cy="-42" r="17" fill="#eef7fd" />
      <g strokeWidth={1.4}>
        <circle cx="-10" cy="-33" r="3.8" fill="#f7b2c4" /><circle cx="-2.6" cy="-30.4" r="3.8" fill="#f6cf5f" /><circle cx="5" cy="-30.6" r="3.8" fill="#8fb4e3" /><circle cx="11.4" cy="-34.6" r="3.8" fill="#9ccf9a" />
        <circle cx="-6" cy="-38.6" r="3.8" fill="#9ccf9a" /><circle cx="1.6" cy="-37.4" r="3.8" fill="#e8695a" /><circle cx="8" cy="-41" r="3.8" fill="#b9a4e6" /><circle cx="-11.4" cy="-41.4" r="3.8" fill="#8fb4e3" /><circle cx="-2" cy="-44.6" r="3.8" fill="#f7b2c4" />
      </g>
      <path d="M-10 -50 c2 -3 4.6 -4.6 7.6 -5.4" stroke="#ffffff" strokeWidth={2.6} />
      <path d="M-8 -57 C-7 -61 7 -61 8 -57 C3 -55.6 -3 -55.6 -8 -57 Z" fill="#e8695a" strokeWidth={2.4} /><circle cx="0" cy="-62" r="2.4" fill="#f6cf5f" strokeWidth={1.6} />
    </>
  ),
  goose: (
    <>
      <ellipse data-part="glow" cx="-2" cy="-24" rx="30" ry="26" fill="#fff3c4" opacity="0.5" stroke="none" />
      <path d="M-7 -7 v6 m-4 1 h7 M4 -7 v6 m-4 1 h7" stroke="#e8923f" strokeWidth={3} />
      <path d="M-23 -17 C-20 -30 -6 -31 4 -28 C8 -33 7 -40 6.6 -46 C6 -55 15 -59 21 -54 C25 -50 24 -45 20.6 -42 C18 -36 20 -28 18 -19 C15 -6 -13 -3 -23 -17 Z" fill="#ffffff" />
      <path d="M22 -52 C26 -52 30 -50 32 -47.6 C29 -45.6 25 -45 22.4 -46 Z" fill="#f5a55a" strokeWidth={2.2} />
      <ellipse cx="16.4" cy="-49.8" rx="2.2" ry="2.55" fill="#2d2b28" stroke="none"/><circle cx="15.74" cy="-50.79" r="0.88" fill="#ffffff" stroke="none"/><ellipse cx="13.6" cy="-45" rx="2.4" ry="1.5" fill="#f79aa6" opacity="0.6" stroke="none" />
      <path d="M-14 -21 C-7 -26 3 -24 7 -17 C1 -11 -9 -12 -14 -21 Z" fill="#fff6ec" strokeWidth={2.2} />
      <path d="M8 -37.4 C12 -35.4 16 -35.6 19.6 -37.6" stroke="#8fb4e3" strokeWidth={3.6} />
      <path d="M13 -35.4 l-7 -2.6 1 7 Z M13 -35.4 l7 -1.6 -2.4 6.6 Z" fill="#8fb4e3" strokeWidth={1.8} />
    </>
  ),
  balloondog: (
    <>
      <g fill="#c9b8f0" strokeWidth={2.6}>
        <ellipse cx="-20.6" cy="-31" rx="4" ry="8" transform="rotate(-24 -20.6 -31)" />
        <ellipse cx="-15" cy="-9" rx="5.4" ry="9.4" /><ellipse cx="9" cy="-9" rx="5.4" ry="9.4" />
        <ellipse cx="-3" cy="-22" rx="16" ry="6.6" />
        <ellipse cx="-7" cy="-9" rx="5.4" ry="9.4" /><ellipse cx="16.6" cy="-9" rx="5.4" ry="9.4" />
        <ellipse cx="13.6" cy="-31" rx="5.4" ry="8.4" transform="rotate(12 13.6 -31)" />
        <ellipse cx="9.6" cy="-47.4" rx="4.6" ry="9" transform="rotate(-18 9.6 -47.4)" /><ellipse cx="17" cy="-48.4" rx="4.6" ry="9" transform="rotate(8 17 -48.4)" />
        <ellipse cx="23.4" cy="-39" rx="8.6" ry="5.4" transform="rotate(6 23.4 -39)" />
      </g>
      <path d="M-12 -25 c4 -2 9 -2.4 14 -1.6 M-17.6 -13 c-.6 -2 -.4 -4 .6 -5 M14 -13 c-.6 -2 -.4 -4 .6 -5 M7.6 -52 c0 -1.6 .4 -2.6 1 -3.4 M20 -41.6 c1.6 -.8 3 -1 4.6 -.8" stroke="#ffffff" strokeWidth={2.4} />
      <circle cx="32.4" cy="-38" r="2" fill="#c9b8f0" strokeWidth={1.8} />
    </>
  ),
  books: (
    <>
      <path d="M-20 0 C-21 -4 -21 -7 -20 -10 L18 -10 C19 -7 19 -4 18 0 Z" fill="#8fb4e3" strokeWidth={2.6} />
      <path d="M-17 -10 C-18 -13 -18 -16 -17 -19 L21 -19 C22 -16 22 -13 21 -10 Z" fill="#fff6ec" strokeWidth={2.6} />
      <path d="M-20 -19 C-21 -23 -21 -26 -20 -29 L15 -29 C16 -26 16 -23 15 -19 Z" fill="#e8695a" strokeWidth={2.6} />
      <path d="M-14 -29 C-15 -32 -15 -34 -14 -37 L18 -37 C19 -34 19 -32 18 -29 Z" fill="#9ccf9a" strokeWidth={2.6} />
      <path d="M-13 -5 h16 M-10 -14.6 h9 M-13 -24 h13 M-8 -33 h12" strokeWidth={1.8} strokeOpacity={0.55} />
      <path d="M-7 -51 h15 c0 6 -1.4 11 -4 14 h-7 c-2.6 -3 -4 -8 -4 -14 Z" fill="#f6cf5f" strokeWidth={2.4} /><path d="M8 -49 c6 -1 6 7 -1.4 7" strokeWidth={2.2} />
      <g data-part="steam"><path d="M-2 -55 c-2 -3 2 -5 0 -8 M4 -55 c-2 -3 2 -5 0 -8" strokeWidth={1.6} /></g>
    </>
  ),
  lpbox: (
    <>
      <path d="M-17 -14 L-15 -39 L13 -41 L16 -14 Z" fill="#b9a4e6" strokeWidth={2.4} />
      <path d="M-19 -14 L-20 -35 L8 -37 L11 -14 Z" fill="#f6cf5f" strokeWidth={2.4} />
      <path d="M-14 -14 L-15 -31 L15 -32 L17 -14 Z" fill="#fff6ec" strokeWidth={2.4} />
      <circle cx="1" cy="-24" r="6.4" fill="#e8695a" strokeWidth={2} /><circle cx="1" cy="-24" r="1.8" fill="#fff6ec" strokeWidth={1.4} />
      <path d="M-23 0 C-24 -6 -24 -12 -23 -18 L23 -18 C24 -12 24 -6 23 0 Z" fill="#c9966b" />
      <path d="M-23 -9 H23 M-8 -14 h16" strokeWidth={2.2} /><path d="M-19 -13.6 v.1 M19 -13.6 v.1 M-19 -4.4 v.1 M19 -4.4 v.1" strokeWidth={2.6} />
    </>
  ),
  heater: (
    <>
      <path d="M-15 -4 L-18 0 M15 -4 L18 0" strokeWidth={3.4} />
      <path d="M-18 -3 C-19 -8 -19 -12 -18 -16 L18 -16 C19 -12 19 -8 18 -3 C6 -1.4 -6 -1.4 -18 -3 Z" fill="#9ccf9a" />
      <circle cx="0" cy="-9" r="3.4" fill="#fff6ec" strokeWidth={1.8} />
      <path d="M-14 -16 C-15 -26 -15 -34 -13 -41 L13 -41 C15 -34 15 -26 14 -16 Z" fill="#5b5148" />
      <path d="M-9.4 -20 C-10 -26 -10 -32 -9 -37 L9 -37 C10 -32 10 -26 9.4 -20 Z" fill="#ffcf7a" strokeWidth={2} />
      <Flame x={-3.6} y={-20} k={0.86} part="flame" /><Flame x={3.8} y={-20} k={0.98} part="flame-b" />
      <path d="M-16 -41 C-6 -43 6 -43 16 -41 L15 -45 C6 -47 -6 -47 -15 -45 Z" fill="#9ccf9a" strokeWidth={2.4} />
      <path d="M-9 -46 C-10 -54 -6 -57 0 -57 C6 -57 10 -54 9 -46 Z" fill="#f7b2c4" strokeWidth={2.4} /><path d="M9 -53 l6 -3 M-6 -57 C-5 -64 5 -64 6 -57" strokeWidth={2.2} /><circle cx="0" cy="-58.4" r="1.6" fill="#2d2b28" stroke="none" />
    </>
  ),
  snowman: (
    <>
      <path d="M-13 -20 L-25 -28 M-21 -25.4 l-1 -6 M13 -20 L25 -29 M21 -26 l1 -6" stroke="#8a5a3c" strokeWidth={2.6} />
      <path d="M-18 -1 C-26 -10 -18 -26 0 -26 C18 -26 26 -10 18 -1 C6 1.6 -6 1.6 -18 -1 Z" fill="#ffffff" />
      <circle cx="0" cy="-34" r="13" fill="#ffffff" />
      <path d="M-11.6 -27 C-4 -23 4 -23 11.6 -27 L12.4 -22.6 C4 -18.4 -4 -18.4 -12.4 -22.6 Z" fill="#e8695a" strokeWidth={2.2} /><path d="M6 -21.4 l1.6 10 5 -1.6 -2.4 -9.6 Z" fill="#e8695a" strokeWidth={2.2} />
      <ellipse cx="-5" cy="-36.4" rx="2.1" ry="2.44" fill="#2d2b28" stroke="none"/><circle cx="-5.63" cy="-37.34" r="0.84" fill="#ffffff" stroke="none"/><ellipse cx="5" cy="-36.4" rx="2.1" ry="2.44" fill="#2d2b28" stroke="none"/><circle cx="4.37" cy="-37.34" r="0.84" fill="#ffffff" stroke="none"/><ellipse cx="-8.4" cy="-32.4" rx="2" ry="1.3" fill="#f79aa6" opacity="0.7" stroke="none" /><ellipse cx="8.8" cy="-32.4" rx="2" ry="1.3" fill="#f79aa6" opacity="0.7" stroke="none" />
      <path d="M0 -33.4 l8 1.8 -7.6 1.6 Z" fill="#f5a55a" strokeWidth={1.6} />
      <path d="M0 -14 v.1 M0 -8 v.1" strokeWidth={3.4} />
      <path d="M-15 -43 C-6 -46 6 -46 15 -43 L14.4 -39.6 C6 -42.4 -6 -42.4 -14.4 -39.6 Z" fill="#44567a" strokeWidth={2.2} /><path d="M-9 -44.4 C-10 -50 -9.6 -55 -8.6 -58 L8.6 -58 C9.6 -55 10 -50 9 -44.4 C3 -46 -3 -46 -9 -44.4 Z" fill="#44567a" strokeWidth={2.4} />
      <path d="M-9.4 -48.4 C-3 -50 3 -50 9.4 -48.4" stroke="#f6cf5f" strokeWidth={2.6} />
    </>
  ),
  chess: (
    <>
      <path d="M0 -20 V-4 M-11 0 C-8 -5 8 -5 11 0" strokeWidth={4.2} />
      <path d="M-25 -24 L-18 -32 H18 L25 -24 Z" fill="#fff6ec" strokeWidth={2.4} />
      <path d="M-15 -32 H-9 L-11 -28 H-18.4 Z M-3 -32 H3 L3.6 -28 H-3.6 Z M9 -32 H15 L18.4 -28 H11 Z M-11 -28 H-3.6 L-4.4 -24 H-13 Z M3.6 -28 H11 L13 -24 H4.4 Z" fill="#8a5a3c" stroke="none" />
      <path d="M-25 -24 H25 L24 -19 H-24 Z" fill="#c9966b" strokeWidth={2.6} />
      <path d="M-13 -30 C-13 -34 -11 -36 -11 -38 H-6 C-6 -36 -4 -34 -4 -30 Z M-8.5 -46 v5 M-10.6 -44 h4.2" fill="#ffffff" strokeWidth={2} /><circle cx="-8.5" cy="-39.6" r="2.6" fill="#ffffff" strokeWidth={1.8} />
      <path d="M5 -30 C5 -33 7 -35 7.4 -37 H12.6 C13 -35 15 -33 15 -30 Z" fill="#5b5148" strokeWidth={2} /><circle cx="10" cy="-40.6" r="4" fill="#5b5148" strokeWidth={2} />
    </>
  ),
};

/** 가운데 벽에 거는 것 */
const WALL: Record<string, ReactNode> = {
  sunmirror: (
    <>
      <path
        d={`${Array.from({ length: 32 }, (_, i) => {
          const angle = (i * Math.PI) / 16;
          const r = i % 2 ? 21 : i % 4 ? 27 : 33;
          return `${i ? "L" : "M"}${(Math.sin(angle) * r).toFixed(1)} ${(-Math.cos(angle) * r).toFixed(1)}`;
        }).join(" ")} Z`}
        fill="#f6cf5f"
        strokeWidth={2.4}
      />
      <circle cx="0" cy="0" r="17" fill="#e0a94a" strokeWidth={2.4} /><circle cx="0" cy="0" r="12.6" fill="#dff0fb" strokeWidth={2} />
      <path d="M-6 -2 l6 -6 M-3 4 l9 -9" stroke="#ffffff" strokeWidth={2.4} />
    </>
  ),
  quilt: (
    <>
      <path d="M-34 -31 H34" strokeWidth={5} /><path d="M-34 -31 H34" stroke="#c9966b" strokeWidth={2} />
      <path d="M-28 -29 C-10 -30 10 -30 28 -29 C29 -10 29 10 28 28 C10 30 -10 30 -28 28 C-29 10 -29 -10 -28 -29 Z" fill="#fff6ec" />
      <g stroke="none">
        <path d="M-26 -27 h17 v17 h-17 Z M9 -27 h17 v17 h-17 Z M-9 9 h18 v17 h-18 Z" fill="#f7b2c4" /><path d="M-9 -27 h18 v17 h-18 Z M-26 9 h17 v17 h-17 Z M9 9 h17 v17 h-17 Z" fill="#cfe6f7" /><path d="M-26 -10 h17 v19 h-17 Z M9 -10 h17 v19 h-17 Z" fill="#fbe3a2" />
      </g>
      <path d="M-9 -28 V28 M9 -28 V28 M-27 -10 H27 M-27 9 H27" stroke="#b98a62" strokeWidth={1.4} strokeDasharray="3 3" />
      <Heart x={0} y={0} k={0.62} /><Heart x={-17.4} y={-18} k={0.4} fill="#fff6ec" line={1.6} /><Heart x={17.4} y={-18} k={0.4} fill="#fff6ec" line={1.6} /><Star x={-17.4} y={17.6} k={0.56} line={1.6} /><Star x={17.4} y={17.6} k={0.56} line={1.6} />
    </>
  ),
  map: (
    <>
      <path d="M-38 -26 C-14 -29 14 -24 38 -27 C39 -10 39 8 38 25 C14 28 -14 23 -38 26 C-39 8 -39 -10 -38 -26 Z" fill="#e4f1fa" />
      <path d="M-32 -14 C-28 -21 -17 -20 -14 -14 C-12 -8 -18 -6 -17 0 C-16 6 -20 14 -24 14 C-28 10 -25 2 -28 -2 C-32 -5 -34 -9 -32 -14 Z M-4 -17 C4 -21 9 -17 7 -11 C4 -8 8 -2 6 6 C3 14 -3 12 -3 5 C-3 0 -8 -4 -7 -9 Z M12 -16 C20 -21 31 -18 32 -11 C31 -4 25 -5 22 -1 C18 0 12 -8 12 -16 Z M21 8 C25 4 32 7 31 12 C28 16 21 14 21 8 Z" fill="#b8dcae" strokeWidth={1.8} />
      <path d="M-23 -9 C-12 -26 12 -24 25 -10" stroke="#e8695a" strokeWidth={2} strokeDasharray="4 3" />
      <path d="M-23 -8 C-28 -14 -26 -19 -23 -19 C-20 -19 -18 -14 -23 -8 Z M25 -9 C20 -15 22 -20 25 -20 C28 -20 30 -15 25 -9 Z" fill="#e8695a" strokeWidth={1.8} />
      <path d="M-38 -26 v.1 M38 -27 v.1 M-38 26 v.1 M38 25 v.1" stroke="#f6cf5f" strokeWidth={4} />
    </>
  ),
  moons: (
    <>
      <path d="M-46 -20 C-20 -8 20 -8 46 -20" strokeWidth={2.2} />
      <path d="M-31 -14 v10 M-15.5 -11.6 v10 M0 -11 v10 M15.5 -11.6 v10 M31 -14 v10" strokeWidth={1.6} />
      <circle cx="0" cy="9" r="11" fill="#f6e7a8" strokeWidth={2.4} /><path d="M-4 5 v.1 M4 12 v.1 M3 3.6 v.1" strokeWidth={2.4} stroke="#d9c06a" />
      <path d="M-18 -1 C-10 1 -9 15 -18 17 C-13.4 11 -13.4 4 -18 -1 Z M18 -1 C10 1 9 15 18 17 C13.4 11 13.4 4 18 -1 Z" transform="translate(0 0)" fill="#f6e7a8" strokeWidth={2.2} />
      <path d="M-34 -4 C-26 -3 -25 8 -33 10 C-30 5 -30 0 -34 -4 Z M34 -4 C26 -3 25 8 33 10 C30 5 30 0 34 -4 Z" fill="#f6e7a8" strokeWidth={2} />
      <circle cx="-46" cy="-20" r="2.2" fill="#e8695a" strokeWidth={1.6} /><circle cx="46" cy="-20" r="2.2" fill="#e8695a" strokeWidth={1.6} />
    </>
  ),
  board: (
    <g transform="rotate(-24)">
      <path d="M-30 -12 v-5 M30 -12 v-5" strokeWidth={3} />
      <g fill="#f6cf5f" strokeWidth={2.2}><circle cx="-24" cy="13" r="4.4" /><circle cx="24" cy="13" r="4.4" /><circle cx="-24" cy="-13" r="4.4" /><circle cx="24" cy="-13" r="4.4" /></g>
      <path d="M-34 -11 C-46 -10 -46 10 -34 11 L34 11 C46 10 46 -10 34 -11 Z" fill="#8fb4e3" />
      <path d="M-40 6 C-30 10 -26 0 -18 4 C-12 8 -10 -4 -2 0 C6 4 6 -8 14 -5 C20 -3 24 -8 28 -9 L-34 -9 C-42 -8 -42 2 -40 6 Z" fill="#e8695a" strokeWidth={2} />
      <Star x={20} y={3} k={0.62} fill="#fff6ec" line={1.8} />
    </g>
  ),
  plates: (
    <>
      <circle cx="-22" cy="-10" r="15" fill="#ffffff" /><circle cx="-22" cy="-10" r="10" fill="none" stroke="#5f86bd" strokeWidth={2} /><Daisy x={-22} y={-10} k={0.74} fill="#8fb4e3" />
      <circle cx="19" cy="-16" r="12.6" fill="#fbd3dd" /><circle cx="19" cy="-16" r="8" fill="#fff6ec" strokeWidth={1.8} /><Heart x={19} y={-15.4} k={0.42} line={1.6} />
      <circle cx="9" cy="16" r="17" fill="#fff6ec" /><circle cx="9" cy="16" r="11.6" fill="#cfe8d8" strokeWidth={1.8} />
      <path d="M9 24 C8 18 9 13 9 9 M9 19 C4 19 2 15 2.6 12 C7 12 9 15 9 19 M9 17 C14 17 16 13 15.4 10 C11 10 9 13 9 17" fill="#7fb77c" strokeWidth={1.6} />
    </>
  ),
};

/** 오른쪽 벽에 거는 것 */
const ART: Record<string, ReactNode> = {
  cutout: (
    <>
      <path d="M-24 -30 C-8 -32 8 -32 24 -30 C25.6 -10 25.6 10 24 28 C8 30 -8 30 -24 28 C-25.6 10 -25.6 -10 -24 -30 Z" fill="#c9966b" /><path d="M-19.6 -25.6 H19.6 V23.6 H-19.6 Z" fill="#fff6ec" strokeWidth={2} />
      <circle cx="8" cy="-14" r="7.4" fill="#e8695a" stroke="none" />
      <path d="M-18.4 22.6 V8 C-18.4 -8 7.6 -8 7.6 8 V22.6 Z" fill="#7f9ccb" stroke="none" /><path d="M-14 22.6 V8.6 C-14 -2 3.2 -2 3.2 8.6 V22.6 Z" fill="#fff6ec" stroke="none" /><path d="M-10 22.6 V9.4 C-10 3 -.8 3 -.8 9.4 V22.6 Z" fill="#f6cf5f" stroke="none" />
      <path d="M13.4 22 C13 14 13.6 8 13.4 1" stroke="#5f9a5c" strokeWidth={2} /><path d="M13.4 5 c-4 0 -5 -4 -4.4 -6 c3.6 0 5 3 4.4 6 M13.4 11 c4 0 5 -4 4.4 -6 c-3.6 0 -5 3 -4.4 6 M13.4 16 c-4 0 -5 -4 -4.4 -6 c3.6 0 5 3 4.4 6" fill="#9ccf9a" strokeWidth={1.3} />
    </>
  ),
  lpframe: (
    <>
      <path d="M-29 -24 C-10 -26 10 -26 29 -24 C30.6 -8 30.6 8 29 23 C10 25 -10 25 -29 23 C-30.6 8 -30.6 -8 -29 -24 Z" fill="#5b5148" /><path d="M-25 -20 H25 V19 H-25 Z" fill="#fff6ec" strokeWidth={1.8} />
      <circle cx="8" cy="-.6" r="14.6" fill="#2d2b28" strokeWidth={2} /><circle cx="8" cy="-.6" r="10.4" fill="none" stroke="#6b6560" strokeWidth={1.2} /><circle cx="8" cy="-.6" r="5" fill="#e8695a" stroke="none" /><circle cx="8" cy="-.6" r="1.3" fill="#fff6ec" stroke="none" />
      <path d="M-20 -15 H4 V14 H-20 Z" fill="#b9a4e6" strokeWidth={2} /><Heart x={-8} y={0} k={0.66} fill="#f7b2c4" line={1.8} />
    </>
  ),
  neon: (
    <>
      <circle data-part="glow" cx="0" cy="-2" r="31" fill="#ffc4d6" opacity="0.5" stroke="none" />
      <path d="M0 22 C-18 11 -28 2 -28 -11 C-28 -20 -21 -26 -14 -26 C-7 -26 -3 -21 0 -15 C3 -21 7 -26 14 -26 C21 -26 28 -20 28 -11 C28 2 18 11 0 22 Z" strokeWidth={8} />
      <path d="M0 22 C-18 11 -28 2 -28 -11 C-28 -20 -21 -26 -14 -26 C-7 -26 -3 -21 0 -15 C3 -21 7 -26 14 -26 C21 -26 28 -20 28 -11 C28 2 18 11 0 22 Z" stroke="#ff7fa3" strokeWidth={4.4} />
      <path d="M0 9 C-9 3 -14 -1 -14 -7 C-14 -11 -11 -13 -8 -13 C-4 -13 -2 -10 0 -7 C2 -10 4 -13 8 -13 C11 -13 14 -11 14 -7 C14 -1 9 3 0 9 Z" strokeWidth={5.4} /><path d="M0 9 C-9 3 -14 -1 -14 -7 C-14 -11 -11 -13 -8 -13 C-4 -13 -2 -10 0 -7 C2 -10 4 -13 8 -13 C11 -13 14 -11 14 -7 C14 -1 9 3 0 9 Z" stroke="#ffe08a" strokeWidth={2.4} />
    </>
  ),
  wavymirror: (
    <>
      <path d="M0 -36 C6 -40 12 -36 13 -31 C19 -32 24 -27 22 -21 C27 -18 27 -11 23 -8 C27 -4 27 3 23 6 C26 11 24 18 19 19 C18 25 12 28 7 26 C4 31 -4 31 -7 26 C-12 28 -18 25 -19 19 C-24 18 -26 11 -23 6 C-27 3 -27 -4 -23 -8 C-27 -11 -27 -18 -22 -21 C-24 -27 -19 -32 -13 -31 C-12 -36 -6 -40 0 -36 Z" fill="#f7b2c4" />
      <path d="M0 -27 C10 -27 16 -17 16 -5 C16 9 10 18 0 18 C-10 18 -16 9 -16 -5 C-16 -17 -10 -27 0 -27 Z" fill="#dff0fb" strokeWidth={2.2} /><path d="M-9 -9 l8 -9 M-7 1 l14 -15" stroke="#ffffff" strokeWidth={2.8} />
    </>
  ),
  fruitart: (
    <>
      <path d="M-29 -24 C-10 -26.6 10 -26.6 29 -24 C31 -8 31 8 29 23 C10 25.4 -10 25.4 -29 23 C-31 8 -31 -8 -29 -24 Z" fill="#e8b74f" /><path d="M-23 -18.4 H23 V17.4 H-23 Z" fill="#7c4a4a" strokeWidth={2} />
      <path d="M-22 9 H22 V16.4 H-22 Z" fill="#c9966b" stroke="none" />
      <path d="M-15 3 h28 c-1 7 -6 10 -14 10 c-8 0 -13 -3 -14 -10 Z" fill="#8fb4e3" strokeWidth={1.8} />
      <circle cx="-7" cy="-1.6" r="6" fill="#f5a55a" strokeWidth={1.8} /><ellipse cx="6" cy="-2" rx="6.6" ry="5" transform="rotate(-20 6 -2)" fill="#f6cf5f" strokeWidth={1.8} /><circle cx="-1" cy="-7.4" r="5.4" fill="#e8695a" strokeWidth={1.8} />
      <path d="M-1 -12.6 c1 -2 3 -3 5 -2.6" stroke="#9ccf9a" strokeWidth={2} />
      <path d="M-26.4 -21.4 v.1 M26.4 -21.4 v.1 M-26.4 20.4 v.1 M26.4 20.4 v.1" stroke="#fff0c2" strokeWidth={3.4} />
    </>
  ),
  cuckoo: (
    <>
      <g data-part="pendulum"><path d="M0 14 V32" strokeWidth={2.2} /><circle cx="0" cy="34" r="5" fill="#f6cf5f" strokeWidth={2.2} /></g>
      <path d="M-13 16 V26 M13 16 V30" strokeWidth={1.6} /><path d="M-15 26 h4 v7 h-4 Z M11 30 h4 v7 h-4 Z" fill="#8a5a3c" strokeWidth={1.8} />
      <path d="M-19 16 C-20 4 -20 -4 -19 -11 L0 -30 L19 -11 C20 -4 20 4 19 16 C6 17.4 -6 17.4 -19 16 Z" fill="#c9966b" />
      <path d="M-27 -9 L0 -37 L27 -9 L22.6 -4.6 L0 -28 L-22.6 -4.6 Z" fill="#8a5a3c" strokeWidth={2.4} />
      <path d="M-5.4 -8 V-15 C-5.4 -21.6 5.4 -21.6 5.4 -15 V-8 Z" fill="#5b3f2f" strokeWidth={1.8} /><circle cx="0" cy="-12" r="3.6" fill="#f6cf5f" strokeWidth={1.6} /><path d="M2.8 -12.6 l4.6 1 -4.4 1.6 Z" fill="#e8695a" strokeWidth={1.2} /><circle cx="1" cy="-13" r=".9" fill="#2d2b28" stroke="none" />
      <circle cx="0" cy="3.4" r="9.4" fill="#fff6ec" strokeWidth={2.2} /><path data-part="hands" d="M0 3.4 V-3 M0 3.4 L4.4 5.4" strokeWidth={2} />
      <path d="M-21 -21 c-5 -1 -7 -5 -6 -8 c5 0 7 4 6 8 M21 -21 c5 -1 7 -5 6 -8 c-5 0 -7 4 -6 8" fill="#9ccf9a" strokeWidth={1.8} />
    </>
  ),
  dart: (
    <>
      <circle cx="0" cy="-3" r="28" fill="#5b5148" /><circle cx="0" cy="-3" r="22.6" fill="#fff6ec" strokeWidth={2} />
      <path d="M0 -3 L-7 -24.4 A22.6 22.6 0 0 1 7 -24.4 Z M0 -3 L13.3 -21.3 A22.6 22.6 0 0 1 21.5 -10 Z M0 -3 L21.5 4 A22.6 22.6 0 0 1 13.3 15.3 Z M0 -3 L7 18.5 A22.6 22.6 0 0 1 -7 18.5 Z M0 -3 L-13.3 15.3 A22.6 22.6 0 0 1 -21.5 4 Z M0 -3 L-21.5 -10 A22.6 22.6 0 0 1 -13.3 -21.3 Z" fill="#7fb77c" strokeWidth={1.2} />
      <circle cx="0" cy="-3" r="12.6" fill="none" stroke="#e8695a" strokeWidth={3} /><circle cx="0" cy="-3" r="4.4" fill="#e8695a" strokeWidth={1.8} />
      <path d="M1 -4 L17 -19" strokeWidth={3} /><path d="M14 -16 l3 -8 4 4 6 -1 -6 7 Z" fill="#8fb4e3" strokeWidth={1.8} />
      <path d="M-12 7 L-3 20" strokeWidth={2.6} /><path d="M-5 17 l1 8 4 -2 5 2 -4 -8 Z" fill="#f6cf5f" strokeWidth={1.8} />
    </>
  ),
};

/** 천장 가운데에 다는 것 */
const CEILING: Record<string, ReactNode> = {
  disco: (
    <>
      <path d="M0 -170 V8" strokeWidth={2.2} /><path d="M-4 5 h8 v5 h-8 Z" fill="#b9bcc6" strokeWidth={2} />
      <circle cx="0" cy="31" r="21.6" fill="#d3d9ea" />
      <g stroke="none">
        <path d="M-7 12 h7 v7.4 h-7.6 Z M7.6 26 h8 v8 h-8 Z M-15.6 34 h8 v8 h-7 Z" fill="#f7b2c4" /><path d="M7.4 12.4 h6 l3 7 h-9 Z M-20 26 h5 v8 h-5.4 Z M0 42 h7.6 v7 h-7.6 Z" fill="#a9c8ef" /><path d="M-15.6 19 h8 v7 h-8 Z M0 34 h7.6 v8 h-7.6 Z M15.6 34 h5 l-2 8 h-3 Z" fill="#fff3b8" />
      </g>
      <path d="M-15 16.6 C-5 19.6 5 19.6 15 16.6 M-20.6 25.6 C-7 28 7 28 20.6 25.6 M-21.4 34 C-7 36.4 7 36.4 21.4 34 M-18 43 C-6 45 6 45 18 43 M0 9.6 V52.6 M-8 11 C-14 24 -14 38 -8 51 M8 11 C14 24 14 38 8 51" strokeWidth={1.5} strokeOpacity={0.6} />
      <path d="M-13 21 c1.6 -3 4 -5 6 -6" stroke="#ffffff" strokeWidth={3} />
      <g data-part="twinkle" fill="#fff6c8" strokeWidth={1.4}><path d="M-30 18 l1.8 4.4 4.4 1.8 -4.4 1.8 -1.8 4.4 -1.8 -4.4 -4.4 -1.8 4.4 -1.8 Z M31 38 l1.6 3.8 3.8 1.6 -3.8 1.6 -1.6 3.8 -1.6 -3.8 -3.8 -1.6 3.8 -1.6 Z M27 8 l1.2 2.8 2.8 1.2 -2.8 1.2 -1.2 2.8 -1.2 -2.8 -2.8 -1.2 2.8 -1.2 Z" /></g>
    </>
  ),
  paperlamp: (
    <>
      <path d="M0 -170 V6" strokeWidth={2.2} /><circle data-part="glow" cx="0" cy="29" r="34" fill="#fff3c4" opacity="0.5" stroke="none" />
      <path d="M-8 6 C-22 8 -29 18 -29 28 C-29 40 -21 50 -8 52 L8 52 C21 50 29 40 29 28 C29 18 22 8 8 6 Z" fill="#fffaf0" />
      <path d="M-21 12.6 C-8 15 8 15 21 12.6 M-27.6 21 C-10 24 10 24 27.6 21 M-28.8 30 C-10 33 10 33 28.8 30 M-26 39 C-10 42 10 42 26 39 M-18 47 C-7 49 7 49 18 47" stroke="#d8c3a0" strokeWidth={1.6} />
      <path d="M-8 6 H8 M-8 52 H8" strokeWidth={3.4} />
    </>
  ),
  chandelier: (
    <>
      <path d="M0 -170 V10" strokeWidth={2.6} />
      <path d="M0 40 C-14 40 -30 40 -33 24 M0 40 C14 40 30 40 33 24 M0 40 C-8 40 -16 36 -17 21 M0 40 C8 40 16 36 17 21" strokeWidth={6} /><path d="M0 40 C-14 40 -30 40 -33 24 M0 40 C14 40 30 40 33 24 M0 40 C-8 40 -16 36 -17 21 M0 40 C8 40 16 36 17 21" stroke="#f6cf5f" strokeWidth={2.6} />
      <path d="M-5 10 h10 l-2 8 c4 6 4 12 1.6 18 h-9.2 c-2.4 -6 -2.4 -12 1.6 -18 Z" fill="#f6cf5f" strokeWidth={2.4} />
      <g fill="#fff6ec" strokeWidth={2}><path d="M-35.6 14 h5.2 v10 h-5.2 Z M30.4 14 h5.2 v10 h-5.2 Z M-19.6 11 h5.2 v10 h-5.2 Z M14.4 11 h5.2 v10 h-5.2 Z" /></g>
      <path d="M-38 24 h10 M28 24 h10 M-22 21 h10 M12 21 h10" stroke="#2d2b28" strokeWidth={3} />
      <Flame x={-33} y={13} k={0.7} part="flame" /><Flame x={33} y={13} k={0.7} part="flame-b" /><Flame x={-17} y={10} k={0.7} part="flame-c" /><Flame x={17} y={10} k={0.7} part="flame-d" />
      <g fill="#cfe6f7" strokeWidth={1.6}><path d="M-25 38 l3 5 -3 6 -3 -6 Z M25 38 l3 5 -3 6 -3 -6 Z M-11 41 l3 5 -3 6 -3 -6 Z M11 41 l3 5 -3 6 -3 -6 Z M0 40 l4 6 -4 8 -4 -8 Z" /></g>
    </>
  ),
  mobile: (
    <>
      <path d="M0 -170 V8" strokeWidth={2} />
      <g data-part="sway">
        <path d="M-38 16 C-20 6 18 3 38 10 M8 6 V27 M-38 16 V20 M38 10 V16" strokeWidth={2.2} />
        <path d="M-38 19 C-52 24 -52 42 -37 47 C-26 42 -26 26 -38 19 Z" fill="#e8695a" strokeWidth={2.4} />
        <path d="M38 15 C27 19 26 32 36 37 C48 34 49 20 38 15 Z" fill="#f6cf5f" strokeWidth={2.4} />
        <path d="M-12 30 C-2 25 18 25 27 31 M-12 30 V33 M27 31 V35 M7 27 V40" strokeWidth={2} />
        <path d="M-12 32 C-23 36 -22 49 -12 53 C-3 49 -3 36 -12 32 Z" fill="#8fb4e3" strokeWidth={2.4} /><path d="M27 34 C18 37 18 48 27 52 C35 48 35 38 27 34 Z" fill="#9ccf9a" strokeWidth={2.4} /><circle cx="7" cy="45" r="5.4" fill="#f7b2c4" strokeWidth={2.2} />
        <circle cx="0" cy="7" r="2.6" fill="#2d2b28" stroke="none" />
      </g>
    </>
  ),
  starfall: (
    <>
      <path d="M-46 -170 V14 M-24 -170 V32 M0 -170 V6 M24 -170 V34 M46 -170 V16" strokeWidth={1.6} />
      <Star x={-46} y={22} k={0.86} /><Star x={-24} y={42} k={0.74} fill="#f7b2c4" /><Star x={24} y={43} k={0.8} fill="#a9c8ef" /><Star x={46} y={24} k={0.8} />
      <path d="M5 6 C-7 7 -13 17 -10 27 C-6 37 6 39 13 32 C4 33 -3 27 -3 19 C-3 13 0 9 5 6 Z" fill="#f6e7a8" strokeWidth={2.4} />
      <g fill="#fff6ec" strokeWidth={1.4}><circle cx="-46" cy="-8" r="2.6" /><circle cx="-24" cy="8" r="2.6" /><circle cx="0" cy="-20" r="2.6" /><circle cx="24" cy="10" r="2.6" /><circle cx="46" cy="-6" r="2.6" /></g>
    </>
  ),
  petallamp: (
    <>
      <path d="M0 -170 V8" strokeWidth={2.2} /><circle data-part="glow" cx="0" cy="34" r="33" fill="#ffe9c0" opacity="0.5" stroke="none" />
      <circle cx="0" cy="44" r="7" fill="#fff6c8" strokeWidth={2} />
      <g fill="#f7b2c4" strokeWidth={2.4}>
        <path d="M-12 24 C-30 24 -36 36 -35 48 C-22 48 -13 40 -10 30 Z M12 24 C30 24 36 36 35 48 C22 48 13 40 10 30 Z" />
        <path d="M-4 24 C-18 28 -22 40 -18 51 C-7 48 -1 40 0 30 Z M4 24 C18 28 22 40 18 51 C7 48 1 40 0 30 Z" fill="#fbd3dd" />
      </g>
      <path d="M-14 24 C-13 14 -6 9 0 8 C6 9 13 14 14 24 C6 30 -6 30 -14 24 Z" fill="#f7b2c4" strokeWidth={2.6} />
    </>
  ),
};

/** 천장 오른쪽 구석에 다는 것 */
const CORNER: Record<string, ReactNode> = {
  dreamcatcher: (
    <>
      <path d="M0 -170 V14" strokeWidth={2} />
      <circle cx="0" cy="29" r="15" fill="#fff6ec" fillOpacity={0.5} strokeWidth={5.4} /><circle cx="0" cy="29" r="15" fill="none" stroke="#c9966b" strokeWidth={2.4} />
      <path d="M0 15 V43 M-12.2 22 L12.2 36 M-12.2 36 L12.2 22 M0 21 L7 25 V33 L0 37 L-7 33 V25 Z" strokeWidth={1.2} strokeOpacity={0.75} /><Heart x={0} y={29.4} k={0.36} line={1.5} />
      <g data-part="sway"><path d="M-10 41 V54 M0 44 V60 M10 41 V54" strokeWidth={1.6} /><path d="M-10 53 C-15 59 -13 67 -10 71 C-7 67 -5 59 -10 53 Z" fill="#b9a4e6" strokeWidth={1.8} /><path d="M0 59 C-5 65 -4 75 0 80 C4 75 5 65 0 59 Z" fill="#f7b2c4" strokeWidth={1.8} /><path d="M10 53 C5 59 7 67 10 71 C13 67 15 59 10 53 Z" fill="#a8ddd0" strokeWidth={1.8} /></g>
    </>
  ),
  windchime: (
    <>
      <path d="M0 -170 V12" strokeWidth={2} />
      <path d="M-16 38 C-14 34 -14 20 -8 15 C-4 12 4 12 8 15 C14 20 14 34 16 38 C6 41 -6 41 -16 38 Z" fill="#8fb7a6" /><path d="M-13 28 C-5 30 5 30 13 28 M-14.6 34 C-5 36 5 36 14.6 34" strokeWidth={1.6} strokeOpacity={0.6} />
      <g data-part="sway"><path d="M0 40 V56" strokeWidth={1.8} /><path d="M-15 63 C-9 54 5 55 9 62 L17 56 L15 63 L17 70 L9 65 C4 71 -9 71 -15 63 Z" fill="#f6cf5f" strokeWidth={2} /><circle cx="-8" cy="62" r="1.3" fill="#2d2b28" stroke="none" /><path d="M-2 59 c1.6 2 1.6 5 0 7" strokeWidth={1.4} /></g>
    </>
  ),
  birdcage: (
    <>
      <path d="M0 -170 V10" strokeWidth={2} /><circle cx="0" cy="12" r="3" fill="#f6cf5f" strokeWidth={1.8} />
      <path d="M-17 62 V34 C-17 21 -9 15 0 15 C9 15 17 21 17 34 V62 Z" fill="#fff6ec" fillOpacity={0.3} strokeWidth={2.6} />
      <path d="M-12 50 H12" stroke="#c9966b" strokeWidth={2.6} />
      <g data-part="bird"><path d="M-7 43 C-11 44 -14 47 -14.6 49.4 C-11 50.4 -7 49.6 -4 47.6 Z" fill="#7ba4d8" strokeWidth={1.7} /><path d="M-9 41 C-9.4 32.6 0 30 5 33.6 C11 35.4 11.4 44.6 5.6 48 C0 50.6 -8 49 -9 41 Z" fill="#a4c4ec" strokeWidth={2} /><path d="M0 48.8 C6 48.6 10 44.6 9.4 40.6 C5 40.6 1 44 0 48.8 Z" fill="#fff6ec" stroke="none" /><path d="M-6.4 41 C-3 38.6 1 40 1.6 43.4 C-1 46.6 -5.6 45.6 -6.4 41 Z" fill="#7ba4d8" strokeWidth={1.5} /><path d="M9.4 38.4 l4.8 1.8 -4.8 1.8 Z" fill="#f5a55a" strokeWidth={1.3} /><ellipse cx="5.4" cy="37.6" rx="1.5" ry="1.74" fill="#2d2b28" stroke="none"/><circle cx="4.95" cy="36.93" r="0.6" fill="#ffffff" stroke="none"/></g>
      <path d="M-9 62 V24 C-8 19 -4 16 0 15 C4 16 8 19 9 24 V62 M0 15 V34" stroke="#c9a24a" strokeWidth={1.7} />
      <path d="M-20 62 C-7 60 7 60 20 62 L18.6 68 C7 70 -7 70 -18.6 68 Z" fill="#f6cf5f" strokeWidth={2.4} />
    </>
  ),
  cranes: (
    <>
      <path d="M0 -170 V74" strokeWidth={1.6} />
      <Crane y={12} fill="#e8695a" isLeft={false} /><Crane y={35} fill="#f6cf5f" isLeft /><Crane y={58} fill="#8fb4e3" isLeft={false} />
      <circle cx="0" cy="76" r="2.8" fill="#f7b2c4" strokeWidth={1.6} />
    </>
  ),
  bouquet: (
    <>
      <path d="M0 -170 V10" strokeWidth={2} />
      <path d="M-5 12 L-2 26 M0 10 V26 M5 12 L2 26" stroke="#8a7a4c" strokeWidth={2.6} />
      <path d="M-2 28 L-14 54 M0 28 V60 M2 28 L14 54 M-1 28 L-8 60 M1 28 L8 60" stroke="#8a7a4c" strokeWidth={2} />
      <path d="M-7 23 h14 l-1 6 h-12 Z" fill="#e8695a" strokeWidth={2} />
      <path d="M-10 40 c-6 0 -8 5 -6 8 c4 0 7 -3 6 -8 M10 40 c6 0 8 5 6 8 c-4 0 -7 -3 -6 -8" fill="#a9b98a" strokeWidth={1.6} />
      <g strokeWidth={2}><circle cx="-14" cy="57" r="6" fill="#e6b0a4" /><circle cx="14" cy="57" r="6" fill="#e6b0a4" /><circle cx="-7" cy="65" r="6" fill="#d9c48c" /><circle cx="7" cy="65" r="6" fill="#d9c48c" /><circle cx="0" cy="62" r="7" fill="#cf8d86" /></g>
      <path d="M-2 61 c1 -2 4 -1 3.6 1.4 c-1 2 -4 2 -5 0 M-15.6 57 c1 -2 3 -1 3 .8 M12.6 57 c1 -2 3 -1 3 .8" strokeWidth={1.4} />
    </>
  ),
};

/** 창문 왼쪽 앞에 세우는 것 */
const STAND: Record<string, ReactNode> = {
  washi: (
    <>
      <ellipse data-part="glow" cx="0" cy="-54" rx="30" ry="50" fill="#fff3c4" opacity="0.45" stroke="none" />
      <path d="M-11 -4 L-14 0 M11 -4 L14 0 M0 -4 V0" strokeWidth={3} />
      <path d="M-12 -4 C-18 -12 -18 -22 -12 -30 C-20 -38 -20 -50 -12 -58 C-19 -66 -19 -78 -11 -86 L11 -86 C19 -78 19 -66 12 -58 C20 -50 20 -38 12 -30 C18 -22 18 -12 12 -4 C4 -2.4 -4 -2.4 -12 -4 Z" fill="#fffaf0" />
      <path d="M-16.4 -13 H16.4 M-15.4 -22 H15.4 M-12 -30 H12 M-17.4 -39 H17.4 M-17.4 -49 H17.4 M-12 -58 H12 M-16.4 -67 H16.4 M-16 -77 H16" stroke="#d8c3a0" strokeWidth={1.6} />
    </>
  ),
  kokeshi: (
    <>
      <circle data-part="glow" cx="0" cy="-74" r="26" fill="#fff3c4" opacity="0.5" stroke="none" />
      <path d="M-13 0 C-19 -14 -18 -38 -9 -56 L9 -56 C18 -38 19 -14 13 0 C4 2 -4 2 -13 0 Z" fill="#a8ddd0" />
      <path d="M-9.6 -55 L0 -44 L9.6 -55" stroke="#fff6ec" strokeWidth={4} /><path d="M-9.6 -55 L0 -44 L9.6 -55" stroke="#e8695a" strokeWidth={1.8} />
      <path d="M-16.6 -27 C-5 -24 5 -24 16.6 -27 L16.8 -18 C5 -15 -5 -15 -16.8 -18 Z" fill="#e8695a" strokeWidth={2} /><path d="M-16 -22.6 C-5 -19.6 5 -19.6 16 -22.6" stroke="#f6cf5f" strokeWidth={2} />
      <Daisy x={-6} y={-35} k={0.52} fill="#fff6ec" /><Daisy x={6.4} y={-9} k={0.62} fill="#f7b2c4" /><Daisy x={-7} y={-7} k={0.46} fill="#fff6ec" />
      <circle cx="0" cy="-71" r="16.8" fill="#fff4e2" />
      <path d="M-17.4 -68 C-21 -86 -10 -91.6 0 -91.6 C10 -91.6 21 -86 17.4 -68 C15 -70 13.4 -74 13 -78 C5 -75 -5 -75 -13 -78 C-13.4 -74 -15 -70 -17.4 -68 Z" fill="#4c3a38" strokeWidth={2.4} /><path d="M-9 -85.6 C-5 -88 1 -88.4 5 -87.4" stroke="#8a6d66" strokeWidth={2.4} />
      <path d="M-8.6 -69 c1.4 2 3.8 2 5.2 0 M3.4 -69 c1.4 2 3.8 2 5.2 0" strokeWidth={1.8} /><path d="M-1.8 -63.6 c1 1.2 2.6 1.2 3.6 0" stroke="#d9574a" strokeWidth={2} />
      <ellipse cx="-9.6" cy="-64" rx="2.8" ry="1.7" fill="#f79aa6" opacity="0.75" stroke="none" /><ellipse cx="9.6" cy="-64" rx="2.8" ry="1.7" fill="#f79aa6" opacity="0.75" stroke="none" />
    </>
  ),
  tuliplamp: (
    <>
      <path d="M-14 0 C-8 -5 8 -5 14 0 C5 2 -5 2 -14 0 Z" fill="#9ccf9a" strokeWidth={2.6} />
      <path d="M0 -3 C0 -26 2 -50 0 -68 M0 -28 C-10 -34 -14 -42 -14 -52 M0 -20 C10 -26 15 -34 15 -42" strokeWidth={5} /><path d="M0 -3 C0 -26 2 -50 0 -68 M0 -28 C-10 -34 -14 -42 -14 -52 M0 -20 C10 -26 15 -34 15 -42" stroke="#7fb77c" strokeWidth={2} />
      <path d="M1 -6 C8 -14 15 -14 19 -19 C20 -9 12 -2 1 -4 Z" fill="#9ccf9a" strokeWidth={2} />
      <Tulip x={0} y={-66} k={1.9} fill="#f7b2c4" /><Tulip x={-14} y={-50} k={1.3} fill="#f6cf5f" turn={-14} /><Tulip x={15} y={-40} k={1.3} fill="#e8695a" turn={14} />
    </>
  ),
  coatrack: (
    <>
      <path d="M0 -4 L-15 0 M0 -4 L15 0 M0 -4 V0 M0 -4 V-96 M0 -86 L-16 -92 M0 -86 L16 -92 M0 -74 L-13 -80 M0 -74 L13 -80" strokeWidth={6} /><path d="M0 -4 L-15 0 M0 -4 L15 0 M0 -4 V0 M0 -4 V-96 M0 -86 L-16 -92 M0 -86 L16 -92 M0 -74 L-13 -80 M0 -74 L13 -80" stroke="#c9966b" strokeWidth={2.6} />
      <path d="M-24 -92 C-20 -96 -6 -96 -1 -91 C-6 -88 -19 -88 -24 -92 Z M-19 -93 C-19 -102 -7 -102 -6 -92.6" fill="#e8b97a" strokeWidth={2.2} /><path d="M-18.6 -94.6 C-15 -93 -10 -93 -6.4 -94.4" stroke="#e8695a" strokeWidth={2.2} />
      <path d="M12 -79 C5 -74 3 -58 4 -42 C10 -39 18 -40 22 -43 C23 -58 20 -73 14 -79 Z" fill="#8fb4e3" strokeWidth={2.4} /><path d="M12.6 -76 V-42 M7 -54 h4 M15 -54 h4" strokeWidth={1.7} />
      <path d="M-13 -80 C-17 -72 -19 -66 -18 -60 M-13 -80 C-9 -72 -7 -66 -8 -60" strokeWidth={2} /><path d="M-21 -60 h16 l1.6 16 h-19.2 Z" fill="#a8ddd0" strokeWidth={2.4} /><Heart x={-13} y={-51.6} k={0.34} line={1.4} />
    </>
  ),
};

/** 책장이 서는 자리에 두는 큰 것 */
const SHELF: Record<string, ReactNode> = {
  arcade: (
    <>
      <path d="M-20 0 C-21 -28 -21 -52 -19 -76 C-19 -86 19 -86 19 -76 C21 -52 21 -28 20 0 Z" fill="#7f6bc4" />
      <path d="M-17 -71 C-17 -80 17 -80 17 -71 Z" fill="#f6cf5f" strokeWidth={2.2} /><path d="M-9 -74.6 h.1 M-3 -74.6 h.1 M3 -74.6 h.1 M9 -74.6 h.1" stroke="#e8695a" strokeWidth={3.4} />
      <path d="M-15 -67 H15 V-43 H-15 Z" fill="#2f3a5c" strokeWidth={2.4} />
      <g data-part="blink" stroke="none"><path d="M-9 -62 h3 v3 h3 v3 h-9 v-3 h3 Z" fill="#9cf0c0" /><path d="M3 -62 h3 v3 h3 v3 h-9 v-3 h3 Z" fill="#ff9fbb" /><path d="M-2 -49 h4 v-2.6 h2 v5 h-8 v-5 h2 Z" fill="#ffe08a" /></g>
      <path d="M-21 -40 L21 -40 L23 -31 L-23 -31 Z" fill="#fff6ec" strokeWidth={2.4} /><path d="M-11 -35 v-7" strokeWidth={2.4} /><circle cx="-11" cy="-43.4" r="2.8" fill="#e8695a" strokeWidth={1.7} /><circle cx="4" cy="-35.6" r="2.4" fill="#8fb4e3" strokeWidth={1.5} /><circle cx="12" cy="-35.6" r="2.4" fill="#9ccf9a" strokeWidth={1.5} />
      <path d="M-9 -24 h18 v14 h-18 Z" fill="#6250a3" strokeWidth={2} /><path d="M-3 -19 v4 M3 -19 v4" stroke="#f6cf5f" strokeWidth={2.4} />
    </>
  ),
  fridge: (
    <>
      <path d="M-14 0 v3 M14 0 v3" strokeWidth={3.6} />
      <path d="M-20 0 C-22 -24 -22 -50 -19 -70 C-17 -78 17 -78 19 -70 C22 -50 22 -24 20 0 C7 1.6 -7 1.6 -20 0 Z" fill="#a8ddd0" />
      <path d="M-20.8 -48 C-7 -46.6 7 -46.6 20.8 -48" strokeWidth={2.4} /><path d="M-14 -56 v-8 M-14 -28 v-12" strokeWidth={4.6} /><path d="M-14 -56 v-8 M-14 -28 v-12" stroke="#fff6ec" strokeWidth={1.8} />
      <path d="M2 -70 h12" stroke="#fff6ec" strokeWidth={3} />
      <Heart x={0} y={-57} k={0.36} line={1.5} /><path d="M-2 -40 h13 v13 h-13 Z" fill="#fff6ec" strokeWidth={1.8} /><path d="M1.4 -31 c2 -4 4 -4 6 0" strokeWidth={1.4} /><path d="M4.6 -41.6 v2" stroke="#e8695a" strokeWidth={3} /><Star x={12} y={-18} k={0.38} line={1.4} />
      <path d="M16 -64 C17.6 -50 17.6 -30 16.4 -8" stroke="#ffffff" strokeWidth={2.6} strokeOpacity={0.7} />
    </>
  ),
  longmirror: (
    <>
      <path d="M-12 -30 L-20 1 M12 -30 L20 1" strokeWidth={3.4} />
      <path d="M-18 -4 C-20 -30 -20 -62 -14 -78 C-8 -88 8 -88 14 -78 C20 -62 20 -30 18 -4 C6 -2.4 -6 -2.4 -18 -4 Z" fill="#c9966b" />
      <path d="M-13 -9 C-14.6 -32 -14.6 -60 -10 -74 C-6 -81 6 -81 10 -74 C14.6 -60 14.6 -32 13 -9 C4 -7.6 -4 -7.6 -13 -9 Z" fill="#dff0fb" strokeWidth={2.2} />
      <path d="M-8 -50 l11 -14 M-8 -36 l17 -21 M-2 -29 l9 -11" stroke="#ffffff" strokeWidth={3} />
      <Heart x={0} y={-85.6} k={0.44} line={1.8} />
    </>
  ),
  cabinet: (
    <>
      <path d="M-18 0 v3 M18 0 v3" strokeWidth={3.6} />
      <path d="M-22 0 C-23 -28 -23 -56 -22 -82 L22 -82 C23 -56 23 -28 22 0 Z" fill="#c9966b" /><path d="M-17.6 -5 V-77 H17.6 V-5 Z" fill="#eef7fd" strokeWidth={2} /><path d="M-17.6 -53 H17.6 M-17.6 -29 H17.6" strokeWidth={2.4} />
      <g fill="#f7b2c4" strokeWidth={1.7}><circle cx="-12.4" cy="-68.6" r="2" /><circle cx="-5.6" cy="-68.6" r="2" /><path d="M-13.6 -64 c0 -6 9.2 -6 9.2 0 c0 4 -9.2 4 -9.2 0 Z M-12.6 -54 v-6 h7.2 v6 Z" /></g>
      <g fill="#8fb4e3" strokeWidth={1.7}><circle cx="4.6" cy="-68.6" r="2" /><circle cx="11.4" cy="-68.6" r="2" /><path d="M3.4 -64 c0 -6 9.2 -6 9.2 0 c0 4 -9.2 4 -9.2 0 Z M4.4 -54 v-6 h7.2 v6 Z" /></g>
      <path d="M-13 -30 c-3 -5 -1 -9 1.4 -10 l-.6 -4 h6.4 l-.6 4 c2.4 1 4.4 5 1.4 10 Z" fill="#b9a4e6" strokeWidth={1.8} /><Daisy x={-9} y={-46} k={0.42} />
      <path d="M2 -30 v-8 h11 v8 Z" fill="#e8695a" strokeWidth={1.8} /><circle cx="7.4" cy="-42.6" r="4" fill="#f6cf5f" strokeWidth={1.7} />
      <path d="M-13 -6 v-15 h4 v15 M-8 -6 v-18 h4 v18 M-3 -6 v-13 h4 v13" fill="#9ccf9a" strokeWidth={1.7} /><path d="M4 -6 h10 l-1.4 -9 h-7.2 Z" fill="#fff6ec" strokeWidth={1.7} /><path d="M9 -15 c-3 -5 -5 -4 -5 -7 M9 -15 c2 -6 5 -5 5 -8" stroke="#5f9a5c" strokeWidth={2} />
      <path d="M0 -77 V-5" strokeWidth={2} /><path d="M-3 -42 v5 M3 -42 v5" strokeWidth={2} />
    </>
  ),
  longclock: (
    <>
      <path d="M-18 1 C-19 -4 -18 -8 -16 -12 L16 -12 C18 -8 19 -4 18 1 Z" fill="#8a5a3c" strokeWidth={2.6} />
      <path d="M-13 -12 V-54 H13 V-12 Z" fill="#a9714a" /><path d="M-8 -17 V-49 H8 V-17 Z" fill="#5b3f2f" strokeWidth={2} />
      <g data-part="pendulum"><path d="M0 -49 V-27" stroke="#f6cf5f" strokeWidth={2.2} /><circle cx="0" cy="-25" r="4.6" fill="#f6cf5f" strokeWidth={1.8} /></g>
      <path d="M-18 -54 C-19 -64 -18 -74 -16 -79 C-9 -80 -5 -90 0 -91 C5 -90 9 -80 16 -79 C18 -74 19 -64 18 -54 Z" fill="#8a5a3c" />
      <circle cx="0" cy="-66" r="11" fill="#fff6ec" strokeWidth={2.2} /><path d="M0 -75 v1.6 M0 -57 v-1.6 M-9 -66 h1.6 M9 -66 h-1.6" strokeWidth={1.6} /><path data-part="hands" d="M0 -66 V-73 M0 -66 L5 -64" strokeWidth={2} />
    </>
  ),
  vending: (
    <>
      <path d="M-15 0 v3 M15 0 v3" strokeWidth={3.6} />
      <path d="M-22 0 C-23 -28 -23 -56 -22 -84 L22 -84 C23 -56 23 -28 22 0 Z" fill="#e8695a" /><path d="M-18 -72 H10 V-26 H-18 Z" fill="#eef7fd" strokeWidth={2.2} />
      <path d="M-16 -78 h24" stroke="#fff6ec" strokeWidth={4} />
      <path d="M-18 -56.6 H10 M-18 -41 H10" strokeWidth={2} />
      <g strokeWidth={1.5}>
        {["#f6cf5f", "#8fb4e3", "#9ccf9a", "#f7b2c4", "#b9a4e6", "#f5a55a", "#9ccf9a", "#e8695a", "#8fb4e3"].map((fill, i) => (
          <path key={i} d="M-2.6 0 v-8.6 h5.2 v8.6 Z" transform={`translate(${-12.4 + (i % 3) * 8.6} ${-58 + Math.floor(i / 3) * 15.6})`} fill={fill} />
        ))}
      </g>
      <path d="M14.6 -64 h4 M14.6 -58 h4 M14.6 -52 h4" stroke="#fff6ec" strokeWidth={2.8} /><circle cx="16.6" cy="-42" r="2" fill="#f6cf5f" strokeWidth={1.5} />
      <path d="M-14 -17 h22 v10 h-22 Z" fill="#5b3f3f" strokeWidth={2.2} />
    </>
  ),
};

/** 화분이 서는 자리에 두는 것 */
const GREEN: Record<string, ReactNode> = {
  monstera: (
    <>
      <path d="M0 -20 C-2 -32 -6 -38 -9 -42 M0 -20 C0 -34 2 -44 3 -50 M0 -20 C3 -28 8 -32 11 -36" stroke="#5f9a5c" strokeWidth={2.6} />
      <MonsteraLeaf x={-9} y={-41} k={0.74} turn={-34} fill="#7fb77c" /><MonsteraLeaf x={11} y={-35} k={0.76} turn={42} fill="#7fb77c" /><MonsteraLeaf x={3} y={-47} turn={6} fill="#9ccf9a" />
      <path d="M-14 -20 H14 L11 0 C4 1.6 -4 1.6 -11 0 Z" fill="#fff6ec" /><path d="M-13 -13 C-4 -11 4 -11 13 -13" stroke="#8fb4e3" strokeWidth={2.4} />
    </>
  ),
  pampas: (
    <>
      <path d="M-2 -30 C-4 -42 -7 -50 -10 -58 M0 -30 C0 -48 1 -58 2 -66 M2 -30 C5 -42 11 -48 16 -53" stroke="#c9a574" strokeWidth={2.2} />
      <Plume x={-9} y={-54} k={0.8} turn={-18} /><Plume x={13} y={-50} k={0.78} turn={22} /><Plume x={2} y={-60} />
      <path d="M-8 0 C-20 -6 -17 -20 -7 -24 C-4 -26 -5 -30 -6 -33 L6 -33 C5 -30 4 -26 7 -24 C17 -20 20 -6 8 0 C3 1.6 -3 1.6 -8 0 Z" fill="#cdd5e4" /><path d="M-10 -9 C-11 -14 -8 -18 -4 -19.6 M9 -7 c1 -2 1.4 -4 1 -6" stroke="#ffffff" strokeWidth={2.8} />
    </>
  ),
  olive: (
    <>
      <path d="M-.4 -17 C1 -30 -2 -38 0 -50 M0 -34 C5 -41 10 -44 12 -52 M-.6 -38 C-6 -44 -10 -47 -12 -54" stroke="#8a6a4c" strokeWidth={4.4} />
      <path d="M-23 -52 C-31 -62 -20 -77 -9 -74 C-4 -86 17 -84 18 -72 C29 -70 30 -52 20 -48 C13 -41 5 -43 1 -46 C-6 -41 -19 -43 -23 -52 Z" fill="#7d9f73" strokeWidth={2.2} />
      {OLIVE_LEAVES.map(({ x, y, turn, fill }) => (
        <path key={turn} d="M0 5 C-3.6 1 -3.6 -4 0 -8 C3.6 -4 3.6 1 0 5 Z" transform={`translate(${x} ${y}) rotate(${turn})`} fill={fill} strokeWidth={1.1} strokeOpacity={0.45} />
      ))}
      <g fill="#5b6b45" strokeWidth={1.2}>
        <ellipse cx="-13" cy="-53" rx="2.3" ry="3" />
        <ellipse cx="3" cy="-50" rx="2.3" ry="3" />
        <ellipse cx="16" cy="-58" rx="2.3" ry="3" />
        <ellipse cx="-4" cy="-67" rx="2.3" ry="3" />
      </g>
      <path d="M-13.6 -53.8 v.1 M2.4 -50.8 v.1 M15.4 -58.8 v.1 M-4.6 -67.8 v.1" stroke="#c7d6a6" strokeWidth={1.4} />
      <path d="M-14 -17 C-15 -11 -13 -4 -10 0 C-3 1.6 3 1.6 10 0 C13 -4 15 -11 14 -17 C5 -15.4 -5 -15.4 -14 -17 Z" fill="#e8a27a" />
      <path d="M-12.6 -9 C-4 -7 4 -7 12.6 -9" stroke="#f7c9a8" strokeWidth={2.2} />
      <path d="M-15.4 -20 C-5 -18.6 5 -18.6 15.4 -20 L15 -15.4 C5 -14 -5 -14 -15 -15.4 Z" fill="#eeb08a" strokeWidth={2.2} />
    </>
  ),
  bigcactus: (
    <>
      <path d="M-7 -18 C-9 -36 -9 -56 -6 -68 C-3 -75 3 -75 6 -68 C9 -56 9 -36 7 -18 Z" fill="#7fb77c" />
      <path d="M-8 -36 C-17 -35 -22 -42 -20 -54 C-19 -59 -13 -59 -12.6 -54 C-13 -47 -12 -45 -8.6 -45 Z M8 -44 C17 -43 22 -50 20 -62 C19 -67 13 -67 12.6 -62 C13 -55 12 -53 8.6 -53 Z" fill="#7fb77c" strokeWidth={2.6} />
      <path d="M-3 -66 V-22 M3 -66 V-22" stroke="#5f9a5c" strokeWidth={1.7} /><path d="M-6 -58 h.1 M0 -48 h.1 M6 -34 h.1 M0 -30 h.1 M-6 -28 h.1 M0 -62 h.1" stroke="#fff6ec" strokeWidth={2.6} />
      <Daisy x={0} y={-74} k={0.72} fill="#f7b2c4" /><Daisy x={16} y={-66} k={0.46} fill="#f6cf5f" />
      <path d="M-14 -20 H14 L11 0 C4 1.6 -4 1.6 -11 0 Z" fill="#8fb4e3" /><path d="M-12.6 -12 l4 5 4 -5 4.6 5 4.6 -5 4 5 4 -5" stroke="#fff6ec" strokeWidth={2.2} />
    </>
  ),
  giantflower: (
    <>
      <path d="M0 -4 C-1 -22 2 -38 0 -50" strokeWidth={6.4} /><path d="M0 -4 C-1 -22 2 -38 0 -50" stroke="#7fb77c" strokeWidth={3} />
      <path d="M0 -14 C-9 -24 -20 -22 -22 -16 C-17 -8 -7 -7 0 -12 Z M1 -20 C8 -30 18 -30 21 -25 C18 -15 9 -13 1 -17 Z" fill="#9ccf9a" strokeWidth={2.4} />
      <g strokeWidth={2.4}>
        {[0, 60, 120, 180, 240, 300].map((r, i) => (
          <path key={r} d="M0 -4 C-9 -8 -9 -20 0 -23 C9 -20 9 -8 0 -4 Z" transform={`translate(0 -62) rotate(${r})`} fill={i % 2 ? "#ffd0dc" : "#f7b2c4"} />
        ))}
        <circle cx="0" cy="-62" r="7.4" fill="#f6cf5f" />
      </g>
      <path d="M-3 -63.6 h.1 M2 -65 h.1 M1 -60 h.1" strokeWidth={2.4} stroke="#d99a2b" />
      <path d="M-13 0 C-10 -6 10 -6 13 0 C5 2 -5 2 -13 0 Z" fill="#cdd5e4" strokeWidth={2.6} />
    </>
  ),
};

/** 바닥 가운데에 까는 것 */
const RUG: Record<string, ReactNode> = {
  heartrug: (
    <>
      <path d="M0 24 C-52 14 -90 4 -88 -8 C-86 -20 -34 -24 0 -10 C34 -24 86 -20 88 -8 C90 4 52 14 0 24 Z" fill="#f7b2c4" />
      <path d="M0 16 C-40 9 -72 1 -72 -7 C-70 -15 -30 -17 0 -5 C30 -17 70 -15 72 -7 C72 1 40 9 0 16 Z" stroke="#fff6ec" strokeWidth={2.6} />
    </>
  ),
  checkrug: (
    <>
      <path d="M-70 -14 L70 -14 L90 18 L-90 18 Z" fill="#fff6ec" />
      <path
        d={[0, 1, 2, 3]
          .flatMap(row =>
            [0, 1, 2, 3, 4, 5, 6, 7].filter(col => (col + row) % 2 === 0).map(col => {
              const x = (c: number, r: number) => (-70 - r * 5 + (c * (140 + r * 10)) / 8).toFixed(1);
              const y = (r: number) => -14 + r * 8;
              return `M${x(col, row)} ${y(row)} L${x(col + 1, row)} ${y(row)} L${x(col + 1, row + 1)} ${y(row + 1)} L${x(col, row + 1)} ${y(row + 1)} Z`;
            }),
          )
          .join(" ")}
        fill="#8fb4e3"
        stroke="none"
      />
      <path d="M-70 -14 L70 -14 L90 18 L-90 18 Z" />
      <path d="M-91 18 l-3 5 M-68 19 v5 M-45 19 v5 M-22 19 v5 M0 19 v5 M22 19 v5 M45 19 v5 M68 19 v5 M91 18 l3 5" strokeWidth={2.2} />
    </>
  ),
  cloudrug: (
    <>
      <path d="M-66 16 C-90 18 -98 2 -78 -2 C-80 -14 -54 -18 -42 -11 C-32 -22 0 -22 10 -13 C24 -22 54 -18 58 -8 C80 -12 98 0 88 9 C82 18 68 18 60 15 C46 24 20 24 6 18 C-10 25 -36 25 -46 17 C-52 19 -60 18 -66 16 Z" fill="#ffffff" />
      <path d="M-52 2 c8 -5 16 -5 22 0 M-2 -2 c8 -5 16 -5 22 0 M34 6 c7 -4 14 -4 19 0" stroke="#b9cfe6" strokeWidth={2.4} />
    </>
  ),
  flowerrug: (
    <>
      <path d="M0 -16 C12 -25 42 -24 44 -14 C66 -20 94 -12 84 -2 C98 6 78 17 56 13 C52 24 14 27 0 18 C-14 27 -52 24 -56 13 C-78 17 -98 6 -84 -2 C-94 -12 -66 -20 -44 -14 C-42 -24 -12 -25 0 -16 Z" fill="#b9a4e6" />
      <ellipse cx="0" cy="0" rx="30" ry="9" fill="#f6cf5f" strokeWidth={2.4} />
      <path d="M-44 -12 L-28 -5 M44 -12 L28 -5 M-56 11 L-28 5 M56 11 L28 5 M0 -15 V-9 M0 17 V9" strokeWidth={2} strokeOpacity={0.45} />
    </>
  ),
  bearrug: (
    <>
      <ellipse cx="-56" cy="-14" rx="22" ry="8" fill="#d9a877" /><ellipse cx="56" cy="-14" rx="22" ry="8" fill="#d9a877" /><ellipse cx="-56" cy="-13" rx="11" ry="4" fill="#f3d3b0" stroke="none" /><ellipse cx="56" cy="-13" rx="11" ry="4" fill="#f3d3b0" stroke="none" />
      <ellipse cx="0" cy="2" rx="88" ry="21" fill="#d9a877" />
      <ellipse cx="0" cy="9" rx="36" ry="9.6" fill="#f3d3b0" strokeWidth={2.2} /><ellipse cx="0" cy="4.4" rx="9" ry="3" fill="#2d2b28" stroke="none" /><path d="M0 7 v4 M-10 12.6 c4 3 16 3 20 0" strokeWidth={2} />
      <ellipse cx="-50" cy="-1" rx="7.4" ry="3.8" fill="#2d2b28" stroke="none" /><ellipse cx="-52.4" cy="-2.4" rx="2.8" ry="1.3" fill="#ffffff" stroke="none" /><ellipse cx="50" cy="-1" rx="7.4" ry="3.8" fill="#2d2b28" stroke="none" /><ellipse cx="47.6" cy="-2.4" rx="2.8" ry="1.3" fill="#ffffff" stroke="none" /><ellipse cx="-62" cy="7" rx="10" ry="3.4" fill="#f7b2c4" stroke="none" /><ellipse cx="62" cy="7" rx="10" ry="3.4" fill="#f7b2c4" stroke="none" />
    </>
  ),
};

/** 왼쪽 앞에 놓는 큰 것 */
const LEFT: Record<string, ReactNode> = {
  bigbear: (
    <>
      <g strokeWidth={3}>
        <circle cx="-17" cy="-98" r="8" fill="#f7b2c4" /><circle cx="17" cy="-98" r="8" fill="#8fb4e3" />
        <path d="M-21 -52 C-31 -50 -34 -38 -31 -26 C-28 -22 -22 -23 -21 -28 Z" fill="#f7b2c4" /><path d="M21 -52 C31 -50 34 -38 31 -26 C28 -22 22 -23 21 -28 Z" fill="#8fb4e3" />
        <path d="M-20 0 C-21 -10 -21 -18 -20 -25 L-1 -25 V0 C-7 1.6 -14 1.6 -20 0 Z" fill="#f7b2c4" /><path d="M20 0 C21 -10 21 -18 20 -25 L1 -25 V0 C7 1.6 14 1.6 20 0 Z" fill="#8fb4e3" />
        <path d="M0 -58 L-20 -57 C-23 -46 -23 -34 -21 -23 L0 -23 Z" fill="#f7b2c4" /><path d="M0 -58 L20 -57 C23 -46 23 -34 21 -23 L0 -23 Z" fill="#8fb4e3" />
        <path d="M0 -102 C-18 -102 -26 -94 -26 -79 C-26 -64 -18 -57 0 -57 Z" fill="#f7b2c4" /><path d="M0 -102 C18 -102 26 -94 26 -79 C26 -64 18 -57 0 -57 Z" fill="#8fb4e3" />
      </g>
      <ellipse cx="-11" cy="-81" rx="3.2" ry="3.71" fill="#2d2b28" stroke="none"/><circle cx="-11.96" cy="-82.44" r="1.28" fill="#ffffff" stroke="none"/><ellipse cx="11" cy="-81" rx="3.2" ry="3.71" fill="#2d2b28" stroke="none"/><circle cx="10.04" cy="-82.44" r="1.28" fill="#ffffff" stroke="none"/><ellipse cx="-16.6" cy="-73" rx="3.6" ry="2.3" fill="#f2849a" opacity="0.6" stroke="none" /><ellipse cx="16.6" cy="-73" rx="3.6" ry="2.3" fill="#f7a6b6" opacity="0.7" stroke="none" />
      <ellipse cx="0" cy="-73" rx="8.4" ry="6" fill="#fff6ec" strokeWidth={2} /><path d="M-2.4 -75.4 h4.8 l-2.4 2.8 Z" fill="#2d2b28" strokeWidth={1.4} />
      <path d="M-18 -92 c2 -3 5 -5 8 -5.6 M14 -48 c2 .6 3 2 3.4 4 M-16 -46 c.4 -2 1.4 -3.4 3 -4" stroke="#ffffff" strokeWidth={2.8} /><Heart x={0} y={-40} k={0.62} line={2} />
    </>
  ),
  retrotv: (
    <>
      <path d="M-22 -10 L-28 1 M22 -10 L28 1" strokeWidth={4} /><path d="M-6 -62 L-20 -84 M4 -62 L18 -86" strokeWidth={2.4} /><circle cx="-20.6" cy="-85" r="2.4" fill="#e8695a" strokeWidth={1.6} /><circle cx="18.6" cy="-87" r="2.4" fill="#e8695a" strokeWidth={1.6} />
      <path d="M-38 -11 C-41 -28 -41 -44 -38 -60 C-14 -64 14 -64 38 -60 C41 -44 41 -28 38 -11 C14 -8 -14 -8 -38 -11 Z" fill="#f5a55a" />
      <path d="M-32 -17 C-34 -30 -34 -42 -32 -54 C-16 -57 0 -57 14 -54 C16 -42 16 -30 14 -17 C0 -14.4 -16 -14.4 -32 -17 Z" fill="#cfe6f7" strokeWidth={2.6} />
      <path d="M-32 -26 C-24 -36 -16 -32 -10 -26 C-4 -34 6 -34 14 -27 L14 -17 C0 -14.4 -16 -14.4 -32 -17 Z" fill="#9ccf9a" strokeWidth={1.8} /><circle cx="4" cy="-45" r="4.6" fill="#ffd36b" strokeWidth={1.8} />
      <g data-part="blink"><Heart x={-14} y={-42} k={0.5} line={1.8} /></g>
      <circle cx="26" cy="-50" r="4.6" fill="#fff6ec" strokeWidth={2} /><path d="M26 -50 l2.4 -2.4" strokeWidth={1.8} /><circle cx="26" cy="-37" r="3.6" fill="#fff6ec" strokeWidth={2} /><path d="M21 -26 h10 M21 -21 h10" strokeWidth={2} />
    </>
  ),
  telescope: (
    <>
      <path d="M0 -48 L-24 0 M0 -48 L22 0 M0 -48 L2 -2" strokeWidth={6.4} /><path d="M0 -48 L-24 0 M0 -48 L22 0 M0 -48 L2 -2" stroke="#c9966b" strokeWidth={2.8} />
      <path d="M-5 -46 h10 v-9 h-10 Z" fill="#5b5148" strokeWidth={2.2} />
      <g transform="translate(0 -58) rotate(-30)">
        <path d="M-32 -4.6 h10 v9.2 h-10 Z" fill="#5b5148" strokeWidth={2.4} /><path d="M-22 -7 L18 -9.6 V9.6 L-22 7 Z" fill="#44567a" /><path d="M18 -12.6 h16 v25.2 h-16 Z" fill="#f6cf5f" strokeWidth={2.6} /><path d="M-10 -7.8 v15.6 M8 -9 v18" stroke="#f6cf5f" strokeWidth={2.6} />
        <path d="M-6 -4 l10 -.8" stroke="#ffffff" strokeWidth={2.4} strokeOpacity={0.6} />
      </g>
      <Star x={34} y={-96} k={0.6} line={1.8} /><Star x={18} y={-104} k={0.4} fill="#fff6ec" line={1.6} />
    </>
  ),
  vanity: (
    <>
      <path d="M-27 -26 L-29 0 M27 -26 L29 0" strokeWidth={4.4} />
      <path d="M-26 -43 C-28 -62 -28 -78 -24 -92 C-12 -98 12 -98 24 -92 C28 -78 28 -62 26 -43 Z" fill="#fff6ec" /><path d="M-18 -46 C-19 -62 -19 -74 -17 -85 C-8 -89 8 -89 17 -85 C19 -74 19 -62 18 -46 Z" fill="#dff0fb" strokeWidth={2.2} /><path d="M-10 -62 l12 -14 M-8 -52 l18 -21" stroke="#ffffff" strokeWidth={3} />
      <g fill="#ffd36b" strokeWidth={1.6}><circle cx="-22.4" cy="-52" r="3" /><circle cx="-23" cy="-66" r="3" /><circle cx="-21.6" cy="-80" r="3" /><circle cx="-12" cy="-91.4" r="3" /><circle cx="0" cy="-93.4" r="3" /><circle cx="12" cy="-91.4" r="3" /><circle cx="21.6" cy="-80" r="3" /><circle cx="23" cy="-66" r="3" /><circle cx="22.4" cy="-52" r="3" /></g>
      <path d="M-34 -26 C-35 -32 -35 -37 -34 -42 L34 -42 C35 -37 35 -32 34 -26 Z" fill="#f7b2c4" /><path d="M0 -41 V-27" strokeWidth={2.2} /><path d="M-17 -34 h.1 M17 -34 h.1" strokeWidth={4.4} />
      <path d="M-28 -43 v-9 h6 v9 Z" fill="#e8695a" strokeWidth={1.8} /><path d="M20 -43 v-6 h9 v6 Z M22 -49 v-4 h5 v4" fill="#b9a4e6" strokeWidth={1.8} />
      <path d="M-11 -2 v-13 M11 -2 v-13" strokeWidth={3.4} /><path d="M-15 -14 C-16 -21 16 -21 15 -14 C6 -12 -6 -12 -15 -14 Z" fill="#fbd3dd" strokeWidth={2.4} />
    </>
  ),
  armchair: (
    <>
      <path d="M-27 -8 L-30 0 M27 -8 L30 0" strokeWidth={4.6} />
      <path d="M-30 -28 C-34 -54 -30 -72 -18 -75 C-6 -78 6 -78 18 -75 C30 -72 34 -54 30 -28 Z" fill="#c25b52" />
      <path d="M-14 -75 C-15 -58 -15 -44 -14 -32 M0 -77 V-32 M14 -75 C15 -58 15 -44 14 -32 M-31 -62 H31 M-32 -47 H32" stroke="#fff0dc" strokeWidth={2} strokeOpacity={0.75} />
      <path d="M-31 -34 C-12 -37 12 -37 31 -34 C33 -26 33 -16 31 -8 C12 -6 -12 -6 -31 -8 C-33 -16 -33 -26 -31 -34 Z" fill="#d9756b" /><path d="M-14 -36 V-7 M0 -36.6 V-7 M14 -36 V-7 M-32 -21 H32" stroke="#fff0dc" strokeWidth={2} strokeOpacity={0.75} />
      <path d="M-42 -7 C-45 -22 -45 -36 -40 -42 C-35 -47 -27 -44 -26 -37 C-25 -26 -25 -16 -26 -7 Z" fill="#c25b52" /><path d="M42 -7 C45 -22 45 -36 40 -42 C35 -47 27 -44 26 -37 C25 -26 25 -16 26 -7 Z" fill="#c25b52" />
      <path d="M-13 -40 C-4 -43 6 -42 12 -38 C14 -48 12 -56 10 -60 C2 -63 -8 -62 -14 -58 C-16 -52 -15 -45 -13 -40 Z" fill="#f6cf5f" strokeWidth={2.4} />
    </>
  ),
  popcorn: (
    <>
      <path d="M-24 -8 v8 M24 -8 v8" strokeWidth={4} /><circle cx="-24" cy="-3" r="5" fill="#f6cf5f" strokeWidth={2.4} /><circle cx="24" cy="-3" r="5" fill="#f6cf5f" strokeWidth={2.4} />
      <path d="M-28 -8 V-30 H28 V-8 Z" fill="#e8695a" /><path d="M-18 -9 V-29 M-4 -9 V-29 M10 -9 V-29 M23 -9 V-29" stroke="#fff6ec" strokeWidth={4.4} />
      <path d="M-25 -30 V-76 H25 V-30 Z" fill="#eef7fd" />
      <path d="M-24 -32 C-25 -44 -16 -46 -13 -43 C-10 -51 0 -50 2 -45 C7 -51 15 -47 15 -42 C21 -44 25 -38 24 -32 Z" fill="#fff3c4" strokeWidth={2.2} /><path d="M-15 -37 c2 -2 4 -1 4 1 M-3 -40 c2 -2 4 -1 4 1 M9 -37 c2 -2 4 -1 4 1" strokeWidth={1.7} />
      <path d="M-10 -76 v5 M10 -76 v5 M-13 -71 h26 c0 8 -4 12 -13 12 c-9 0 -13 -4 -13 -12 Z" fill="#b9bcc6" strokeWidth={2.2} />
      <g data-part="pop" fill="#fff3c4" strokeWidth={1.6}><circle cx="-17" cy="-56" r="3" /><circle cx="16" cy="-54" r="3" /><circle cx="18" cy="-65" r="2.6" /></g>
      <path d="M-29 -76 C-29 -88 -14 -94 0 -94 C14 -94 29 -88 29 -76 Z" fill="#e8695a" /><path d="M-13 -91 C-17 -87 -18 -82 -18 -77 M0 -94 V-77 M13 -91 C17 -87 18 -82 18 -77" stroke="#fff6ec" strokeWidth={3.4} /><circle cx="0" cy="-96" r="3" fill="#f6cf5f" strokeWidth={1.8} />
    </>
  ),
};

/** 오른쪽 앞에 놓는 큰 것 */
const RIGHT: Record<string, ReactNode> = {
  dachshund: (
    <>
      <path d="M-42 -5 C-42 2 -24 3 0 3 C24 3 42 2 42 -5 C40 -11 -40 -11 -42 -5 Z" fill="#82c2b2" /><path d="M-41 -7 C-41 -13 -24 -15 0 -15 C24 -15 41 -13 41 -7 C39 -1 -39 -1 -41 -7 Z" fill="#b4e4d8" strokeWidth={2.2} />
      <g data-part="wag"><path d="M34 -22 C44 -26 45 -34 41 -41" strokeWidth={8.4} /><path d="M34 -22 C44 -26 45 -34 41 -41" stroke="#a9693f" strokeWidth={4.4} /></g>
      <path d="M-20 -8 v-12 M-10 -7 v-12 M20 -7 v-12 M30 -8 v-12" strokeWidth={10} /><path d="M-20 -8 v-12 M-10 -7 v-12 M20 -7 v-12 M30 -8 v-12" stroke="#a9693f" strokeWidth={5.8} /><path d="M-20 -8 v-1 M-10 -7 v-1 M20 -7 v-1 M30 -8 v-1" stroke="#e8b98c" strokeWidth={5.8} />
      <path d="M-24 -17 C-29 -32 -14 -37 2 -35 C18 -37 40 -36 40 -23 C40 -12 26 -11 12 -12 C-4 -10 -20 -9 -24 -17 Z" fill="#a9693f" />
      <path d="M-16 -14.6 C-4 -12.4 14 -13.4 28 -14.6 C16 -19 -6 -19 -16 -14.6 Z" fill="#dca678" stroke="none" />
      <path d="M-15 -28 C-10 -42 -19 -52 -31 -49.6 C-38 -48 -41 -42 -46 -39.6 C-52 -37 -51 -30.6 -45 -29.6 C-37 -28 -28 -25 -19 -20 Z" fill="#a9693f" />
      <path d="M-49.6 -33 C-46 -37.4 -39 -36.6 -34 -32.6 C-34 -29 -36 -28 -38 -28.2 C-42 -29.2 -48 -29.4 -49.6 -33 Z" fill="#dca678" stroke="none" />
      <path d="M-22 -47.6 C-12 -48.6 -6 -37 -10 -26 C-15 -21.6 -21.6 -26 -22.6 -34 Z" fill="#7d4a2c" strokeWidth={2.4} />
      <ellipse cx="-48.4" cy="-37" rx="3.4" ry="2.8" fill="#2d2b28" stroke="none" /><circle cx="-49.4" cy="-38" r="0.9" fill="#ffffff" stroke="none" />
      <ellipse cx="-32" cy="-40.6" rx="2.7" ry="3.13" fill="#2d2b28" stroke="none"/><circle cx="-32.81" cy="-41.82" r="1.08" fill="#ffffff" stroke="none"/><path d="M-34.6 -46 c1.4 -1 3 -1 4.4 -.4" stroke="#dca678" strokeWidth={2} /><ellipse cx="-28" cy="-34" rx="3" ry="1.9" fill="#f79aa6" opacity="0.55" stroke="none" />
      <path d="M-42 -31.4 c2.4 0 4.6 -1.4 5.8 -3.4" strokeWidth={1.8} />
      <path d="M-25 -22.6 C-19 -25.6 -15 -25.6 -10 -22.6" stroke="#e8695a" strokeWidth={4.4} /><circle cx="-18.4" cy="-19" r="3" fill="#f6cf5f" strokeWidth={1.6} />
    </>
  ),
  fireplace: (
    <>
      <path d="M-36 0 C-37 -20 -37 -44 -36 -62 L36 -62 C37 -44 37 -20 36 0 Z" fill="#d98a6a" />
      <path d="M-36 -48 h13 M23 -48 h13 M-36 -32 h13 M23 -32 h13 M-36 -16 h13 M23 -16 h13 M-29 -62 v14 M29 -62 v14 M-30 -32 v16 M30 -32 v16" strokeWidth={1.7} strokeOpacity={0.5} />
      <path d="M-23 0 V-34 C-23 -50 23 -50 23 -34 V0 Z" fill="#4a3a38" />
      <path d="M-16 -3 L14 -9 M-14 -9 L16 -3" strokeWidth={7} /><path d="M-16 -3 L14 -9 M-14 -9 L16 -3" stroke="#b98a62" strokeWidth={3.4} />
      <Flame x={-8} y={-9} k={1.5} part="flame" /><Flame x={8} y={-9} k={1.4} part="flame-b" /><Flame x={0} y={-7} k={2.1} part="flame-c" />
      <path d="M-42 -62 C-14 -64 14 -64 42 -62 L41 -70 C14 -72 -14 -72 -41 -70 Z" fill="#c9966b" />
      <path d="M-30 -71 v-9 h6 v9 Z" fill="#fff6ec" strokeWidth={1.8} /><Flame x={-27} y={-80} k={0.5} part="flame-d" /><path d="M14 -71 c-3 -6 0 -10 3 -11 l-1 -3 h8 l-1 3 c3 1 6 5 3 11 Z" fill="#8fb4e3" strokeWidth={2} /><path d="M20 -85 c-2 -5 -6 -6 -7 -9 M20 -85 c2 -5 5 -6 7 -9" stroke="#5f9a5c" strokeWidth={2} />
      <path d="M-14 -62 c0 6 1 9 0 11 h-6 c-2 0 -2 -4 1 -4 v-7 Z" fill="#e8695a" strokeWidth={1.8} /><path d="M10 -62 c0 6 1 9 0 11 h-6 c-2 0 -2 -4 1 -4 v-7 Z" fill="#9ccf9a" strokeWidth={1.8} />
    </>
  ),
  piano: (
    <>
      <path d="M-33 -4 v4 M33 -4 v4" strokeWidth={5} />
      <path d="M-38 -3 C-39 -26 -39 -48 -38 -68 L38 -68 C39 -48 39 -26 38 -3 Z" fill="#8a5a3c" /><path d="M-41 -68 C-14 -70 14 -70 41 -68 L40 -74 C14 -76 -14 -76 -40 -74 Z" fill="#a9714a" strokeWidth={2.6} />
      <path d="M-15 -47 h13 v-15 h-13 Z M-2 -47 h13 v-15 h-13 Z" fill="#fff6ec" strokeWidth={1.8} /><path d="M-11 -57 h6 M-11 -53 h6 M2 -57 h6 M2 -53 h6" strokeWidth={1.4} />
      <path d="M-42 -28 L-39 -40 H39 L42 -28 Z" fill="#fffdf8" strokeWidth={2.4} />
      <path d="M-30 -29 L-28.6 -39 M-20 -29 L-19 -39 M-10 -29 L-9.6 -39 M0 -29 V-39 M10 -29 L9.6 -39 M20 -29 L19 -39 M30 -29 L28.6 -39" strokeWidth={1.4} />
      <path d="M-33.6 -39 l-.8 6 M-24 -39 l-.6 6 M-5 -39 l-.2 6 M4.8 -39 l.2 6 M14.4 -39 l.4 6 M33.6 -39 l.8 6" strokeWidth={3.6} />
      <path d="M-42 -28 H42 L41 -22 H-41 Z" fill="#a9714a" strokeWidth={2.6} />
      <path d="M-18 -74 v-8 h6 v8 Z" fill="#f7b2c4" strokeWidth={1.8} /><Daisy x={-15} y={-86} k={0.6} /><path d="M12 -75 h14 v-14 h-14 Z" fill="#f6cf5f" strokeWidth={2} /><Heart x={19} y={-81.6} k={0.34} line={1.4} />
      <path d="M-7 -4 h.1 M0 -4 h.1 M7 -4 h.1" stroke="#f6cf5f" strokeWidth={4} />
    </>
  ),
  tent: (
    <>
      <path d="M-8 -104 L36 0 M8 -104 L-36 0" strokeWidth={5.6} /><path d="M-8 -104 L36 0 M8 -104 L-36 0" stroke="#c9966b" strokeWidth={2.2} />
      <path d="M0 -92 C-10 -62 -24 -28 -38 0 C-14 3 14 3 38 0 C24 -28 10 -62 0 -92 Z" fill="#fff6ec" />
      <path d="M0 -70 C-6 -46 -12 -20 -18 1 L18 1 C12 -20 6 -46 0 -70 Z" fill="#8a7466" strokeWidth={2.4} />
      <path d="M0 -70 C-7 -44 -16 -24 -25 -14 C-22 -8 -20 -4 -18 1 C-10 -20 -4 -46 0 -70 Z M0 -70 C7 -44 16 -24 25 -14 C22 -8 20 -4 18 1 C10 -20 4 -46 0 -70 Z" fill="#f7b2c4" strokeWidth={2.2} />
      <path d="M-12 0 C-12 -8 12 -8 12 0 Z" fill="#f6cf5f" strokeWidth={2} />
      <path d="M-28 -10 h.1 M-31 -4 h.1 M28 -10 h.1 M31 -4 h.1 M-10 -60 h.1 M10 -60 h.1 M-17 -42 h.1 M17 -42 h.1" stroke="#8fb4e3" strokeWidth={4} />
      <path d="M-15 -54 C-5 -47 5 -47 15 -54" strokeWidth={1.6} /><g strokeWidth={1.6}><path d="M-11 -51.6 l1 7 5 -4 Z" fill="#e8695a" /><path d="M-2.6 -48.8 l2.6 7 2.6 -7 Z" fill="#f6cf5f" /><path d="M11 -51.6 l-1 7 -5 -4 Z" fill="#9ccf9a" /></g>
    </>
  ),
  cafecart: (
    <>
      <path d="M-34 -8 V-46 M34 -8 V-46" strokeWidth={5} /><circle cx="-34" cy="-4" r="4.6" fill="#5b5148" strokeWidth={2.2} /><circle cx="34" cy="-4" r="4.6" fill="#5b5148" strokeWidth={2.2} />
      <path d="M-39 -14 C-14 -12 14 -12 39 -14 L38 -9 C14 -7 -14 -7 -38 -9 Z" fill="#e8b97a" strokeWidth={2.6} />
      <path d="M-28 -14 v-13 h11 v13 Z M-13 -14 v-10 h9 v10 Z" fill="#fff6ec" strokeWidth={2} /><path d="M-28 -22 h11" stroke="#b98a62" strokeWidth={3} /><path d="M4 -14 C2 -20 2 -24 4 -27 H26 C28 -24 28 -20 26 -14 Z" fill="#c9966b" strokeWidth={2.2} /><path d="M5 -20 H25" strokeWidth={1.7} />
      <path d="M-41 -48 C-14 -46 14 -46 41 -48 L40 -42 C14 -40 -14 -40 -40 -42 Z" fill="#e8b97a" strokeWidth={2.8} />
      <path d="M-32 -48 C-34 -60 -34 -72 -32 -82 H2 C4 -72 4 -60 2 -48 Z" fill="#e8695a" /><path d="M-27 -48 V-62 H-3 V-48 Z" fill="#5b3f3f" strokeWidth={2.2} /><path d="M-19 -62 v4 h8 v-4" fill="#b9bcc6" strokeWidth={2} /><path d="M-20 -48 v-6 h9 v6 Z" fill="#fff6ec" strokeWidth={1.8} /><circle cx="-24" cy="-72" r="2.8" fill="#fff6ec" strokeWidth={1.6} /><path d="M-16 -72 h12" stroke="#fff6ec" strokeWidth={3} />
      <path d="M-34 -82 h38" strokeWidth={4} /><path d="M-26 -84 v-5 h8 v5 M-13 -84 v-5 h8 v5" fill="#fff6ec" strokeWidth={1.8} />
      <path d="M12 -48 C10 -56 12 -62 14 -64 V-70 H26 V-64 C28 -62 30 -56 28 -48 Z" fill="#dff0fb" strokeWidth={2.2} /><path d="M11.4 -55 H28.6 C29 -52 28.6 -50 28 -48 H12 C11.4 -50 11 -52 11.4 -55 Z" fill="#8a5a3c" stroke="none" /><path d="M12 -48 C10 -56 12 -62 14 -64 V-70 H26 V-64 C28 -62 30 -56 28 -48 Z M14 -66 H26" strokeWidth={2.2} />
      <g data-part="steam"><path d="M17 -76 c-2 -3 2 -5 0 -8 M23 -76 c-2 -3 2 -5 0 -8" strokeWidth={1.6} /></g>
    </>
  ),
  drums: (
    <>
      <path d="M-34 -58 L-30 0 M34 -62 L30 0 M-30 -6 l-8 6 M30 -6 l8 6" strokeWidth={2.6} />
      <path d="M-48 -56 C-40 -62 -28 -63 -20 -59 C-27 -54 -40 -53 -48 -56 Z" fill="#f6cf5f" strokeWidth={2.4} /><path d="M20 -63 C28 -67 40 -66 48 -60 C40 -57 27 -58 20 -63 Z" fill="#f6cf5f" strokeWidth={2.4} />
      <path d="M-20 -44 C-21 -50 -20 -57 -18 -61 H-1 C0 -56 0 -50 -1 -44 Z M20 -44 C21 -50 20 -57 18 -61 H1 C0 -56 0 -50 1 -44 Z" fill="#8fb4e3" strokeWidth={2.6} /><path d="M-19 -61 C-14 -65 -5 -65 0 -61 C-5 -58 -14 -58 -19 -61 Z M19 -61 C14 -65 5 -65 0 -61 C5 -58 14 -58 19 -61 Z" fill="#fff6ec" strokeWidth={2} />
      <path d="M-40 -14 C-41 -20 -40 -26 -39 -29 H-21 C-20 -26 -19 -20 -20 -14 Z" fill="#8fb4e3" strokeWidth={2.6} /><path d="M-40 -29 C-35 -33 -25 -33 -20 -29 C-25 -26 -35 -26 -40 -29 Z" fill="#fff6ec" strokeWidth={2} /><path d="M22 -12 C21 -20 22 -26 23 -30 H41 C42 -26 43 -20 42 -12 Z" fill="#8fb4e3" strokeWidth={2.6} /><path d="M22 -30 C27 -34 37 -34 42 -30 C37 -27 27 -27 22 -30 Z" fill="#fff6ec" strokeWidth={2} />
      <path d="M-15 -4 L-20 1 M15 -4 L20 1" strokeWidth={3.4} /><circle cx="0" cy="-22" r="21.6" fill="#8fb4e3" /><circle cx="0" cy="-22" r="16.6" fill="#fff6ec" strokeWidth={2.2} /><Heart x={0} y={-21} k={0.76} line={2} />
      <path d="M-10 -66 L6 -76 M10 -66 L-4 -78" strokeWidth={4} /><path d="M-10 -66 L6 -76 M10 -66 L-4 -78" stroke="#e8b97a" strokeWidth={1.6} />
    </>
  ),
};

const ART_BY_NAME: Record<string, ReactNode> = { ...SILL, ...UNDER, ...WALL, ...ART, ...CEILING, ...CORNER, ...STAND, ...SHELF, ...GREEN, ...RUG, ...LEFT, ...RIGHT };

/** 오브제 이름마다 제자리로 옮겨 둔 그림 */
export const OBJET_ART: Record<string, ReactNode> = Object.fromEntries(
  Object.entries(ART_BY_NAME).map(([name, art]) => {
    const [x, y] = ZONE_ANCHORS[FURNITURE_ZONES[name]!];
    return [name, <g transform={`translate(${x} ${y})`}>{art}</g>];
  }),
);

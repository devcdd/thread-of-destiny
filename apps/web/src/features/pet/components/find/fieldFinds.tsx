import type { ReactNode } from "react";
import type { TFindId } from "@/features/pet/meet/finds";
import { Blush, Eye, Glint, GOLD, LEAF, Shine } from "./findBits";

/** 공원의 꽃과 벚꽃길, 목장, 숲속, 폭포에서 찾은 것 */

const Apple = ({ color, shine = "#ffffff" }: { color: string; shine?: string }) => (
  <>
    <path d="M24 16.4c-3.4-2.8-8.4-3-11.8.2-4.4 4.2-4 11.4-1.2 17.2 2.2 4.4 5.6 8 9.2 7.6 1.6-.2 2.4-.8 3.8-.8s2.2.6 3.8.8c3.6.4 7-3.2 9.2-7.6 2.8-5.8 3.2-13-1.2-17.2-3.4-3.2-8.4-3-11.8-.2Z" fill={color} />
    <path d="M19.4 16.2c2.4 2.2 6.8 2.2 9.2 0" strokeWidth={2} />
    <path d="M24 17c-.4-4 .2-7.4 2-10.2" strokeWidth={3} />
    <path d="M26.4 12c1.6-4.2 5.8-6.2 10.8-5.2-1 4.6-5.4 7.2-10.8 5.2Z" fill={LEAF} strokeWidth={2.2} />
    <path d="M13.8 22.6c.6-1.6 1.6-2.6 3-3" stroke={shine} strokeWidth={2.6} />
  </>
);

/** 산딸기 알. 위는 넓고 아래로 갈수록 좁다 */
const DRUPELETS = [[14.6, 21.4], [33.4, 21.4], [24, 20.4], [18.4, 28.2], [29.6, 28.2], [24, 35.2]] as const;

const Raspberry = ({ color, shine }: { color: string; shine: string }) => (
  <>
    <path d="M10.4 19c1-4 26.2-4 27.2 0 1 8-6.6 22.2-13.6 22.2S9.4 27 10.4 19Z" fill={color} />
    {DRUPELETS.map(([x, y]) => (
      <circle key={`${x}-${y}`} cx={x} cy={y} r="5.3" fill={color} strokeWidth={1.9} />
    ))}
    {DRUPELETS.map(([x, y]) => (
      <path key={`${x}-${y}`} d={`M${x - 2.2} ${y - 0.6}c.2-.9.8-1.4 1.6-1.6`} stroke={shine} strokeWidth={1.7} />
    ))}
    <path d="M24 17.4c-3.8 1.2-8.6.6-12-2.8 3-2.4 6.4-2.8 9.4-1.6-.6-2.8.2-5.6 2.6-8 2.4 2.4 3.2 5.2 2.6 8 3-1.2 6.4-.8 9.4 1.6-3.4 3.4-8.2 4-12 2.8Z" fill={LEAF} strokeWidth={2.2} />
  </>
);

const CLOVER_LEAF = "M24 22.6c-5.6-3.6-9-6.8-9-10.8 0-3 2.2-5.2 4.8-5.2 2 0 3.4 1.2 4.2 3.2.8-2 2.2-3.2 4.2-3.2 2.6 0 4.8 2.2 4.8 5.2 0 4-3.4 7.2-9 10.8Z";

/** 꽃대. 굵은 잉크 선 위에 초록을 얹는다 */
const Stem = ({ d }: { d: string }) => (
  <>
    <path d={d} strokeWidth={6.2} />
    <path d={d} stroke="#5f9a5c" strokeWidth={2.6} />
  </>
);

/** (24, 24)를 가운데 두고 그린 조각을 count개 둘러 놓는다 */
const around = (count: number, piece: ReactNode) =>
  Array.from({ length: count }, (_, i) => (
    <g key={i} transform={`rotate(${(i * 360) / count} 24 24)`}>
      {piece}
    </g>
  ));

/** 민들레의 삐죽삐죽한 둘레 */
const frillOf = (x: number, y: number, outer: number, inner: number, count: number) =>
  `M${Array.from({ length: count * 2 }, (_, i) => {
    const angle = (i / count) * Math.PI;
    const reach = i % 2 ? inner : outer;
    return `${(x + Math.sin(angle) * reach).toFixed(1)} ${(y - Math.cos(angle) * reach).toFixed(1)}`;
  }).join("L")}Z`;

/** 은방울꽃의 방울 하나. 줄기에 매달린 자리가 (0, 0)이다 */
const LILY_BELL = "M0 0c-3.4 0-5 2.4-5 6 0 1.6-.6 2.6-1.6 3.6 1.6.6 2.8.4 3.8-.6.8 1.2 1.8 1.6 2.8 1.6s2-.4 2.8-1.6c1 1 2.2 1.2 3.8.6-1-1-1.6-2-1.6-3.6 0-3.6-1.6-6-5-6Z";
const LILY_BELLS = [[40.4, 9, 0.82], [31.4, 12.6, 0.96], [26.6, 24, 1.06]] as const;

/** 애벌레의 마디. 꼬리부터 머리 쪽으로 그린다 */
const CATERPILLAR = [[39.6, 31, 5.2], [34, 25.4, 5.8], [27.4, 23.6, 6.4], [21, 26.4, 7]] as const;

export const FIELD_ART = {
  daisy: (
    <>
      <Stem d="M24 20c.8 8 .6 16-.8 23.4" />
      <path d="M23.8 38.4c-1.6-5.4-6.2-7.6-12-6.8 1.4 5.8 6.2 8.4 12 6.8ZM24.6 33.4c2-4.6 6.4-6.4 11.8-5-1.8 5-6.4 7-11.8 5Z" fill={LEAF} strokeWidth={2.2} />
      <g transform="translate(0 -7)">
        {around(10, <path d="M24 24c-3.6-3.8-4.6-7.8-3.4-11.4.8-2.4 6-2.4 6.8 0 1.2 3.6.2 7.6-3.4 11.4Z" fill="#fffaf0" strokeWidth={2.1} />)}
        <circle cx="24" cy="24" r="5" fill={GOLD} strokeWidth={2.3} />
        <path d="M22.8 22.4v.1M25.8 23.2v.1M23.4 25.8v.1" stroke="#c98424" strokeWidth={1.7} />
      </g>
    </>
  ),
  dandelion: (
    <>
      <Stem d="M34.6 20c-1 8.6-4.2 16-8.6 23" />
      <Stem d="M15.6 18c.6 9.4 3.4 17.4 8.4 25" />
      <path d="M22.8 42.4c-3-1-5.4-.4-7.8 1-.6-2.2-2-3.4-4.6-3.8 1-1.4.6-2.8-1-4.6 6.2-1 11 1.4 13.4 7.4Z" fill={LEAF} strokeWidth={2.2} />
      <path d={frillOf(15.6, 16, 12.6, 9.2, 14)} fill={GOLD} strokeWidth={2.2} />
      <path d={frillOf(15.6, 16, 7.4, 4.8, 10)} fill="#ffe79a" strokeWidth={1.9} />
      <circle cx="35" cy="17.4" r="9" fill="#ffffff" strokeWidth={2.2} />
      <path d="M35 17.4v-5.6M35 17.4v5.6M35 17.4h-5.6M35 17.4h5.6M35 17.4l-4-4M35 17.4l4-4M35 17.4l-4 4M35 17.4l4 4" stroke="#b9ab97" strokeWidth={1.7} />
      <circle cx="35" cy="17.4" r="1.7" fill="#a8743f" stroke="none" />
    </>
  ),
  tulip: (
    <>
      <Stem d="M24 26v17.4" />
      <path d="M23.2 43.6C15 42.4 10.2 36.8 9.6 28.2c7.6 1.8 12.6 7 13.6 15.4ZM24.8 43.6c8.2-1.2 13-6.8 13.6-15.4-7.6 1.8-12.6 7-13.6 15.4Z" fill={LEAF} strokeWidth={2.3} />
      <path d="M12 7.4c2.8.2 5 1.4 6.8 3.4 1-2.8 2.8-5 5.2-6.8 2.4 1.8 4.2 4 5.2 6.8 1.8-2 4-3.2 6.8-3.4 2 10.4-.2 21.2-12 21.2S10 17.8 12 7.4Z" fill="#f38ba3" />
      <path d="M18.8 10.8c-1.6 5.2-1 10.4 2 15M29.2 10.8c1.6 5.2 1 10.4-2 15" stroke="#c9567a" strokeWidth={2.1} />
      <path d="M14.6 13.6c-.2 2.6 0 4.8.8 6.8" stroke="#ffd7e0" strokeWidth={2.4} />
    </>
  ),
  lilyOfValley: (
    <>
      <path d="M17.6 44C7.6 36.8 3.4 24.4 8 9.4c9.6 8 13.4 21.4 9.6 34.6Z" fill={LEAF} />
      <path d="M9.8 16.6c3.4 7.6 5.4 15.4 6 23.4" stroke="#c9f0b8" strokeWidth={2.2} />
      <path d="M19 44c-.6-13.4 1.6-26.2 8.4-33.2 4.2-4.2 9.6-5.4 14.2-3.6" strokeWidth={5.6} />
      <path d="M19 44c-.6-13.4 1.6-26.2 8.4-33.2 4.2-4.2 9.6-5.4 14.2-3.6" stroke="#5f9a5c" strokeWidth={2.2} />
      {LILY_BELLS.map(([x, y, k]) => (
        <path key={x} d={LILY_BELL} transform={`translate(${x} ${y}) scale(${k})`} fill="#ffffff" strokeWidth={2.2} />
      ))}
    </>
  ),
  blueRose: (
    <>
      <Stem d="M24 28v15.6" />
      <path d="M23.4 41.6c-2.4-5-7-6.8-13-5.4 1.8 5.6 7 7.8 13 5.4ZM24.6 37c2.4-4.6 7-6.2 12.6-4.6-2 5.2-7 7-12.6 4.6Z" fill={LEAF} strokeWidth={2.2} />
      <path d="M24 5c3.8-1.8 8.2-.4 10.2 2.8 3.6 1.6 5.2 5.6 3.8 9.4.8 4.6-2.4 8.6-7 9.4-3.8 2.8-10.2 2.8-14 0-4.6-.8-7.8-4.8-7-9.4-1.4-3.8.2-7.8 3.8-9.4C15.8 4.6 20.2 3.2 24 5Z" fill="#7d9be8" />
      <path d="M10.4 15.6c2.2 5.4 6 8.6 11.2 9.6M37.6 15.6c-2.2 5.4-6 8.6-11.2 9.6" stroke="#4560b4" strokeWidth={2.1} />
      <path d="M24 8.4c4.6-.8 8 2 7.8 6.2-.2 4.4-3.6 7.2-8 7-4.6-.2-7.6-3.4-7.2-7.6.4-3 2.8-5.2 7.4-5.6Z" fill="#a9bff5" strokeWidth={2.1} />
      <path d="M27.8 14.6c0-3-5.4-3.6-7-.8-1.4 2.8 1.6 5.2 4.2 4" strokeWidth={2} />
      <Glint x={40.4} y={30} k={1.1} />
      <Glint x={6.8} y={7} k={0.9} />
    </>
  ),
  cherryBlossom: (
    <g transform="translate(0 1.4)">
      {around(5, <path d="M24 24c-6.2-2.8-10-7.8-9.6-13.2.4-4 3-7 6.2-7.8L24 6.6 27.4 3c3.2.8 5.8 3.8 6.2 7.8.4 5.4-3.4 10.4-9.6 13.2Z" fill="#fbd0dc" strokeWidth={2.4} />)}
      {around(5, <path d="M24 24v-8.2" stroke="#e07d9a" strokeWidth={2} />)}
      {around(5, <circle cx="24" cy="14.4" r="1.5" fill="#c9567a" stroke="none" />)}
      <circle cx="24" cy="24" r="3.2" fill="#f38ba3" strokeWidth={2} />
    </g>
  ),
  cherry: (
    <>
      <path d="M28.6 6.8C21 10.8 16.6 17 15.4 25M28.6 6.8c3.6 4.8 5.2 10.6 4.8 17" strokeWidth={3} />
      <path d="M28.6 7.2c3.6-4.6 9.2-5.6 14.6-2.6-2.4 5.4-8.6 7-14.6 2.6Z" fill={LEAF} strokeWidth={2.2} />
      <circle cx="33.8" cy="32" r="9.2" fill="#c0446a" />
      <circle cx="15.4" cy="33.2" r="9.8" fill="#93305a" />
      <path d="M12.4 25.8c1.8 1.6 4.2 1.6 6 0M31 24.8c1.8 1.4 3.8 1.4 5.6 0" strokeWidth={2} />
      <Shine d="M9.2 32.6c.2-2 1-3.6 2.4-4.6" />
      <Shine d="M28.2 31.4c.2-1.8 1-3.2 2.2-4" />
    </>
  ),
  caterpillar: (
    <>
      <path d="M3.6 37.4C11.4 28.8 32.8 27.8 45 36.6 34.4 45.6 14 46.2 3.6 37.4Z" fill="#5f9a5c" />
      <path d="M9 37.6c9.4-1.4 19.6-1.6 30-.8" stroke="#a9d99c" strokeWidth={2} />
      {CATERPILLAR.map(([x, y, r], i) => (
        <circle key={x} cx={x} cy={y} r={r} fill={i % 2 ? "#b6da70" : "#d7ec9c"} strokeWidth={2.3} />
      ))}
      <path d="M9.2 13c-.6-3.2-2.4-5-5-5.4M17 12c.8-3.4 2.8-5.2 5.6-5.4" strokeWidth={2.3} />
      <path d="M4 7.4v.1M22.8 6.6v.1" stroke="#e8695a" strokeWidth={4} />
      <circle cx="13.2" cy="21" r="9.8" fill="#b6da70" />
      <Eye x={9.6} y={20} />
      <Eye x={17} y={20} />
      <path d="M11.6 23.8c1.1 1.3 2.3 1.3 3.4 0" strokeWidth={1.8} />
      <Blush x={7.2} y={24} />
      <Blush x={19.4} y={24} />
    </>
  ),
  bluebirdFeather: (
    <>
      <g transform="rotate(34 24 24)">
        <path d="M24 2.4c6.8 5.2 9.8 11.8 9.4 18.8l-4.4 2.2 4 .8c-.6 4.8-2.8 9.2-6.4 12.8L24 38.4 21.4 37c-2.2-2.2-3.8-4.6-5-7.2l4.2-1.6-5.4-1.6C12.6 17.4 16 8.4 24 2.4Z" fill="#6fa8e6" />
        <path d="M24 2.4c3.8 3 6.4 6.2 7.9 9.8-5 2.4-10.8 2.4-15.8 0 1.5-3.6 4.1-6.8 7.9-9.8Z" fill="#3f6fc0" strokeWidth={2.2} />
        <path d="M24 17.4l-4.4-3M24 23l-5.4-3.6M24 28.8 21.4 27M24 17.4l4.4-3M24 29l4.8-3.2" stroke="#d3e8ff" strokeWidth={2} />
        <path d="M24 11v34.6" strokeWidth={2.4} />
      </g>
      <Glint x={9.2} y={11} k={1.15} />
      <Glint x={39.6} y={37.6} k={0.95} />
    </>
  ),
  redApple: <Apple color="#e8695a" />,
  greenApple: <Apple color="#b6da70" />,
  goldenApple: (
    <>
      <Apple color={GOLD} shine="#fffbe0" />
      <Glint x={40.6} y={19} k={1.15} />
      <Glint x={7.4} y={38} k={0.9} />
    </>
  ),
  acorn: (
    <>
      <path d="M12.6 21.6c-1 9.4 4 16 11.4 20.4 7.4-4.4 12.4-11 11.4-20.4Z" fill="#dda05c" />
      <path d="M8.8 20.6C8.4 13 15 8.6 24 8.6s15.6 4.4 15.2 12c-.2 2.2-1.6 3-3.4 3.2-7.8.8-15.8.8-23.6 0-1.8-.2-3.2-1-3.4-3.2Z" fill="#8c5f3e" />
      <path d="M24 8.6c-.2-2.2.4-4 2-5.4" strokeWidth={3} />
      <path d="M15 14.6l3 3M15 19.6l3-3M22.4 12.8l3 3M22.4 20l3-3M30 14.6l3 3M30 19.6l3-3" stroke="#c9966b" strokeWidth={2} />
      <path d="M17.2 28c.4 2.4 1.4 4.6 2.8 6.4" stroke="#fbe0b8" strokeWidth={2.6} />
    </>
  ),
  pinecone: (
    <>
      <path d="M24 4.8c3.6 2 5.4 4.6 6 7.8 3.6 1.4 5.6 4.4 5.8 8 2.8 2.2 4 5.4 3.2 9-1.6 7-7.4 11.8-15 11.8S10.6 36.6 9 29.6c-.8-3.6.4-6.8 3.2-9 .2-3.6 2.2-6.6 5.8-8 .6-3.2 2.4-5.8 6-7.8Z" fill="#b57f52" />
      <path
        d="M18 12.8c1.6 3 3.6 4.4 6 4.4s4.4-1.4 6-4.4M12.4 20.8c1.2 3 3.2 4.4 5.8 4.4 2.6.2 4.6-1.4 5.8-4.2 1.2 2.8 3.2 4.4 5.8 4.2 2.6 0 4.6-1.4 5.8-4.4M9.8 30.4c2 2.8 4.4 3.8 7 3.4 3-.4 5.6-2.4 7.2-5.6 1.6 3.2 4.2 5.2 7.2 5.6 2.6.4 5-.6 7-3.4"
        strokeWidth={2.3}
      />
      <path d="M24 10.8v2.2M18.2 20v2M29.8 20v2M24 24.8v2M15.8 28.4v2M32.2 28.4v2M24 34.6v2.6" stroke="#f0cda0" strokeWidth={2.6} />
    </>
  ),
  chestnut: (
    <>
      <path d="M24 6c1.8 3.6 4.6 5 8.4 7 6.2 3.2 10 8.2 9.6 14.8-.2 4-1.6 7-4 9H10c-2.4-2-3.8-5-4-9-.4-6.6 3.4-11.6 9.6-14.8 3.8-2 6.6-3.4 8.4-7Z" fill="#9a552f" />
      <path d="M9 37.2c-2-3.6-.2-6.2 3.4-6.8 7.8-1.2 15.4-1.2 23.2 0 3.6.6 5.4 3.2 3.4 6.8-3.6 4.8-26.4 4.8-30 0Z" fill="#ecc795" />
      <path d="M16.4 35.6v.1M21.4 37v.1M26.6 35.4v.1M31.8 36.8v.1" stroke="#b98752" strokeWidth={2.6} />
      <path d="M12.2 22.6c1.2-2.8 3.2-4.8 6-6.2" stroke="#e9b48c" strokeWidth={2.8} />
    </>
  ),
  clover: (
    <>
      <path d="M24.6 24c.4 7.6 2.6 13.8 7 18.8" strokeWidth={6.4} />
      <path d="M24.6 24c.4 7.6 2.6 13.8 7 18.6" stroke="#5f9a5c" strokeWidth={2.6} />
      {[45, 135, 225, 315].map(turn => (
        <g key={turn} transform={`rotate(${turn} 24 22.6)`}>
          <path d={CLOVER_LEAF} fill={LEAF} />
          <path d="M24 19.4v-5.6" stroke="#c9f0b8" strokeWidth={2.2} />
        </g>
      ))}
      <Glint x={41.4} y={37.6} k={1.1} />
    </>
  ),
  raspberry: <Raspberry color="#e5546b" shine="#ffc2cb" />,
  blueberry: (
    <>
      <path d="M17.4 14.6c-1.6-4.8.6-8.8 5.8-10.8 2.4 4.8.6 9.2-5.8 10.8Z" fill={LEAF} strokeWidth={2.2} />
      <circle cx="33" cy="20.4" r="8.6" fill="#8ea2e0" />
      <path d="M33 15.6l1.5 2.8 3.1.5-2.2 2.2.5 3.1-2.9-1.4-2.9 1.4.5-3.1-2.2-2.2 3.1-.5Z" fill="#4f62a8" strokeWidth={1.7} />
      <circle cx="19" cy="28" r="13.2" fill="#6f86d2" />
      <path d="M21.6 18.6l2.3 4.3 4.8.8-3.4 3.4.7 4.8-4.4-2.1-4.4 2.1.7-4.8-3.4-3.4 4.8-.8Z" fill="#4f62a8" strokeWidth={2} />
      <Shine d="M9.6 27.2c.2-2.4 1.2-4.4 2.8-5.8" />
    </>
  ),
  whiteRaspberry: (
    <>
      <Raspberry color="#fff1dc" shine="#f3b9a4" />
      <Glint x={40.4} y={33} k={1.15} />
      <Glint x={7.6} y={35.4} k={0.9} />
    </>
  ),
} satisfies Partial<Record<TFindId, ReactNode>>;

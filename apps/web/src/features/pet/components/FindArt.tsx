import type { ReactNode } from "react";
import type { TFindId } from "@/features/pet/meet/finds";
import { Doodle, INK } from "./PetIcons";

/** 줍도감에 모으는 것의 그림. 만나기 장면의 그림은 canvas로 굽는 크기라서 아이콘으로 새로 그린다 */

interface IIconProps {
  className?: string;
}

const LEAF = "#7cc576";
const GOLD = "#f6cf5f";
const BLUSH = "#ffb3b8";

const Eye = ({ x, y, r = 1.9 }: { x: number; y: number; r?: number }) => (
  <>
    <circle cx={x} cy={y} r={r} fill={INK} stroke="none" />
    <circle cx={x + r * 0.3} cy={y - r * 0.35} r={r * 0.36} fill="#ffffff" stroke="none" />
  </>
);

const Blush = ({ x, y }: { x: number; y: number }) => <ellipse cx={x} cy={y} rx="2.2" ry="1.4" fill={BLUSH} stroke="none" />;

const Shine = ({ d }: { d: string }) => <path d={d} stroke="#ffffff" strokeWidth={2.2} />;

/** 드문 것에 다는 네모난 반짝이 */
const Glint = ({ x, y, k = 1 }: { x: number; y: number; k?: number }) => (
  <path
    d={`M${x} ${y - 4.6 * k}l${1.3 * k} ${3.3 * k} ${3.3 * k} ${1.3 * k}-${3.3 * k} ${1.3 * k}-${1.3 * k} ${3.3 * k}-${1.3 * k}-${3.3 * k}-${3.3 * k}-${1.3 * k} ${3.3 * k}-${1.3 * k}Z`}
    fill="#fff6c9"
    strokeWidth={1.8}
  />
);

const Scallop = ({ color, rib }: { color: string; rib: string }) => (
  <>
    <path d="M19.4 36.6C9.4 34.8 4 27 5.2 19.8c.8-4.4 5.6-4.8 7.8-7.4C15.4 9 20.2 10.2 24 8.2c3.8 2 8.6.8 11 4.2 2.2 2.6 7 3 7.8 7.4C44 27 38.6 34.8 28.6 36.6Z" fill={color} />
    <path d="M24 33V14.4M20 33 13.4 18M28 33l6.6-15M16.6 32.4 9 23.6M31.4 32.4l7.6-8.8" stroke={rib} strokeWidth={2} />
    <path d="M15.4 38.4c-.4-4.6 17.6-4.6 17.2 0-2.8 3.4-14.4 3.4-17.2 0Z" fill={color} />
  </>
);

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

/** 물 위로 뛰어오른 잉어 */
const Carp = ({ color, fin, scale }: { color: string; fin: string; scale: string }) => (
  <g transform="rotate(-24 24 25)">
    <path d="M35.4 24.6c2.6-4 5.8-6.8 9.6-7.8-1.4 2.8-2 5.2-2 7.8s.6 5 2 7.8c-3.8-1-7-3.8-9.6-7.8Z" fill={fin} />
    <path d="M16 16.4c2.8-5 10.6-6.2 15.6-1.4l-2 4Z" fill={fin} />
    <path d="M18 33.4c-.2 3.4 2.2 6 6 6.4l1.6-5.6Z" fill={fin} />
    <path d="M2.6 25.6C6 18.8 13.2 15 20.8 15c6.8 0 12.6 3.8 15.8 9.6-3.2 5.8-9 9.8-15.8 9.8-7.6 0-14.8-2.8-18.2-8.8Z" fill={color} />
    <path d="M15.2 17.8c2.4 4.4 2.4 9.6 0 14" strokeWidth={2} />
    <path d="M20.8 20.6c1.4 1.6 1.4 3.6 0 5.2M20.8 26.6c1.2 1.2 1.2 2.6.4 4M26.2 20.2c1.4 1.6 1.4 3.6 0 5.2M26.2 26.2c1.2 1.2 1.2 2.6.4 4M31.2 22.6c1 1.4 1 2.8 0 4.2" stroke={scale} strokeWidth={2} />
    <path d="M4.4 28.6c-1.4 1.4-2 3.2-1.8 5.2M8 31.4c-.6 1.6-.4 3.4.6 5" strokeWidth={2} />
    <Eye x={9.6} y={22.8} r={2} />
  </g>
);

const DOLL_ARMS = "M15.4 29.6c-3.6-.4-6.6 1-7.4 3.6-.6 2.2 1.2 3.6 3.4 3.2 2-.4 3.8-1.6 5-3.2M32.6 29.6c3.6-.4 6.6 1 7.4 3.6.6 2.2-1.2 3.6-3.4 3.2-2-.4-3.8-1.6-5-3.2";

/** 뽑기 인형의 몸통. 앉아서 두 발을 내밀고 있다 */
const DollBody = ({ color, belly }: { color: string; belly: string }) => (
  <>
    <path d={DOLL_ARMS} fill={color} strokeWidth={2.3} />
    <path d="M15.6 29c-1.6 5-1.2 9.8.8 12.8 4.6 1.4 10.6 1.4 15.2 0 2-3 2.4-7.8.8-12.8Z" fill={color} />
    <path d="M24 30.6c3.2 0 5 2.2 5 5s-2 4.4-5 4.4-5-1.6-5-4.4 1.8-5 5-5Z" fill={belly} stroke="none" />
    <ellipse cx="15.6" cy="41" rx="4.6" ry="3.8" fill={color} />
    <ellipse cx="32.4" cy="41" rx="4.6" ry="3.8" fill={color} />
  </>
);

/** 인형의 목에 맨 리본 */
const Ribbon = ({ color }: { color: string }) => (
  <>
    <path d="M24 30.6c-2.8-3.2-7-3.8-7.2-.4-.2 3.6 4.2 3.6 7.2.4Zm0 0c2.8-3.2 7-3.8 7.2-.4.2 3.6-4.2 3.6-7.2.4Z" fill={color} strokeWidth={1.8} />
    <circle cx="24" cy="30.4" r="1.7" fill={color} strokeWidth={1.6} />
  </>
);

const BearDoll = ({ color, belly }: { color: string; belly: string }) => (
  <>
    <DollBody color={color} belly={belly} />
    <circle cx="13.6" cy="11.4" r="4.9" fill={color} />
    <circle cx="34.4" cy="11.4" r="4.9" fill={color} />
    <path d="M24 7.8c8.2 0 13.4 4.8 13.4 11.2S32.2 30 24 30s-13.4-4.6-13.4-11S15.8 7.8 24 7.8Z" fill={color} />
    <ellipse cx="24" cy="23.2" rx="5.6" ry="4.2" fill={belly} stroke="none" />
    <Eye x={17.4} y={18.6} />
    <Eye x={30.6} y={18.6} />
    <ellipse cx="24" cy="21.4" rx="1.9" ry="1.4" fill={INK} stroke="none" />
    <path d="M24 22.6v1.2M21.8 24.6c.8 1 1.6 1 2.2-.8.6 1.8 1.4 1.8 2.2.8" strokeWidth={1.7} />
    <Blush x={14.4} y={23} />
    <Blush x={33.6} y={23} />
  </>
);

const CLOVER_LEAF = "M24 22.6c-5.6-3.6-9-6.8-9-10.8 0-3 2.2-5.2 4.8-5.2 2 0 3.4 1.2 4.2 3.2.8-2 2.2-3.2 4.2-3.2 2.6 0 4.8 2.2 4.8 5.2 0 4-3.4 7.2-9 10.8Z";

/** 복어의 가시. 몸 둘레를 따라 고르게 박힌다 */
const SPIKES = Array.from({ length: 14 }, (_, i) => {
  const angle = (i / 14) * Math.PI * 2 + 0.22;
  const at = (turn: number, reach: number) => `${(24 + Math.cos(angle + turn) * reach).toFixed(1)} ${(25 + Math.sin(angle + turn) * reach).toFixed(1)}`;
  return `M${at(-0.15, 13.6)}L${at(0, 19)}L${at(0.15, 13.6)}Z`;
}).join("");

const ART: Record<TFindId, ReactNode> = {
  whiteShell: (
    <>
      <Scallop color="#fffaf0" rib="#dcc7ab" />
      <Shine d="M9.4 20.6c.6-1.6 1.8-2.4 3.4-3" />
    </>
  ),
  pinkShell: (
    <>
      <Scallop color="#f7b2c4" rib="#e07d9a" />
      <Shine d="M9.4 20.6c.6-1.6 1.8-2.4 3.4-3" />
    </>
  ),
  conch: (
    <g transform="rotate(14 24 24)">
      <path
        d="M25.4 3.6c2.6 1.2 4 3 4.2 5.4 3.2 1 5 3.4 5 6.6 4.4 1.8 7 5.6 6.8 10.6-.4 8.8-7.6 16.2-17.8 16.8C14.8 43.4 7.6 37.6 7.2 29.4c-.2-5.2 2.4-9.2 6.8-11.2-.2-3.2 1.4-5.8 4.4-7 .4-3.4 2.8-6.4 7-7.6Z"
        fill="#f2b680"
      />
      <path d="M18.4 11.2c3.4 1.8 7.6 1.2 11.2-2.2M14 18.2c6 3.8 14.2 2.8 20.6-2.6" strokeWidth={2.2} />
      <path d="M12.4 27.6v.1M16.6 24.8v.1M21.6 23.8v.1M19.4 15.6v.1M24.4 15.6v.1M14.6 32.6v.1" stroke="#c9774a" strokeWidth={2.8} />
      <path d="M22.8 38.8c-3.8-4.2-.8-12 5.8-14 4.6-1.4 7.8 1.4 7 5.8-.8 5.6-8 12.2-12.8 8.2Z" fill="#ffe3d3" strokeWidth={2.3} />
      <path d="M26.8 35c-.6-2.8 1.2-5.8 4.2-6.8" stroke="#e39a7c" strokeWidth={2.2} />
    </g>
  ),
  starfish: (
    <>
      <path
        d="M24 4.8c3.6 0 4 7.6 6.6 9.6 2.8 2.2 11.2.4 12.4 3.8 1.2 3.6-6.6 6.8-7.8 10-1 3.4 3.4 10.4.4 12.6-3 2.2-8.2-4-11.6-4s-8.6 6.2-11.6 4c-3-2.2 1.4-9.2.4-12.6-1.2-3.2-9-6.4-7.8-10 1.2-3.4 9.6-1.6 12.4-3.8C20 12.4 20.4 4.8 24 4.8Z"
        fill="#f8ab55"
      />
      <path d="M24 10.2v.1M24 14.6v.1M10.4 19.2v.1M14.6 20.8v.1M37.6 19.2v.1M33.4 20.8v.1M15.8 36v.1M32.2 36v.1" stroke="#ffdfa8" strokeWidth={3} />
      <Eye x={19.8} y={23.6} />
      <Eye x={28.2} y={23.6} />
      <path d="M22.4 27c1 1.2 2.2 1.2 3.2 0" strokeWidth={1.8} />
      <Blush x={16.8} y={27} />
      <Blush x={31.2} y={27} />
    </>
  ),
  pearlShell: (
    <>
      <path d="M8 24.2C5.6 13.4 12.8 5.6 24 5.6s18.4 7.8 16 18.6c-5.4 2.6-26.6 2.6-32 0Z" fill="#c9b4f2" />
      <path d="M24 8.8v10M17.6 10.4l2.6 8.8M30.4 10.4l-2.6 8.8M12 15.2l4 5.4M36 15.2l-4 5.4" stroke="#9a80d1" strokeWidth={2} />
      <path d="M8 24.2c5.4-4.4 26.6-4.4 32 0l1.4 6.6H6.6Z" fill="#7b5fa6" strokeWidth={2.2} />
      <circle cx="24" cy="23.8" r="6.8" fill="#ffffff" />
      <path d="M20.6 23.4c.2-1.6 1.2-2.6 2.6-3" stroke="#f3a6b8" strokeWidth={2} />
      <path d="M5.4 30.4c5.6-3.4 31.6-3.4 37.2 0C42 38.2 34.6 42 24 42S6 38.2 5.4 30.4Z" fill="#dccdf8" />
      <path d="M24 38.6v-3M16.6 37.6l1-3M31.4 37.6l-1-3M10.8 34.8l2-2.2M37.2 34.8l-2-2.2" stroke="#9a80d1" strokeWidth={2} />
      <Glint x={37.4} y={8.4} k={1.1} />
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
  redApple: <Apple color="#e8695a" />,
  greenApple: <Apple color="#b6da70" />,
  goldenApple: (
    <>
      <Apple color={GOLD} shine="#fffbe0" />
      <Glint x={40.6} y={19} k={1.15} />
      <Glint x={7.4} y={38} k={0.9} />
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
  crucian: (
    <>
      <path d="M34.6 25c2.6-4.2 5.8-7 9.8-8-1.4 2.8-2 5.4-2 8s.6 5.2 2 8c-4-1-7.2-3.8-9.8-8Z" fill="#a8a06a" />
      <path d="M14.4 15c2.8-6.6 11.6-8.4 17.4-2.6l-1.8 5Z" fill="#a8a06a" />
      <path d="M18 36c.2 3.4 3 5.4 6.8 5.2l1.4-6Z" fill="#a8a06a" />
      <path d="M3.4 26c2.8-8.2 10-13.4 18.2-13.4 7 0 12.4 5 14.8 12.4-2.4 7.4-7.8 12.4-14.8 12.4C13.4 37.4 6.2 33 3.4 26Z" fill="#d6cd96" />
      <path d="M6 29.4c8.8 3.6 19 3.4 27.6-.2-3 5.2-7.2 7.2-12 7.2-6.8 0-12.6-2.6-15.6-7Z" fill="#f4eed0" stroke="none" />
      <path d="M17 16c2.8 5.4 2.8 12.6 0 18.2" strokeWidth={2} />
      <path d="M22.8 19.6c1.4 1.6 1.4 3.6 0 5.2M28.2 19.6c1.4 1.6 1.4 3.6 0 5.2M25.4 26c1.2 1.4 1.2 3 0 4.4" stroke="#9c9458" strokeWidth={2} />
      <Eye x={10.8} y={22.6} r={2.2} />
      <Blush x={12} y={28.2} />
    </>
  ),
  oldBoot: (
    <>
      <path d="M14 10.6h15.8c.2 5.4.6 10.2 1.4 14.6 4.4 1 9 2.4 11 5.4 1 1.6 1.4 3.6 1.2 5.8H13c-.6-8.8-.2-17.6 1-25.8Z" fill="#b07c50" />
      <path d="M11.8 35.8h32.2v3.4c0 1.2-.8 2-2 2H13.8c-1.2 0-2-.8-2-2Z" fill="#6b4c3c" />
      <path d="M12.2 6.6h19c.8 0 1.4.6 1.4 1.4v3.4c0 .8-.6 1.4-1.4 1.4h-19c-.8 0-1.4-.6-1.4-1.4V8c0-.8.6-1.4 1.4-1.4Z" fill="#8c5f3e" />
      <path d="M25.6 18.4l5-.8M26.2 23l5-1" stroke="#fbe0b8" strokeWidth={2.4} />
      <path d="M15.8 24.6h7.6v7.2h-7.6Z" fill="#f6cf5f" strokeWidth={2} />
      <path d="M14.6 27h2.2M22.4 27h2.2M14.6 29.8h2.2M22.4 29.8h2.2" strokeWidth={1.7} />
      <path d="M5.4 21.4c2 2.8 2.8 4.4 2.8 5.8a2.8 2.8 0 0 1-5.6 0c0-1.4.8-3 2.8-5.8Z" fill="#8fd0ea" strokeWidth={2} />
      <path d="M38.6 15.4c1.6 2.2 2.2 3.4 2.2 4.6a2.2 2.2 0 0 1-4.4 0c0-1.2.6-2.4 2.2-4.6Z" fill="#8fd0ea" strokeWidth={1.9} />
    </>
  ),
  carp: <Carp color="#f0875c" fin="#d8643f" scale="#b94a2c" />,
  catfish: (
    <>
      <path d="M26 16.8c.6-5.4 3.6-9 8.4-10.4 3-.8 5.8-.2 8.8-2.4-.4 3.6.2 6.2 2 8.8-3.6-.2-5.4.8-7 2.8-1.6 2-2.8 4-5 5.4Z" fill="#7787a3" />
      <path d="M14.8 35.6c-.8 4.2-3.4 6.8-7.2 7.6M33.2 35.6c.8 4.2 3.4 6.8 7.2 7.6" strokeWidth={2.3} />
      <path d="M24 14.6c10 0 16.8 4.8 16.8 12S34 39.4 24 39.4 7.2 33.8 7.2 26.6 14 14.6 24 14.6Z" fill="#8d9cb8" />
      <path d="M10.2 32c3.8 2 8.4 2.8 13.8 2.8s10-.8 13.8-2.8c-2.8 4.2-7.4 6-13.8 6s-11-1.8-13.8-6Z" fill="#d5deeb" stroke="none" />
      <path d="M12.8 28.2c6.8 4.4 15.6 4.4 22.4 0" strokeWidth={2.4} />
      <path d="M10.4 28C8 23 5 21 1.6 21.8M37.6 28c2.4-5 5.4-7 8.8-6.2" strokeWidth={2.3} />
      <Eye x={16.2} y={21.8} r={2} />
      <Eye x={31.8} y={21.8} r={2} />
      <Blush x={14} y={25.8} />
      <Blush x={34} y={25.8} />
    </>
  ),
  goldenCarp: (
    <>
      <Carp color={GOLD} fin="#f0a63c" scale="#c98424" />
      <Glint x={9.6} y={9.4} k={1.15} />
      <Glint x={39.6} y={38.4} k={1.15} />
    </>
  ),
  mackerel: (
    <g transform="rotate(-16 24 25)">
      <path d="M36.2 24.8c1.8-4.4 4.6-7.6 8.6-9.4-1.4 3.4-2 6.4-2 9.4s.6 6 2 9.4c-4-1.8-6.8-5-8.6-9.4Z" fill="#4f7fb8" />
      <path d="M19 17.4c1.4-3.2 4.4-5 8.4-5.2l-1 5.6ZM21.4 32.2c.6 2.8 2.6 4.4 5.4 4.8l.6-5.2Z" fill="#4f7fb8" strokeWidth={2.2} />
      <path d="M1.8 25.4c5-6 12.4-9 20.2-9 6.8 0 12 3.2 15.2 8.4-3.2 5.2-8.4 8.4-15.2 8.4-7.8 0-15.2-2.2-20.2-7.8Z" fill="#eaf0f6" />
      <path d="M3.4 24.6c5-4.8 11.4-7 18.6-7 6 0 10.6 2.6 13.8 7-10.4 1.4-21.6 1.4-32.4 0Z" fill="#6a9bd1" stroke="none" />
      <path d="M17.4 18.4c1.4 1.6.2 2.8 1 4.6M22.4 18c1.4 1.6.2 3.2 1 5M27.2 18.8c1.4 1.4.2 2.6 1 4.2M31.4 20.8c1 1.2.2 1.8.6 2.8" stroke="#2f5686" strokeWidth={2.2} />
      <path d="M12.8 19.6c2 3.6 2 7.6 0 11.4" strokeWidth={2} />
      <Eye x={7.8} y={23.6} r={2} />
    </g>
  ),
  emptyCan: (
    <>
      <path d="M33.4 11.4c-.4-4.4 2-7.8 6-8.4 3.6-.4 5.4 2.2 4 5.2-1.6 3.4-5.6 5.2-10 3.2Z" fill="#e6ecf2" strokeWidth={2.2} />
      <path d="M10.4 12.8v24.8c0 2.8 5.6 5 12.4 5s12.4-2.2 12.4-5V12.8Z" fill="#c9d3de" />
      <path d="M10.4 19.8c3.4 3 21.4 3 24.8 0l-1.6 5.6 1.6 6.6c-3.4 3-21.4 3-24.8 0Z" fill="#e8695a" strokeWidth={2.2} />
      <path d="M17 27.4c2-2.8 7.2-2.8 9.4 0-2.2 2.8-7.4 2.8-9.4 0Zm9.4 0 3-2.2v4.4Z" fill="#fff6ec" strokeWidth={1.8} />
      <path d="M22.8 8c6.8 0 12.4 2.2 12.4 4.8s-5.6 4.8-12.4 4.8-12.4-2.2-12.4-4.8S16 8 22.8 8Z" fill="#e6ecf2" />
      <path d="M22.8 10.6c4.4 0 7.8 1 7.8 2.2S27.2 15 22.8 15 15 14 15 12.8s3.4-2.2 7.8-2.2Z" fill="#6f7f92" strokeWidth={1.8} />
    </>
  ),
  squid: (
    <>
      <path d="M17.6 31c-.6 4.6-2.6 7.4-6.4 8.8M21.8 32c.2 4.6-.6 8-2.6 10.8M26.2 32c-.2 4.6.6 8 2.6 10.8M30.4 31c.6 4.6 2.6 7.4 6.4 8.8" strokeWidth={6.4} />
      <path d="M17.6 30c-.6 5.4-2.6 8.4-6.4 9.8M21.8 30c.2 6.6-.6 10-2.6 12.8M26.2 30c-.2 6.6.6 10 2.6 12.8M30.4 30c.6 5.4 2.6 8.4 6.4 9.8" stroke="#f6b9ae" strokeWidth={2.6} />
      <path d="M18 9.6 8.4 17c-1 .8-.6 2.2.6 2.4l8 1.2ZM30 9.6l9.6 7.4c1 .8.6 2.2-.6 2.4l-8 1.2Z" fill="#f09c90" />
      <path d="M24 3.6c6 5 9.2 11.6 9.2 19.4 0 4.2-1 7.4-3 9.6H17.8c-2-2.2-3-5.4-3-9.6 0-7.8 3.2-14.4 9.2-19.4Z" fill="#f6b9ae" />
      <Eye x={19.8} y={23.8} />
      <Eye x={28.2} y={23.8} />
      <path d="M22.6 27.4c.9 1.1 1.9 1.1 2.8 0" strokeWidth={1.8} />
      <Shine d="M19.4 15c.6-1.8 1.4-3.4 2.4-4.8" />
    </>
  ),
  octopus: (
    <>
      <path
        d="M24 5.4c8.8 0 14.6 5.8 14.6 13.4 0 3.6-1.4 6.4-1.2 9 .2 3 5.6 3 6 7 .2 3.2-3 5-5.8 3.8-2.2-1-2.8-3.2-4.4-3.2-2 0-1.4 6.2-5 6.2-2.2 0-3-2.6-4.2-2.6s-2 2.6-4.2 2.6c-3.6 0-3-6.2-5-6.2-1.6 0-2.2 2.2-4.4 3.2-2.8 1.2-6-.6-5.8-3.8.4-4 5.8-4 6-7 .2-2.6-1.2-5.4-1.2-9C9.4 11.2 15.2 5.4 24 5.4Z"
        fill="#e8695a"
      />
      <path d="M9.4 34.8v.1M38.6 34.8v.1M19 36.4v.1M29 36.4v.1" stroke="#ffc2b5" strokeWidth={3} />
      <Eye x={18} y={20} r={2.2} />
      <Eye x={30} y={20} r={2.2} />
      <ellipse cx="24" cy="25.6" rx="2.4" ry="2" fill="#ffc2b5" strokeWidth={2} />
      <Blush x={14.2} y={24.8} />
      <Blush x={33.8} y={24.8} />
      <Shine d="M15 13.4c1.2-1.8 2.8-3 4.8-3.6" />
    </>
  ),
  pufferfish: (
    <>
      <path d={SPIKES} fill="#f0b53c" strokeWidth={1.9} />
      <path d="M8.8 24.4c-3-3.2-5.8-3.6-7.2-1.4 1 3.4 3.6 5 7.4 4.4ZM39.2 24.4c3-3.2 5.8-3.6 7.2-1.4-1 3.4-3.6 5-7.4 4.4Z" fill="#f0b53c" strokeWidth={2.2} />
      <circle cx="24" cy="25" r="15" fill={GOLD} />
      <path d="M10.2 27c8.8 3.4 18.8 3.4 27.6 0-1 7.4-6.6 12-13.8 12s-12.8-4.6-13.8-12Z" fill="#fffaf0" stroke="none" />
      <path d="M17.6 14.6v.1M24 12.8v.1M30.4 14.6v.1M21 17.2v.1M27 17.2v.1" stroke="#c98424" strokeWidth={2.8} />
      <Eye x={16.6} y={23} r={2.3} />
      <Eye x={31.4} y={23} r={2.3} />
      <ellipse cx="24" cy="27.6" rx="3" ry="2.1" fill="#f3a6b8" strokeWidth={2} />
      <Blush x={13.6} y={28} />
      <Blush x={34.4} y={28} />
    </>
  ),
  bearDoll: (
    <>
      <BearDoll color="#dba56e" belly="#fbead3" />
      <Ribbon color="#e8695a" />
    </>
  ),
  rabbitDoll: (
    <>
      <DollBody color="#fde3ea" belly="#ffffff" />
      <path d="M17.8 13.4C13.4 8.6 12.6 3.4 15.4 2.4c3-.8 6 3.6 6.6 9.8ZM30.2 13.4c4.4-4.8 5.2-10 2.4-11-3-.8-6 3.6-6.6 9.8Z" fill="#fde3ea" />
      <path d="M18.4 10.2c-1.6-2.2-2.2-4-1.8-4.8M29.6 10.2c1.6-2.2 2.2-4 1.8-4.8" stroke="#f3a6b8" strokeWidth={2.4} />
      <path d="M24 10.6c8 0 13 4.2 13 9.8s-5 9.6-13 9.6-13-4-13-9.6 5-9.8 13-9.8Z" fill="#fde3ea" />
      <Eye x={17.8} y={20} />
      <Eye x={30.2} y={20} />
      <path d="M22.6 22.6h2.8L24 24.2Z" fill="#e8695a" strokeWidth={1.4} />
      <path d="M21.8 25.4c.8 1 1.6 1 2.2-.8.6 1.8 1.4 1.8 2.2.8" strokeWidth={1.7} />
      <Blush x={14.6} y={24.2} />
      <Blush x={33.4} y={24.2} />
      <Ribbon color="#8fb4e3" />
    </>
  ),
  duckDoll: (
    <>
      <path d="M14.6 42.4c-2.6.2-4.4-.4-5.4-1.8 1.6-1.6 3.8-2.2 6.4-1.6M33.4 42.4c2.6.2 4.4-.4 5.4-1.8-1.6-1.6-3.8-2.2-6.4-1.6" fill="#f59a3e" />
      <path d="M24 24.4c9 0 14.4 4 14.4 9.6S33 42.6 24 42.6 9.6 39.6 9.6 34 15 24.4 24 24.4Z" fill="#ffdf73" />
      <path d="M10.8 29.4c-3.6 0-6 1.8-6.4 4.6 2.8 2 6.4 1.8 9-.6M37.2 29.4c3.6 0 6 1.8 6.4 4.6-2.8 2-6.4 1.8-9-.6" fill="#f9c94a" />
      <path d="M22.6 7.6c-1.6-1.8-1.6-3.4-.2-4.6M25 7.4c0-2 .8-3.2 2.6-3.8" strokeWidth={2.2} />
      <path d="M24 7c7.4 0 12.4 4.6 12.4 10.8S31.4 28.6 24 28.6s-12.4-4.6-12.4-10.8S16.6 7 24 7Z" fill="#ffdf73" />
      <Eye x={17.8} y={16.6} r={2} />
      <Eye x={30.2} y={16.6} r={2} />
      <path d="M17 21.4c2.6-3.6 11.4-3.6 14 0-1.4 5-12.6 5-14 0Z" fill="#f59a3e" strokeWidth={2.1} />
      <path d="M18.6 21.6c3.4 1 7.4 1 10.8 0" strokeWidth={1.5} />
      <Blush x={14.8} y={20.8} />
      <Blush x={33.2} y={20.8} />
    </>
  ),
  crownBearDoll: (
    <>
      <path d="M14 28.6 4.6 42.4c12.6 2.6 26.2 2.6 38.8 0L34 28.6Z" fill="#d6455d" />
      <g transform="translate(1.9 3.2) scale(.92)">
        <BearDoll color="#fff3df" belly="#ffdcb0" />
        <Ribbon color={GOLD} />
      </g>
      <path d="M15.4 12 13.8 3.4l5.6 3.6L24 1.8 28.6 7l5.6-3.6-1.6 8.6c-5.4 1.5-11.8 1.5-17.2 0Z" fill={GOLD} strokeWidth={2.3} />
      <circle cx="24" cy="9" r="1.7" fill="#e8695a" stroke="none" />
    </>
  ),
};

export const FindArt = ({ id, className }: IIconProps & { id: TFindId }) => <Doodle className={className}>{ART[id]}</Doodle>;

/** 줍도감. 조개를 붙인 초록 도감 */
export const FindBookIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M12.6 34.6h26.2v6.6H12.6c-2 0-3.4-1.4-3.4-3.2s1.4-3.4 3.4-3.4Z" fill="#fffaf0" />
    <path d="M12.8 6.6h23.4c1.6 0 2.6 1 2.6 2.6v25.4H12.6c-2 0-3.4 1.4-3.4 3.2V10.2c0-2.2 1.4-3.6 3.6-3.6Z" fill="#8fcf9a" />
    <path d="M15 7v27.4" strokeWidth={2} />
    <path d="M25.4 28.4c-5-.8-7.6-4.6-7-8 .4-2.2 2.6-2.4 3.8-3.6 1.2-1.6 3.4-1 5-2 1.6 1 3.8.4 5 2 1.2 1.2 3.4 1.4 3.8 3.6.6 3.4-2 7.2-7 8Z" fill="#f7b2c4" strokeWidth={2.2} />
    <path d="M27.2 26v-7.2M24.8 25.6l-2.4-5M29.6 25.6l2.4-5" stroke="#e07d9a" strokeWidth={1.7} />
  </Doodle>
);

/** 아직 아무것도 줍지 않은 빈 바구니 */
export const EmptyBasketIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M12.4 22.4C12.6 12.6 17 7 24 7s11.4 5.6 11.6 15.4" strokeWidth={6.4} />
    <path d="M12.4 22.4C12.6 12.6 17 7 24 7s11.4 5.6 11.6 15.4" stroke="#d9a86c" strokeWidth={2.4} />
    <path d="M8.6 24.4h30.8c-.6 6.4-1.8 11.4-3.8 15.2-7.6 1.6-15.6 1.6-23.2 0-2-3.8-3.2-8.8-3.8-15.2Z" fill="#e2b57c" />
    <path d="M10 30.2c9.2 1.6 18.8 1.6 28 0M11.6 35.4c8.2 1.4 16.6 1.4 24.8 0M17.6 25.6l1.4 14.4M24 25.8v14.8M30.4 25.6 29 40" stroke="#a8743f" strokeWidth={2} />
    <path d="M6.8 20.8h34.4c1 0 1.6.6 1.6 1.6v2.4c0 1-.6 1.6-1.6 1.6H6.8c-1 0-1.6-.6-1.6-1.6v-2.4c0-1 .6-1.6 1.6-1.6Z" fill="#f0cb98" />
  </Doodle>
);

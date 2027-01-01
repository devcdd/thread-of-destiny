import type { ReactNode } from "react";
import { INK } from "@/features/pet/components/PetIcons";
import type { TFindId } from "@/features/pet/meet/finds";
import { Blush, Eye, Glint, GOLD, Shine } from "./findBits";

/** 시장의 인형과 놀이공원의 경품 */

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

/** 바람개비의 접은 날개 하나. 축은 (24, 19)다 */
const VANE = "M24 19V3.6c6.4 1 10.2 5.2 10 11.4Z";

/** 뿅망치의 한쪽 머리. 안쪽부터 주름 두 겹이다 */
const BELLOWS =
  "M12 8h3.6v15.2H12c-1.2 0-1.8-.8-1.8-1.8V9.8C10.2 8.8 10.8 8 12 8ZM6.6 6.4h2.2c1.2 0 2 .8 2 2v14.4c0 1.2-.8 2-2 2H6.6c-1.2 0-2-.8-2-2V8.4c0-1.2.8-2 2-2Z";

const TROPHY_HANDLES = "M13.4 10.4H6.2c-.4 7 3 11.4 9.2 12M34.6 10.4h7.2c.4 7-3 11.4-9.2 12";

export const TOWN_ART = {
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
  lollipop: (
    <>
      <path d="M24 30v14.4" strokeWidth={6.2} />
      <path d="M24 30v14.2" stroke="#fffaf0" strokeWidth={2.6} />
      <circle cx="24" cy="18" r="14.6" fill="#ffb3c6" />
      <path d="M24 18.4c-.4-2.2 3.2-2.6 3.8.2.6 3.6-4.6 5.6-7.8 2.6-3.6-3.8-.6-10 5-10 6.4 0 10.2 6 8.2 11.4-1.6 4.4-6 6.6-10.6 5.8" stroke="#e8597d" strokeWidth={3} />
      <Shine d="M13.4 14c.8-2.2 2.2-3.8 4-4.8" />
      <path d="M24 35.6c-3.6-3.8-8.2-4.4-8.4-.6-.2 4 4.8 4.2 8.4.6Zm0 0c3.6-3.8 8.2-4.4 8.4-.6.2 4-4.8 4.2-8.4.6Z" fill="#8fb4e3" strokeWidth={2.1} />
      <circle cx="24" cy="35.4" r="1.8" fill="#8fb4e3" strokeWidth={1.8} />
    </>
  ),
  pinwheel: (
    <>
      <path d="M24 20v24.4" strokeWidth={6} />
      <path d="M24 20v24.2" stroke="#d9a86c" strokeWidth={2.4} />
      {["#e8695a", GOLD, "#8fcf9a", "#8fb4e3"].map((color, i) => (
        <path key={color} d={VANE} transform={`rotate(${i * 90 + 8} 24 19)`} fill={color} strokeWidth={2.3} />
      ))}
      <circle cx="24" cy="19" r="2.8" fill="#fffaf0" strokeWidth={2} />
    </>
  ),
  toyHammer: (
    <>
      <g transform="translate(5.6 2.6) scale(.84) rotate(-32 24 24)">
        <path d="M20.6 22h6.8v19c0 2-1.4 3.4-3.4 3.4s-3.4-1.4-3.4-3.4Z" fill={GOLD} />
        <path d="M15.4 9.4h17.2v12.4H15.4Z" fill={GOLD} />
        <path d={BELLOWS} fill="#e8695a" strokeWidth={2.2} />
        <path d={BELLOWS} transform="matrix(-1 0 0 1 48 0)" fill="#e8695a" strokeWidth={2.2} />
        <path d="M19.4 13h9.2" stroke="#fffbe0" strokeWidth={2.4} />
      </g>
      <path d="M7.4 34.4l-3 2.4M11.6 37.4l-1.2 3.6M5.2 30.4H2" strokeWidth={2.3} />
    </>
  ),
  trophy: (
    <>
      <path d={TROPHY_HANDLES} strokeWidth={6} />
      <path d={TROPHY_HANDLES} stroke="#f0a63c" strokeWidth={2.2} />
      <path d="M21 25h6l1.4 9h-8.8Z" fill="#f0a63c" />
      <path d="M12 5.6h24c.4 12.6-3.6 21-12 22-8.4-1-12.4-9.4-12-22Z" fill={GOLD} />
      <path d="M24 9.6l2 4 4.4.6-3.2 3.1.8 4.4-4-2.1-4 2.1.8-4.4-3.2-3.1 4.4-.6Z" fill="#fffbe0" strokeWidth={1.9} />
      <path d="M15.8 9.4c0 3 .4 5.6 1.2 8" stroke="#fffbe0" strokeWidth={2.2} />
      <path d="M14.4 33.8h19.2c1 0 1.6.6 1.6 1.6v6c0 1-.6 1.6-1.6 1.6H14.4c-1 0-1.6-.6-1.6-1.6v-6c0-1 .6-1.6 1.6-1.6Z" fill="#8c5f3e" />
      <path d="M19.6 38.4h8.8" stroke={GOLD} strokeWidth={2.6} />
      <Glint x={41.4} y={30.4} k={1.1} />
      <Glint x={6.6} y={30.8} k={0.9} />
    </>
  ),
} satisfies Partial<Record<TFindId, ReactNode>>;

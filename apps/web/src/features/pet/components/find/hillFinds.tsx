import type { ReactNode } from "react";
import type { TFindId } from "@/features/pet/meet/finds";
import { Blush, Eye, Glint, GOLD, LEAF } from "./findBits";

/** 캠핑장의 곤충과 전망대에서 본 것, 눈밭에서 나온 것, 온천의 달걀 */

/** 어두운 얼굴에 그리는 흰자 있는 눈 */
const BrightEye = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <>
    <circle cx={x} cy={y} r={r} fill="#ffffff" stroke="none" />
    <Eye x={x} y={y + 0.2} r={r * 0.62} />
  </>
);

/** 왼쪽에 그린 것을 오른쪽에도 뒤집어 그린다 */
const Mirrored = ({ children }: { children: ReactNode }) => (
  <>
    {children}
    <g transform="matrix(-1 0 0 1 48 0)">{children}</g>
  </>
);

/** 토성 고리의 앞쪽. 몸을 그린 뒤에 한 번 더 그려야 고리가 몸을 두른다 */
const RING_FRONT = "M3 24c0 4.2 9.4 7.6 21 7.6S45 28.2 45 24";

const SNOW_ARMS = [0, 60, 120, 180, 240, 300].map(turn => <path key={turn} d="M24 24V4.8M24 12.4l-5-4.6M24 12.4l5-4.6M24 18.6l-3.6-3.2M24 18.6l3.6-3.2" transform={`rotate(${turn} 24 24)`} />);

const EGG = "M24 4.4c8 0 14 10.8 14 21.2C38 36.4 32 43 24 43s-14-6.6-14-17.4C10 15.2 16 4.4 24 4.4Z";
const YOLK = "#f9a83a";
const SHELL = "#f3d9b6";

export const HILL_ART = {
  moth: (
    <>
      <Mirrored>
        <path d="M22.6 26.4c-7.2-.6-12.8 3-12.8 9 0 2.2 1 4 2.6 5.2 5.4.4 9.8-4 10.8-10.6Z" fill="#d9b584" />
        <path d="M22.8 21.4C18.4 11.4 9.4 7 2.8 10.2 2.6 20.2 9.8 28.8 22.8 28.4Z" fill="#f0deb9" />
        <circle cx="11.8" cy="18" r="3.4" fill="#a8743f" strokeWidth={2} />
        <path d="M21.8 11.2C20.6 7 17.8 4.6 14 4.2" strokeWidth={2.4} />
        <path d="M19.6 6.8 17 8.6M16.6 5l-2.2 2.2" strokeWidth={1.8} />
      </Mirrored>
      <path d="M24 18.6c3.2 0 4.8 3.6 4.8 9 0 6-1.8 11.4-4.8 11.4s-4.8-5.4-4.8-11.4c0-5.4 1.6-9 4.8-9Z" fill="#fff6e4" />
      <path d="M20 28.6h8M20.8 33.4h6.4" stroke="#c9a06c" strokeWidth={2} />
      <circle cx="24" cy="15.8" r="6.4" fill="#fff6e4" />
      <Eye x={21.4} y={15.4} r={1.7} />
      <Eye x={26.6} y={15.4} r={1.7} />
      <path d="M23.2 18.2c.5.6 1.1.6 1.6 0" strokeWidth={1.5} />
    </>
  ),
  ladybug: (
    <g transform="rotate(14 24 24)">
      <Mirrored>
        <path d="M10.4 23.6 5 20.4M8.8 30.4h-6M11.2 37l-5 3.2" strokeWidth={2.6} />
        <path d="M20.4 7.4c-.6-3-2.4-4.8-5.2-5.2" strokeWidth={2.3} />
      </Mirrored>
      <path d="M12.6 18C12.4 10.6 17 6 24 6s11.6 4.6 11.4 12Z" fill="#4d3f3e" />
      <path d="M24 13.4c9.4 0 16 6.8 16 15.2S33.4 44 24 44 8 37 8 28.6s6.6-15.2 16-15.2Z" fill="#ec6a58" />
      <path d="M24 14v29.6" strokeWidth={2.4} />
      <Mirrored>
        <path d="M17.6 21.6v.1" strokeWidth={6} />
        <path d="M13.8 30.4v.1M19.4 36.4v.1" strokeWidth={5.4} />
        <BrightEye x={19} y={10.6} r={2.5} />
      </Mirrored>
      <path d="M12 25c.6-2.2 1.4-3.8 2.6-5" stroke="#ffc2b5" strokeWidth={2.2} />
    </g>
  ),
  rhinoBeetle: (
    <>
      <Mirrored>
        <path d="M13 27.4 6.6 24l-3 2.4M12 33.2l-7.2 1.2-2 3M14.4 39l-5 3.8.2 2.8" strokeWidth={2.6} />
      </Mirrored>
      <path d="M21.6 15.6v-4.8C16.8 10 13.2 6.8 12.6 1.8c3.6 2.8 7.2 3.8 11.4 3.6 4.2.2 7.8-.8 11.4-3.6-.6 5-4.2 8.2-9 9v4.8Z" fill="#7a4a30" />
      <path d="M24 21c8.6 0 13 4.6 13 11.4s-5.2 13-13 13-13-6.2-13-13S15.4 21 24 21Z" fill="#9a5f3c" />
      <path d="M24 24v21" strokeWidth={2.2} />
      <path d="M15.4 31c.2-1.8 1-3.4 2.2-4.6" stroke="#dba982" strokeWidth={2.4} />
      <path d="M13.6 24.2c-1-6.6 3.4-10.8 10.4-10.8s11.4 4.2 10.4 10.8c-5.8 2.6-15 2.6-20.8 0Z" fill="#7a4a30" />
      <Mirrored>
        <BrightEye x={19} y={19} r={2.8} />
      </Mirrored>
      <path d="M22.8 22c.8.8 1.6.8 2.4 0" strokeWidth={1.7} />
    </>
  ),
  firefly: (
    <>
      <circle cx="24" cy="35" r="12.4" fill="#f2ffa8" stroke="none" />
      <Mirrored>
        <path d="M8.6 35.4H4.8M11 43l-2.8 2.2" stroke="#c3d646" strokeWidth={2.4} />
        <path d="M21 21.6C14.2 15.4 6.4 16.2 3 21.4c3.6 6 11.6 7.4 18.4 3.6Z" fill="#d6ebf7" strokeWidth={2.3} />
        <path d="M20.2 7.4c-.8-2.8-2.8-4.4-5.6-4.6" strokeWidth={2.3} />
      </Mirrored>
      <path d="M24 21c5.4 0 8.2 4.4 8.2 10.4 0 6.8-3.4 12.4-8.2 12.4s-8.2-5.6-8.2-12.4C15.8 25.4 18.6 21 24 21Z" fill="#e6fb5a" />
      <path d="M21 38.4c.6 1 1.4 1.6 2.4 1.8" stroke="#ffffff" strokeWidth={2.2} />
      <path d="M15.8 31.8c0-6.4 2.8-10.8 8.2-10.8s8.2 4.4 8.2 10.8c-5 2.4-11.4 2.4-16.4 0Z" fill="#5a4a48" />
      <path d="M16.8 22c4.4-2.8 10-2.8 14.4 0 .6 1.4.8 2.8.8 4.4-5 1.6-11 1.6-16 0 0-1.6.2-3 .8-4.4Z" fill="#e8695a" strokeWidth={2.2} />
      <circle cx="24" cy="14" r="8.4" fill="#5a4a48" />
      <Mirrored>
        <BrightEye x={20.6} y={13.6} r={2.8} />
      </Mirrored>
      <path d="M22.8 17.8c.8.8 1.6.8 2.4 0" stroke="#ffffff" strokeWidth={1.6} />
    </>
  ),
  airplane: (
    <g transform="rotate(-16 24 24)">
      <path d="M26.6 18.4 19.8 8.6h5.4l10 10Z" fill="#6a9bd1" strokeWidth={2.3} />
      <path d="M8.4 22.4 3.2 11h6.2l7.6 8.4Z" fill="#6a9bd1" />
      <path d="M4 24.6c.8-3.8 5-6.8 11.6-6.8h16.6c6.6 0 11.2 3.2 12.4 8-1.6 4.2-6 6.8-12.4 6.8H16.4C9.6 32.6 4.6 29.6 4 24.6Z" fill="#ffffff" />
      <path d="M5.8 28.2c12.4 1.4 25 1.4 37.4 0-2.4 2.9-6 4.4-11 4.4H16.4c-4.8 0-8.6-1.6-10.6-4.4Z" fill="#e8695a" strokeWidth={2} />
      <path d="M36.4 18.4c3.6.8 6.2 2.6 7.6 5.4h-7.6Z" fill="#8fd0ea" strokeWidth={2.1} />
      <path d="M16.4 23.4v.1M22.8 23.4v.1M29.2 23.4v.1" strokeWidth={5.2} />
      <path d="M16.4 23.4v.1M22.8 23.4v.1M29.2 23.4v.1" stroke="#8fd0ea" strokeWidth={2.4} />
      <path d="M18.8 28.8h11l-9.6 12.8h-6.4Z" fill="#6a9bd1" />
    </g>
  ),
  hotAirBalloon: (
    <>
      <path d="M18.6 33.6l1.2 6M29.4 33.6l-1.2 6" strokeWidth={2.2} />
      <path d="M24 2.8c10 0 16.6 6.8 16.6 15 0 6.8-5.2 11.4-10.8 16.4H18.2c-5.6-5-10.8-9.6-10.8-16.4 0-8.2 6.6-15 16.6-15Z" fill="#e8695a" />
      <path d="M24 2.8c5.2 3 7.6 8.4 7.6 15 0 6-2 11.4-4.2 16.4h-6.8c-2.2-5-4.2-10.4-4.2-16.4 0-6.6 2.4-12 7.6-15Z" fill="#fff3df" strokeWidth={2.3} />
      <path d="M12 15.6c.4-2.2 1.4-4 2.8-5.4" stroke="#ffc2b5" strokeWidth={2.4} />
      <path d="M18 38.6h12l-1.2 7.2h-9.6Z" fill="#d9a86c" />
      <path d="M21.4 42.2h5.2" stroke="#a8743f" strokeWidth={2} />
    </>
  ),
  // 왼쪽이 밝으면 그믐달이라서 뒤집어 그린다.
  crescentMoon: (
    <g transform="matrix(-1 0 0 1 48 0)">
      <path d="M29.8 4.4C17 3.2 7 12.4 7 24s9.8 20.6 22 19.6c4.4-.4 8.2-2.2 11-5.2-9.8-.2-17-6.4-17.2-14.8C22.6 15.8 25.4 9.2 29.8 4.4Z" fill={GOLD} />
      <path d="M11.8 20.6c1.2 1.4 2.8 1.4 4 0" strokeWidth={2} />
      <path d="M15.2 28.6c1 1 2.2 1.1 3.4.4" strokeWidth={1.9} />
      <Blush x={12.6} y={26} />
      <path d="M36.4 11l1.9 3.9 4.3.6-3.1 3 .7 4.3-3.8-2-3.8 2 .7-4.3-3.1-3 4.3-.6Z" fill="#fff6c9" strokeWidth={2} />
      <path d="M32.6 28.6v.1M41.4 29.8v.1" stroke="#f0b53c" strokeWidth={3.4} />
    </g>
  ),
  saturn: (
    <>
      <g transform="rotate(-22 24 24)">
        <ellipse cx="24" cy="24" rx="21" ry="7.6" strokeWidth={7.4} />
        <ellipse cx="24" cy="24" rx="21" ry="7.6" stroke="#c9b4f2" strokeWidth={3} />
        <circle cx="24" cy="24" r="13" fill="#f5c98c" />
        <path d="M13 18.4c7 2 15 2 22 0" stroke="#dd9a5a" strokeWidth={2.4} />
        <path d="M16 15.6c1-1.2 2.2-2 3.6-2.6" stroke="#fff0d6" strokeWidth={2.4} />
        <path d={RING_FRONT} strokeWidth={7.4} />
        <path d={RING_FRONT} stroke="#c9b4f2" strokeWidth={3} />
      </g>
      <path d="M8.6 8.8v.1M40.6 39.6v.1" stroke="#f0b53c" strokeWidth={3.6} />
      <path d="M38.6 5.6v.1M8.8 42v.1" stroke="#f0b53c" strokeWidth={2.6} />
    </>
  ),
  ufo: (
    <>
      <path d="M16.8 31 9.6 44.8h28.8L31.2 31Z" fill="#fff3a8" strokeWidth={2.2} />
      <path d="M13.8 21C13.6 11.6 17.8 5.4 24 5.4S34.4 11.6 34.2 21Z" fill="#d3eefa" />
      <path d="M24 10.4c4 0 6.2 2.4 6.2 5.6 0 2-.8 3.8-2 5h-8.4c-1.2-1.2-2-3-2-5 0-3.2 2.2-5.6 6.2-5.6Z" fill="#a6dc86" strokeWidth={2.1} />
      <Eye x={21.4} y={15.8} r={1.8} />
      <Eye x={26.6} y={15.8} r={1.8} />
      <path d="M3.6 25.6c0-4 9.2-6.8 20.4-6.8s20.4 2.8 20.4 6.8-9.2 8-20.4 8-20.4-4-20.4-8Z" fill="#b9a4e6" />
      <path d="M10.4 26v.1M19.2 28.6v.1M28.8 28.6v.1M37.6 26v.1" strokeWidth={6.2} />
      <path d="M10.4 26v.1M19.2 28.6v.1M28.8 28.6v.1M37.6 26v.1" stroke={GOLD} strokeWidth={3} />
      <Glint x={41} y={10.6} k={1.15} />
      <Glint x={6.8} y={12.8} k={0.9} />
    </>
  ),
  snowflake: (
    <>
      <g strokeWidth={6.6}>{SNOW_ARMS}</g>
      <g stroke="#a9dcf5" strokeWidth={3}>
        {SNOW_ARMS}
      </g>
      <circle cx="24" cy="24" r="2.4" fill="#ffffff" stroke="none" />
    </>
  ),
  redMitten: (
    <g transform="rotate(8 24 24)">
      <path d="M12.8 31.6c-2-8.4-1.8-17.2 2-22.8 3.4-4.8 11.4-5.2 14.8-.4 2.2 3.2 3 7 3.2 11 2.2-3.4 5.8-5.2 8.6-3.4 2.8 2 2.2 5.6-.2 8.6-2.6 3.4-5.2 5.6-7.4 7Z" fill="#e8695a" />
      <path d="M22.8 22.8c-3.4-2.4-5-4.2-5-6.2 0-1.8 1.2-2.8 2.6-2.8 1 0 1.9.6 2.4 1.6.5-1 1.4-1.6 2.4-1.6 1.4 0 2.6 1 2.6 2.8 0 2-1.6 3.8-5 6.2Z" fill="#fffaf0" strokeWidth={1.9} />
      <path d="M12.2 30.8h22.4c1.8 0 2.8 1 2.8 2.8v6.6c0 1.8-1 2.8-2.8 2.8H12.2c-1.8 0-2.8-1-2.8-2.8v-6.6c0-1.8 1-2.8 2.8-2.8Z" fill="#fffaf0" />
      <path d="M15.8 34.6v4.8M21 34.6v4.8M26 34.6v4.8M31.2 34.6v4.8" stroke="#dcc7ab" strokeWidth={2.2} />
    </g>
  ),
  carrot: (
    <g transform="rotate(38 24 24)">
      <path d="M23.6 15.4C18 13 15 8.8 15 3.6c3.8.6 6.4 2.4 8 5.2-.6-3 .2-5.8 2.4-8 2 2.4 2.6 5.2 1.8 8 1.8-2.4 4.6-3.8 8.2-3.8-.6 5.4-4.6 9.2-11.8 10.4Z" fill={LEAF} />
      <path d="M24.2 46.6c-6.2-7.6-10.4-15.8-10.4-22.8 0-5.2 4.2-8.4 10.2-8.4s10.2 3.2 10.2 8.4c0 7-3.8 15.2-10 22.8Z" fill="#f59a3e" />
      <path d="M14.4 24.8H20M33.6 29.8h-5.8M18.4 35.4h4.8" stroke="#cf6c1c" strokeWidth={2.3} />
      <path d="M18.2 20.8c.6-1 1.6-1.6 2.8-1.8" stroke="#ffe0b8" strokeWidth={2.4} />
    </g>
  ),
  iceGem: (
    <>
      <path d="M13 8.4h22l9 11.4L24 44 4 19.8Z" fill="#8fd0ea" />
      <path d="M13 8.4h11l-7 11.4H4Z" fill="#d9f2fc" strokeWidth={2.2} />
      <path d="M17 19.8h14L24 44Z" fill="#bfe6f7" strokeWidth={2.2} />
      <path d="M24 8.4l7 11.4h13" strokeWidth={2.2} />
      <Glint x={40.8} y={7.4} k={1.15} />
      <Glint x={8} y={36.6} k={0.95} />
    </>
  ),
  boiledEgg: (
    <>
      <path d={EGG} fill="#ffffff" />
      <path d="M17 18.4c.8-3.2 2.2-5.8 4-7.8" stroke="#dfe3ea" strokeWidth={2.6} />
      <path d="M9.8 26.4l5-3.4 3.4 4.6 5.4-5 4.4 5 4.8-4.4 5.4 3.4C37.8 36.6 32 43.2 24 43.2S10.4 36.4 9.8 26.4Z" fill={SHELL} />
      <path d="M15.6 33.4c.8 2 2 3.6 3.6 4.8" stroke="#fff6e4" strokeWidth={2.4} />
      <path d="M40.6 38.6l3.4-1 .8 3.8-3.8.6ZM4.6 40.8l3-2 1.6 3.2-3 1.4Z" fill={SHELL} strokeWidth={2} />
    </>
  ),
  roastedEgg: (
    <g transform="rotate(-16 24 24)">
      <path d={EGG} fill="#b5794c" />
      <path d="M24.4 14.6l4.4 3.2 4.2-1.6 2.8 5-2.8 4 .8 5-5 1.8-4.6-3.4-3.6 1-1.4-5.4 2.4-3.2-.8-4.2Z" fill="#f0d5ae" strokeWidth={2.1} />
      <path d="M20.8 28 15 31M24.2 29.8l-1.6 7.6M28.8 31.6l1.6 5.6" strokeWidth={2} />
      <path d="M14.8 20.8c.8-3.4 2.2-6.2 4-8.4" stroke="#e6bd94" strokeWidth={2.6} />
    </g>
  ),
  softEgg: (
    <g transform="rotate(10 24 24)">
      <path d={EGG} fill="#ffffff" />
      <path d="M24 16.4c5.8 0 10 4.2 10 9.4 0 3.4-1.4 5-1.6 8-.2 3.4.4 9.6-2.8 9.6-3 0-2.2-4.8-3.4-7-.6-1-1.4-.8-2.8-1-5.4-.6-9.4-4.4-9.4-9.6 0-5.2 4.2-9.4 10-9.4Z" fill={YOLK} />
      <path d="M18.2 25c.4-2.2 1.8-3.8 3.8-4.4" stroke="#fff0c9" strokeWidth={2.6} />
    </g>
  ),
  heartEgg: (
    <>
      <path d={EGG} fill="#ffffff" />
      <path d="M24 38.4c-7-4.6-10.4-8.2-10.4-12.6 0-3.4 2.4-5.8 5.4-5.8 2.2 0 4 1.2 5 3.2 1-2 2.8-3.2 5-3.2 3 0 5.4 2.4 5.4 5.8 0 4.4-3.4 8-10.4 12.6Z" fill={YOLK} />
      <path d="M17 26c.1-1.6 1-2.7 2.4-2.9" stroke="#fff0c9" strokeWidth={2.4} />
      <path d="M17.6 14.6c1-2 2.2-3.6 3.6-4.8" stroke="#dfe3ea" strokeWidth={2.4} />
      <Glint x={40.4} y={9.4} k={1.15} />
      <Glint x={7.4} y={39.4} k={0.95} />
    </>
  ),
} satisfies Partial<Record<TFindId, ReactNode>>;

import type { ReactNode } from "react";
import { frondPath } from "./frond";
import type { TOutdoorId } from "./venueIds";

/**
 * 만나기 바깥 장소에 놓는 그림 조각. 방 가구처럼 손그림 선으로 읽어 canvas에 그린다(ink.ts).
 * 조각마다 바닥에 닿는 가운데가 (0, 0)이고 위쪽이 음수다. 따로 움직이는 부분은 data-part로 이름을 단다
 */

const WOOD = "#c9966b";
const WOOD_LIGHT = "#dcae86";
const TRUNK = "#b98a62";
const LEAF = "#9ccf9a";
const LEAF_DARK = "#8cc68f";
const STEM = "#5f9a5c";
const CREAM = "#fff6ec";
export const STONE = "#c5cad6";
const STONE_LIGHT = "#d9dde6";
const WATER = "#a9dcf0";
export const CORAL = "#e8695a";
const PINK = "#f7b2c4";
const BLUE = "#8fb4e3";
export const YELLOW = "#f6cf5f";
const LAVENDER = "#b9a4e6";
const GOLD = "#f2c14e";

export const LAMP_GLASS_Y = -206;

/** 가로등. 밤에는 유리 자리에 빛을 얹는다 */
/** 가로등. 밤에는 유리 자리에 빛을 얹는다 */
export const Lamp = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-19 1 C-19 -7 19 -7 19 1 C12 4 -12 4 -19 1 Z" fill="#7b86a3" strokeWidth={2.4} />
    <path d="M-13 -3 C-12 -14 -7 -16 -7 -28 H7 C7 -16 12 -14 13 -3 C6 0 -6 0 -13 -3 Z" fill="#69738f" />
    <path d="M-4.6 -28 L-3.6 -182 H3.6 L4.6 -28 Z" fill="#7b86a3" />
    <path d="M-1.4 -34 L-1 -176" stroke="#b9c3da" strokeWidth={1.8} strokeOpacity={0.8} />
    <path d="M-9 -28 h18 M-7 -34 h14 M-7 -148 h14 M-8 -182 h16" strokeWidth={6.4} />
    <path d="M-9 -28 h18 M-7 -34 h14 M-7 -148 h14 M-8 -182 h16" stroke="#9aa6c4" strokeWidth={3.4} />
    <path d="M-5 -148 C-16 -146 -26 -152 -24 -161 C-22 -168 -13 -166 -14 -160 M5 -148 C16 -146 26 -152 24 -161 C22 -168 13 -166 14 -160" strokeWidth={5.4} />
    <path d="M-5 -148 C-16 -146 -26 -152 -24 -161 C-22 -168 -13 -166 -14 -160 M5 -148 C16 -146 26 -152 24 -161 C22 -168 13 -166 14 -160" stroke="#8b96b4" strokeWidth={2.6} />
    <path d="M-12 -184 H12 L15 -190 H-15 Z" fill="#69738f" strokeWidth={2.2} />
    <path d="M-14 -190 C-22 -204 -21 -214 -17 -224 H17 C21 -214 22 -204 14 -190 Z" fill={isLit ? "#ffe9a8" : "#eef6fc"} />
    <path d="M-5 -196 C-6 -206 6 -206 5 -196 Z" fill={isLit ? "#fffbe0" : "#f7e3a6"} strokeWidth={1.6} />
    <path d="M-7 -191 C-10 -204 -10 -214 -8 -223 M7 -191 C10 -204 10 -214 8 -223" strokeWidth={2} strokeOpacity={0.55} />
    <path d="M-13.6 -203 C-14.4 -209 -13.6 -215 -12.4 -219" stroke="#ffffff" strokeWidth={3} strokeOpacity={0.9} />
    <path d="M-27 -223 C-26 -229 -18 -230 -15 -236 C-11 -246 11 -246 15 -236 C18 -230 26 -229 27 -223 C14 -219 -14 -219 -27 -223 Z" fill="#55607c" />
    <path d="M-13 -234 C-9 -240 -4 -241.6 1 -241.6" stroke="#a9b5d2" strokeWidth={2.4} />
    <path d="M0 -244 V-251" strokeWidth={4.4} />
    <circle cx="0" cy="-253" r="4.4" fill={GOLD} strokeWidth={2} />
  </>
);

/** 땅에 내려놓은 손잡이 등불의 불꽃 높이 */
export const LANTERN_FLAME_Y = -24;

export const GroundLantern = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-14 -47 C-17 -76 17 -76 14 -47" stroke="#6b4c3c" strokeWidth={3.4} />
    <path d="M-12 -8 C-18 -18 -18 -32 -11 -41 L11 -41 C18 -32 18 -18 12 -8 Z" fill={isLit ? "#ffe39a" : "#dcecf4"} strokeWidth={2} />
    <path d="M-5 -8 C-6 -14 -5 -18 -4.5 -19 C-2 -20 2 -20 4.5 -19 C5 -18 6 -14 5 -8 Z" fill="#fff6e8" strokeWidth={1.7} />
    <path d="M0 -19 v-3" strokeWidth={1.6} />
    {isLit && <path d="M0 -37 C8 -28 7 -20 0 -19 C-7 -20 -8 -28 0 -37 Z" fill="#ff9d4a" strokeWidth={1.5} />}
    {isLit && <path d="M0 -30 C4 -25 3 -21 0 -20.5 C-3 -21 -4 -25 0 -30 Z" fill="#ffe27a" stroke="none" />}
    <path d="M-10.5 -30 C-12 -24 -11.5 -17 -9.5 -13" stroke="#ffffff" strokeWidth={2.6} strokeOpacity={0.75} />
    <path d="M-14 -9 C-19 -19 -18 -32 -13 -40 M14 -9 C19 -19 18 -32 13 -40" stroke="#6b4c3c" strokeWidth={2.8} />
    <path d="M-18 1 C-19.5 -5 -17 -9 -12 -9 L12 -9 C17 -9 19.5 -5 18 1 C8 3 -8 3 -18 1 Z" fill="#8a6654" strokeWidth={2} />
    <path d="M-14 -3.5 h28" stroke="#b18a72" strokeWidth={2} />
    <path d="M-16 -39 C-15 -46 -8 -50 -4 -51 C-4 -54 4 -54 4 -51 C8 -50 15 -46 16 -39 C8 -37 -8 -37 -16 -39 Z" fill="#8a6654" strokeWidth={2} />
    <path d="M-10 -44 C-7 -46 -4 -47.5 -1 -48" stroke="#b18a72" strokeWidth={2} />
  </>
);

export const Bench = () => (
  <>
    {[-62, 62].map(x => {
      const side = Math.sign(x);
      const leg = `M${x + side * 5} 0 C${x - side * 6} -8 ${x + side * 7} -22 ${x} -34 V-90 M${x - side * 11} 1 C${x - side * 5} -8 ${x - side * 9} -20 ${x} -33`;
      return (
        <g key={x}>
          <path d={leg} strokeWidth={7.4} />
          <path d={leg} stroke="#6f6a78" strokeWidth={4} />
        </g>
      );
    })}
    {[-94, -78, -62].map((y, index) => (
      <path key={y} d={`M-75 ${y} C-40 ${y - 3} 40 ${y - 3} 75 ${y} C78 ${y + 4} 78 ${y + 9} 75 ${y + 13} C40 ${y + 10} -40 ${y + 10} -75 ${y + 13} C-78 ${y + 9} -78 ${y + 4} -75 ${y} Z`} fill={index % 2 ? WOOD : WOOD_LIGHT} strokeWidth={2.2} />
    ))}
    <path d="M-62 -87 v.1 M62 -87 v.1 M-62 -71 v.1 M62 -71 v.1 M-62 -55 v.1 M62 -55 v.1" stroke="#6f6a78" strokeWidth={4} />
    <path d="M-79 -46 C-40 -49 40 -49 79 -46 L82 -38 C40 -41 -40 -41 -82 -38 Z" fill={WOOD_LIGHT} strokeWidth={2.2} />
    <path d="M-82 -38 C-40 -41 40 -41 82 -38 C84 -35 84 -32 81 -29 C40 -26 -40 -26 -81 -29 C-84 -32 -84 -35 -82 -38 Z" fill={WOOD} strokeWidth={2.2} />
  </>
);

/** 표지판과 샛길 문에 그리는 가는 곳의 그림. 장소 이름과 같다 */
export type TSignIcon = TOutdoorId;

/** 표지판에 그리는 장소 그림. 팻말 가운데인 (-4, -127) 둘레에 그린다 */
export const SIGN_ICONS: Record<TSignIcon, ReactNode> = {
  park: (
    <>
      <path d="M-2 -112 v-10" strokeWidth={3} />
      <path d="M-2 -120 C-16 -120 -18 -134 -8 -138 C-8 -148 8 -148 8 -138 C18 -134 14 -120 -2 -120 Z" fill={LEAF} strokeWidth={2.2} />
    </>
  ),
  beach: (
    <>
      <path d="M-18 -120 c5 -7 10 -7 14 0 c5 7 10 7 14 0 M-18 -130 c5 -7 10 -7 14 0 c5 7 10 7 14 0" stroke="#5b9fd0" strokeWidth={3} />
      <circle cx="14" cy="-138" r="5" fill={YELLOW} strokeWidth={2} />
    </>
  ),
  village: (
    <>
      <path d="M-14 -112 v-16 l12 -12 l12 12 v16 Z" fill={CREAM} strokeWidth={2.2} />
      <path d="M-18 -126 l16 -16 l16 16" strokeWidth={2.6} stroke={CORAL} />
    </>
  ),
  market: (
    <>
      <path d="M-18 -126 v14 h24 v-14" fill={CREAM} strokeWidth={2.2} />
      <path d="M-20 -142 h28 l5 12 c-4 5 -9 5 -12 0 c-3 5 -9 5 -13 0 c-3 5 -9 5 -13 0 Z" fill={CORAL} strokeWidth={2.2} />
    </>
  ),
  fair: (
    <>
      <path d="M-6 -128 l-9 17 M-6 -128 l9 17" strokeWidth={2.6} />
      <circle cx="-6" cy="-130" r="12" fill={CREAM} strokeWidth={2.2} />
      <path d="M-6 -142 v24 M-18 -130 h24" strokeWidth={1.8} />
      <circle cx="-6" cy="-142" r="3" fill={CORAL} strokeWidth={1.6} />
      <circle cx="6" cy="-130" r="3" fill={BLUE} strokeWidth={1.6} />
      <circle cx="-18" cy="-130" r="3" fill={YELLOW} strokeWidth={1.6} />
    </>
  ),
  blossom: (
    <>
      {[0, 72, 144, 216, 288].map(turn => (
        <ellipse key={turn} cx="-6" cy="-136" rx="5.4" ry="7" fill={PINK} strokeWidth={1.8} transform={`rotate(${turn} -6 -127)`} />
      ))}
      <circle cx="-6" cy="-127" r="3.6" fill={YELLOW} strokeWidth={1.6} />
    </>
  ),
  farm: (
    <>
      <path d="M-20 -112 v-16 l6 -10 h16 l6 10 v16 Z" fill={CORAL} strokeWidth={2.2} />
      <path d="M-11 -112 v-12 h10 v12 M-11 -124 l10 12 M-1 -124 l-10 12" stroke={CREAM} strokeWidth={2} />
    </>
  ),
  forest: (
    <>
      <path d="M-6 -112 v-8" strokeWidth={3.4} stroke="#8a5f41" />
      <path d="M-6 -146 l9 12 h-5 l9 14 h-26 l9 -14 h-5 Z" fill={LEAF_DARK} strokeWidth={2.2} />
    </>
  ),
  camp: (
    <>
      <path d="M-24 -112 L-6 -144 L12 -112 Z" fill="#f6a94a" strokeWidth={2.2} />
      <path d="M-6 -112 l-6 -12 l6 -10 l6 10 Z" fill={CREAM} strokeWidth={2} />
      <path d="M-9 -146 l6 6" strokeWidth={2} />
    </>
  ),
  lake: (
    <>
      <path d="M-22 -127 c7 -11 18 -11 25 0 c-7 11 -18 11 -25 0 Z" fill={BLUE} strokeWidth={2.2} />
      <path d="M3 -127 l10 -8 v16 Z" fill={BLUE} strokeWidth={2.2} />
      <path d="M-14 -129 v-1" strokeWidth={3} />
    </>
  ),
  lookout: <path d="M-6 -146 l5 11 l12 1 l-9 8 l3 12 l-11 -6 l-11 6 l3 -12 l-9 -8 l12 -1 Z" fill={YELLOW} strokeWidth={2.2} />,
  snow: (
    <>
      <path d="M-6 -144 v34 M-21 -136 l30 18 M-21 -118 l30 -18" stroke="#5b9fd0" strokeWidth={3} />
      <path d="M-10 -140 l4 4 l4 -4 M-10 -114 l4 -4 l4 4" stroke="#5b9fd0" strokeWidth={2} />
    </>
  ),
  spa: (
    <>
      <path d="M-22 -124 c0 16 32 16 32 0 Z" fill={CREAM} strokeWidth={2.2} />
      <path d="M-14 -130 c-3 -4 3 -7 0 -12 M-6 -130 c-3 -4 3 -7 0 -12 M2 -130 c-3 -4 3 -7 0 -12" stroke={CORAL} strokeWidth={2.4} />
    </>
  ),
  harbor: (
    <>
      <path d="M-4 -110 v-28 M-13 -132 h18 M-19 -122 c2 13 28 13 30 0" stroke="#5f6f95" strokeWidth={3.4} />
      <circle cx="-4" cy="-143" r="4.4" fill={CREAM} stroke="#5f6f95" strokeWidth={3} />
    </>
  ),
  river: (
    <>
      <path d="M-24 -132 h40 M-18 -132 c4 11 12 11 16 0 M-2 -132 c4 11 12 11 16 0" strokeWidth={2.6} />
      <path d="M-24 -114 c5 -5 10 -5 14 0 c5 5 10 5 14 0 c5 -5 10 -5 14 0" stroke="#5b9fd0" strokeWidth={3} />
    </>
  ),
  falls: (
    <>
      <path d="M-24 -146 h14 v32 h-14 Z M2 -146 h14 v32 h-14 Z" fill="#b9c2b0" strokeWidth={2.2} />
      <path d="M-7 -146 v30 M-1 -146 v30" stroke="#5b9fd0" strokeWidth={3} />
      <path d="M-18 -110 c5 -5 10 -5 14 0 c5 5 10 5 14 0" stroke="#5b9fd0" strokeWidth={2.6} />
    </>
  ),
};

/** 동네와 시장을 잇는 문. 줄무늬 차양 아래로 지나간다. 문턱 가운데가 (0, 0)이다 */
const GATE_BANDS = Array.from({ length: 7 }, (_, index) => {
  const [top, low] = [-70 + index * 20, -91 + index * 26];
  return { roof: `M${top} -166 h20 L${low + 26} -128 h-26 Z`, drop: `M${low} -130 h26 v10 c0 13 -26 13 -26 0 Z` };
});

/** 동네와 시장을 잇는 문. 줄무늬 차양 아래로 지나간다. 문턱 가운데가 (0, 0)이다 */
export const Gate = ({ isLit }: { isLit: boolean }) => (
  <>
    {[-58, 58].map(x => (
      <g key={x}>
        <path d={`M${x - 9} -4 L${x - 8} -138 h16 L${x + 9} -4 Z`} fill={WOOD} />
        <path d={`M${x - 9} -36 h18 M${x - 8.6} -46 h17.2`} strokeWidth={5.4} />
        <path d={`M${x - 9} -36 h18 M${x - 8.6} -46 h17.2`} stroke={GOLD} strokeWidth={2.6} />
        <path d={`M${x - 17} 2 C${x - 17} -12 ${x + 17} -12 ${x + 17} 2 C${x + 10} 5 ${x - 10} 5 ${x - 17} 2 Z`} fill={STONE} strokeWidth={2.4} />
        <path d={`M${x - 10} -6 C${x - 6} -8 ${x - 2} -8.6 ${x + 2} -8.4`} stroke="#ffffff" strokeWidth={2.2} />
      </g>
    ))}
    <path d="M-66 -136 H66 V-124 H-66 Z" fill={WOOD_LIGHT} strokeWidth={2.4} />
    {[
      [-34, YELLOW],
      [34, PINK],
    ].map(([x, color]) => (
      <g key={x} data-part={`hang@${x},-106`} transform={`translate(${x} -106)`}>
        <path d="M0 -10 v20" strokeWidth={2.2} />
        <path d="M-6 9 h12 M-6 35 h12" strokeWidth={5.6} />
        <path d="M-6 10 C-15 15 -15 29 -6 34 H6 C15 29 15 15 6 10 Z" fill={isLit ? "#ffe08a" : (color as string)} strokeWidth={2.2} />
        <path d="M-2 11 C-6 18 -6 26 -2 33 M2 11 C6 18 6 26 2 33" strokeWidth={1.4} strokeOpacity={0.35} />
        <path d="M-9 17 C-8 14.6 -7 13.6 -5.6 12.8" stroke="#ffffff" strokeWidth={2.2} strokeOpacity={0.9} />
        <path d="M0 37 v8" stroke={GOLD} strokeWidth={3} />
      </g>
    ))}
    {GATE_BANDS.map(({ roof, drop }, index) => (
      <g key={roof} fill={index % 2 ? "#fff8ee" : CORAL} strokeWidth={2}>
        <path d={drop} />
        <path d={roof} />
      </g>
    ))}
    <path d="M-72 -167 C-36 -171 36 -171 72 -167" strokeWidth={9} />
    <path d="M-72 -167 C-36 -171 36 -171 72 -167" stroke={CORAL} strokeWidth={6} />
    <path d="M0 -167 c-13 -9 -19 -15 -19 -23 c0 -7 5 -10.6 9.6 -10.6 c5 0 8 3 9.4 6.6 c1.4 -3.6 4.4 -6.6 9.4 -6.6 c4.6 0 9.6 3.6 9.6 10.6 c0 8 -6 14 -19 23 Z" fill={PINK} strokeWidth={2.4} />
    <path d="M-13 -190 C-13 -194 -10 -196 -7.6 -196" stroke="#ffffff" strokeWidth={2.6} />
  </>
);

/** 샛길 어귀의 통나무 문. 가는 곳의 그림을 나무판에 걸어 둔다 */
export const TrailGate = ({ icon }: { icon: TSignIcon }) => (
  <>
    <path d="M-62 0 L-59 -138 L-44 -138 L-42 0 Z M42 0 L44 -138 L59 -138 L62 0 Z" fill={TRUNK} />
    <path d="M-54 -40 c4 5 4 11 0 16 M52 -84 c-3 5 -3 10 0 15" strokeWidth={2.2} strokeOpacity={0.5} />
    <path d="M-76 -152 L76 -152 C80 -146 80 -138 76 -132 L-76 -132 C-80 -138 -80 -146 -76 -152 Z" fill={WOOD_LIGHT} />
    <path d="M-60 -142 h40 M10 -142 h46" strokeWidth={2} strokeOpacity={0.4} />
    <path d="M-22 -132 v10 M22 -132 v10" strokeWidth={2.4} />
    <path d="M-34 -122 h68 v40 h-68 Z" fill="#ecd6bb" />
    <g transform="translate(6 25)">{SIGN_ICONS[icon]}</g>
    <path d="M-60 -118 c-12 -2 -17 -11 -10 -19 c10 1 14 10 10 19 Z M60 -100 c12 -2 17 -11 10 -19 c-10 1 -14 10 -10 19 Z" fill={LEAF} strokeWidth={2.2} />
    <path d="M-56 -92 c-10 0 -15 -8 -10 -15 c9 0 13 7 10 15 Z" fill={LEAF_DARK} strokeWidth={2.2} />
  </>
);

/** 길목의 화살표 팻말. isLeft면 왼쪽을 가리킨다 */
/** 길목의 화살표 팻말. isLeft면 왼쪽을 가리킨다 */
export const Sign = ({ icon, isLeft = false }: { icon: TSignIcon; isLeft?: boolean }) => (
  <>
    <path d="M-7 1 L-6 -158 C-6 -164 6 -164 6 -158 L7 1 C3 4 -3 4 -7 1 Z" fill={TRUNK} />
    <g transform={isLeft ? "scale(-1 1)" : undefined}>
      <path d="M-51 -158 C-20 -161 10 -160 36 -158 L63 -127 L36 -96 C10 -94 -20 -93 -51 -96 C-54 -110 -54 -144 -51 -158 Z" fill={WOOD} />
      <path d="M-44 -151 C-18 -153.6 10 -153 32 -151 L53 -127 L32 -103 C10 -101 -18 -100.4 -44 -103 C-46 -116 -46 -138 -44 -151 Z" fill="#fbead0" strokeWidth={2} />
      <path d="M-34 -147 C-20 -148 -8 -148 2 -147.6 M-20 -107 C-6 -106 10 -106 24 -107.4" strokeWidth={1.5} strokeOpacity={0.22} />
      <path d="M-47.6 -153 v.1 M-47.6 -101 v.1 M34 -153.6 v.1 M34 -100.4 v.1" stroke={GOLD} strokeWidth={3.4} />
    </g>
    {SIGN_ICONS[icon]}
    <path d="M-20 3 C-24 -8 -14 -14 -8 -8 C-5 -17 7 -16 8 -7 C15 -13 24 -6 19 3 C8 6 -10 6 -20 3 Z" fill={LEAF_DARK} strokeWidth={2} />
    <path d="M-14 -5 v.1 M-1 -9 v.1 M12 -5 v.1" stroke="#d3ecb8" strokeWidth={3.4} />
  </>
);

export interface IHouseLook {
  wall: string;
  roof: string;
  isLit: boolean;
}

/** 집 앞모습. 벽은 그 집 방의 벽지 색, 지붕은 커튼 색으로 칠해서 방을 꾸미면 집도 달라진다 */
export const House = ({ wall, roof, isLit }: IHouseLook) => {
  const glass = isLit ? "#ffe08a" : "#cfe6f7";
  return (
    <>
      <path d="M92 -300 L92 -372 L132 -372 L132 -268 Z" fill="#e3b9a0" />
      <path d="M86 -372 h52 v-12 h-52 Z" fill="#c98f76" />
      <path d="M-172 0 C-174 -70 -174 -140 -172 -214 L172 -214 C174 -140 174 -70 172 0 Z" fill={wall} />
      <path d="M-172 -16 C-60 -20 60 -20 172 -16 L172 0 L-172 0 Z" fill={STONE_LIGHT} />
      {[-158, -128, -96, -70, 72, 100, 130, 158].map((x, i) => (
        <path key={x} d={`M${x} -17 v16`} strokeWidth={2} strokeOpacity={i % 2 ? 0.3 : 0.4} />
      ))}
      <path d="M-212 -200 C-150 -262 -70 -326 0 -368 C70 -326 150 -262 212 -200 C150 -214 -150 -214 -212 -200 Z" fill={roof} data-mat="roof" />
      <path d="M-206 -203 C-150 -215 150 -215 206 -203 L206 -193 C150 -205 -150 -205 -206 -193 Z" fill={CREAM} />
      <circle cx="0" cy="-262" r="28" fill={CREAM} />
      <circle cx="0" cy="-262" r="20" fill={glass} />
      <path d="M-2 -281 h4 v17 h17 v4 h-17 v17 h-4 v-17 h-17 v-4 h17 Z" fill={CREAM} stroke="none" />
      <path d="M-32 -238 h64 v7 h-64 Z" fill={CREAM} />
      <path d="M-44 0 L-44 -122 C-44 -152 44 -152 44 -122 L44 0 Z" fill={TRUNK} />
      <path d="M-36 0 L-36 -120 C-36 -144 36 -144 36 -120 L36 0 Z" fill={WOOD_LIGHT} />
      <circle cx="0" cy="-100" r="14" fill={glass} strokeWidth={2.4} />
      <circle cx="24" cy="-58" r="4.4" fill={YELLOW} strokeWidth={2} />
      <path d="M0 -172 c-8 -5 -12 -9 -12 -14 c0 -4 3 -6 6 -6 c3 0 5 2 6 4 c1 -2 3 -4 6 -4 c3 0 6 2 6 6 c0 5 -4 9 -12 14 Z" fill={CORAL} strokeWidth={2.2} />
      {[-106, 106].map(x => (
        <g key={x} transform={`translate(${x} 0)`}>
          {[-51, 51].map(at => (
            <g key={at}>
              <path d={`M${at - 11} -152 h22 v70 h-22 Z`} fill={roof} />
              <path d={`M${at - 6} -142 h12 M${at - 6} -132 h12 M${at - 6} -122 h12 M${at - 6} -112 h12`} strokeWidth={2} strokeOpacity={0.35} />
            </g>
          ))}
          <path d="M-41 -156 C-14 -159 14 -159 41 -156 L41 -80 L-41 -80 Z" fill={CREAM} />
          <path d="M-36 -150 C-12 -153 12 -153 36 -150 C38 -128 38 -106 36 -84 C12 -81 -12 -81 -36 -84 C-38 -106 -38 -128 -36 -150 Z" fill={glass} />
          <path d="M-28 -138 L-16 -148 M-27 -127 L-7 -145" stroke="#ffffff" strokeWidth={3.4} strokeOpacity={0.75} />
          <path d="M-2.5 -152 h5 v68 h-5 Z M-36 -119.5 h72 v5 h-72 Z" fill={CREAM} stroke="none" />
          <path d="M-44 -84 h88 l-6 20 h-76 Z" fill={WOOD} />
          <path d="M-38 -84 C-44 -98 -30 -102 -24 -96 C-18 -106 -6 -104 0 -98 C6 -106 20 -104 24 -96 C32 -102 44 -96 38 -84 Z" fill={LEAF_DARK} strokeWidth={2} data-mat="leaf" />
          <BloomHead x={-23} y={-93} r={10} color={PINK} turn={-14} />
          <BloomHead x={0} y={-98} r={10} color={YELLOW} turn={6} />
          <BloomHead x={23} y={-93} r={10} color={LAVENDER} turn={22} />
        </g>
      ))}
      <path d="M-60 0 L-54 -8 L54 -8 L60 0 Z" fill={STONE_LIGHT} />
    </>
  );
};

export const BigTree = ({ leaf = LEAF }: { leaf?: string }) => (
  <>
    <path d="M-20 0 C-14 -40 -16 -92 -12 -132 L12 -132 C16 -92 14 -40 22 0 Z" fill={TRUNK} />
    <path d="M-6 -40 c4 6 4 14 0 20 M6 -90 c-3 6 -3 12 0 18" strokeWidth={2.2} strokeOpacity={0.5} />
    <path d="M0 -122 C-70 -112 -118 -150 -106 -202 C-132 -246 -86 -302 -30 -290 C-10 -332 70 -328 86 -284 C136 -278 144 -208 110 -184 C124 -134 62 -106 0 -122 Z" fill={leaf} data-mat="leaf" />
  </>
);

export const Bush = ({ leaf = LEAF_DARK, k = 1 }: { leaf?: string; k?: number }) => (
  <g transform={`scale(${k})`} strokeWidth={3 / k}>
    <path d="M-52 0 C-66 -30 -42 -56 -16 -46 C-6 -72 36 -70 42 -44 C66 -46 72 -14 52 0 Z" fill={leaf} data-mat="leaf" />
  </g>
);

/** 화면 위로 드리운 나뭇가지의 잎. (0, 0)이 화면 위 끝이고 아래로 늘어진다 */
export const Overhang = ({ leaf = LEAF, k = 1, isFlipped = false }: { leaf?: string; k?: number; isFlipped?: boolean }) => (
  <g transform={`scale(${isFlipped ? -k : k} ${k})`} strokeWidth={3 / k}>
    <path d="M-132 -46 L128 -46 C138 -14 124 14 98 8 C92 38 54 44 38 22 C26 58 -22 62 -34 30 C-52 50 -88 42 -90 14 C-118 18 -140 -10 -132 -46 Z" fill={leaf} data-mat="leaf" />
  </g>
);

/** 길이 120짜리 울타리 한 칸 */
export const Fence = () => (
  <>
    <path d="M-60 -39 h120 v7 h-120 Z M-60 -20 h120 v7 h-120 Z" fill="#e8dacd" strokeWidth={1.9} />
    {[-48, -24, 0, 24, 48].map(x => (
      <path key={x} d={`M${x - 8} 0 V-44 C${x - 8} -49 ${x - 3} -55 ${x} -58 C${x + 3} -55 ${x + 8} -49 ${x + 8} -44 V0 Z`} fill={CREAM} strokeWidth={2.1} />
    ))}
    {[-48, -24, 0, 24, 48].map(x => (
      <path key={x} d={`M${x} -35.5 h0.01 M${x} -16.5 h0.01`} stroke="#c4b2a4" strokeWidth={2.6} />
    ))}
  </>
);

/** 꽃 한 송이. 줄기 밑이 (0, 0)이다 */
export const Bloom = ({ color, k = 1 }: { color: string; k?: number }) => (
  <g transform={`scale(${k})`} strokeWidth={2.2 / k}>
    <path d="M0 0 C1 -10 -1 -18 0 -26" stroke={STEM} strokeWidth={2.8 / k} />
    <path d="M0 -10 c6 -1 9 -5 9 -9" stroke={STEM} strokeWidth={2.4 / k} />
    {[0, 72, 144, 216, 288].map(turn => (
      <ellipse key={turn} cx="0" cy="-39" rx="4.6" ry="6" fill={color} transform={`rotate(${turn} 0 -32)`} />
    ))}
    <circle cx="0" cy="-32" r="3.6" fill={YELLOW} />
  </g>
);

/** 줄기 없이 꽃송이만. 화분과 양동이에 모아 꽂는다 */
export const BloomHead = ({ x, y, r, color, turn = 0 }: { x: number; y: number; r: number; color: string; turn?: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn})`} strokeWidth={r * 0.2}>
    {[0, 72, 144, 216, 288].map(angle => (
      <ellipse key={angle} cx="0" cy={-r * 0.58} rx={r * 0.44} ry={r * 0.54} fill={color} transform={`rotate(${angle})`} />
    ))}
    <circle cx="0" cy="0" r={r * 0.34} fill={color === YELLOW ? "#e8935a" : YELLOW} />
  </g>
);

export const Tuft = ({ k = 1, color = STEM }: { k?: number; color?: string }) => (
  <g transform={`scale(${k})`} stroke="none" fill={color}>
    <path d="M-3 1 C-6 -6 -10 -11 -15 -13 C-11 -7 -9 -3 -7 1 Z M2 1 C2 -8 0 -16 -5 -21 C-5 -12 -4 -5 -2 1 Z M5 1 C6 -7 8 -13 12 -18 C6 -14 1 -7 0 1 Z M8 1 C10 -5 14 -9 18 -10 C13 -11 6 -5 4 1 Z" />
    <path d="M1 1 C2 -7 2 -13 1 -18 C-1 -11 -2 -5 -1 1 Z M6 1 C7 -4 10 -8 13 -11 C8 -9 4 -4 3 1 Z M-4 1 C-5 -4 -7 -8 -10 -10 C-8 -6 -7 -2 -6 1 Z" fill="#a9dc7c" />
  </g>
);

export const Rock = ({ k = 1 }: { k?: number }) => (
  <g transform={`scale(${k})`} strokeWidth={2.8 / k}>
    <path d="M28 2 C25 -11 36 -17 46 -12 C56 -9 56 0 52 2 Z" fill={STONE_LIGHT} strokeWidth={2.3 / k} />
    <path d="M-42 1 C-49 -13 -38 -28 -25 -32 C-14 -43 10 -42 21 -33 C37 -31 48 -15 41 1 C20 4 -20 4 -42 1 Z" fill={STONE} />
    <path d="M-25 -31 C-14 -42 10 -41 20 -33 C16 -23 -2 -18 -14 -21 C-21 -23 -25 -27 -25 -31 Z" fill="#e6e9f0" fillOpacity={0.8} stroke="none" />
    <path d="M-14 -20 C-19 -12 -16 -6 -20 0 M21 -31 C23 -20 31 -16 30 -6" strokeWidth={1.9 / k} strokeOpacity={0.24} />
  </g>
);

/** 분수. 솟고 떨어지는 물은 venuePropsTown의 fountainJets가 그린다 */
export const Fountain = () => (
  <>
    <path d="M-100 -22 C-101 -4 -86 15 0 17 C86 15 101 -4 100 -22 C60 0 -60 0 -100 -22 Z" fill={STONE} />
    <path d="M-72 -4 l-5 13 M-38 2 l-3 14 M0 4 v13 M38 2 l3 14 M72 -4 l5 13" strokeWidth={2} strokeOpacity={0.35} />
    <ellipse cx="0" cy="-22" rx="100" ry="25" fill={STONE_LIGHT} />
    <ellipse cx="0" cy="-23" rx="83" ry="17.5" fill={WATER} />
    <path d="M-83 -23 C-78 -46 78 -46 83 -23 C62 -34 -62 -34 -83 -23 Z" fill="#5fa8cc" fillOpacity={0.55} stroke="none" />
    <path d="M-56 -20 c14 -5 28 -5 40 0 M18 -14 c12 -4 24 -4 34 0 M-30 -11 c8 -3 16 -3 24 0" stroke="#ffffff" strokeWidth={2.2} strokeOpacity={0.8} />
    <path d="M-20 -20 C-17 -28 -10 -28 -10 -38 L-8 -70 C-8 -75 -12 -77 -15 -79 L15 -79 C12 -77 8 -75 8 -70 L10 -38 C10 -28 17 -28 20 -20 C10 -15 -10 -15 -20 -20 Z" fill={STONE_LIGHT} />
    <path d="M-4 -34 L-3.2 -70 M4 -34 L3.2 -70 M-11 -36 C-6 -33 6 -33 11 -36" strokeWidth={1.8} strokeOpacity={0.3} />
    <path d="M-43 -84 C-40 -66 -18 -66 0 -66 C18 -66 40 -66 43 -84 Z" fill={STONE} />
    <ellipse cx="0" cy="-84" rx="43" ry="8.5" fill={STONE_LIGHT} />
    <ellipse cx="0" cy="-84.5" rx="34" ry="5.2" fill={WATER} strokeWidth={2} />
    <path d="M-5 -84 C-6 -95 6 -95 5 -84 Z" fill={STONE_LIGHT} strokeWidth={2} />
  </>
);

export const Mailbox = () => (
  <>
    <path d="M-5.6 -1 L-4.4 -62 L4.4 -62 L5.6 -1 Z" fill={TRUNK} />
    <path d="M-20 2 C-18 -8 -8 -8 -5 -2 C0 -9 10 -8 12 -2 C16 -5 20 -3 20 2 Z" fill={LEAF_DARK} strokeWidth={1.8} />
    <path d="M-31 -60 L-31 -92 C-31 -122 31 -122 31 -92 L31 -60 C16 -56 -16 -56 -31 -60 Z" fill={CORAL} />
    <path d="M-23 -64 L-23 -91 C-23 -112 23 -112 23 -91 L23 -64 C12 -61 -12 -61 -23 -64 Z" fill="#f28a7b" strokeWidth={2} />
    <path d="M-16 -94 C-8 -96 8 -96 16 -94" strokeWidth={5.6} />
    <path d="M-13 -96 L-10 -108 L12 -106 L10 -95 Z" fill="#fffaf2" strokeWidth={1.8} />
    <path d="M-10 -107 L0 -100 L12 -105" strokeWidth={1.4} />
    <path d="M0 -66 c-8 -5.6 -12 -9 -12 -14 c0 -4 2.8 -6 5.6 -6 c3 0 5.2 1.6 6.4 4 c1.2 -2.4 3.4 -4 6.4 -4 c2.8 0 5.6 2 5.6 6 c0 5 -4 8.4 -12 14 Z" fill={CREAM} strokeWidth={1.8} />
    <path d="M-26 -98 C-24 -106 -18 -111 -10 -113" stroke="#ffb9ac" strokeWidth={3} />
    <path d="M31 -76 h7 V-98" strokeWidth={6} />
    <path d="M31 -76 h7 V-98" stroke={YELLOW} strokeWidth={3.2} />
    <path d="M36 -98 L36 -110 L50 -104 L36 -97 Z" fill={YELLOW} strokeWidth={2} />
  </>
);

export const POND = { rx: 216, ry: 58 };
const PEBBLE_TONES = ["#c5cad6", "#d9dde6", "#b9c2b0", "#cfc8bd"];

interface IPoolBank {
  rx: number;
  ry: number;
  /** 둘레를 두르는 돌의 수 */
  count?: number;
  soil?: string;
}

/** 연못과 폭포 웅덩이 둘레의 젖은 흙과 돌. 물은 paintPool이 그 밑에 그린다. 물 가운데가 (0, 0)이다 */
export const PoolBank = ({ rx, ry, count = 34, soil = "#b79a6a" }: IPoolBank) => {
  const pebbles = Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2 + Math.sin(index * 5.3) * 0.07;
    const away = 4 + Math.sin(index * 2.7) * 4;
    // 앞쪽 돌이 더 커 보인다.
    const size = 0.72 + 0.28 * Math.sin(angle) + Math.abs(Math.sin(index * 3.9)) * 0.42;
    return { x: Math.cos(angle) * (rx + away), y: Math.sin(angle) * (ry + away * 0.5), size, tone: PEBBLE_TONES[index % 4], isGap: index % 7 === 3 };
  });
  const [wide, tall] = [rx + 23, ry + 14];
  const [inX, inY] = [rx - 8, ry - 5];
  return (
    <>
      <path
        d={`M${-wide} 2 C${-wide} ${-tall * 0.5} ${-wide * 0.63} ${-tall * 0.97} -10 ${-tall * 0.96} C${wide * 0.6} ${-tall} ${wide} ${-tall * 0.56} ${wide} 0 C${wide} ${tall * 0.56} ${wide * 0.59} ${tall * 1.02} 6 ${tall} C${-wide * 0.59} ${tall * 1.02} ${-wide} ${tall * 0.56} ${-wide} 2 Z M${-inX} 0 A${inX} ${inY} 0 0 0 ${inX} 0 A${inX} ${inY} 0 0 0 ${-inX} 0 Z`}
        fill={soil}
        fillRule="evenodd"
        stroke="none"
      />
      {pebbles
        .filter(pebble => !pebble.isGap)
        .sort((a, b) => a.y - b.y)
        .map(({ x, y, size, tone }) => (
          <ellipse key={x} cx={x} cy={y} rx={17 * size} ry={9.5 * size} fill={tone} strokeWidth={2} />
        ))}
    </>
  );
};

/** 그네 틀. 줄과 발판은 SwingSeat을 틀 위쪽 가로대에 달아 따로 흔든다 */
/** 그네 틀. 줄과 발판은 SwingSeat을 틀 위쪽 가로대에 달아 따로 흔든다 */
export const SwingFrame = () => (
  <>
    {[1, -1].map(side => (
      <g key={side} transform={`scale(${side} 1)`}>
        <path d="M-149 -92 h32 v11 h-34 Z" fill={WOOD_LIGHT} strokeWidth={2.4} />
        <path d="M-124 0 L-150 -250 L-136 -250 L-107 0 Z" fill={TRUNK} />
        <path d="M-178 0 L-152 -250 L-138 -250 L-160 0 Z" fill={WOOD} />
        {[-169, -115].map(x => (
          <path key={x} d={`M${x - 16} 3 C${x - 19} -9 ${x - 8} -12 ${x - 4} -7 C${x} -15 ${x + 11} -12 ${x + 10} -5 C${x + 18} -8 ${x + 20} 0 ${x + 15} 3 C${x + 6} 6 ${x - 8} 6 ${x - 16} 3 Z`} fill={LEAF_DARK} strokeWidth={2} />
        ))}
      </g>
    ))}
    <path d="M-168 -263 C-60 -266 60 -266 168 -263 C173 -257 173 -249 168 -243 C60 -240 -60 -240 -168 -243 C-173 -249 -173 -257 -168 -263 Z" fill={WOOD_LIGHT} />
    {[-146, 146].map(x => (
      <g key={x}>
        <path d={`M${x - 11} -266 L${x + 9} -240 M${x - 4} -267 L${x + 13} -244 M${x + 9} -266 L${x - 11} -240`} strokeWidth={5.4} />
        <path d={`M${x - 11} -266 L${x + 9} -240 M${x - 4} -267 L${x + 13} -244 M${x + 9} -266 L${x - 11} -240`} stroke="#ecd6a4" strokeWidth={2.6} />
      </g>
    ))}
    <path d="M-120 -262 C-104 -272 -88 -254 -70 -264 C-52 -274 -34 -254 -14 -264 C6 -274 24 -254 44 -264 C62 -273 80 -254 98 -264 C108 -269 116 -264 124 -260" stroke="#6fae72" strokeWidth={3} />
    {[-110, -78, -44, -8, 30, 66, 104].map((x, index) => (
      <g key={x} transform={`translate(${x} ${index % 2 ? -260 : -265}) scale(${index % 2 ? 1 : 0.86})`}>
        <path d="M0 0 C-9 -9 -15 -2 -13 4 C-8 6 -3 5 0 0 Z M0 0 C9 -9 15 -2 13 4 C8 6 3 5 0 0 Z" fill={LEAF_DARK} strokeWidth={1.6} />
        {index % 2 === 0 && <circle cx="0" cy="-1" r="4.6" fill={index % 4 ? PINK : "#fff8ee"} strokeWidth={1.7} />}
      </g>
    ))}
  </>
);

export const SWING_ROPE = 196;

/** 그네 한 자리. 가로대에 매단 곳이 (0, 0)이다 */
export const SwingSeat = () => (
  <>
    <path d={`M-17 0 L-20 ${SWING_ROPE} M17 0 L20 ${SWING_ROPE}`} strokeWidth={2.6} />
    <path d={`M-27 ${SWING_ROPE} h54 v9 h-54 Z`} fill={CORAL} />
  </>
);

export const PicnicMat = ({ color = PINK }: { color?: string }) => (
  <>
    <path d={Array.from({ length: 11 }, (_, i) => `M${-119 + i * 1.5} ${-24 + i * 5.2} l-7 1 M${106 + i * 2.2} ${-28 + i * 5.2} l7 -1`).join(" ")} strokeWidth={4} strokeOpacity={0.7} />
    <path d={Array.from({ length: 11 }, (_, i) => `M${-119 + i * 1.5} ${-24 + i * 5.2} l-7 1 M${106 + i * 2.2} ${-28 + i * 5.2} l7 -1`).join(" ")} stroke="#fff8ee" strokeWidth={2.2} />
    <path d="M-119 -28 C-60 -31 50 -30 105 -32 L127 26 C60 30 -50 30 -104 32 Z" fill={color} strokeWidth={2.4} />
    <path d="M-92 -29 L-76 31 M-56 -29.6 L-40 31 M-20 -30 L-4 30.6 M16 -30.4 L32 30 M52 -31 L68 29 M86 -31 L104 28" stroke="#ffffff" strokeWidth={8} strokeOpacity={0.4} strokeLinecap="butt" />
    <path d="M-115 -13 C-50 -16 50 -15 111 -17 M-111 3 C-50 0 50 1 117 -1 M-107 19 C-50 16 50 17 122 14" stroke="#ffffff" strokeWidth={7} strokeOpacity={0.4} strokeLinecap="butt" />
    <path d="M-114 -24 C-60 -27 48 -26 102 -28 L121 22 C60 26 -48 26 -100 28 Z" stroke="#ffffff" strokeWidth={1.8} strokeOpacity={0.85} strokeDasharray="6 5" />
    <path d="M127 26 L101 27.6 L116 12 C120 15 124 20 127 26 Z" fill="#fff8ee" strokeWidth={2} />
    <g transform="translate(-62 -4)" strokeWidth={2}>
      <path d="M-22 2 C-26 -14 20 -18 25 -6 C28 6 -16 14 -22 2 Z" fill="#fff4e4" />
      <path d="M-14 -1 C-6 -7 8 -9 17 -6" stroke={CORAL} strokeWidth={2.4} strokeDasharray="1 5" />
      <circle cx="2" cy="-2" r="2.4" fill={CORAL} strokeWidth={1.4} />
    </g>
    <g transform="translate(20 6)" strokeWidth={1.8}>
      <ellipse cx="0" cy="0" rx="21" ry="8" fill="#ffffff" />
      <ellipse cx="0" cy="-1" rx="15" ry="5" fill="#eef3fa" strokeWidth={1.4} />
      <path d="M-13 -2 C-12 -12 -1 -13 1 -4 C-3 1 -10 1 -13 -2 Z" fill="#f6cf5f" />
      <path d="M-9 -8 v.1 M-5 -5 v.1 M-10 -4 v.1" stroke="#c98f2c" strokeWidth={2} />
      <path d="M1 -1 C0 -10 11 -13 13 -4 C12 2 4 2 1 -1 Z" fill={CORAL} />
      <path d="M4 -6 C5 -8 7 -8.6 9 -8" stroke="#ffffff" strokeWidth={1.8} />
    </g>
  </>
);

/** 버들로 엮은 바구니 몸통. 폭은 위가 54, 아래가 42다 */
export const Wicker = () => (
  <>
    <path d="M-27 -28 C-26 -12 -24 -3 -21 0 C-8 3 8 3 21 0 C24 -3 26 -12 27 -28 Z" fill="#e0ad74" strokeWidth={2.2} />
    <path d="M-23 -21 h7 M-10 -20 h7 M3 -20 h7 M16 -21 h7 M-17 -14 h7 M-4 -13.5 h8 M10 -14 h7 M-22 -7.5 h6 M-10 -7 h7 M3 -7 h7 M16 -7.5 h6" stroke="#b77f48" strokeWidth={2.6} />
    <path d="M-17 -21 h7 M-3 -20 h6 M10 -21 h6 M-23 -14 h5 M-10 -13.5 h6 M4 -13.5 h6 M17 -14 h5 M-16 -7.5 h6 M-3 -7 h6 M10 -7.5 h6" stroke="#f2cd9c" strokeWidth={2.6} />
  </>
);

export const Basket = () => (
  <>
    <path d="M-20 -28 C-18 -55 18 -55 20 -28" stroke="#8a5a3c" strokeWidth={5.4} />
    <path d="M-20 -28 C-18 -55 18 -55 20 -28" stroke="#d79f66" strokeWidth={2.8} />
    <Wicker />
    <path d="M-30 -29 C-16 -39 16 -39 30 -29 C28 -21 22 -17 18 -22 C14 -15 8 -17 5 -22 C2 -16 -4 -16 -7 -22 C-11 -16 -17 -17 -19 -22 C-23 -18 -28 -22 -30 -29 Z" fill={CORAL} strokeWidth={2} />
    <path d="M-20 -29 h0.01 M-10 -32 h0.01 M0 -33 h0.01 M10 -32 h0.01 M20 -29 h0.01 M-14 -25 h0.01 M-2 -26 h0.01 M10 -26 h0.01" stroke={CREAM} strokeWidth={3} />
  </>
);

export const Ball = () => (
  <>
    <circle cx="0" cy="-16" r="16" fill="#ffffff" strokeWidth={2.2} />
    <g fill={CORAL} strokeWidth={1.4}>
      <path d="M0 -23.4 L6.8 -18.4 L4.2 -10.4 L-4.2 -10.4 L-6.8 -18.4 Z" />
      <path d="M-6.8 -30.4 L0 -28 L6.8 -30.4 C3 -32.2 -3 -32.2 -6.8 -30.4 Z" />
      <path d="M-15.6 -20 L-11 -21 L-10.6 -27.6 C-13.4 -25.6 -15 -23 -15.6 -20 Z M15.6 -20 L11 -21 L10.6 -27.6 C13.4 -25.6 15 -23 15.6 -20 Z" />
      <path d="M-13 -6.4 L-8 -8 L-5.6 -1.2 C-8.6 -2 -11.4 -3.8 -13 -6.4 Z M13 -6.4 L8 -8 L5.6 -1.2 C8.6 -2 11.4 -3.8 13 -6.4 Z" />
    </g>
    <path d="M0 -23.4 V-28 M6.8 -18.4 L11 -21 M4.2 -10.4 L8 -8 M-4.2 -10.4 L-8 -8 M-6.8 -18.4 L-11 -21" strokeWidth={1.3} strokeOpacity={0.4} />
  </>
);

export const BeachBall = () => (
  <>
    <circle cx="0" cy="-20" r="20" fill="#ffffff" />
    <path d="M0 -40 C-14 -32 -14 -8 0 0 C-22 0 -26 -34 0 -40 Z" fill={CORAL} strokeWidth={2.2} />
    <path d="M0 -40 C14 -32 14 -8 0 0 C22 0 26 -34 0 -40 Z" fill={BLUE} strokeWidth={2.2} />
    <circle cx="0" cy="-20" r="20" />
  </>
);

/** 파라솔. 기둥 밑이 (0, 0)이다 */
export const Parasol = () => (
  <>
    <path d="M-4 0 L-2.4 -226 L2.4 -226 L4 0 Z" fill="#ecd6bb" />
    <path d="M-134 -196 C-112 -276 112 -276 134 -196 C104 -208 72 -208 45 -196 C16 -208 -16 -208 -45 -196 C-72 -208 -104 -208 -134 -196 Z" fill={CORAL} />
    <path d="M0 -256 C-22 -244 -42 -220 -45 -196 C-16 -208 16 -208 45 -196 C42 -220 22 -244 0 -256 Z" fill={CREAM} />
    <path d="M0 -256 C-50 -252 -94 -230 -104 -203 C-118 -207 -128 -203 -134 -196 C-116 -240 -64 -256 0 -256 Z" fill={CREAM} strokeWidth={2.4} />
    <path d="M0 -256 C50 -252 94 -230 104 -203 C118 -207 128 -203 134 -196 C116 -240 64 -256 0 -256 Z" fill={CREAM} strokeWidth={2.4} />
    <circle cx="0" cy="-258" r="6" fill={YELLOW} />
  </>
);

/** 모래성. stage가 오를수록 커진다. 0이면 양동이와 삽만 있다 */
export const Castle = ({ stage }: { stage: number }) => (
  <>
    {stage === 0 && (
      <>
        <path d="M22 1 L35 -36" stroke={WOOD} strokeWidth={5} />
        <path d="M29 -34 C31 -42 45 -46 47 -40 C50 -33 45 -22 39 -22 C32 -22 27 -28 29 -34 Z" fill={CORAL} strokeWidth={2.2} />
        <path d="M-20 -27 C-16 -45 6 -45 10 -27" stroke={CREAM} strokeWidth={3.4} />
        <path d="M-15 0 L-20 -27 C-14 -31 4 -31 10 -27 L5 0 C0 2 -10 2 -15 0 Z" fill={BLUE} strokeWidth={2.2} />
        <path d="M-22 -28 C-14 -33 4 -33 12 -28 L11 -22 C3 -26 -13 -26 -21 -22 Z" fill="#a9c7ec" strokeWidth={2} />
        <path d="M-5 -6 c-5 -3 -7 -5 -7 -8 c0 -2 2 -3.5 4 -3.5 c1.5 0 2.5 1 3 2 c0.5 -1 1.5 -2 3 -2 c2 0 4 1.5 4 3.5 c0 3 -2 5 -7 8 Z" fill={CREAM} stroke="none" />
      </>
    )}
    {stage >= 1 && (
      <>
        <path d="M-50 1 C-50 -10 -40 -20 -24 -22 C-10 -27 12 -27 26 -22 C42 -20 51 -10 50 1 C30 5 -30 5 -50 1 Z" fill="#ecd09a" />
        <path d="M-38 -5 h0.01 M-28 -12 h0.01 M-14 -4 h0.01 M10 -3 h0.01 M26 -8 h0.01 M38 -4 h0.01 M32 -15 h0.01" stroke="#c9a35f" strokeWidth={2.2} />
        <path d="M-36 -1 c-3 -5 1 -9 5 -8 c4 -1 8 3 5 8 Z" fill={PINK} strokeWidth={1.7} />
      </>
    )}
    {stage >= 2 && (
      <>
        <path d="M-23 -14 L-20 -52 L-26 -53 L-26 -65 L-16 -65 L-16 -58 L-5 -58 L-5 -65 L5 -65 L5 -58 L16 -58 L16 -65 L26 -65 L26 -53 L20 -52 L23 -14 C12 -11 -12 -11 -23 -14 Z" fill="#f4dfac" />
        <path d="M-20 -52 h40 M-20 -44 h7 M13 -44 h7 M-21 -30 h8 M13 -30 h8 M-13 -37 h6 M7 -37 h6" stroke="#cfa964" strokeWidth={1.9} />
        <path d="M-7.5 -13 v-13 c0 -10 15 -10 15 0 v13 C4 -12 -4 -12 -7.5 -13 Z" fill="#a9793f" strokeWidth={2} />
        <path d="M-3.5 -43 c0 -6 7 -6 7 0 v4 h-7 Z" fill="#a9793f" strokeWidth={1.7} />
      </>
    )}
    {stage >= 3 && (
      <>
        {[-39, 39].map(x => (
          <g key={x}>
            <path d={`M${x - 10} -5 L${x - 8} -37 h16 L${x + 10} -5 C${x + 5} -3 ${x - 5} -3 ${x - 10} -5 Z`} fill="#f4dfac" />
            <path d={`M${x - 13} -36 C${x - 8} -45 ${x - 4} -54 ${x} -62 C${x + 4} -54 ${x + 8} -45 ${x + 13} -36 C${x + 6} -32 ${x - 6} -32 ${x - 13} -36 Z`} fill="#e9b872" strokeWidth={2.2} />
            <path d={`M${x - 2.5} -21 c0 -4.5 5 -4.5 5 0 v4 h-5 Z`} fill="#a9793f" strokeWidth={1.6} />
          </g>
        ))}
        <path d="M0 -58 V-99" stroke="#8a5a3c" strokeWidth={3} />
        <path d="M1 -99 C9 -103 15 -94 24 -96 C22 -91 22 -87 24 -83 C15 -81 9 -90 1 -85 Z" fill={CORAL} strokeWidth={2} />
        <path d="M-6 -50 c-2 -4 1 -6 6 -6 c5 0 8 2 6 6 Z" fill={PINK} strokeWidth={1.6} />
      </>
    )}
  </>
);

/** 뒤에 있는 잎부터 적는다. 굽는 점, 끝, 작은 잎의 길이, 색이다 */
const PALM_FRONDS = [
  [[70, -340], [40, -388], 24, "#5f9f62"],
  [[116, -350], [178, -330], 30, "#6aac68"],
  [[-14, -350], [-82, -322], 30, "#6aac68"],
  [[136, -318], [206, -236], 32, "#84c078"],
  [[-34, -316], [-100, -228], 32, "#84c078"],
  [[92, -306], [126, -206], 26, "#9ad283"],
  [[10, -300], [-22, -204], 26, "#9ad283"],
] as const;

export const Palm = () => (
  <>
    <path d="M-14 0 C-6 -92 8 -184 40 -262 L60 -256 C32 -178 22 -90 16 0 Z" fill={WOOD} />
    <path d="M-8 -50 c8 -3 16 -3 22 -1 M-2 -106 c8 -3 16 -3 22 0 M8 -160 c8 -3 16 -2 22 1 M22 -210 c8 -2 14 -1 20 2" strokeWidth={2.2} strokeOpacity={0.5} />
    <g data-part="frond" stroke="none">
      {PALM_FRONDS.map(([bend, to, width, fill], index) => (
        <path key={index} d={frondPath([50, -262], bend, to, width, 13)} fill={fill} />
      ))}
    </g>
    <circle cx="42" cy="-252" r="9" fill="#8a5f41" strokeWidth={2.4} />
    <circle cx="58" cy="-248" r="9" fill="#8a5f41" strokeWidth={2.4} />
  </>
);

/** 모닥불. 불꽃(flame, flame-b)은 켰을 때만 그린다 */
const FIRE_STONES = [
  [-36, -4, 9, 7, 0],
  [36, -4, 9, 7, 1],
  [-28, 4, 10, 7, 1],
  [28, 4, 10, 7, 0],
  [-10, 7, 10, 7, 0],
  [10, 7, 10, 7, 1],
] as const;

/** 모닥불. 불꽃(flame, flame-b)은 켰을 때만 그린다 */
export const Campfire = () => (
  <>
    <ellipse cx="0" cy="0" rx="36" ry="9" fill="#7d6a5e" strokeWidth={2.2} />
    {[
      ["M-34 2 L24 -24 L30 -13 L-26 9 Z", TRUNK, 27, -18.5, -24],
      ["M34 2 L-24 -24 L-30 -13 L26 9 Z", WOOD, -27, -18.5, 24],
    ].map(([d, color, x, y, turn]) => (
      <g key={d as string}>
        <path d={d as string} fill={color as string} />
        <g transform={`rotate(${turn} ${x} ${y})`}>
          <ellipse cx={x as number} cy={y as number} rx="4.4" ry="7" fill="#f0d2a8" strokeWidth={2.2} />
          <ellipse cx={x as number} cy={y as number} rx="1.8" ry="3.4" fill="none" strokeWidth={1.4} strokeOpacity={0.5} />
        </g>
      </g>
    ))}
    <path data-part="flame" d="M-2 -6 C-26 -10 -30 -32 -18 -48 C-17 -40 -14 -37 -10 -36 C-14 -56 -4 -72 6 -82 C4 -68 14 -60 17 -48 C20 -51 21 -55 21 -59 C32 -40 26 -10 -2 -6 Z" fill="#f28a4a" />
    <path data-part="flame-b" d="M-1 -8 C-16 -12 -16 -27 -8 -37 C-7 -31 -4 -30 -2 -30 C-4 -42 2 -50 6 -56 C6 -46 14 -40 14 -28 C14 -16 8 -10 -1 -8 Z" fill={YELLOW} strokeWidth={2} />
    {FIRE_STONES.map(([x, y, rx, ry, tone]) => (
      <g key={`${x}${y}`}>
        <path d={`M${x - rx} ${y + 1} C${x - rx} ${y - ry} ${x - rx * 0.3} ${y - ry * 1.1} ${x + rx * 0.2} ${y - ry} C${x + rx} ${y - ry * 0.8} ${x + rx * 1.1} ${y + ry * 0.6} ${x + rx * 0.7} ${y + ry * 0.7} C${x} ${y + ry} ${x - rx} ${y + ry * 0.8} ${x - rx} ${y + 1} Z`} fill={tone ? STONE_LIGHT : STONE} strokeWidth={2.2} />
        <path d={`M${x - rx * 0.5} ${y - ry * 0.4} C${x - rx * 0.3} ${y - ry * 0.66} ${x} ${y - ry * 0.7} ${x + rx * 0.2} ${y - ry * 0.6}`} stroke="#ffffff" strokeWidth={1.8} strokeOpacity={0.8} />
      </g>
    ))}
  </>
);

export const Log = () => (
  <>
    <path d="M-40 -26 C-47 -16 -47 -4 -40 5 L39 5 C46 -4 46 -18 39 -26 C10 -29 -12 -23 -40 -26 Z" fill={TRUNK} />
    <path d="M-34 -14 C-24 -17 -14 -11 -4 -13 M-30 -3 C-16 -6 -4 0 10 -3 M8 -16 C14 -18 20 -15 26 -16" strokeWidth={1.8} strokeOpacity={0.45} />
    <path d="M-24 -25 C-26 -33 -16 -36 -12 -31 C-8 -37 2 -36 3 -30 C8 -32 13 -28 11 -24 C8 -18 4 -22 0 -19 C-4 -16 -8 -21 -13 -19 C-18 -17 -23 -20 -24 -25 Z" fill={LEAF_DARK} strokeWidth={2} />
    <path d="M-15 -28 v.1 M-3 -30 v.1" stroke="#d3ecb8" strokeWidth={3} />
    <ellipse cx="39" cy="-10.5" rx="8.6" ry="15.6" fill="#f0d2a8" />
    <ellipse cx="39" cy="-10.5" rx="5.2" ry="10" fill="none" strokeWidth={1.6} strokeOpacity={0.5} />
    <ellipse cx="39" cy="-10.5" rx="2" ry="4.4" fill="none" strokeWidth={1.6} strokeOpacity={0.5} />
  </>
);

/** 모래 위에 올려 둔 작은 배 */
export const Boat = () => (
  <>
    <path d="M-130 -54 C-92 -66 92 -66 130 -54 C100 -46 -100 -46 -130 -54 Z" fill={TRUNK} />
    <path d="M-64 -61 h30 l5 11 h-40 Z M34 -61 h30 l5 11 h-40 Z" fill={WOOD_LIGHT} strokeWidth={2} />
    <path d="M-131 -55 C-100 -46 100 -46 131 -55 C121 -14 78 4 0 4 C-78 4 -121 -14 -131 -55 Z" fill={BLUE} />
    <path d="M-131 -55 C-100 -46 100 -46 131 -55 C130 -49 128 -45 126 -41 C96 -32 -96 -32 -126 -41 C-128 -45 -130 -49 -131 -55 Z" fill={CREAM} />
    <path d="M-116 -25 C-70 -15 70 -15 116 -25 M-96 -11 C-60 -4 60 -4 96 -11" strokeWidth={2} strokeOpacity={0.28} />
    <path d="M-88 -20 c-6 -4 -9 -7 -9 -11 c0 -3 2 -5 5 -5 c2 0 3 1 4 3 c1 -2 2 -3 4 -3 c3 0 5 2 5 5 c0 4 -3 7 -9 11 Z" fill={CORAL} strokeWidth={1.8} />
    <path d="M62 -66 L67 -70 L142 -16 L138 -11 Z" fill={WOOD_LIGHT} strokeWidth={2} />
    <path d="M136 -16 C142 -23 166 -10 166 -2 C163 6 142 2 136 -16 Z" fill={WOOD} strokeWidth={2.2} />
  </>
);

export const Shell = ({ color = "#f7c6d3" }: { color?: string }) => (
  <>
    <path d="M-4 -1 C-11 -2 -17 -8 -16 -13 C-15 -17 -10 -17 -8.5 -19 C-6 -22 -2 -20.5 0 -22 C2 -20.5 6 -22 8.5 -19 C10 -17 15 -17 16 -13 C17 -8 11 -2 4 -1 Z" fill={color} strokeWidth={2} />
    <path d="M0 -3 V-19 M-2.6 -3 L-7.6 -16 M2.6 -3 L7.6 -16 M-4.6 -3 L-13 -11 M4.6 -3 L13 -11" strokeWidth={1.4} strokeOpacity={0.4} />
    <path d="M-7 0 C-8 -4 8 -4 7 0 C5 2.4 -5 2.4 -7 0 Z" fill={color} strokeWidth={1.8} />
    <path d="M-11 -12.5 C-10 -15 -8 -15.6 -6 -16.6" stroke="#ffffff" strokeWidth={2} strokeOpacity={0.7} />
  </>
);


/** 멀리 떠 있는 돛단배. 물에 닿는 가운데가 (0, 0)이다 */
export const Sailboat = () => (
  <>
    <path d="M0 -8 V-66" stroke="#8a5a3c" strokeWidth={3} />
    <path d="M3 -64 C22 -50 34 -32 35 -15 C24 -12 12 -12 3 -14 Z" fill={CREAM} strokeWidth={2} />
    <path d="M4 -34 C16 -36 26 -34 31 -30 M4 -24 C16 -26 27 -24 34 -20" stroke={CORAL} strokeWidth={3} />
    <path d="M-3 -56 C-16 -44 -23 -28 -24 -15 C-16 -12 -9 -12 -3 -14 Z" fill={PINK} strokeWidth={2} />
    <path d="M0 -66 l12 -3 l-3 -4 l3 -4 l-12 1 Z" fill={YELLOW} strokeWidth={1.7} />
    <path d="M-33 -11 C-14 -8 16 -8 38 -12 C34 0 24 3 4 3 C-16 3 -28 1 -33 -11 Z" fill={WOOD} strokeWidth={2.2} />
    <path d="M-31 -7 C-14 -4 16 -4 35 -7.5" stroke={CREAM} strokeWidth={2.2} />
  </>
);

/** 섬과 등대. 수평선에 닿는 가운데가 (0, 0)이다 */
export const Island = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-158 0 C-120 -12 120 -12 158 0 Z" fill="#ecd6a4" stroke="none" />
    <path d="M-146 -3 C-120 -40 -50 -58 0 -46 C40 -64 110 -46 146 -3 C90 -9 -90 -9 -146 -3 Z" fill="#8fc98a" stroke="none" data-mat="leaf" />
    <path d="M36 -46 L42 -124 L62 -124 L68 -46 Z" fill={CREAM} strokeWidth={2.6} />
    <path d="M39 -80 h26 M40 -100 h24" stroke={CORAL} strokeWidth={6} />
    <path d="M38 -124 h28 v-18 h-28 Z" fill={isLit ? "#ffe08a" : "#cfe6f7"} strokeWidth={2.4} />
    <path d="M34 -142 L52 -160 L70 -142 Z" fill={CORAL} strokeWidth={2.4} />
    <path d="M-92 -36 c-18 0 -22 -22 -8 -28 c2 -16 28 -16 30 0 c18 6 10 30 -10 28 Z" fill={LEAF} stroke="none" data-mat="leaf" />
  </>
);

export const Cloud = ({ k = 1 }: { k?: number }) => (
  <g transform={`scale(${k})`} strokeWidth={2.6 / k}>
    <path d="M-52 0 C-70 -2 -70 -28 -48 -28 C-46 -52 -8 -56 0 -34 C14 -52 50 -42 44 -20 C66 -20 66 0 48 0 Z" fill="#ffffff" />
  </g>
);

/** 집 안 오른쪽 벽의 문. 문턱 가운데가 (0, 0)이다 */
export const HomeDoor = () => (
  <>
    <path d="M-44 0 L-44 -132 C-44 -160 44 -160 44 -132 L44 0 Z" fill={TRUNK} />
    <path d="M-35 0 L-35 -130 C-35 -150 35 -150 35 -130 L35 0 Z" fill={WOOD_LIGHT} />
    <circle cx="0" cy="-104" r="15" fill="#cfe6f7" strokeWidth={2.6} />
    <path d="M0 -119 v30 M-15 -104 h30" strokeWidth={2} />
    <path d="M-26 -70 h52 v48 h-52 Z" strokeWidth={2.2} strokeOpacity={0.4} />
    <circle cx="24" cy="-62" r="4.6" fill={YELLOW} strokeWidth={2.2} />
  </>
);

/** 현관문 옆 벽에 달린 등. 갓만 따로 두어 켜졌을 때 갓이 제 색으로 빛난다 */
export const DoorLamp = () => (
  <>
    <path d="M-7 -8 C-7 -13 7 -13 7 -8 V14 C7 19 -7 19 -7 14 Z" fill={TRUNK} strokeWidth={2.4} />
    <path d="M0 6 C2 20 -2 24 0 -2" fill="none" strokeWidth={3.4} />
    <circle cx="0" cy="12" r="3" fill={YELLOW} strokeWidth={1.8} />
  </>
);

export const DoorLampShade = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-10 -32 C-10 -36 10 -36 10 -32 L18 -8 C14 -3 -14 -3 -18 -8 Z" fill={isLit ? "#ffe6a0" : "#fff3dc"} strokeWidth={2.6} />
    <path d="M-17 -10 C-12 -6 12 -6 17 -10" fill="none" stroke={isLit ? "#f2b45c" : "#e6c9a4"} strokeWidth={2.4} />
  </>
);

export const DoorMat = () => (
  <>
    <path d="M-48 3 l-6 -1 M-50 9 l-6 -0.5 M-52 15 l-6 0 M-54 21 l-6 0.5 M48 3 l6 -1 M50 9 l6 -0.5 M52 15 l6 0 M54 21 l6 0.5" stroke={PINK} strokeWidth={2.4} />
    <path d="M-46 1 H46 C48 1 49 2 49.5 4 L54 21 C54.5 23.5 53 25 51 25 H-51 C-53 25 -54.5 23.5 -54 21 L-49.5 4 C-49 2 -48 1 -46 1 Z" fill={PINK} strokeWidth={2.2} />
    <path d="M-42 5.5 H42 L46 20.5 H-46 Z" stroke="#ffffff" strokeWidth={1.9} strokeOpacity={0.75} />
    <path d="M0 18.5 c-7 -3 -10 -5 -10 -7.5 c0 -2 2.5 -3 5 -3 c2.5 0 4 1 5 2.4 c1 -1.4 2.5 -2.4 5 -2.4 c2.5 0 5 1 5 3 c0 2.5 -3 4.5 -10 7.5 Z" fill="#ffffff" stroke="none" />
  </>
);

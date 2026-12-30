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

export const LAMP_GLASS_Y = -206;

/** 가로등. 밤에는 유리 자리에 빛을 얹는다 */
export const Lamp = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-14 0 C-10 -8 10 -8 14 0 Z" fill="#6b6f7a" />
    <path d="M-5 -4 L-3.4 -196 L3.4 -196 L5 -4 Z" fill="#7b808c" />
    <path d="M-9 -150 h18 M-8 -60 h16" strokeWidth={2.4} />
    <path d="M-18 -196 C-17 -180 17 -180 18 -196 L14 -222 L-14 -222 Z" fill={isLit ? "#ffe9a8" : "#eef1f5"} />
    <path d="M-24 -222 C-20 -244 20 -244 24 -222 Z" fill="#4c505c" />
    <path d="M0 -240 v-8" strokeWidth={4} />
  </>
);

/** 땅에 내려놓은 손잡이 등불의 불꽃 높이 */
export const LANTERN_FLAME_Y = -24;

export const GroundLantern = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-15 -46 C-17 -76 17 -76 15 -46" strokeWidth={3} />
    <path d="M-17 0 C-18 -5 -16 -8 -12 -8 L12 -8 C16 -8 18 -5 17 0 Z" fill="#7a5a4a" />
    <path d="M-12 -8 C-17 -18 -17 -32 -11 -40 L11 -40 C17 -32 17 -18 12 -8 Z" fill={isLit ? "#ffe39a" : "#e6eef4"} />
    <path d="M-4 -8 h8 v-9 h-8 Z" fill="#fff6e8" strokeWidth={2} />
    {isLit && <path d="M0 -36 C8 -27 6 -18 0 -17 C-6 -18 -8 -27 0 -36 Z" fill="#ff9d4a" strokeWidth={1.8} />}
    <path d="M-15 -40 C-12 -52 12 -52 15 -40 Z" fill="#8a6654" />
    <path d="M-16 -8 L-13 -40 M16 -8 L13 -40" strokeWidth={2.2} />
  </>
);

export const Bench = () => (
  <>
    <path d="M-62 0 L-60 -34 M62 0 L60 -34" strokeWidth={5} />
    <path d="M-66 -58 L-66 -44 M66 -58 L66 -44 M0 -58 L0 -44" strokeWidth={4} />
    <path d="M-74 -94 C-40 -98 40 -98 74 -94 C76 -84 76 -72 74 -62 C40 -59 -40 -59 -74 -62 C-76 -72 -76 -84 -74 -94 Z" fill={WOOD_LIGHT} />
    <path d="M-70 -78 C-40 -80 40 -80 70 -78" strokeWidth={2.2} strokeOpacity={0.45} />
    <path d="M-78 -46 C-40 -50 40 -50 78 -46 C80 -41 80 -36 78 -31 C40 -28 -40 -28 -78 -31 C-80 -36 -80 -41 -78 -46 Z" fill={WOOD} />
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
export const Gate = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-68 0 L-66 -138 L-50 -138 L-48 0 Z M48 0 L50 -138 L66 -138 L68 0 Z" fill={WOOD} />
    <path d="M-74 0 h32 M42 0 h32" strokeWidth={5} />
    <path d="M-86 -136 C-60 -164 60 -164 86 -136 L80 -112 C70 -104 60 -104 52 -112 C44 -104 34 -104 26 -112 C18 -104 8 -104 0 -112 C-8 -104 -18 -104 -26 -112 C-34 -104 -44 -104 -52 -112 C-60 -104 -70 -104 -80 -112 Z" fill={CORAL} />
    <path d="M-52 -150 L-52 -112 L-26 -112 L-26 -156 Z M0 -158 L0 -112 L26 -112 L26 -156 Z M52 -150 L52 -112 L80 -112 L86 -136 Z" fill={CREAM} strokeWidth={2.2} />
    <g data-part="hang@-34,-106" transform="translate(-34 -106)">
      <path d="M0 0 v10" strokeWidth={2.2} />
      <ellipse cx="0" cy="22" rx="10" ry="13" fill={isLit ? "#ffe08a" : YELLOW} strokeWidth={2.4} />
      <path d="M-5 10 h10 M-5 34 h10" strokeWidth={2.6} />
    </g>
    <g data-part="hang@34,-106" transform="translate(34 -106)">
      <path d="M0 0 v10" strokeWidth={2.2} />
      <ellipse cx="0" cy="22" rx="10" ry="13" fill={isLit ? "#ffe08a" : PINK} strokeWidth={2.4} />
      <path d="M-5 10 h10 M-5 34 h10" strokeWidth={2.6} />
    </g>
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
export const Sign = ({ icon, isLeft = false }: { icon: TSignIcon; isLeft?: boolean }) => (
  <>
    <path d="M-5 0 L-4 -110 L4 -110 L5 0 Z" fill={TRUNK} />
    <g transform={isLeft ? "scale(-1 1)" : undefined}>
      <path d="M-46 -152 L34 -152 L58 -127 L34 -102 L-46 -102 Z" fill="#ecd6bb" />
    </g>
    {SIGN_ICONS[icon]}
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
          <path d="M-2.500 -152 h5 v68 h-5 Z M-36 -119.500 h72 v5 h-72 Z" fill={CREAM} stroke="none" />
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
    {[-48, -24, 0, 24, 48].map(x => (
      <path key={x} d={`M${x - 8} 0 L${x - 8} -46 L${x} -56 L${x + 8} -46 L${x + 8} 0 Z`} fill={CREAM} />
    ))}
    <path d="M-60 -34 h120 M-60 -16 h120" strokeWidth={3.4} />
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
  <g transform={`scale(${k})`} strokeWidth={3 / k}>
    <path d="M-40 0 C-46 -26 -12 -42 14 -34 C40 -32 50 -10 40 0 Z" fill={STONE} />
    <path d="M-18 -22 c8 -6 18 -6 26 -2" strokeWidth={2.2 / k} strokeOpacity={0.5} />
  </g>
);

/** 분수. 솟고 떨어지는 물은 venuePropsTown의 fountainJets가 그린다 */
export const Fountain = () => (
  <>
    <path d="M-98 -22 C-96 14 96 14 98 -22 C60 -2 -60 -2 -98 -22 Z" fill={STONE} />
    <ellipse cx="0" cy="-22" rx="98" ry="24" fill={STONE_LIGHT} />
    <ellipse cx="0" cy="-23" rx="82" ry="17" fill={WATER} />
    <path d="M-50 -24 c14 -5 28 -5 40 0 M16 -18 c12 -4 24 -4 34 0" stroke="#ffffff" strokeWidth={2.4} strokeOpacity={0.8} />
    <path d="M-13 -24 L-9 -78 L9 -78 L13 -24 Z" fill={STONE_LIGHT} />
    <path d="M-38 -80 C-32 -62 32 -62 38 -80 C22 -88 -22 -88 -38 -80 Z" fill={STONE} />
  </>
);

export const Mailbox = () => (
  <>
    <path d="M-5 0 L-4 -62 L4 -62 L5 0 Z" fill={TRUNK} />
    <path d="M-28 -60 L-28 -94 C-28 -116 28 -116 28 -94 L28 -60 Z" fill={CORAL} />
    <path d="M-15 -88 h30" strokeWidth={4} />
    <path d="M28 -84 L42 -84 L42 -100 L34 -100" fill={YELLOW} />
    <path d="M-8 -72 c-5 -3 -7 -6 -7 -9 c0 -2 2 -4 4 -4 c1 0 3 1 3 3 c1 -2 2 -3 4 -3 c2 0 4 2 4 4 c0 3 -3 6 -8 9 Z" fill={CREAM} strokeWidth={1.8} />
  </>
);

/** 앉아 있는 고양이. 꼬리(wag)는 살랑거린다 */
export const Cat = () => (
  <>
    <g data-part="wag">
      <path d="M16 -6 C34 -6 40 -26 30 -38" strokeWidth={9} stroke="#2d2b28" />
      <path d="M16 -6 C34 -6 40 -26 30 -38" strokeWidth={5} stroke="#f3b77a" />
    </g>
    <path d="M-19 0 C-25 -20 -15 -36 0 -36 C15 -36 25 -20 19 0 Z" fill="#f3b77a" />
    <path d="M-17 -44 L-19 -62 L-7 -54 C-3 -56 3 -56 7 -54 L19 -62 L17 -44 C20 -30 10 -24 0 -24 C-10 -24 -20 -30 -17 -44 Z" fill="#f3b77a" />
    <path d="M-7 -42 v-3 M7 -42 v-3" strokeWidth={3.4} />
    <path d="M-3 -36 c2 2 4 2 6 0" strokeWidth={2} />
    <path d="M-8 -8 v8 M8 -8 v8" strokeWidth={2.2} strokeOpacity={0.5} />
    <path d="M-6 -20 c4 3 8 3 12 0" stroke="#ffffff" strokeWidth={5} strokeOpacity={0.7} />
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

/** 오리. 몸 가운데 물에 닿는 곳이 (0, 0)이고 오른쪽을 본다 */
export const Duck = ({ body = "#ffffff" }: { body?: string }) => (
  <>
    <path d="M4 -18 C-4 -12 -14 -16 -25 -19 C-27 -11 -24 1 -12 3 C-2 5 10 5 16 1 C24 -5 22 -14 18 -18 Z" fill={body} strokeWidth={2} />
    <path d="M-15 -10 C-8 -15 4 -14 7 -9 C5 -1 -8 0 -15 -10 Z" fill={body} strokeWidth={1.8} strokeOpacity={0.55} />
    <path d="M-9 -7 c4 2 8 2 11 0" strokeWidth={1.4} strokeOpacity={0.35} />
    <circle cx="12" cy="-22" r="10" fill={body} strokeWidth={2} />
    <path d="M20 -23 C25 -24 30 -22 30 -20 C29 -17 24 -16 19 -18 Z" fill="#f6a94a" strokeWidth={1.8} />
    <circle cx="10" cy="-18" r="2.6" fill="#f7a8a0" fillOpacity={0.7} stroke="none" />
    <circle cx="15" cy="-24" r="1.9" fill="#2d2b28" stroke="none" />
  </>
);

/** 그네 틀. 줄과 발판은 SwingSeat을 틀 위쪽 가로대에 달아 따로 흔든다 */
export const SwingFrame = () => (
  <>
    <path d="M-176 0 L-152 -250 L-140 -250 L-160 0 Z M-124 0 L-146 -250 L-134 -250 L-108 0 Z" fill={WOOD} />
    <path d="M176 0 L152 -250 L140 -250 L160 0 Z M124 0 L146 -250 L134 -250 L108 0 Z" fill={WOOD} />
    <path d="M-162 -262 L162 -262 C166 -256 166 -250 162 -244 L-162 -244 C-166 -250 -166 -256 -162 -262 Z" fill={WOOD_LIGHT} />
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
    <path d="M-118 -28 L104 -32 L126 28 L-104 32 Z" fill={color} />
    <path d="M-74 -29 L-60 31 M-30 -30 L-16 30 M14 -30 L28 30 M58 -31 L72 29" stroke="#ffffff" strokeWidth={5} strokeOpacity={0.7} />
    <path d="M-114 -8 L112 -12 M-108 12 L120 8" stroke="#ffffff" strokeWidth={5} strokeOpacity={0.7} />
  </>
);

export const Basket = () => (
  <>
    <path d="M-20 -26 C-18 -52 18 -52 20 -26" strokeWidth={4} />
    <path d="M-26 -28 L-22 0 L22 0 L26 -28 Z" fill={WOOD_LIGHT} />
    <path d="M-24 -18 h48 M-23 -9 h46 M-10 -28 v28 M10 -28 v28" strokeWidth={2} strokeOpacity={0.5} />
    <path d="M-28 -28 C-14 -36 14 -36 28 -28 C14 -24 -14 -24 -28 -28 Z" fill={CORAL} />
  </>
);

export const Ball = () => (
  <>
    <circle cx="0" cy="-16" r="16" fill="#ffffff" />
    <path d="M-15 -20 C-6 -12 6 -12 15 -20 M-12 -6 C-4 -14 4 -14 12 -6" stroke={CORAL} strokeWidth={3.4} />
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
        <path d="M-16 0 L-20 -26 L10 -26 L6 0 Z" fill={BLUE} />
        <path d="M-20 -26 C-16 -42 6 -42 10 -26" strokeWidth={2.6} />
        <path d="M22 0 L34 -34" strokeWidth={4} />
        <path d="M28 -32 l12 -4 l4 12 l-12 4 Z" fill={CORAL} strokeWidth={2.4} />
      </>
    )}
    {stage >= 1 && <path d="M-44 0 C-42 -24 42 -24 44 0 Z" fill="#ecd39c" />}
    {stage >= 2 && <path d="M-22 -14 L-20 -52 L-25 -52 L-25 -63 L-15 -63 L-15 -57 L-5 -57 L-5 -63 L5 -63 L5 -57 L15 -57 L15 -63 L25 -63 L25 -52 L20 -52 L22 -14 Z" fill="#f0dba8" />}
    {stage >= 2 && <path d="M-6 -16 v-12 c0 -8 12 -8 12 0 v12 Z" fill="#c9a86a" strokeWidth={2.2} />}
    {stage >= 3 && (
      <>
        <path d="M-48 -6 L-46 -36 L-50 -36 L-50 -45 L-42 -45 L-42 -40 L-34 -40 L-34 -45 L-26 -45 L-26 -36 L-30 -36 L-28 -6 Z" fill="#f0dba8" />
        <path d="M48 -6 L46 -36 L50 -36 L50 -45 L42 -45 L42 -40 L34 -40 L34 -45 L26 -45 L26 -36 L30 -36 L28 -6 Z" fill="#f0dba8" />
        <path d="M0 -62 V-96" strokeWidth={2.8} />
        <path d="M0 -96 L22 -89 L0 -81 Z" fill={CORAL} strokeWidth={2.4} />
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
export const Campfire = () => (
  <>
    <ellipse cx="-30" cy="0" rx="9" ry="6" fill={STONE} strokeWidth={2.2} />
    <ellipse cx="30" cy="0" rx="9" ry="6" fill={STONE} strokeWidth={2.2} />
    <ellipse cx="0" cy="5" rx="9" ry="6" fill={STONE} strokeWidth={2.2} />
    <path d="M-30 -6 L26 -20 L30 -10 L-26 4 Z" fill={TRUNK} />
    <path d="M30 -6 L-26 -20 L-30 -10 L26 4 Z" fill={WOOD} />
    <path data-part="flame" d="M0 -10 C-26 -30 -10 -54 -2 -78 C10 -56 28 -32 0 -10 Z" fill="#f6a94a" />
    <path data-part="flame-b" d="M0 -12 C-12 -26 -4 -40 1 -54 C8 -40 14 -26 0 -12 Z" fill={YELLOW} strokeWidth={2} />
  </>
);

export const Log = () => (
  <>
    <path d="M-40 -24 C-44 -14 -44 -6 -40 4 L38 4 C44 -4 44 -16 38 -24 Z" fill={TRUNK} />
    <ellipse cx="38" cy="-10" rx="7" ry="14" fill={WOOD_LIGHT} />
    <path d="M-26 -10 h22 M0 -2 h18" strokeWidth={2.2} strokeOpacity={0.5} />
  </>
);

/** 모래 위에 올려 둔 작은 배 */
export const Boat = () => (
  <>
    <path d="M70 -52 L148 -4" strokeWidth={5} stroke="#2d2b28" />
    <path d="M70 -52 L148 -4" strokeWidth={2.4} stroke={WOOD_LIGHT} />
    <path d="M-128 -52 L128 -52 C116 -10 72 4 0 4 C-72 4 -116 -10 -128 -52 Z" fill={BLUE} />
    <path d="M-128 -52 L128 -52 L122 -38 C60 -34 -60 -34 -122 -38 Z" fill={CREAM} />
    <path d="M-70 -20 c40 8 100 8 140 0" stroke="#ffffff" strokeWidth={3} strokeOpacity={0.6} />
    <path d="M142 -12 l14 4 l-4 14 l-14 -4 Z" fill={WOOD} strokeWidth={2.4} />
  </>
);

export const Shell = ({ color = "#f7c6d3" }: { color?: string }) => (
  <>
    <path d="M-13 0 C-18 -16 18 -16 13 0 Z" fill={color} strokeWidth={2.4} />
    <path d="M0 0 v-11 M-6 0 l-3 -9 M6 0 l3 -9" strokeWidth={1.8} strokeOpacity={0.6} />
  </>
);

export const Starfish = () => <path d="M0 -24 l5 9 l11 1 l-8 8 l3 11 l-11 -6 l-11 6 l3 -11 l-8 -8 l11 -1 Z" fill="#f6a94a" strokeWidth={2.4} />;

/** 게. 다리(legs)는 걸을 때 까딱인다 */
export const Crab = () => (
  <>
    <g data-part="legs">
      <path d="M-12 -6 l-10 6 M-10 -3 l-8 8 M12 -6 l10 6 M10 -3 l8 8" strokeWidth={2.6} />
    </g>
    <path d="M-14 -10 l-8 -8 M14 -10 l8 -8" strokeWidth={2.6} />
    <circle cx="-24" cy="-20" r="5" fill={CORAL} strokeWidth={2.2} />
    <circle cx="24" cy="-20" r="5" fill={CORAL} strokeWidth={2.2} />
    <ellipse cx="0" cy="-9" rx="15" ry="10" fill={CORAL} />
    <path d="M-5 -18 v-6 M5 -18 v-6" strokeWidth={2.6} />
  </>
);

/** 멀리 떠 있는 돛단배. 물에 닿는 가운데가 (0, 0)이다 */
export const Sailboat = () => (
  <>
    <path d="M0 -8 V-62" strokeWidth={2.6} />
    <path d="M3 -60 L32 -14 L3 -14 Z" fill={CREAM} strokeWidth={2.4} />
    <path d="M-3 -52 L-22 -14 L-3 -14 Z" fill={PINK} strokeWidth={2.4} />
    <path d="M-30 -10 L34 -10 C28 2 -22 2 -30 -10 Z" fill={WOOD} strokeWidth={2.4} />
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

/** 나비. 날개(flap)는 접었다 편다 */
export const Butterfly = ({ color }: { color: string }) => (
  <>
    <g data-part="flap">
      <path d="M0 0 C-14 -16 -22 -4 -10 4 C-18 10 -8 16 0 4 Z" fill={color} strokeWidth={1.8} />
      <path d="M0 0 C14 -16 22 -4 10 4 C18 10 8 16 0 4 Z" fill={color} strokeWidth={1.8} />
    </g>
    <path d="M0 -4 v10" strokeWidth={2.6} />
  </>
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
    <path d="M-46 2 L46 2 L54 24 L-54 24 Z" fill={PINK} />
    <path d="M-34 13 h68" stroke="#ffffff" strokeWidth={4} strokeOpacity={0.7} />
  </>
);

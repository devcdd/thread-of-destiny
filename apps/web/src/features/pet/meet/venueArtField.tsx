import { Wicker } from "./venueArt";
import { Blush, Eye, Eyes } from "./venueArtCritters";

/**
 * 벚꽃길, 목장, 호숫가에 놓는 그림 조각. venueArt.tsx와 같은 손그림 선으로 읽는다.
 * 조각마다 바닥에 닿는 가운데가 (0, 0)이고 위쪽이 음수다. 따로 움직이는 부분은 data-part에 이름과 축을 단다
 */

const BARK = "#8a6a55";
const WOOD = "#c9966b";
const WOOD_LIGHT = "#dcae86";
const TRUNK = "#b98a62";
const LEAF = "#9ccf9a";
const LEAF_DARK = "#8cc68f";
const STEM = "#5f9a5c";
const CREAM = "#fff6ec";
const PINK = "#f7b2c4";
const PETAL = "#f9c6d4";
const PETAL_LIGHT = "#fde0e8";
const CORAL = "#e8695a";
const BLUE = "#8fb4e3";
const YELLOW = "#f6cf5f";
const STONE = "#c5cad6";
const STONE_LIGHT = "#d9dde6";
const LIT = "#ffe08a";
const GLASS = "#cfe6f7";
const SOIL = "#a9805f";
const STRAW = "#f0d27a";
const INK = "#2d2b28";

const BLOSSOM_SPOTS = [
  [-112, -204],
  [-44, -302],
  [30, -244],
  [102, -274],
  [124, -184],
  [-24, -152],
  [-72, -262],
] as const;

/** 끝이 갈라진 다섯 잎의 벚꽃 한 송이 */
const CherryBloom = ({ x, y, turn }: { x: number; y: number; turn: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn})`} strokeWidth={1}>
    {[0, 72, 144, 216, 288].map(angle => (
      <path key={angle} d="M0 0 C-6 -3 -7.500 -10 -3 -13 L0 -10.500 L3 -13 C7.500 -10 6 -3 0 0 Z" fill="#ffdbe7" strokeOpacity={0.4} transform={`rotate(${angle})`} />
    ))}
    <circle cx="0" cy="0" r="2.6" fill="#ec86a8" stroke="none" />
  </g>
);

export const CherryTree = ({ bloom = PETAL, k = 1 }: { bloom?: string; k?: number }) => (
  <g transform={`scale(${k})`} strokeWidth={3.4 / k}>
    <path d="M-20 0 C-14 -44 -18 -84 -34 -128 L-14 -138 C-8 -112 2 -112 6 -150 L26 -146 C22 -100 14 -50 22 0 Z" fill={BARK} />
    <path d="M-4 -40 c5 -10 5 -24 1 -36 M8 -84 c3 -8 3 -16 1 -24" strokeWidth={2 / k} strokeOpacity={0.45} />
    <path d="M-150 -168 C-196 -226 -152 -300 -92 -290 C-82 -352 12 -372 52 -322 C112 -350 184 -298 162 -236 C202 -198 170 -128 110 -140 C80 -100 0 -98 -32 -134 C-82 -108 -152 -122 -150 -168 Z" fill={bloom} data-mat="leaf" />
    {BLOSSOM_SPOTS.map(([x, y]) => (
      <CherryBloom key={x} x={x} y={y} turn={x * 7} />
    ))}
  </g>
);

/** 소원 나무. 쪽지는 달 때마다 늘어서 prop이 그린다 */
export const WishTree = () => (
  <>
    <path d="M-12 0 C-8 -40 -10 -70 -16 -100 L14 -100 C10 -70 8 -40 14 0 Z" fill={BARK} />
    <path d="M-96 -120 C-126 -160 -100 -210 -58 -204 C-50 -246 14 -258 40 -224 C84 -240 128 -200 110 -158 C132 -126 104 -90 66 -100 C40 -76 -20 -76 -40 -100 C-70 -86 -100 -96 -96 -120 Z" fill={PETAL_LIGHT} data-mat="leaf" />
    <path d="M-50 -160 c10 -8 22 -8 30 0 M20 -200 c12 -6 24 -2 30 8" strokeWidth={2.2} strokeOpacity={0.35} />
    <path d="M-13 -36 C-4 -30 6 -30 13 -36" stroke={CORAL} strokeWidth={5} />
    <path d="M9 -34 l6 16 M12 -34 l10 12" stroke={CORAL} strokeWidth={3} />
  </>
);

/** 쪽지를 매다는 자리. 소원 나무의 밑동에서 잰다 */
export const WISH_SPOTS = Array.from({ length: 12 }, (_, index) => [-88 + index * 16, -92 - ((index * 37) % 22)] as const);

/** 청사초롱을 매단 줄. 양쪽 장대 밑 사이의 가운데가 (0, 0)이고 폭은 300이다 */
/** 청사초롱을 매단 줄. 양쪽 장대 밑 사이의 가운데가 (0, 0)이고 폭은 300이다 */
export const SilkLanterns = ({ isLit }: { isLit: boolean }) => (
  <>
    {[-150, 150].map(x => (
      <g key={x}>
        <path d={`M${x - 4.5} 0 L${x - 3.5} -272 H${x + 3.5} L${x + 4.5} 0 Z`} fill={WOOD} strokeWidth={2.6} />
        {[-60, -200].map(y => (
          <g key={y}>
            <path d={`M${x - 5} ${y} h10 M${x - 5} ${y - 8} h10`} strokeWidth={5} />
            <path d={`M${x - 5} ${y} h10 M${x - 5} ${y - 8} h10`} stroke={CORAL} strokeWidth={2.4} />
          </g>
        ))}
        <circle cx={x} cy="-276" r="6.4" fill="#f2c14e" strokeWidth={2.4} />
        <path d={`M${x - 15} 2 C${x - 16} -9 ${x - 5} -11 ${x - 2} -7 C${x + 3} -13 ${x + 16} -9 ${x + 15} 2 C${x + 6} 5 ${x - 6} 5 ${x - 15} 2 Z`} fill={STONE} strokeWidth={2.2} />
      </g>
    ))}
    <path d="M-150 -264 C-80 -230 80 -230 150 -264" strokeWidth={4.4} />
    <path d="M-150 -264 C-80 -230 80 -230 150 -264" stroke="#ecd6a4" strokeWidth={2} />
    {[-90, -30, 30, 90].map(x => {
      const y = -239 - (x / 150) ** 2 * 25;
      return (
        <g key={x} data-part={`hang@${x},${y}`}>
          <path d={`M${x} ${y} v9`} strokeWidth={2} />
          <path d={`M${x - 15} ${y + 26} C${x - 15} ${y + 14} ${x - 9} ${y + 10} ${x - 6} ${y + 10} H${x + 6} C${x + 9} ${y + 10} ${x + 15} ${y + 14} ${x + 15} ${y + 26} Z`} fill={isLit ? "#ffa98c" : CORAL} strokeWidth={2.2} />
          <path d={`M${x - 15} ${y + 26} C${x - 15} ${y + 38} ${x - 9} ${y + 42} ${x - 6} ${y + 42} H${x + 6} C${x + 9} ${y + 42} ${x + 15} ${y + 38} ${x + 15} ${y + 26} Z`} fill={isLit ? "#a9c8ff" : BLUE} strokeWidth={2.2} />
          <path d={`M${x - 5} ${y + 11} C${x - 8} ${y + 20} ${x - 8} ${y + 32} ${x - 5} ${y + 41} M${x + 5} ${y + 11} C${x + 8} ${y + 20} ${x + 8} ${y + 32} ${x + 5} ${y + 41}`} strokeWidth={1.4} strokeOpacity={0.32} />
          <path d={`M${x - 11} ${y + 20} C${x - 10} ${y + 17} ${x - 9} ${y + 15.5} ${x - 7.5} ${y + 14.5}`} stroke="#ffffff" strokeWidth={2.2} strokeOpacity={0.9} />
          <path d={`M${x - 7} ${y + 9} h14 M${x - 7} ${y + 43} h14`} strokeWidth={5} />
          <path d={`M${x - 7} ${y + 9} h14 M${x - 7} ${y + 43} h14`} stroke="#f2c14e" strokeWidth={2.4} />
          <path d={`M${x} ${y + 45} v14 M${x - 3} ${y + 48} v9 M${x + 3} ${y + 48} v9`} stroke="#f2c14e" strokeWidth={2.2} />
        </g>
      );
    })}
  </>
);

/** 석등. 불 켜진 창은 바닥에서 73만큼 위다 */
/** 석등. 불 켜진 창은 바닥에서 73만큼 위다 */
export const StoneLantern = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-25 1 L-22 -10 H22 L25 1 C10 4 -10 4 -25 1 Z" fill={STONE} />
    <path d="M-17 -10 L-13 -18 H13 L17 -10 Z" fill={STONE_LIGHT} strokeWidth={2.4} />
    <path d="M-8 -18 C-6 -28 -6 -38 -8 -46 H8 C6 -38 6 -28 8 -18 Z" fill={STONE_LIGHT} />
    <path d="M-8 -31 H8" strokeWidth={6} />
    <path d="M-8 -31 H8" stroke={STONE} strokeWidth={3} />
    <path d="M-23 -52 H23 L15 -44 C8 -42 -8 -42 -15 -44 Z" fill={STONE} strokeWidth={2.6} />
    <path d="M-15 -52 L-16 -86 H16 L15 -52 Z" fill={STONE_LIGHT} />
    <path d="M-9 -58 V-73 C-9 -83 9 -83 9 -73 V-58 Z" fill={isLit ? LIT : "#7f889d"} strokeWidth={2.4} />
    <path d="M0 -80 V-58 M-9 -68 H9" stroke={STONE_LIGHT} strokeWidth={2.2} />
    <path d="M-36 -88 C-32 -82 32 -82 36 -88 C24 -92 13 -102 8 -112 H-8 C-13 -102 -24 -92 -36 -88 Z" fill={STONE} />
    <path d="M-36 -88 C-38 -94 -33 -96 -30 -92 M36 -88 C38 -94 33 -96 30 -92" strokeWidth={2.4} />
    <path d="M-17 -96 C-11 -101 -7 -106 -5 -110" stroke="#ffffff" strokeWidth={2.6} strokeOpacity={0.8} />
    <path d="M-10 -112 H10 C10 -118 -10 -118 -10 -112 Z" fill={STONE_LIGHT} strokeWidth={2.2} />
    <path d="M0 -132 C6 -126 7 -118 0 -116 C-7 -118 -6 -126 0 -132 Z" fill={STONE_LIGHT} strokeWidth={2.2} />
    <path d="M-34 -87 C-34 -92 -26 -95 -22 -91 C-18 -95 -11 -92 -13 -86 C-20 -83 -28 -83 -34 -87 Z M-26 2 C-29 -6 -20 -9 -17 -5 C-13 -9 -6 -5 -8 1 C-13 4 -20 4 -26 2 Z" fill={LEAF_DARK} strokeWidth={1.9} />
  </>
);

export const PetalBasket = () => (
  <>
    <path d="M-25 -28 C-26 -66 26 -66 25 -28" stroke="#8a5a3c" strokeWidth={5.4} />
    <path d="M-25 -28 C-26 -66 26 -66 25 -28" stroke="#d79f66" strokeWidth={2.8} />
    <g transform="scale(1.14 1)">
      <Wicker />
    </g>
    <path d="M-31 -27 C-35 -37 -26 -42 -20 -39 C-17 -47 -5 -47 -2 -41 C3 -48 16 -47 18 -39 C27 -42 35 -36 31 -27 C20 -22 -20 -22 -31 -27 Z" fill={PETAL} strokeWidth={2} />
    <path d="M-24 -33 c4 -4 8 -3 9 1 M-9 -38 c4 -4 9 -2 9 2 M8 -37 c4 -4 9 -2 9 2 M-14 -28 c4 -3 8 -2 9 1 M4 -29 c4 -3 8 -2 9 1" stroke={PETAL_LIGHT} strokeWidth={2.4} />
    <path d="M38 -5 C41 -10 50 -8 48 -3 C45 1 38 0 38 -5 Z" fill={PETAL} strokeWidth={1.6} />
    <path d="M-50 -3 C-48 -8 -39 -7 -40 -2 C-42 2 -50 1 -50 -3 Z" fill={PETAL_LIGHT} strokeWidth={1.6} />
  </>
);

/** 빨간 헛간. 다락 창은 바닥에서 192만큼 위다 */
export const Barn = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-140 0 L-140 -150 L-100 -214 L0 -262 L100 -214 L140 -150 L140 0 Z" fill={CORAL} />
    <path d="M-120 -150 V-2 M-100 -56 V-2 M-100 -206 V-104 M-80 -150 V-100 M-80 -58 V-2 M-64 -150 V-2 M-64 -226 V-156 M-44 -236 V-156 M44 -236 V-156 M64 -226 V-156 M64 -150 V-2 M80 -150 V-100 M80 -58 V-2 M100 -206 V-104 M100 -56 V-2 M120 -150 V-2 M-40 -150 V-108 M-20 -150 V-108 M0 -150 V-108 M20 -150 V-108 M40 -150 V-108" stroke="#b9463c" strokeWidth={2.2} strokeOpacity={0.55} />
    <path d="M-158 -142 L-113 -224 L0 -280 L113 -224 L158 -142 L138 -134 L97 -205 L0 -253 L-97 -205 L-138 -134 Z" fill={BARK} />
    <path d="M-152 -144 L-109 -221 L0 -275 L109 -221 L152 -144" stroke="#a98670" strokeWidth={3} />
    <path d="M-139 -154 H139 V-146 H-139 Z" fill={CREAM} strokeWidth={2} />
    <path d="M-140 -6 V-146 M140 -6 V-146" stroke={CREAM} strokeWidth={5} />
    <path d="M-30 -218 h60 v52 h-60 Z" fill={CREAM} strokeWidth={2.2} />
    <path d="M-24 -212 h48 v40 h-48 Z" fill={isLit ? LIT : "#7a4a42"} strokeWidth={2} />
    <path d="M0 -212 v40 M-24 -192 h48" stroke={CREAM} strokeWidth={3.6} />
    <path d="M-60 0 L-60 -108 L60 -108 L60 0 Z" fill={CREAM} strokeWidth={2.2} />
    <path d="M-53 0 L-53 -101 L-3 -101 L-3 0 Z M3 0 L3 -101 L53 -101 L53 0 Z" fill="#c9544a" strokeWidth={2} />
    <path d="M-50 -98 L-6 -3 M-6 -98 L-50 -3 M50 -98 L6 -3 M6 -98 L50 -3" stroke={CREAM} strokeWidth={4.4} />
    <path d="M-9 -54 v10 M9 -54 v10" stroke="#7a4a42" strokeWidth={3.4} />
    {[-100, 100].map(x => (
      <g key={x}>
        <path d={`M${x - 23} -101 h46 v46 h-46 Z`} fill={CREAM} strokeWidth={2.2} />
        <path d={`M${x - 17} -95 h34 v34 h-34 Z`} fill={isLit ? LIT : GLASS} strokeWidth={1.9} />
        <path d={`M${x} -95 v34 M${x - 17} -78 h34`} stroke={CREAM} strokeWidth={3} />
        <path d={`M${x - 27} -53 h54 v6 h-54 Z`} fill={WOOD_LIGHT} strokeWidth={2} />
      </g>
    ))}
  </>
);

/** 풍차의 날개가 도는 축이 바닥에서 떨어진 높이 */
export const WINDMILL_HUB = 236;

/** 풍차의 몸통. 날개는 따로 돌려서 WindmillBlades로 그린다 */
export const WindmillTower = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-53 0 C-46 -80 -39 -160 -34 -238 L34 -238 C39 -160 46 -80 53 0 C30 4 -30 4 -53 0 Z" fill={CREAM} />
    <path d="M-43 -120 h15 M-36 -108 h14 M22 -196 h12 M16 -184 h14 M-32 -204 h13 M24 -58 h18 M18 -46 h16 M-46 -40 h14 M-38 -28 h12 M28 -134 h12" stroke="#d3bda9" strokeWidth={5} />
    <path d="M-60 -10 C-56 -16 -40 -16 -36 -10 C-28 -14 -20 -10 -20 -4 C-26 4 -52 4 -60 -2 Z M20 -4 C22 -12 32 -14 38 -10 C44 -16 56 -14 60 -8 C62 0 50 4 36 4 C28 4 20 2 20 -4 Z" fill="#c5cad6" strokeWidth={2} />
    <path d="M-44 -234 C-40 -256 -20 -282 0 -286 C20 -282 40 -256 44 -234 C20 -226 -20 -226 -44 -234 Z" fill={CORAL} />
    <path d="M-37 -246 C-14 -238 14 -238 37 -246 M-27 -262 C-10 -256 10 -256 27 -262" stroke="#c9544a" strokeWidth={2.6} />
    <path d="M-54 -97 v-19 M-36 -96 v-19 M-18 -95 v-19 M0 -95 v-19 M18 -95 v-19 M36 -96 v-19 M54 -97 v-19" stroke={WOOD} strokeWidth={4} />
    <path d="M-60 -119 h120 v6 h-120 Z M-62 -98 h124 v10 h-124 Z" fill={WOOD_LIGHT} strokeWidth={2} />
    <path d="M-21 1 v-48 c0 -24 42 -24 42 0 v48 Z" fill={BARK} strokeWidth={2.2} />
    <path d="M-15 1 v-46 c0 -17 30 -17 30 0 v46 Z" fill={WOOD} strokeWidth={2} />
    <path d="M9 -22 v0.01" stroke={YELLOW} strokeWidth={5} />
    <path d="M-17 -170 h34 v40 h-34 Z" fill={WOOD_LIGHT} strokeWidth={2} />
    <path d="M-12 -165 h24 v30 h-24 Z" fill={isLit ? LIT : GLASS} strokeWidth={1.9} />
    <path d="M0 -165 v30 M-12 -150 h24" stroke={CREAM} strokeWidth={2.6} />
  </>
);

/** 풍차 날개. 축이 (0, 0)이다 */
export const WindmillBlades = () => (
  <>
    {[0, 90, 180, 270].map(angle => (
      <g key={angle} transform={`rotate(${angle})`}>
        <path d="M2 -32 C14 -34 26 -35 38 -36 C40 -72 40 -110 38 -148 C26 -150 14 -150 2 -148 Z" fill={CREAM} strokeWidth={2} />
        <path d="M2 -60 H39 M2 -88 H40 M2 -116 H40 M20 -34 V-149" stroke={WOOD} strokeWidth={2.6} />
        <path d="M0 0 V-154" stroke="#8a5a3c" strokeWidth={7} />
        <path d="M-1 -6 V-152" stroke={WOOD} strokeWidth={3} />
      </g>
    ))}
    <circle cx="0" cy="0" r="13" fill={WOOD} strokeWidth={2.2} />
    <circle cx="0" cy="0" r="7" fill={YELLOW} strokeWidth={2} />
  </>
);

/** 나란히 놓은 건초 두 덩이. 위에 앉는다 */
/** 나란히 놓은 건초 두 덩이. 위에 앉는다 */
export const HayBales = () => (
  <>
    <path d="M-84 0 l-10 -3 M-82 -8 l-12 -6 M-80 -22 l-10 -6 M80 0 l12 -4 M82 -10 l11 -4 M80 -24 l10 -5 M-20 -47 l-4 -8 M30 -47 l5 -8 M-50 -47 l-6 -7 M58 -47 l3 -8" stroke="#e2b84c" strokeWidth={2.8} />
    {[-40, 40].map((x, index) => (
      <g key={x}>
        <path d={`M${x - 39} -1 L${x - 40} -34 H${x + 40} L${x + 39} -1 C${x + 20} 3 ${x - 20} 3 ${x - 39} -1 Z`} fill={index ? "#ecc55c" : STRAW} strokeWidth={2.4} />
        <path d={`M${x - 40} -33 L${x - 31} -47 H${x + 33} L${x + 40} -33 C${x + 20} -30 ${x - 20} -30 ${x - 40} -33 Z`} fill="#ffe69a" strokeWidth={2.4} />
        <path d={`M${x - 32} -26 h9 M${x - 10} -28 h13 M${x + 20} -25 h12 M${x - 34} -16 h7 M${x - 9} -18 h14 M${x + 22} -14 h9 M${x - 32} -7 h10 M${x - 7} -8 h10 M${x + 20} -5 h13 M${x - 24} -41 h10 M${x - 4} -43 h12 M${x + 22} -39 h8`} stroke="#c9982f" strokeWidth={1.8} strokeOpacity={0.7} />
        <path d={`M${x - 29} -21 h8 M${x - 4} -23 h10 M${x + 24} -20 h8 M${x - 8} -12 h11 M${x - 31} -11 h7 M${x + 21} -9 h10`} stroke="#fff0b4" strokeWidth={1.9} />
        {[-17, 17].map(dx => (
          <g key={dx}>
            <path d={`M${x + dx * 0.84} -47 L${x + dx} -32 V1`} strokeWidth={5.6} />
            <path d={`M${x + dx * 0.84} -47 L${x + dx} -32 V1`} stroke={CORAL} strokeWidth={3} />
          </g>
        ))}
      </g>
    ))}
  </>
);

const STRAWS = Array.from({ length: 64 }, (_, index) => {
  const down = ((index * 0.7549 + 0.2) % 1) ** 0.7;
  const side = ((index * 0.5698 + 0.13) % 1) * 2 - 1;
  const lean = side * 0.8 + Math.sin(index * 3.1) * 0.5;
  return { x: side * (10 + down * 44), y: -76 + down * 68, dx: lean * 8, dy: 10 - Math.abs(lean) * 3, isLight: index % 3 === 0 };
});

/** 쇠스랑을 꽂아 둔 건초 더미 */
export const HayStack = () => (
  <>
    <path d="M44 -20 L62 -112" stroke="#a9744a" strokeWidth={5.4} />
    <path d="M52 -110 l-2 -22 M62 -112 l2 -24 M72 -110 l8 -20 M50 -110 h24" stroke="#8b93a8" strokeWidth={3.6} />
    <path d="M-60 -12 l-12 -4 M-58 -26 l-10 -8 M-48 -44 l-10 -7 M-36 -60 l-8 -9 M-18 -76 l-5 -10 M4 -82 l3 -11 M22 -74 l7 -9 M38 -58 l9 -7 M50 -42 l11 -6 M58 -24 l11 -5 M62 -8 l11 -1 M-62 -2 l-10 3" stroke="#e2b84c" strokeWidth={3} />
    <path d="M-66 1 C-68 -12 -62 -24 -57 -31 C-54 -44 -44 -54 -37 -60 C-30 -74 -14 -84 1 -83 C16 -84 30 -74 36 -61 C46 -54 54 -44 57 -31 C63 -22 68 -12 66 1 C40 5 -40 5 -66 1 Z" fill={STRAW} strokeWidth={2.2} />
    {STRAWS.map(({ x, y, dx, dy, isLight }) => (
      <path key={x} d={`M${x} ${y} l${dx} ${dy}`} stroke={isLight ? "#ffeaa0" : "#d0a03c"} strokeWidth={2} />
    ))}
  </>
);

export const Sunflower = ({ k = 1 }: { k?: number }) => (
  <g transform={`scale(${k})`} strokeWidth={2.4 / k}>
    <path d="M0 0 C-2 -30 2 -60 0 -92" stroke={STEM} strokeWidth={4.4 / k} />
    <path d="M0 -30 C-16 -34 -24 -46 -22 -56 C-8 -54 -2 -42 0 -30 Z M0 -52 C14 -54 24 -64 22 -76 C8 -74 2 -64 0 -52 Z" fill={LEAF_DARK} />
    {Array.from({ length: 10 }, (_, index) => (
      <ellipse key={index} cx="0" cy="-124" rx="6.5" ry="10" fill={YELLOW} transform={`rotate(${index * 36} 0 -106)`} />
    ))}
    <circle cx="0" cy="-106" r="11" fill="#8a5a3c" />
  </g>
);

export const Scarecrow = () => (
  <>
    <path d="M0 0 V-120 M-46 -84 H46" stroke="#a9744a" strokeWidth={6} />
    <path d="M-50 -78 l-13 -3 M-50 -84 l-14 3 M-50 -89 l-11 -6 M50 -78 l13 -3 M50 -84 l14 3 M50 -89 l11 -6" stroke="#e2b84c" strokeWidth={3} />
    <path d="M-25 -42 l-5 15 M-15 -41 l-3 18 M-5 -40 l-1 16 M5 -40 l1 18 M15 -41 l3 16 M25 -42 l5 16" stroke="#e2b84c" strokeWidth={3.4} />
    <path d="M-27 -98 C-12 -94 12 -94 27 -98 C38 -97 47 -94 51 -90 C52 -85 51 -79 49 -75 C40 -79 33 -80 27 -80 C28 -66 29 -52 30 -41 C12 -37 -12 -37 -30 -41 C-29 -52 -28 -66 -27 -80 C-33 -80 -40 -79 -49 -75 C-51 -79 -52 -85 -51 -90 C-47 -94 -38 -97 -27 -98 Z" fill={BLUE} />
    <path d="M-28 -60 C-12 -57 12 -57 28 -60 M-29 -50 C-12 -47 12 -47 29 -50" stroke="#6f97cc" strokeWidth={2.6} />
    <path d="M-15 -70 l14 2 l-2 14 l-14 -2 Z" fill={YELLOW} strokeWidth={1.9} />
    <path d="M-15 -66 l-3 0.6 M-11 -70 v-3.4 M-4 -56 l3 1" strokeWidth={1.5} strokeOpacity={0.6} />
    <path d="M10 -80 v0.01 M10 -70 v0.01" stroke={CREAM} strokeWidth={4} />
    <path d="M-19 -122 C-20 -104 -12 -96 0 -96 C12 -96 20 -104 19 -122 Z" fill="#f6e4c2" strokeWidth={2.2} />
    <path d="M-20 -124 l-5 12 M-16 -124 l-6 14 M20 -124 l5 12 M16 -124 l6 14" stroke="#e2b84c" strokeWidth={3} />
    <Eyes y={-114} gap={7.5} r={2.6} />
    <Blush y={-108} gap={11.5} />
    <path d="M-5 -105 C-3 -102 3 -102 5 -105" strokeWidth={1.7} />
    <path d="M-34 -123 C-26 -130 26 -130 34 -123 C24 -116 -24 -116 -34 -123 Z" fill={STRAW} strokeWidth={2.2} />
    <path d="M-18 -126 C-18 -150 -8 -156 2 -154 C14 -153 18 -146 18 -126 C8 -123 -8 -123 -18 -126 Z" fill={STRAW} strokeWidth={2.2} />
    <path d="M-18 -133 C-8 -130 8 -130 18 -133 L18 -126 C8 -123 -8 -123 -18 -126 Z" fill={CORAL} strokeWidth={1.9} />
  </>
);

export const AppleTree = () => (
  <>
    <path d="M-20 0 C-14 -50 -16 -90 -22 -130 L22 -130 C16 -90 14 -50 20 0 Z" fill={TRUNK} />
    <path d="M-6 -40 c4 6 4 14 0 20 M6 -90 c-3 6 -3 12 0 18" strokeWidth={2.2} strokeOpacity={0.5} />
    <path d="M-130 -150 C-170 -200 -134 -262 -80 -254 C-70 -308 16 -322 48 -280 C104 -300 160 -252 140 -200 C172 -166 144 -112 94 -124 C66 -92 -10 -90 -34 -122 C-80 -100 -134 -112 -130 -150 Z" fill={LEAF_DARK} data-mat="leaf" />
  </>
);

/** 사과가 달리는 자리. 사과나무의 밑동에서 잰다 */
export const APPLE_SPOTS = [
  [-84, -186],
  [-30, -246],
  [40, -218],
  [96, -176],
  [-18, -156],
  [58, -138],
] as const;

export const Apple = () => (
  <>
    <path d="M0 -8 C0.5 -12 2 -15 5 -17" stroke="#8a5a3c" strokeWidth={2.6} />
    <path d="M2 -12 C6 -19 14 -19 17 -15 C13 -10 7 -9 2 -12 Z" fill={LEAF_DARK} strokeWidth={1.6} />
    <path d="M0 -8 C-4 -12 -12 -10 -12 -1 C-12 7 -6 12 -2.5 11.5 C-1 11 1 11 2.5 11.5 C6 12 12 7 12 -1 C12 -10 4 -12 0 -8 Z" fill={CORAL} strokeWidth={2} />
    <path d="M-7.5 -2 C-7.5 -5 -6 -6.5 -4 -7" stroke="#ffffff" strokeWidth={2.2} strokeOpacity={0.75} />
  </>
);

/** 나무 울타리 한 칸. 폭은 220이다 */
/** 나무 울타리 한 칸. 폭은 220이다 */
export const RailFence = () => (
  <>
    {[-41, -18].map((y, index) => (
      <g key={y}>
        <path d={`M-114 ${y - 5} C-60 ${y - 7 + index} 60 ${y - 3 - index} 114 ${y - 5} V${y + 5} C60 ${y + 7 - index} -60 ${y + 3 + index} -114 ${y + 5} Z`} fill={index ? WOOD_LIGHT : "#dcae86"} strokeWidth={2.4} />
        <path d={`M-96 ${y} C-80 ${y - 1.5} -60 ${y + 1} -44 ${y} M20 ${y} C40 ${y + 1.5} 60 ${y - 1} 82 ${y}`} strokeWidth={1.4} strokeOpacity={0.35} />
      </g>
    ))}
    {[-110, 0, 110].map(x => (
      <g key={x}>
        <path d={`M${x - 8} 1 L${x - 8} -54 C${x - 8} -63 ${x + 8} -63 ${x + 8} -54 L${x + 8} 1 C${x + 3} 3 ${x - 3} 3 ${x - 8} 1 Z`} fill={WOOD} strokeWidth={2.4} />
        <path d={`M${x} -41 v.1 M${x} -18 v.1`} strokeWidth={3.6} />
        <path d={`M${x - 14} 3 C${x - 16} -6 ${x - 7} -8 ${x - 4} -4 C${x - 1} -10 ${x + 9} -9 ${x + 9} -3 C${x + 15} -5 ${x + 17} 1 ${x + 13} 3 C${x + 4} 5 ${x - 6} 5 ${x - 14} 3 Z`} fill={LEAF_DARK} strokeWidth={1.8} />
      </g>
    ))}
  </>
);

/** 텃밭 한 뙈기. 물을 줄 때마다 한 단계씩 자란다 */
/** 텃밭 한 뙈기. 물을 줄 때마다 한 단계씩 자란다 */
export const Crop = ({ stage }: { stage: number }) => (
  <>
    <path d="M-72 0 C-76 -14 -50 -20 0 -20 C50 -20 76 -14 72 0 C60 12 -60 12 -72 0 Z" fill="#8a5f41" />
    {[-36, 0, 36].map(x => (
      <g key={x}>
        <path d={`M${x - 17} 1 C${x - 16} -12 ${x + 16} -12 ${x + 17} 1 C${x + 8} 6 ${x - 8} 6 ${x - 17} 1 Z`} fill={SOIL} strokeWidth={2.2} />
        <path d={`M${x - 9} -4 C${x - 5} -6.6 ${x - 1} -7 ${x + 3} -6.6`} stroke="#c9a07c" strokeWidth={2} />
        <path d={`M${x - 7} 2 v.1 M${x + 6} 0 v.1`} strokeWidth={2.4} strokeOpacity={0.5} />
      </g>
    ))}
    {[-36, 0, 36].map(x => (
      <g key={x} transform={`translate(${x} -8)`}>
        {stage === 0 && <path d="M-4 1 C-4 -6 4 -6 4 1 C2 3 -2 3 -4 1 Z" fill="#f0d2a8" strokeWidth={1.7} />}
        {stage >= 1 && (
          <>
            <path d={`M0 2 V${stage === 1 ? -12 : -28}`} strokeWidth={6} />
            <path d={`M0 2 V${stage === 1 ? -12 : -28}`} stroke="#7dbb7f" strokeWidth={3} />
          </>
        )}
        {stage === 1 && (
          <>
            <path d="M0 -12 C-14 -12 -17 -22 -14 -28 C-4 -27 0 -20 0 -12 Z M0 -12 C14 -12 17 -22 14 -28 C4 -27 0 -20 0 -12 Z" fill={LEAF} strokeWidth={2.2} />
            <path d="M-3 -16 L-10 -24 M3 -16 L10 -24" stroke="#d3ecb8" strokeWidth={1.8} />
          </>
        )}
        {stage >= 2 && (
          <>
            <path d="M0 -8 C-16 -6 -24 -18 -22 -28 C-9 -28 -2 -20 0 -8 Z M0 -10 C16 -8 24 -20 22 -31 C9 -31 2 -22 0 -10 Z" fill={LEAF_DARK} strokeWidth={2.2} />
            <path d="M0 -26 C-12 -28 -14 -42 -8 -50 C0 -46 4 -36 0 -26 Z M0 -26 C8 -28 14 -38 11 -46 C4 -44 0 -36 0 -26 Z" fill={LEAF} strokeWidth={2.2} />
            <path d="M-4 -13 L-16 -24 M4 -15 L16 -27" stroke="#d3ecb8" strokeWidth={1.8} />
          </>
        )}
        {stage === 3 &&
          [
            [-12, -9],
            [12, -13],
            [0, -23],
          ].map(([cx, cy]) => (
            <g key={cx}>
              <circle cx={cx} cy={cy} r="8" fill={CORAL} strokeWidth={2.2} />
              <path d={`M${cx! - 4} ${cy! - 3} C${cx! - 3} ${cy! - 5} ${cx! - 1} ${cy! - 5.4} ${cx! + 1} ${cy! - 5.2}`} stroke="#ffffff" strokeWidth={2} />
              <path d={`M${cx} ${cy! - 7} l-4 -3 M${cx} ${cy! - 7} l4 -3 M${cx} ${cy! - 7} v-4`} stroke="#5f9a62" strokeWidth={2.2} />
            </g>
          ))}
      </g>
    ))}
  </>
);

export const WateringCan = () => (
  <>
    <path d="M-15 -23 C-38 -27 -38 -2 -16 -5" stroke="#6d92c8" strokeWidth={5} />
    <path d="M11 -20 C20 -22 26 -28 31 -34 L37 -29 C31 -20 22 -10 11 -7 Z" fill={BLUE} strokeWidth={2.1} />
    <path d="M27 -36 C30 -42 45 -30 41 -25 C37 -22 25 -31 27 -36 Z" fill="#a9c7ec" strokeWidth={2} />
    <path d="M-16 -1 C-19 -9 -19 -19 -17 -26 C-8 -29 6 -29 14 -26 C16 -19 16 -9 13 -1 C5 2 -8 2 -16 -1 Z" fill={BLUE} strokeWidth={2.2} />
    <path d="M-10 -27 C-8 -42 5 -42 7 -27" stroke="#6d92c8" strokeWidth={3.6} />
    <path d="M-2 -7 c-5 -3 -7 -5 -7 -8 c0 -2 2 -3.5 4 -3.5 c1.5 0 2.5 1 3 2 c0.5 -1 1.5 -2 3 -2 c2 0 4 1.5 4 3.5 c0 3 -2 5 -7 8 Z" fill={CREAM} stroke="none" />
  </>
);

/** 멀리 보이는 밭. 언덕 그림 위에 얹는다 */
/** 언덕 비탈에 붙은 밭 한 뙈기. 위와 아래 가장자리가 언덕을 따라 휘고, 이랑은 멀어질수록 좁아진다 */
const FarPlot = ({ x, y, width, height, lean, soil, rows, count = 7 }: { x: number; y: number; width: number; height: number; lean: number; soil: string; rows: string; count?: number }) => {
  const at = (share: number, isTop: boolean) => {
    const half = isTop ? width * 0.36 : width * 0.5;
    const bow = 1 - (share * 2 - 1) ** 2;
    return [Math.round((x + (isTop ? lean : 0) + (share * 2 - 1) * half) * 10) / 10, Math.round((isTop ? y - height : y) * 10 - bow * height * 1.8) / 10] as const;
  };
  const edge = (isTop: boolean, isBack = false) => Array.from({ length: 9 }, (_, i) => at((isBack ? 8 - i : i) / 8, isTop).join(" ")).join(" L");
  return (
    <>
      <path d={`M${edge(true)} L${edge(false, true)} Z`} fill={soil} stroke={rows} strokeWidth={1.4} strokeOpacity={0.5} />
      <path
        d={Array.from({ length: count }, (_, i) => {
          const share = (i + 0.5) / count;
          return `M${at(share, true).join(" ")} L${at(share, false).join(" ")}`;
        }).join(" ")}
        stroke={rows}
        strokeWidth={(width / count) * 0.36}
        strokeOpacity={0.8}
      />
    </>
  );
};

export const FARM_FIELDS = (
  <>
    <FarPlot x={600} y={508} width={150} height={26} lean={16} soil="#f0dc98" rows="#d9bd66" />
    <FarPlot x={742} y={514} width={118} height={24} lean={4} soil="#c9b08c" rows="#8fbf6e" count={6} />
    <FarPlot x={1136} y={500} width={136} height={24} lean={10} soil="#c9b08c" rows="#8fbf6e" count={6} />
    <FarPlot x={1276} y={502} width={132} height={24} lean={-8} soil="#f0dc98" rows="#d9bd66" />
    <g transform="translate(660 486) scale(0.34)">
      <path d="M-40 0 V-38 L0 -70 L40 -38 V0 Z" fill={CREAM} strokeWidth={3} />
      <path d="M-50 -34 L0 -78 L50 -34 L42 -26 L0 -62 L-42 -26 Z" fill={CORAL} strokeWidth={3} />
      <path d="M-9 0 V-22 H9 V0 Z" fill="#b8845a" strokeWidth={2.4} />
    </g>
    <g transform="translate(250 520)">
      <path d="M-34 0 L-34 -34 L34 -34 L34 0 Z" fill={CREAM} strokeWidth={2.4} />
      <path d="M-42 -34 L0 -62 L42 -34 Z" fill={CORAL} strokeWidth={2.4} />
      <path d="M40 0 L40 -70 C40 -82 64 -82 64 -70 L64 0 Z" fill={STONE_LIGHT} strokeWidth={2.4} />
      <path d="M40 -66 C40 -84 64 -84 64 -66 Z" fill={BLUE} strokeWidth={2.2} />
    </g>
  </>
);

/** 호수 건너편의 산과 숲. 폭 1660으로 이어 붙는다 */
export const LAKE_SHORE = (
  <>
    <path data-mat="peak" d="M-40 476 L-40 408 C60 380 140 330 220 300 C300 330 360 380 440 400 C520 360 600 300 690 270 C780 300 860 370 960 410 C1040 380 1120 340 1200 320 C1290 340 1380 390 1480 420 C1560 400 1640 400 1700 420 L1700 476 Z" fill="#a9c4e0" stroke="none" />
    <path data-mat="hill" d="M-40 476 L-40 440 C40 432 100 446 160 440 C240 426 300 446 380 442 C470 428 540 448 620 444 C700 430 780 448 860 444 C950 430 1020 448 1100 442 C1190 428 1260 448 1340 444 C1430 430 1500 448 1580 442 C1630 436 1670 440 1700 446 L1700 476 Z" fill="#9fd0a4" stroke="none" />
  </>
);

/** 호수 가운데의 섬과 정자. 물에 닿는 가운데가 (0, 0)이다 */
export const LakeIsle = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-130 0 C-110 -24 -50 -32 0 -30 C56 -32 108 -20 134 0 Z" fill="#9fd29a" stroke="none" data-mat="leaf" />
    <path d="M-104 -18 C-112 -40 -92 -56 -74 -48 C-66 -64 -40 -60 -38 -42 C-28 -30 -40 -18 -104 -18 Z" fill={LEAF_DARK} stroke="none" data-mat="leaf" />
    <path d="M70 -20 C62 -38 78 -52 92 -46 C100 -58 120 -52 120 -38 C128 -28 118 -18 70 -20 Z" fill={LEAF} stroke="none" data-mat="leaf" />
    {isLit && <path d="M-22 -62 h44 v30 h-44 Z" fill={LIT} stroke="none" />}
    <path d="M-28 -30 V-64 M28 -30 V-64 M-9 -30 V-64 M9 -30 V-64" stroke={INK} strokeWidth={6} />
    <path d="M-28 -30 V-64 M28 -30 V-64 M-9 -30 V-64 M9 -30 V-64" stroke={CORAL} strokeWidth={3} />
    <path d="M-36 -26 h72 v-7 h-72 Z" fill={WOOD_LIGHT} strokeWidth={2.2} />
    <path d="M-52 -62 C-28 -70 -12 -86 0 -98 C12 -86 28 -70 52 -62 C36 -60 -36 -60 -52 -62 Z" fill="#6f7a8c" strokeWidth={2.6} />
    <circle cx="0" cy="-101" r="4" fill={YELLOW} strokeWidth={2} />
  </>
);

/** 잔교. 물가에 닿는 가운데가 (0, 0)이고 물 쪽으로 70만큼 뻗는다 */
/** 잔교. 물가에 닿는 가운데가 (0, 0)이고 물 쪽으로 70만큼 뻗는다 */
export const Pier = () => (
  <>
    {[-1, 1].map(side => (
      <g key={side} transform={`scale(${side} 1)`}>
        <path d="M50 -58 h7 V-40 h-7 Z M56 -26 h8 V-4 h-8 Z" fill="#8a6a55" strokeWidth={2} />
      </g>
    ))}
    {[-70, -58.5, -46, -32.5, -18, -2].map((y, index) => {
      const half = 52 + index * 3;
      const deep = 9.5 + index * 1.2;
      return (
        <g key={y}>
          <path d={`M${-half} ${y} H${half} L${half + 2} ${y + deep} H${-half - 2} Z`} fill={index % 2 ? "#dcae86" : WOOD_LIGHT} strokeWidth={2} />
          <path d={`M${-half + 6} ${y + deep / 2} v.1 M${half - 6} ${y + deep / 2} v.1`} strokeWidth={2.4} strokeOpacity={0.7} />
        </g>
      );
    })}
    <path d="M-69 8 H69 V15 H-69 Z" fill="#b98a62" strokeWidth={2} />
    {([[-55, -62, 30, 7], [55, -62, 30, 7], [-68, 14, 44, 9], [68, 14, 44, 9]] as const).map(([x, y, height, wide]) => (
      <g key={`${x}${y}`}>
        <path d={`M${x - wide / 2} ${y} V${y - height} h${wide} V${y} Z`} fill="#b8845a" strokeWidth={2.4} />
        <path d={`M${x - wide / 2 - 1} ${y - height + 6} H${x + wide / 2 + 1}`} stroke="#fff4e4" strokeWidth={4} />
        <circle cx={x} cy={y - height - 2} r={wide * 0.66} fill={WOOD_LIGHT} strokeWidth={2.2} />
      </g>
    ))}
    {["M-55 -84 C-61 -66 -66 -40 -68 -24", "M55 -84 C61 -66 66 -40 68 -24"].map(d => (
      <g key={d}>
        <path d={d} strokeWidth={5} />
        <path d={d} stroke="#e6cfa0" strokeWidth={2.4} />
      </g>
    ))}
  </>
);

/** 오리배에서 타는 사람 뒤로 보이는 부분. 물에 닿는 가운데가 (0, 0)이고 오른쪽을 본다 */
export const SwanBack = () => (
  <>
    <path d="M-66 -22 C-88 -26 -106 -44 -104 -66 C-96 -62 -92 -58 -89 -52 C-92 -66 -88 -78 -80 -84 C-76 -74 -74 -66 -72 -58 C-70 -66 -66 -72 -60 -76 C-56 -60 -54 -48 -46 -38 Z" fill={CREAM} />
    <path d="M-92 -50 C-88 -44 -84 -40 -78 -37 M-75 -58 C-73 -50 -70 -45 -65 -41" strokeWidth={1.8} strokeOpacity={0.4} />
    {[-34, 28].map(x => (
      <g key={x}>
        <path d={`M${x} -28 V-46`} strokeWidth={6} />
        <path d={`M${x} -28 V-46`} stroke="#f2c14e" strokeWidth={3} />
      </g>
    ))}
    <path d="M-52 -46 C-30 -52 26 -52 46 -46" strokeWidth={8.4} />
    <path d="M-52 -46 C-30 -52 26 -52 46 -46" stroke={PINK} strokeWidth={5} />
    <path d="M42 -18 C40 -40 60 -48 66 -60 C70 -68 64 -76 65 -90 C65 -108 95 -110 97 -91 C98 -78 86 -76 84 -64 C82 -50 88 -34 80 -14 Z" fill={CREAM} />
    <path d="M71 -92 C71 -98 75 -101.6 80 -102" stroke="#ffffff" strokeWidth={3} />
    <path d="M94 -98 C104 -99 113 -94 114 -90 C109 -86 100 -84 94 -86 Z" fill="#f6a94a" strokeWidth={2.4} />
    <path d="M97 -91 C102 -92 107 -91.4 112 -90" strokeWidth={1.6} strokeOpacity={0.55} />
    <path d="M93 -98 C96 -96 96 -89 93 -86" strokeWidth={3} />
    <Eye x={86} y={-94} r={3.4} />
    <ellipse cx="82" cy="-85" rx="4.4" ry="2.8" fill={PINK} fillOpacity={0.85} stroke="none" />
    <path d="M71 -107 L68 -119 L76 -113 L81 -122 L86 -113 L94 -118 L91 -106 C86 -109 76 -110 71 -107 Z" fill="#f2c14e" strokeWidth={2} />
    <circle cx="81" cy="-112" r="1.8" fill={CORAL} strokeWidth={1.2} />
    <path d="M65 -58 C70 -52 80 -50 86 -53 L86 -46 C80 -43 68 -45 62 -52 Z" fill={CORAL} strokeWidth={2} />
    <path d="M78 -48 L73 -34 L80 -37 L86 -31 L87 -46 Z" fill={CORAL} strokeWidth={2} />
    <circle cx="79" cy="-48" r="3.6" fill="#f2c14e" strokeWidth={1.6} />
  </>
);

/** 오리배에서 타는 사람 앞을 가리는 선체 */
export const SwanFront = () => (
  <>
    <path d="M-84 -36 C-96 -10 -76 8 -42 8 L50 8 C82 8 96 -12 88 -34 C76 -26 60 -24 46 -24 C10 -20 -52 -22 -84 -36 Z" fill={CREAM} />
    <path d="M-82 -2 C-70 6 -56 8 -42 8 L50 8 C66 8 78 3 85 -5 C40 0 -40 2 -82 -2 Z" fill="#a9c7ec" strokeWidth={2} />
    <path d="M-60 -18 C-44 -32 -8 -31 34 -24 C40 -22 40 -17 33 -15 C38 -13 34 -7 26 -8 C28 -4 20 -1 12 -3 C-18 2 -52 -2 -60 -18 Z" fill="#fffdf8" strokeWidth={2.4} />
    <path d="M-38 -16 C-16 -12 10 -14 30 -16 M-28 -9 C-10 -6 10 -7 24 -9" strokeWidth={1.8} strokeOpacity={0.4} />
    <path d="M-48 -20 C-36 -26 -16 -26 0 -24" stroke="#ffffff" strokeWidth={3} />
    <path d="M58 -6 c-7 -5 -10 -8 -10 -12 c0 -4 3 -6 5.6 -6 c2.4 0 3.8 1.4 4.4 3 c0.6 -1.6 2 -3 4.4 -3 c2.6 0 5.6 2 5.6 6 c0 4 -3 7 -10 12 Z" fill={CORAL} strokeWidth={2} />
  </>
);

/** 부들. 바람에 흔들린다 */
/** 부들. 바람에 흔들린다 */
export const Reeds = ({ k = 1 }: { k?: number }) => (
  <g transform={`scale(${k})`} strokeWidth={2 / k}>
    <g data-part="nod@0,0">
      <path d="M-15 0 C-18 -30 -22 -50 -28 -74 M1 0 C0 -36 2 -62 4 -94 M13 0 C15 -24 19 -40 26 -58" strokeWidth={5.4 / k} />
      <path d="M-15 0 C-18 -30 -22 -50 -28 -74 M1 0 C0 -36 2 -62 4 -94 M13 0 C15 -24 19 -40 26 -58" stroke="#7dbb7f" strokeWidth={2.6 / k} />
      <path d="M-9 0 C-12 -22 -20 -44 -38 -56 C-34 -34 -24 -14 -16 0 Z" fill="#8cc68f" />
      <path d="M8 0 C12 -28 22 -50 44 -62 C40 -38 28 -14 16 0 Z" fill="#7dbb7f" />
      <path d="M-5 0 C-10 -26 -10 -50 -14 -70 C-2 -54 4 -26 3 0 Z" fill="#a5d6a0" />
      <path d="M4 0 C6 -20 12 -34 14 -50 C18 -32 14 -12 11 0 Z" fill="#8cc68f" />
      <path d="M-6 -6 C-8 -26 -9 -44 -12 -58 M11 -8 C18 -28 26 -44 36 -54" strokeWidth={1.4 / k} strokeOpacity={0.35} />
      {([[4, -106, 6, 14, 3], [-30, -86, 5.4, 12, -14], [29, -68, 4.8, 10.5, 20]] as const).map(([x, y, rx, ry, turn]) => (
        <g key={x} transform={`rotate(${turn} ${x} ${y})`}>
          <path d={`M${x} ${y - ry} v-8`} strokeWidth={4 / k} />
          <path d={`M${x} ${y - ry} v-8`} stroke="#d9b98a" strokeWidth={1.8 / k} />
          <path d={`M${x - rx} ${y - ry + rx} C${x - rx} ${y - ry - rx * 0.4} ${x + rx} ${y - ry - rx * 0.4} ${x + rx} ${y - ry + rx} V${y + ry - rx} C${x + rx} ${y + ry + rx * 0.4} ${x - rx} ${y + ry + rx * 0.4} ${x - rx} ${y + ry - rx} Z`} fill="#9a6643" strokeWidth={2.2 / k} />
          <path d={`M${x - rx * 0.4} ${y - ry * 0.55} V${y + ry * 0.2}`} stroke="#d3a27c" strokeWidth={2 / k} />
        </g>
      ))}
    </g>
  </g>
);

export const LilyPad = ({ hasBloom = false }: { hasBloom?: boolean }) => (
  <>
    <path d="M1 0 L12 -7.4 C4 -10.4 -19 -9.6 -20 0 C-20 9.6 20 10 20 0.6 C20 -2 18.6 -4 16.4 -5.4 Z" fill={LEAF_DARK} strokeWidth={1.8} />
    <path d="M1 0 L-16 -2 M1 0 L-11 6 M1 0 L4 8 M1 0 L15 4 M1 0 L-6 -7" strokeWidth={1.1} strokeOpacity={0.35} />
    {hasBloom && (
      <g strokeWidth={1.5}>
        <path d="M-12 -4 C-16 -10 -12 -14 -8 -13 C-4 -10 -2 -4 -1 0 Z M12 -4 C16 -10 12 -14 8 -13 C4 -10 2 -4 1 0 Z" fill="#f49ab4" />
        <path d="M-7 -2 C-12 -11 -7 -18 -3 -18 C1 -14 1 -6 0 0 Z M7 -2 C12 -11 7 -18 3 -18 C-1 -14 -1 -6 0 0 Z" fill={PINK} />
        <path d="M0 1 C-6 -5 -5 -13 0 -16 C5 -13 6 -5 0 1 Z" fill="#fde0e8" />
        <ellipse cx="0" cy="-3" rx="3" ry="2.2" fill={YELLOW} strokeWidth={1} />
      </g>
    )}
  </>
);

/** 버드나무. 늘어진 가지(nod)가 흔들린다 */
export const Willow = () => (
  <>
    <path d="M-22 0 C-14 -60 -20 -120 -30 -170 L24 -174 C14 -120 14 -60 24 0 Z" fill={BARK} />
    <path d="M-4 -50 c5 -10 5 -24 1 -36" strokeWidth={2} strokeOpacity={0.45} />
    <path d="M-120 -186 C-150 -240 -100 -306 -36 -294 C4 -334 84 -326 104 -280 C152 -270 164 -208 128 -182 C80 -164 -80 -164 -120 -186 Z" fill="#86bf7c" stroke="none" data-mat="leaf" />
    <g data-part="nod@0,-210">
      {[-148, -128, -106, -84, -62, -40, 42, 64, 86, 108, 130, 150].map((x, index) => {
        const end = -46 - ((index * 29) % 62);
        const half = 9 + (index % 3) * 2;
        return (
          <path
            key={x}
            d={`M${x - half} -206 C${x - half - 8} -160 ${x - half + 6} -112 ${x - 3} ${end} C${x + half + 2} -108 ${x + half - 4} -160 ${x + half} -206 Z`}
            fill={index % 2 ? "#8cc97c" : "#a8d89a"}
            stroke="none"
            data-mat="leaf"
          />
        );
      })}
    </g>
    <path d="M-160 -186 C-190 -254 -120 -330 -44 -314 C0 -360 94 -350 116 -298 C180 -288 194 -210 158 -180 C130 -156 96 -196 60 -170 C24 -150 -14 -192 -52 -168 C-92 -148 -124 -170 -160 -186 Z" fill="#a8d89a" stroke="none" data-mat="leaf" />
  </>
);

export const PebblePile = () => (
  <>
    <ellipse cx="-14" cy="-5" rx="16" ry="7" fill={STONE} strokeWidth={2.4} />
    <ellipse cx="12" cy="-4" rx="14" ry="6" fill={STONE_LIGHT} strokeWidth={2.4} />
    <ellipse cx="-2" cy="-13" rx="13" ry="6" fill="#b3b9c8" strokeWidth={2.4} />
    <ellipse cx="2" cy="-21" rx="9" ry="4.5" fill={STONE_LIGHT} strokeWidth={2.4} />
  </>
);

/** 낚싯대 끝. 받침대 밑에서 잰다 */
export const ROD_TIP = [-58, -118] as const;

/** 받침대에 걸쳐 둔 낚싯대와 양동이. 줄과 찌는 prop이 그린다 */
/** 받침대에 걸쳐 둔 낚싯대와 양동이. 줄과 찌는 prop이 그린다 */
export const RodStand = () => (
  <>
    <path d="M8 0 L3 -32 M-5 -42 L3 -30 L13 -43" strokeWidth={7} />
    <path d="M8 0 L3 -32 M-5 -42 L3 -30 L13 -43" stroke={WOOD} strokeWidth={3.6} />
    <path d={`M32 -6 L${ROD_TIP[0]} ${ROD_TIP[1]}`} strokeWidth={6.4} />
    <path d={`M32 -6 L${ROD_TIP[0]} ${ROD_TIP[1]}`} stroke="#8fb4e3" strokeWidth={3.2} />
    <path d={`M33 -4 L${32 + (ROD_TIP[0] - 32) * 0.24} ${-6 + (ROD_TIP[1] + 6) * 0.24}`} strokeWidth={9} />
    <path d={`M33 -4 L${32 + (ROD_TIP[0] - 32) * 0.24} ${-6 + (ROD_TIP[1] + 6) * 0.24}`} stroke={WOOD_LIGHT} strokeWidth={5.4} />
    {[0.34, 0.56, 0.78].map(t => (
      <circle key={t} cx={32 + (ROD_TIP[0] - 32) * t - 3} cy={-6 + (ROD_TIP[1] + 6) * t + 3} r="2.6" fill="#f2c14e" strokeWidth={1.6} />
    ))}
    <circle cx="18" cy="-17" r="8" fill={STONE_LIGHT} strokeWidth={2.2} />
    <circle cx="18" cy="-17" r="4" fill={CORAL} strokeWidth={1.8} />
    <path d="M18 -17 L9 -9" strokeWidth={4.4} />
    <circle cx="8" cy="-8" r="3" fill="#f2c14e" strokeWidth={1.6} />
    <path d="M41 -28 C41 -50 71 -50 71 -28" strokeWidth={5} />
    <path d="M41 -28 C41 -50 71 -50 71 -28" stroke={STONE_LIGHT} strokeWidth={2.4} />
    <path d="M50 -28 C48 -38 54 -44 60 -40 C62 -46 68 -44 67 -38 C64 -36 62 -32 62 -28 Z" fill="#f08a7c" strokeWidth={2} />
    <path d="M43 1 L38 -26 H74 L69 1 C60 4 52 4 43 1 Z" fill={BLUE} />
    <path d="M36 -29 H76 V-23 H36 Z" fill="#b9d2f2" strokeWidth={2.2} />
    <path d="M41 -12 C50 -9 62 -9 71 -12" stroke="#fff8ee" strokeWidth={4} />
    <path d="M44 -18 V-15" stroke="#ffffff" strokeWidth={3} />
  </>
);

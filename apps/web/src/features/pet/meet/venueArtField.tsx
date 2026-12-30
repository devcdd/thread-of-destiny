import { Wicker } from "./venueArt";
import { Blush, Eyes } from "./venueArtCritters";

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
export const SilkLanterns = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-150 0 V-270 M150 0 V-270" strokeWidth={5} />
    <path d="M-150 -264 C-80 -230 80 -230 150 -264" strokeWidth={2.4} />
    {[-90, -30, 30, 90].map(x => {
      const y = -239 - (x / 150) ** 2 * 25;
      return (
        <g key={x} data-part={`hang@${x},${y}`}>
          <path d={`M${x} ${y} v7`} strokeWidth={2} />
          <path d={`M${x - 11} ${y + 22} C${x - 13} ${y + 8} ${x + 13} ${y + 8} ${x + 11} ${y + 22} Z`} fill={isLit ? "#ffb59a" : CORAL} strokeWidth={2.2} />
          <path d={`M${x - 11} ${y + 22} C${x - 13} ${y + 36} ${x + 13} ${y + 36} ${x + 11} ${y + 22} Z`} fill={isLit ? "#b6d0ff" : BLUE} strokeWidth={2.2} />
          <path d={`M${x - 5} ${y + 8} h10 M${x - 5} ${y + 34} h10`} strokeWidth={2.6} />
          <path d={`M${x} ${y + 35} v10`} stroke={YELLOW} strokeWidth={3} />
        </g>
      );
    })}
  </>
);

/** 석등. 불 켜진 창은 바닥에서 73만큼 위다 */
export const StoneLantern = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-22 0 L-18 -12 L18 -12 L22 0 Z" fill={STONE} />
    <path d="M-8 -12 L-7 -50 L7 -50 L8 -12 Z" fill={STONE_LIGHT} />
    <path d="M-20 -50 L20 -50 L16 -60 L-16 -60 Z" fill={STONE} />
    <path d="M-14 -60 L-14 -86 L14 -86 L14 -60 Z" fill={STONE_LIGHT} />
    <path d="M-7 -80 h14 v14 h-14 Z" fill={isLit ? LIT : "#8d93a3"} strokeWidth={2.2} />
    <path d="M-30 -86 C-20 -92 -10 -104 0 -112 C10 -104 20 -92 30 -86 Z" fill={STONE} />
    <circle cx="0" cy="-116" r="5" fill={STONE_LIGHT} strokeWidth={2.2} />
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
export const HayBales = () => (
  <>
    <path d="M-84 0 l-8 -4 M-82 -6 l-10 -8 M80 0 l10 -6 M82 -8 l8 -2" stroke="#e2b84c" strokeWidth={2.8} />
    {[-39, 39].map(x => (
      <g key={x}>
        <path d={`M${x - 38} -2 L${x - 39} -33 C${x - 38} -38 ${x - 34} -40 ${x - 30} -40 H${x + 30} C${x + 34} -40 ${x + 38} -38 ${x + 39} -33 L${x + 38} -2 C${x + 20} 2 ${x - 20} 2 ${x - 38} -2 Z`} fill={x < 0 ? STRAW : "#ecc963"} strokeWidth={2.2} />
        <path d={`M${x - 32} -30 h8 M${x - 8} -33 h11 M${x + 22} -28 h10 M${x - 30} -18 h6 M${x - 6} -21 h12 M${x + 24} -16 h7 M${x - 33} -8 h9 M${x - 5} -9 h9 M${x + 22} -6 h11`} stroke="#c9982f" strokeWidth={1.9} strokeOpacity={0.7} />
        <path d={`M${x - 27} -24 h7 M${x - 2} -27 h9 M${x + 25} -22 h7 M${x - 9} -14 h10 M${x - 31} -13 h6 M${x + 21} -11 h9`} stroke="#ffeaa0" strokeWidth={1.9} />
        <path d={`M${x - 16} -40 V0 M${x + 15} -40 V0`} stroke={CORAL} strokeWidth={3.4} />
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
export const RailFence = () => (
  <>
    <path d="M-110 -40 H110 M-110 -18 H110" stroke={INK} strokeWidth={8} />
    <path d="M-110 -40 H110 M-110 -18 H110" stroke={WOOD_LIGHT} strokeWidth={4} />
    {[-110, 0, 110].map(x => (
      <path key={x} d={`M${x - 6} 0 L${x - 6} -54 L${x + 6} -54 L${x + 6} 0 Z`} fill={WOOD} strokeWidth={2.4} />
    ))}
  </>
);

/** 텃밭 한 뙈기. 물을 줄 때마다 한 단계씩 자란다 */
export const Crop = ({ stage }: { stage: number }) => (
  <>
    <ellipse cx="0" cy="-4" rx="66" ry="15" fill={SOIL} />
    <path d="M-48 -6 c8 -4 16 -4 24 0 M-12 0 c8 -4 16 -4 24 0 M24 -6 c8 -4 14 -4 22 0" strokeWidth={2} strokeOpacity={0.4} />
    {[-36, 0, 36].map(x => (
      <g key={x} transform={`translate(${x} -8)`}>
        {stage === 0 && <circle cx="0" cy="0" r="3.4" fill="#6b4a36" strokeWidth={1.6} />}
        {stage >= 1 && <path d={`M0 0 V${stage === 1 ? -12 : -26}`} stroke={STEM} strokeWidth={3.4} />}
        {stage === 1 && <path d="M0 -12 C-10 -14 -12 -22 -10 -26 C-2 -24 0 -18 0 -12 Z M0 -12 C10 -14 12 -22 10 -26 C2 -24 0 -18 0 -12 Z" fill={LEAF} strokeWidth={2.2} />}
        {stage >= 2 && <path d="M0 -10 C-14 -10 -20 -20 -18 -28 C-8 -28 -2 -20 0 -10 Z M0 -14 C14 -14 20 -24 18 -32 C8 -32 2 -24 0 -14 Z M0 -26 C-8 -30 -8 -40 -4 -46 C4 -42 6 -34 0 -26 Z" fill={LEAF_DARK} strokeWidth={2.2} />}
        {stage === 3 && (
          <>
            <circle cx="-10" cy="-10" r="7" fill={CORAL} strokeWidth={2.2} />
            <circle cx="9" cy="-19" r="7" fill={CORAL} strokeWidth={2.2} />
          </>
        )}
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
export const FARM_FIELDS = (
  <>
    <path d="M560 490 C620 472 700 472 760 490 C720 504 600 504 560 490 Z" fill="#f2e2a0" strokeWidth={2} strokeOpacity={0.4} />
    <path d="M596 488 c40 -7 90 -7 130 0 M612 496 c30 -4 68 -4 98 0" strokeWidth={1.8} strokeOpacity={0.3} />
    <path d="M1120 486 C1180 468 1250 468 1310 488 C1270 502 1170 502 1120 486 Z" fill="#f2e2a0" strokeWidth={2} strokeOpacity={0.4} />
    <path d="M1154 484 c40 -6 80 -6 120 0 M1170 493 c30 -4 60 -4 90 0" strokeWidth={1.8} strokeOpacity={0.3} />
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
export const Pier = () => (
  <>
    <path d="M-60 -6 v22 M60 -6 v22" strokeWidth={7} />
    <path d="M-66 6 L-54 -70 L54 -70 L66 6 Z" fill={WOOD_LIGHT} />
    <path d="M-64 -8 H64 M-62 -22 H62 M-60 -36 H60 M-58 -50 H58 M-56 -62 H56" strokeWidth={2} strokeOpacity={0.45} />
    <path d="M-54 -62 v-26 M54 -62 v-26" strokeWidth={7} />
    <path d="M-54 -84 C-20 -74 20 -74 54 -84" strokeWidth={2.4} />
  </>
);

/** 오리배에서 타는 사람 뒤로 보이는 부분. 물에 닿는 가운데가 (0, 0)이고 오른쪽을 본다 */
export const SwanBack = () => (
  <>
    <path d="M-72 -24 C-94 -34 -100 -58 -86 -70 C-78 -52 -64 -44 -50 -40 Z" fill={CREAM} />
    <path d="M62 -22 C54 -52 86 -62 78 -90" stroke={INK} strokeWidth={19} />
    <path d="M62 -22 C54 -52 86 -62 78 -90" stroke={CREAM} strokeWidth={13} />
    <path d="M88 -100 L108 -93 L88 -86 Z" fill="#f6a94a" strokeWidth={2.4} />
    <circle cx="79" cy="-95" r="13" fill={CREAM} />
    <path d="M83 -98 v-1" strokeWidth={3.4} />
    <path d="M-60 -34 C-30 -44 30 -44 56 -34" strokeWidth={2.6} />
  </>
);

/** 오리배에서 타는 사람 앞을 가리는 선체 */
export const SwanFront = () => (
  <>
    <path d="M-80 -32 C-90 -8 -70 6 -40 6 L50 6 C78 6 90 -10 84 -30 C60 -20 -50 -20 -80 -32 Z" fill={CREAM} />
    <path d="M-54 -17 C-30 -26 14 -26 38 -15 C22 -2 -32 -1 -54 -17 Z" fill="#f1e6da" strokeWidth={2.2} />
    <path d="M-40 -13 c20 6 42 6 62 0 M-30 -7 c14 4 30 4 44 0" strokeWidth={1.8} strokeOpacity={0.4} />
  </>
);

/** 부들. 바람에 흔들린다 */
export const Reeds = ({ k = 1 }: { k?: number }) => (
  <g transform={`scale(${k})`} strokeWidth={2.4 / k}>
    <g data-part="nod@0,0">
      <path d="M-14 0 C-16 -30 -20 -50 -26 -72 M0 0 C0 -36 2 -60 4 -92 M12 0 C14 -26 20 -44 28 -60 M-6 0 C-8 -20 -10 -34 -8 -52 M6 0 C8 -16 14 -26 20 -34" stroke={STEM} strokeWidth={3 / k} />
      <ellipse cx="4" cy="-102" rx="5" ry="13" fill="#8a5a3c" />
      <ellipse cx="-27" cy="-82" rx="4.5" ry="11" fill="#8a5a3c" />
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
export const RodStand = () => (
  <>
    <path d="M8 0 L3 -32 M-4 -40 L3 -30 L12 -42" strokeWidth={4} />
    <path d={`M32 -6 L${ROD_TIP[0]} ${ROD_TIP[1]}`} stroke={INK} strokeWidth={6.4} />
    <path d={`M32 -6 L${ROD_TIP[0]} ${ROD_TIP[1]}`} stroke={WOOD} strokeWidth={3} />
    <circle cx="20" cy="-20" r="6.5" fill={STONE_LIGHT} strokeWidth={2.2} />
    <path d="M40 -26 C40 -46 70 -46 70 -26" strokeWidth={2.6} />
    <path d="M44 0 L40 -26 L70 -26 L66 0 Z" fill={BLUE} />
    <path d="M41 -18 h28" stroke={CREAM} strokeWidth={3} strokeOpacity={0.8} />
  </>
);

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
    <path d="M-30 -24 C-30 -64 30 -64 30 -24" strokeWidth={3.4} />
    <path d="M-30 -22 C-36 -44 36 -44 30 -22 Z" fill={PETAL} />
    <path d="M-14 -32 c4 -4 8 -4 12 0 M6 -30 c4 -4 8 -4 12 0" strokeWidth={1.8} strokeOpacity={0.4} />
    <path d="M-32 -24 L-26 0 L26 0 L32 -24 Z" fill={WOOD_LIGHT} />
    <path d="M-30 -13 h60 M-16 -24 l3 24 M0 -24 v24 M16 -24 l-3 24" strokeWidth={2} strokeOpacity={0.45} />
    <ellipse cx="42" cy="-3" rx="6" ry="3.4" fill={PETAL} strokeWidth={1.6} strokeOpacity={0.5} />
    <ellipse cx="-44" cy="-2" rx="5" ry="3" fill={PETAL_LIGHT} strokeWidth={1.6} strokeOpacity={0.5} />
  </>
);

/** 빨간 헛간. 다락 창은 바닥에서 192만큼 위다 */
export const Barn = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-140 0 L-140 -150 L-100 -214 L0 -262 L100 -214 L140 -150 L140 0 Z" fill={CORAL} />
    <path d="M-154 -144 L-110 -222 L0 -274 L110 -222 L154 -144 L138 -138 L98 -206 L0 -254 L-98 -206 L-138 -138 Z" fill={BARK} />
    <path d="M-140 -150 H140" stroke={CREAM} strokeWidth={5} />
    <path d="M-26 -214 h52 v44 h-52 Z" fill={isLit ? LIT : "#7a4a42"} strokeWidth={2.4} />
    <path d="M-26 -214 h52 v44 h-52 Z M0 -214 v44 M-26 -192 h52" stroke={CREAM} strokeWidth={4} />
    <path d="M-54 0 L-54 -104 L54 -104 L54 0 Z" fill="#c9544a" />
    <path d="M-54 0 L-54 -104 L54 -104 L54 0 M-54 -104 L54 0 M54 -104 L-54 0 M0 -104 V0" stroke={CREAM} strokeWidth={4.5} />
    <path d="M-118 -96 h36 v36 h-36 Z M82 -96 h36 v36 h-36 Z" fill={isLit ? LIT : GLASS} strokeWidth={2.4} />
    <path d="M-100 -96 v36 M100 -96 v36 M-118 -78 h36 M82 -78 h36" stroke={CREAM} strokeWidth={3} />
  </>
);

/** 풍차의 날개가 도는 축이 바닥에서 떨어진 높이 */
export const WINDMILL_HUB = 236;

/** 풍차의 몸통. 날개는 따로 돌려서 WindmillBlades로 그린다 */
export const WindmillTower = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-52 0 L-34 -240 L34 -240 L52 0 Z" fill={CREAM} />
    <path d="M-40 -236 C-34 -276 34 -276 40 -236 Z" fill={CORAL} />
    <path d="M-48 -56 h96 M-39 -170 h78" strokeWidth={2} strokeOpacity={0.3} />
    <path d="M-56 -96 h112 v9 h-112 Z" fill={WOOD_LIGHT} strokeWidth={2.4} />
    <path d="M-16 0 v-44 c0 -20 32 -20 32 0 v44 Z" fill={WOOD} />
    <path d="M6 -24 v-1" strokeWidth={3.4} />
    <path d="M-12 -152 h24 v30 h-24 Z M0 -152 v30" fill={isLit ? LIT : GLASS} strokeWidth={2.2} />
  </>
);

/** 풍차 날개. 축이 (0, 0)이다 */
export const WindmillBlades = () => (
  <>
    {[0, 90, 180, 270].map(angle => (
      <g key={angle} transform={`rotate(${angle})`}>
        <path d="M0 0 V-150" strokeWidth={5} />
        <path d="M4 -34 L36 -34 L36 -146 L4 -146 Z" fill={CREAM} strokeWidth={2.4} />
        <path d="M4 -62 h32 M4 -90 h32 M4 -118 h32 M20 -34 v-112" strokeWidth={1.8} strokeOpacity={0.5} />
      </g>
    ))}
    <circle cx="0" cy="0" r="10" fill={YELLOW} />
  </>
);

export const Sheep = ({ isFlipped = false }: { isFlipped?: boolean }) => (
  <g transform={isFlipped ? "scale(-1 1)" : undefined}>
    <path d="M-18 -14 v14 M-6 -12 v12 M10 -12 v12 M22 -14 v14" strokeWidth={5.4} />
    <circle cx="-40" cy="-36" r="7" fill={CREAM} strokeWidth={2.6} />
    <path d="M-34 -30 C-46 -44 -34 -62 -18 -58 C-12 -74 12 -76 20 -60 C38 -66 48 -48 38 -36 C46 -22 30 -10 18 -16 C8 -6 -12 -6 -20 -16 C-32 -10 -44 -20 -34 -30 Z" fill={CREAM} />
    <path d="M-16 -40 c5 -5 11 -5 15 0 M6 -30 c5 -5 11 -5 15 0" strokeWidth={2} strokeOpacity={0.35} />
    <ellipse cx="24" cy="-57" rx="7" ry="4" fill="#f3dccb" strokeWidth={2.4} transform="rotate(-18 24 -57)" />
    <ellipse cx="58" cy="-57" rx="7" ry="4" fill="#f3dccb" strokeWidth={2.4} transform="rotate(18 58 -57)" />
    <path d="M28 -54 C28 -70 54 -70 54 -54 C54 -40 48 -30 41 -30 C34 -30 28 -40 28 -54 Z" fill="#f3dccb" />
    <path d="M30 -62 C32 -74 50 -74 52 -62 C46 -58 36 -58 30 -62 Z" fill={CREAM} strokeWidth={2.4} />
    <path d="M36 -50 v-1 M46 -50 v-1" strokeWidth={3.2} />
    <path d="M39 -40 c1 2 3 2 4 0" strokeWidth={2} />
    <circle cx="33" cy="-44" r="2.6" fill={PINK} stroke="none" />
    <circle cx="49" cy="-44" r="2.6" fill={PINK} stroke="none" />
  </g>
);

/** 나란히 놓은 건초 두 덩이. 위에 앉는다 */
export const HayBales = () => (
  <>
    <path d="M-76 0 L-76 -34 C-76 -40 -2 -40 -2 -34 L-2 0 Z" fill={STRAW} />
    <path d="M2 0 L2 -34 C2 -40 76 -40 76 -34 L76 0 Z" fill="#e9c768" />
    <path d="M-54 -38 v38 M-24 -38 v38 M24 -38 v38 M54 -38 v38" stroke={CORAL} strokeWidth={3} />
    <path d="M-68 -24 h10 M-46 -14 h14 M-18 -26 h10 M10 -18 h10 M34 -10 h12 M60 -24 h10" strokeWidth={1.8} strokeOpacity={0.4} />
    <path d="M-84 0 l-8 -4 M-82 -6 l-10 -8 M80 0 l10 -6 M82 -8 l8 -2" stroke="#d9b35a" strokeWidth={2.6} />
  </>
);

/** 쇠스랑을 꽂아 둔 건초 더미 */
export const HayStack = () => (
  <>
    <path d="M44 -20 L62 -112" strokeWidth={4.4} />
    <path d="M52 -110 l-2 -22 M62 -112 l2 -24 M72 -110 l8 -20 M50 -110 h24" strokeWidth={3.4} />
    <path d="M-62 0 C-70 -40 -40 -84 0 -88 C40 -84 70 -40 62 0 Z" fill={STRAW} />
    <path d="M-40 -20 c10 -8 20 -8 28 0 M-6 -50 c10 -8 20 -8 28 0 M10 -16 c8 -6 18 -6 26 0 M-26 -62 c6 -5 12 -5 18 0" strokeWidth={2} strokeOpacity={0.4} />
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
    <path d="M0 0 V-120 M-46 -84 H46" strokeWidth={5} />
    <path d="M-50 -78 l-12 -4 M-50 -84 l-12 2 M-50 -90 l-10 -6 M50 -78 l12 -4 M50 -84 l12 2 M50 -90 l10 -6" stroke="#d9b35a" strokeWidth={2.6} />
    <path d="M-28 -98 L28 -98 L48 -90 L46 -76 L26 -80 L26 -40 L-26 -40 L-26 -80 L-46 -76 L-48 -90 Z" fill={BLUE} />
    <path d="M-12 -66 h14 v14 h-14 Z" fill={YELLOW} strokeWidth={2} />
    <path d="M-24 -40 l-4 13 M-12 -40 l-2 15 M0 -40 v15 M12 -40 l2 15 M24 -40 l4 13" stroke="#d9b35a" strokeWidth={3} />
    <circle cx="0" cy="-114" r="18" fill="#f3e2c0" />
    <path d="M-7 -116 v-1 M7 -116 v-1" strokeWidth={3.4} />
    <path d="M-6 -107 c4 4 8 4 12 0" strokeWidth={2.2} />
    <path d="M-17 -126 C-15 -154 15 -154 17 -126 Z" fill={STRAW} />
    <path d="M-32 -126 h64" strokeWidth={5} />
    <path d="M-16 -134 h32" stroke={CORAL} strokeWidth={4} />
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
    <path d="M0 -10 c2 -6 6 -8 10 -8" strokeWidth={2.2} />
    <circle cx="0" cy="0" r="11" fill={CORAL} strokeWidth={2.4} />
    <path d="M-5 -3 c1 -3 3 -5 6 -5" stroke="#ffffff" strokeWidth={2} strokeOpacity={0.7} />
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
    <path d="M-18 -22 C-36 -24 -36 -4 -17 -6" strokeWidth={3.4} />
    <path d="M13 -18 L34 -32 L39 -26 L13 -7 Z" fill={BLUE} strokeWidth={2.4} />
    <path d="M-16 0 L-18 -26 L14 -26 L12 0 Z" fill={BLUE} />
    <path d="M-17 -16 h30" stroke={CREAM} strokeWidth={3} strokeOpacity={0.8} />
  </>
);

/** 병아리. 다리(legs)가 종종거린다 */
export const Chick = () => (
  <>
    <g data-part="legs">
      <path d="M-4 0 v-7 M4 0 v-7" stroke="#e89a3c" strokeWidth={2.6} />
    </g>
    <circle cx="0" cy="-15" r="10" fill={YELLOW} strokeWidth={2.4} />
    <circle cx="8" cy="-25" r="7.5" fill={YELLOW} strokeWidth={2.4} />
    <path d="M14 -26 l7 2 l-7 3 Z" fill="#e89a3c" strokeWidth={1.8} />
    <path d="M9 -27 v-1" strokeWidth={2.6} />
    <path d="M-8 -16 c3 3 7 3 9 0" strokeWidth={1.8} strokeOpacity={0.5} />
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

/** 물고기. 가운데가 (0, 0)이고 오른쪽을 본다 */
export const Fish = ({ color }: { color: string }) => (
  <>
    <path d="M-14 0 L-26 -9 L-23 0 L-26 9 Z" fill={color} strokeWidth={2.2} />
    <path d="M-16 0 C-8 -11 10 -11 17 0 C10 11 -8 11 -16 0 Z" fill={color} strokeWidth={2.4} />
    <path d="M9 -2 v-1" strokeWidth={2.8} />
    <path d="M-2 -5 c3 3 3 7 0 10" strokeWidth={1.8} strokeOpacity={0.5} />
  </>
);

import { frondPath } from "./frond";
import { Blush, Eyes } from "./venueArtCritters";
import { sized } from "./sized";

/**
 * 숲속, 캠핑장, 전망대, 눈밭, 온천에 놓는 그림 조각. venueArt.tsx와 같은 손그림 선으로 읽는다.
 * 조각마다 바닥에 닿는 가운데가 (0, 0)이고 위쪽이 음수다. 따로 움직이는 부분은 data-part에 이름과 축을 단다
 */

const BARK = "#8a6a55";
const WOOD = "#c9966b";
const WOOD_LIGHT = "#dcae86";
const LEAF = "#9ccf9a";
const LEAF_DARK = "#8cc68f";
const PINE = "#7fbf8f";
const CREAM = "#fff6ec";
const PINK = "#f7b2c4";
const CORAL = "#e8695a";
const BLUE = "#8fb4e3";
const YELLOW = "#f6cf5f";
const LAVENDER = "#b9a4e6";
const MINT = "#a8dcc8";
const STONE = "#c5cad6";
const STONE_LIGHT = "#d9dde6";
const STEEL = "#6b6f7a";
const LIT = "#ffe08a";
const GLASS = "#cfe6f7";
const SNOW = "#ffffff";
const INK = "#2d2b28";

/** 소나무. hasSnow면 가지마다 눈이 얹힌다 */
export const Pine = ({ leaf = PINE, k = 1, hasSnow = false }: { leaf?: string; k?: number; hasSnow?: boolean }) => (
  <g transform={`scale(${k})`} strokeWidth={3.2 / k}>
    <path d="M-12 0 L-10 -60 L10 -60 L12 0 Z" fill={BARK} />
    <path d="M-92 -50 C-60 -60 -30 -100 -14 -130 L14 -130 C30 -100 60 -60 92 -50 C60 -36 -60 -36 -92 -50 Z" fill={leaf} data-mat="leaf" />
    <path d="M-74 -124 C-48 -134 -24 -168 -10 -196 L10 -196 C24 -168 48 -134 74 -124 C48 -112 -48 -112 -74 -124 Z" fill={leaf} data-mat="leaf" />
    <path d="M-54 -190 C-34 -200 -14 -236 0 -276 C14 -236 34 -200 54 -190 C34 -180 -34 -180 -54 -190 Z" fill={leaf} data-mat="leaf" />
    {hasSnow ? (
      <>
        <path d="M-24 -230 C-12 -246 -4 -262 0 -276 C4 -262 12 -246 24 -230 C12 -236 6 -226 0 -232 C-6 -226 -12 -236 -24 -230 Z" fill={SNOW} data-mat="snow" strokeWidth={2.2 / k} />
        <path d="M-44 -148 C-28 -160 -16 -180 -10 -196 L10 -196 C16 -180 28 -160 44 -148 C30 -154 22 -142 12 -150 C4 -142 -6 -142 -14 -150 C-24 -142 -32 -154 -44 -148 Z" fill={SNOW} data-mat="snow" strokeWidth={2.2 / k} />
        <path d="M-56 -78 C-38 -92 -22 -112 -14 -130 L14 -130 C22 -112 38 -92 56 -78 C42 -84 34 -72 22 -80 C12 -72 0 -72 -10 -80 C-22 -72 -40 -84 -56 -78 Z" fill={SNOW} data-mat="snow" strokeWidth={2.2 / k} />
      </>
    ) : (
      <path d="M-30 -74 c10 6 22 6 30 0 M10 -150 c8 5 18 4 24 -2 M-20 -214 c8 4 16 4 22 0" strokeWidth={2.2 / k} strokeOpacity={0.4} />
    )}
  </g>
);

/** 멀리 줄지어 선 침엽수 세 줄. 폭 1660으로 이어 붙는다. isSnowy면 가지마다 눈이 얹힌다. 가지는 forestPainter가 그린다 */
export const pineWall = (far: string, back: string, front: string, isSnowy = false) => (
  <g data-mat={isSnowy ? "snowpines" : "pines"} stroke="none">
    {[
      { count: 21, gap: 82, from: -60, foot: 566, height: 186, spread: 60, step: 41, half: 54, color: far },
      { count: 17, gap: 104, from: -30, foot: 574, height: 142, spread: 66, step: 53, half: 60, color: back },
      { count: 18, gap: 99, from: 22, foot: 582, height: 92, spread: 48, step: 37, half: 50, color: front },
    ].map(({ count, gap, from, foot, height, spread, step, half, color }) =>
      Array.from({ length: count }, (_, index) => {
        const x = from + index * gap;
        return <path key={`${foot}${index}`} d={`M${x - half} ${foot} L${x} ${foot - height - ((index * step) % spread)} L${x + half} ${foot} Z`} fill={color} />;
      }),
    )}
  </g>
);

/** 통통 튀는 큰 버섯 */
export const GiantMushroom = () => (
  <>
    <path d="M-24 0 C-31 -20 -22 -42 -17 -62 L17 -62 C22 -42 31 -20 24 0 C12 4 -12 4 -24 0 Z" fill={CREAM} strokeWidth={2.4} />
    <path d="M-52 -54 C-40 -44 40 -44 52 -54 C36 -66 -36 -66 -52 -54 Z" fill="#f3dcc6" strokeWidth={2} />
    <path d="M-30 -59 L-20 -49 M-16 -61 L-11 -47 M0 -62 V-46.5 M16 -61 L11 -47 M30 -59 L20 -49" strokeWidth={1.5} strokeOpacity={0.3} />
    <Eyes y={-28} gap={9} r={3.2} />
    <Blush y={-20} gap={15} r={3.4} />
    <path d="M-4 -18 C-2 -15.5 2 -15.5 4 -18" strokeWidth={1.8} />
    <path d="M-70 -56 C-78 -98 -36 -126 0 -126 C36 -126 78 -98 70 -56 C64 -46 48 -52 40 -58 C20 -64 -20 -64 -40 -58 C-48 -52 -64 -46 -70 -56 Z" fill={CORAL} strokeWidth={2.4} />
    <path d="M-50 -88 C-50 -98 -34 -100 -30 -90 C-28 -80 -46 -76 -50 -88 Z M-8 -108 C-6 -120 18 -120 18 -106 C18 -94 -6 -96 -8 -108 Z M34 -80 C34 -92 52 -92 54 -80 C54 -70 38 -68 34 -80 Z M-10 -76 C-8 -84 6 -84 6 -75 C5 -67 -9 -68 -10 -76 Z M-64 -64 C-64 -70 -54 -70 -53 -64 C-54 -58 -62 -58 -64 -64 Z" fill={CREAM} strokeWidth={1.9} />
    <path d="M-44 -108 C-34 -116 -24 -119 -16 -120" stroke={SNOW} strokeWidth={5} strokeOpacity={0.4} />
  </>
);

const SHROOM_CAPS = [CORAL, YELLOW, LAVENDER] as const;

/** 작은 버섯 세 송이 */
export const Mushrooms = ({ tint = 0 }: { tint?: number }) => (
  <>
    {[
      [-16, 1],
      [22, 0.8],
      [4, 1.3],
    ].map(([x, k], index) => (
      <g key={x} transform={`translate(${x} 0) scale(${k})`} strokeWidth={2 / k!}>
        <path d="M-5 0 C-6 -5 -4 -9 -3.5 -13 L3.5 -13 C4 -9 6 -5 5 0 C2 1.5 -2 1.5 -5 0 Z" fill={CREAM} />
        <path d="M-13 -11 C-14 -20 -7 -26 0 -26 C7 -26 14 -20 13 -11 C8 -8 -8 -8 -13 -11 Z" fill={SHROOM_CAPS[(tint + index) % SHROOM_CAPS.length]} />
        <path d="M-6 -18 h0.01 M2 -21 h0.01 M7 -15 h0.01 M-1 -14 h0.01" stroke={CREAM} strokeWidth={3.4} />
      </g>
    ))}
  </>
);

/** 앉는 그루터기 */
export const Stump = () => (
  <>
    <path d="M-30 -4 C-46 -2 -48 4 -38 5 C-28 5 -24 2 -18 3 C-10 7 8 7 16 3 C24 2 30 6 40 5 C48 3 44 -3 30 -4 C27 -12 27 -20 28 -28 L-28 -28 C-27 -20 -27 -12 -30 -4 Z" fill={BARK} />
    <path d="M-18 -20 C-19 -12 -17 -6 -20 -1 M-4 -18 C-5 -10 -3 -4 -4 1 M12 -19 C11 -12 14 -6 13 0" stroke="#5f4535" strokeWidth={2.2} strokeOpacity={0.55} />
    <ellipse cx="0" cy="-28" rx="28.6" ry="9.6" fill={BARK} strokeWidth={2.4} />
    <ellipse cx="0" cy="-29" rx="24.6" ry="7.6" fill="#f0cfa6" strokeWidth={1.5} />
    <path d="M-15 -29 C-15 -34 15 -34 15 -29 C15 -24.6 -12 -24.6 -11 -29 C-10 -32 8 -32 8 -29 C8 -27 -5 -27 -4 -29" stroke="#b07c4c" strokeWidth={1.5} />
    <path d="M-31 -6 C-30 -14 -22 -14 -21 -8 C-18 -11 -12 -9 -13 -3 C-18 1 -28 0 -31 -6 Z" fill={LEAF_DARK} strokeWidth={1.7} />
    <path d="M24 0 v-8" stroke="#fff6ec" strokeWidth={5} />
    <path d="M16 -7 C16 -16 33 -16 33 -7 C29 -5 20 -5 16 -7 Z" fill={YELLOW} strokeWidth={1.7} />
    <path d="M22 -10.4 v.1 M28 -10.6 v.1" stroke="#ffffff" strokeWidth={2.4} />
  </>
);

/** 이끼 낀 통나무. 둘이 나란히 앉는다 */
export const MossLog = () => (
  <>
    <path d="M-84 0 C-93 -4 -93 -28 -84 -32 L84 -32 C92 -28 92 -4 84 0 C40 3 -40 3 -84 0 Z" fill={BARK} />
    <path d="M-60 -20 C-46 -23 -34 -18 -22 -20 M-14 -9 C2 -12 16 -7 34 -10 M26 -22 C38 -25 50 -20 62 -22 M-74 -8 C-64 -10 -54 -7 -44 -8" stroke="#5f4535" strokeWidth={2} strokeOpacity={0.6} />
    <ellipse cx="84" cy="-16" rx="9.6" ry="16" fill={BARK} />
    <ellipse cx="85" cy="-16" rx="7" ry="12.6" fill="#f0cfa6" strokeWidth={1.5} />
    <path d="M85 -23 C89 -22 89 -10 85 -9 C81 -10 81 -22 85 -23 M85 -18 v4" stroke="#b07c4c" strokeWidth={1.5} />
    <path d="M-88 -26 C-88 -42 -66 -46 -57 -39 C-50 -47 -36 -45 -32 -38 C-24 -45 -2 -44 6 -31 C4 -24 -6 -25 -9 -20 C-14 -25 -22 -23 -26 -17 C-32 -23 -44 -23 -48 -18 C-56 -24 -66 -21 -70 -17 C-78 -20 -86 -20 -88 -26 Z" fill={LEAF} data-mat="leaf" />
    <path d="M-62 -33 v.1 M-22 -33 v.1" stroke={YELLOW} strokeWidth={4.4} />
    <path d="M-66 -33 v.1 M-58 -33 v.1 M-62 -37 v.1 M-62 -29 v.1 M-26 -33 v.1 M-18 -33 v.1 M-22 -37 v.1 M-22 -29 v.1" stroke="#ffffff" strokeWidth={4.2} />
    <path d="M44 -31 C44 -36 45 -41 44 -45" stroke="#5f9a5c" strokeWidth={3} />
    <path d="M44 -44 C34 -46 31 -53 33 -59 C42 -59 45 -52 44 -44 Z M44 -44 C54 -46 57 -53 55 -59 C46 -59 43 -52 44 -44 Z" fill={LEAF_DARK} strokeWidth={1.8} />
    <path d="M20 -31 C19 -34 19 -37 20 -39 L25 -39 C26 -37 26 -34 25 -31 Z" fill="#fff6ec" strokeWidth={1.5} />
    <path d="M13 -38 C13 -47 32 -47 32 -38 C28 -36 17 -36 13 -38 Z" fill={CORAL} strokeWidth={1.7} />
    <path d="M19 -41.4 v.1 M26 -42 v.1" stroke="#ffffff" strokeWidth={2.6} />
  </>
);

export const Acorn = sized(0.75, () => (
  <>
    <path d="M-8 -10 C-9 -2 -4 2 0 4.4 C4 2 9 -2 8 -10 Z" fill="#d9a066" strokeWidth={2} />
    <path d="M-4 -7 C-4.6 -4 -3.6 -1.6 -2 0" stroke="#ffe2b4" strokeWidth={2.2} />
    <path d="M-10 -9 C-12 -18 -5 -20 0 -20 C5 -20 12 -18 10 -9 C5 -6.6 -5 -6.6 -10 -9 Z" fill="#9a6643" strokeWidth={2} />
    <path d="M-7 -12 l3 -3 M-2 -10 l3 -3 M4 -11 l3 -3 M-3 -16 l2.4 -2.4 M3 -16 l2 -2" strokeWidth={1.4} strokeOpacity={0.45} />
    <path d="M0 -20 C0 -24 2 -25 4 -26" strokeWidth={3.4} />
  </>
));

const FERN_LEAVES = [
  [[-6, -34], [-10, -56], "#5f9f62"],
  [[10, -34], [22, -52], "#5f9f62"],
  [[-20, -34], [-44, -34], "#74b46e"],
  [[24, -30], [48, -26], "#74b46e"],
  [[-24, -18], [-50, -8], "#8fcb80"],
  [[26, -14], [50, -2], "#8fcb80"],
] as const;

export const Fern = ({ k = 1 }: { k?: number }) => (
  <g transform={`scale(${k})`} stroke="none">
    {FERN_LEAVES.map(([bend, to, fill], index) => (
      <path key={index} d={frondPath([0, 0], bend, to, 11, 10)} fill={fill} />
    ))}
  </g>
);

/** 나무에 건 새집 */
export const Birdhouse = () => (
  <>
    <path d="M-17 0 L-16 -26 L0 -42 L16 -26 L17 0 C8 2 -8 2 -17 0 Z" fill="#fff2dd" strokeWidth={2.2} />
    <path d="M-16.6 -18 h33 M-16.8 -9 h33.6" stroke="#dcb98c" strokeWidth={1.4} strokeOpacity={0.6} />
    <path d="M-26 -22 C-27 -26 -5 -46 0 -48 C5 -46 27 -26 26 -22 C23 -20 4 -34 0 -37 C-4 -34 -23 -20 -26 -22 Z" fill={CORAL} strokeWidth={2.2} />
    <circle cx="0" cy="-17" r="8.4" fill="#c9966b" strokeWidth={1.8} />
    <circle cx="0" cy="-17" r="6" fill="#4f3f45" stroke="none" />
    <path d="M-5.4 -14 C-5.4 -21 5.4 -21 5.4 -14 C4 -10.6 -4 -10.6 -5.4 -14 Z" fill={YELLOW} strokeWidth={1.3} />
    <Eyes y={-16.6} gap={2.6} r={1.1} />
    <path d="M-1.4 -14.6 h2.8 l-1.4 2 Z" fill="#f08a3c" strokeWidth={0.8} />
    <path d="M0 -4.6 v6" strokeWidth={4} />
    <path d="M0 -4.6 v6" stroke="#c9966b" strokeWidth={2} />
  </>
);

/** 앞이 열린 텐트. 밤에는 안에서 불빛이 샌다 */
export const Tent = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-128 -8 L-172 10 M128 -8 L172 10" stroke="#a9714b" strokeWidth={2.6} />
    <path d="M-172 4 v9 M172 4 v9" strokeWidth={5} />
    <path d="M-78 4 L78 4 L94 30 L-94 30 Z" fill={MINT} strokeWidth={2.4} />
    <path d="M-86 17 H86 M-44 4 L-52 30 M0 4 V30 M44 4 L52 30" stroke="#fff7ea" strokeOpacity={0.75} strokeWidth={3} />
    <path d="M-142 2 C-104 -44 -44 -124 0 -174 C44 -124 104 -44 142 2 Z" fill="#f29a3f" />
    <path d="M0 -174 C-44 -124 -104 -44 -142 2 L-70 2 C-44 -40 -16 -90 0 -128 Z" fill="#fab65c" strokeWidth={2.2} />
    <path d="M0 -174 C-34 -124 -78 -44 -108 2 M0 -174 C34 -124 78 -44 108 2" stroke="#fff2dd" strokeWidth={5} strokeOpacity={0.8} />
    <path d="M-66 2 C-42 -36 -16 -86 0 -126 C16 -86 42 -36 66 2 Z" fill={isLit ? "#ffe39a" : "#6d4c44"} />
    <path d="M-36 2 C-36 -12 -22 -16 -14 -10 C-8 -18 12 -18 18 -9 C26 -14 38 -10 38 2 Z" fill={isLit ? "#f4a3b4" : "#a86a78"} strokeWidth={1.8} />
    <path d="M-66 2 C-42 -36 -16 -86 0 -126 C-8 -92 -12 -70 -22 -52 C-32 -36 -40 -20 -40 2 Z M66 2 C42 -36 16 -86 0 -126 C8 -92 12 -70 22 -52 C32 -36 40 -20 40 2 Z" fill="#fff2dd" strokeWidth={2.2} />
    <path d="M-30 -36 L-46 -32 M30 -36 L46 -32" stroke={CORAL} strokeWidth={5} />
    <path d="M0 -170 v-24" strokeWidth={6} />
    <path d="M0 -170 v-24" stroke="#c9966b" strokeWidth={3.4} />
    <path data-part="flutter@0,-194" d="M0 -196 C8 -199 14 -192 26 -195 C22 -191 22 -186 26 -181 C14 -178 8 -186 0 -182 Z" fill={CORAL} strokeWidth={2} />
  </>
);

/** 접이식 의자 */
export const CampChair = sized(0.8, ({ color = BLUE }: { color?: string }) => (
  <>
    <path d="M-20 0 L18 -34 M20 0 L-18 -34 M-20 -34 L-24 -76 M20 -34 L24 -76" stroke={STEEL} strokeWidth={4} />
    <path d="M-21 -36 C-22 -50 -23 -64 -24 -73 C-10 -68 10 -68 24 -73 C23 -64 22 -50 21 -36 Z" fill={color} strokeWidth={2.2} />
    <path d="M-22 -56 C-8 -52 8 -52 22 -56" stroke={CREAM} strokeWidth={5} strokeOpacity={0.8} />
    <path d="M-27 -29 C-12 -22 12 -22 27 -29 L21 -40 C8 -36 -8 -36 -21 -40 Z" fill={color} strokeWidth={2.2} />
    <path d="M-30 -50 h10 M20 -50 h10" stroke={WOOD_LIGHT} strokeWidth={5.4} />
    <path d="M-27 -48 L-24 -30 M27 -48 L24 -30" stroke={STEEL} strokeWidth={3} />
  </>
));

const GUITAR_K = 0.58;
/** 기타의 울림구멍이 바닥에서 떨어진 높이와 머리 쪽 끝까지의 거리. 곧게 세웠을 때고 줄인 뒤의 좌표다 */
export const GUITAR = { hole: 35 * GUITAR_K, neck: 89 * GUITAR_K } as const;

const GuitarBody = () => (
  <>
      <path d="M-3.6 -52 L-3 -108 L3 -108 L3.6 -52 Z" fill="#7a4d33" strokeWidth={2} />
      <path d="M-3.2 -96 h6.4 M-3.2 -86 h6.4 M-3.4 -76 h6.8 M-3.4 -67 h6.8" stroke="#e8d2a8" strokeWidth={1.3} />
      <path d="M-6.6 -106 L-8 -124 C-4 -128 4 -128 8 -124 L6.6 -106 C3 -104 -3 -104 -6.6 -106 Z" fill="#5a3a2a" strokeWidth={2} />
      <path d="M-9 -121 h-3 M-8.4 -114 h-3 M9 -121 h3 M8.4 -114 h3" stroke={YELLOW} strokeWidth={3} />
      <path d="M0 -59 C-19 -60 -19 -43 -12 -37 C-27 -30 -26 -4 0 -4 C26 -4 27 -30 12 -37 C19 -43 19 -60 0 -59 Z" fill="#a8622f" />
      <path d="M0 -55.6 C-15 -56 -15 -43 -8.4 -36.6 C-22 -29 -22 -7.4 0 -7.4 C22 -7.4 22 -29 8.4 -36.6 C15 -43 15 -56 0 -55.6 Z" fill="#f0ae62" strokeWidth={1.4} />
      <path d="M-9 -30 C-17 -26 -16 -13 -9 -12 C-4 -14 -4 -25 -9 -30 Z" fill="#5a3a2a" fillOpacity={0.75} stroke="none" />
      <circle cx="0" cy="-35" r="8" fill="#e8d2a8" strokeWidth={1.5} />
      <circle cx="0" cy="-35" r="5.6" fill="#4a3634" stroke="none" />
      <path d="M-8 -17 C-3 -18.4 3 -18.4 8 -17 L8 -13.6 L-8 -13.6 Z" fill="#7a4d33" strokeWidth={1.6} />
      <path d="M-2 -106 V-17 M0 -106 V-17 M2 -106 V-17" stroke="#fff6e4" strokeWidth={0.8} strokeOpacity={0.9} />
      <path d="M12 -22 C13 -17 11 -13 7 -11" stroke="#ffffff" strokeOpacity={0.6} strokeWidth={2.4} />
  </>
);

/** 곧게 세운 기타만. 몸통의 밑이 (0, 0)이다 */
export const BareGuitar = sized(GUITAR_K, GuitarBody);

/** 받침대에 세워 둔 기타 */
export const Guitar = sized(GUITAR_K, () => (
  <>
    <path d="M-18 1 L0 -34 L18 1 M0 -34 L4 2" strokeWidth={6} />
    <path d="M-18 1 L0 -34 L18 1 M0 -34 L4 2" stroke="#8a8f9c" strokeWidth={3} />
    <g data-part="guitar" transform="rotate(-9 0 -30)">
      <GuitarBody />
    </g>
  </>
));

/** 랜턴을 거는 갈고리 장대. 갈고리 끝은 줄인 뒤의 좌표로 (22, -112)다 */
export const LanternPole = sized(0.85, () => (
  <>
    <path d="M0 0 V-130 C0 -152 26 -152 26 -132" strokeWidth={8.4} />
    <path d="M0 0 V-130 C0 -152 26 -152 26 -132" stroke="#8b96b4" strokeWidth={4.4} />
    <path d="M-1 -20 V-120" stroke="#c9d2e6" strokeWidth={1.6} />
    <path d="M0 -112 C12 -112 16 -120 14 -128" strokeWidth={5} />
    <path d="M0 -112 C12 -112 16 -120 14 -128" stroke="#8b96b4" strokeWidth={2.2} />
    <path d="M-14 2 C-15 -7 -5 -9 -2 -5 C2 -11 15 -8 14 2 C6 5 -6 5 -14 2 Z" fill={STONE} strokeWidth={2.2} />
  </>
));

/** 캠핑 랜턴. 매단 곳이 (0, 0)이다 */
export const CampLantern = sized(0.62, ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-9 14 C-12 -2 12 -2 9 14" strokeWidth={2.2} />
    <path d="M-6 8 C-5 4 5 4 6 8 L11 15 L-11 15 Z" fill={CORAL} strokeWidth={2} />
    <path d="M-10 15 C-13 21 -13 29 -10 35 L10 35 C13 29 13 21 10 15 Z" fill={isLit ? LIT : GLASS} strokeWidth={2} />
    <path d="M0 33 C-6 31 -5 25 0 19 C5 25 6 31 0 33 Z" fill={isLit ? "#ff9d3c" : "#eef3f8"} strokeWidth={1.3} strokeOpacity={isLit ? 1 : 0.4} />
    <path d="M-7.4 18 C-9 23 -9 27 -7.4 31" stroke="#ffffff" strokeOpacity={0.85} strokeWidth={2} />
    <path d="M-11 35 L11 35 L13 43 C5 45 -5 45 -13 43 Z" fill={CORAL} strokeWidth={2} />
    <path d="M-10.6 38.6 C-4 40 4 40 10.6 38.6" stroke={YELLOW} strokeWidth={1.9} />
  </>
));

/** 캠핑카. 밤에는 창에 불이 켜진다 */
export const Camper = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-66 -152 h100" strokeWidth={6} />
    <path d="M-66 -152 h100" stroke="#8a8f9c" strokeWidth={3} />
    <path d="M-58 -154 C-60 -170 -58 -176 -54 -178 L-22 -178 C-18 -176 -17 -170 -18 -154 Z" fill={CORAL} strokeWidth={2.2} />
    <path d="M-50 -178 v24 M-27 -178 v24" stroke={YELLOW} strokeWidth={3} />
    <path d="M-12 -154 C-13 -164 -12 -168 -9 -169 L21 -169 C25 -168 26 -164 25 -154 Z" fill="#dcae86" strokeWidth={2.2} />
    <path d="M-12 -162 h37" stroke="#8d5f3f" strokeWidth={2} />
    <path d="M-153 -24 C-158 -70 -156 -112 -148 -132 C-142 -146 -128 -152 -112 -152 L108 -152 C138 -152 152 -134 155 -104 C157 -78 156 -48 153 -24 Z" fill="#fff7ea" />
    <path d="M-155.6 -70 C-40 -62 60 -62 156 -70 L153 -24 L-153 -24 Z" fill="#86cdbb" strokeWidth={2.2} />
    <path d="M-155.6 -70 C-40 -62 60 -62 156 -70" stroke={YELLOW} strokeWidth={5} />
    <path d="M-124 -132 C-126 -134 -48 -134 -50 -132 V-90 C-48 -88 -126 -88 -124 -90 Z" fill={isLit ? LIT : "#d9eefb"} strokeWidth={2.4} />
    <path d="M-124 -132 C-110 -124 -110 -104 -123 -90 Z M-50 -132 C-64 -124 -64 -104 -51 -90 Z" fill={PINK} strokeWidth={1.8} />
    <path d="M-98 -98 l12 -22 M-86 -96 l8 -14" stroke="#ffffff" strokeOpacity={0.8} strokeWidth={4} />
    <path d="M-128 -87 h82 l-3 11 h-76 Z" fill={WOOD_LIGHT} strokeWidth={2} />
    {[-116, -101, -87, -73, -59].map((x, index) => (
      <circle key={x} cx={x} cy={-90 - (index % 2) * 3} r="6" fill={[CORAL, YELLOW, PINK][index % 3]} strokeWidth={1.5} />
    ))}
    <path d="M-24 -22 V-122 C-24 -132 30 -132 30 -122 V-22 Z" fill="#fff2dd" strokeWidth={2.4} />
    <circle cx="3" cy="-100" r="13.6" fill="#86cdbb" strokeWidth={2} />
    <circle cx="3" cy="-100" r="9.6" fill={isLit ? LIT : "#d9eefb"} strokeWidth={1.6} />
    <path d="M-1 -98 l5 -6" stroke="#ffffff" strokeWidth={2.6} />
    <path d="M3 -46 c-8 -5.4 -12 -8.6 -12 -13.4 c0 -4 2.8 -6 5.6 -6 c3 0 5.2 1.6 6.4 4 c1.2 -2.4 3.4 -4 6.4 -4 c2.8 0 5.6 2 5.6 6 c0 4.8 -4 8 -12 13.4 Z" fill={CORAL} strokeWidth={1.8} />
    <path d="M23 -74 v7" stroke="#8a8f9c" strokeWidth={4} />
    <path d="M58 -132 C58 -134 116 -134 122 -132 C136 -126 141 -110 141 -90 C141 -88 58 -88 58 -90 Z" fill={isLit ? LIT : "#d9eefb"} strokeWidth={2.4} />
    <path d="M80 -98 l14 -26 M96 -97 l9 -16" stroke="#ffffff" strokeOpacity={0.8} strokeWidth={4.6} />
    <path d="M46 -138 L46 -152 L146 -148 L152 -134 Z" fill={CORAL} strokeWidth={2.2} />
    <path d="M46 -138 q8.8 9 17.7 .7 q8.8 9 17.7 .7 q8.8 9 17.7 .7 q8.8 9 17.7 .7 q8.8 9 17.7 .7 q8.8 9 17.5 .5" fill="#fff2dd" strokeWidth={1.8} />
    <path d="M154 -54 C162 -54 164 -50 164 -46 C164 -42 162 -38 153 -38 Z" fill={isLit ? "#fff3b8" : YELLOW} strokeWidth={2} />
    <path d="M-158 -28 C-160 -20 -158 -16 -154 -15 L154 -15 C160 -16 162 -20 160 -28 Z" fill="#8a8f9c" strokeWidth={2.2} />
    {[-88, 88].map(x => (
      <g key={x}>
        <path d={`M${x - 29} -22 C${x - 27} -54 ${x + 27} -54 ${x + 29} -22 Z`} fill="#5fae9b" strokeWidth={2.2} />
        <circle cx={x} cy="-19" r="21" fill="#54505e" />
        <circle cx={x} cy="-19" r="12.6" fill="#fff2dd" strokeWidth={2} />
        <path d={`M${x} -28 v18 M${x - 9} -19 h18`} stroke="#8a8f9c" strokeWidth={2.4} />
        <circle cx={x} cy="-19" r="4.6" fill={CORAL} strokeWidth={1.6} />
      </g>
    ))}
  </>
);

/** 쌓아 둔 장작 */
export const Firewood = sized(0.7, () => (
  <>
    {[
      [0, -52],
      [-12.5, -31],
      [12.5, -31],
      [-25, -10],
      [0, -10],
      [25, -10],
    ].map(([x, y], index) => (
      <g key={`${x},${y}`}>
        <circle cx={x} cy={y} r="12.6" fill="#8d5f3f" strokeWidth={2.2} />
        <circle cx={x} cy={y} r="9.2" fill={index % 2 ? "#f0cfa6" : "#e6bd8e"} strokeWidth={1.4} />
        <path d={`M${x! - 5} ${y} a5 5 0 1 1 5 5 M${x! - 2} ${y} a2 2 0 1 1 2 2 M${x! + 3} ${y! + 4} l4 3`} stroke="#b07c4c" strokeWidth={1.5} />
      </g>
    ))}
  </>
));

export const Cooler = sized(0.6, () => (
  <>
    <path d="M-27 0 L-28 -30 L28 -30 L27 0 C14 3 -14 3 -27 0 Z" fill={BLUE} />
    <path d="M-27 -8 C-14 -5 14 -5 27 -8" stroke="#fff7ea" strokeWidth={4} />
    <path d="M-31 -30 C-32 -36 -30 -41 -26 -42 L26 -42 C30 -41 32 -36 31 -30 C16 -27 -16 -27 -31 -30 Z" fill="#fff7ea" strokeWidth={2.2} />
    <path d="M-24 -38 C-14 -39.6 0 -40 10 -39.4" stroke="#ffffff" strokeWidth={2.4} />
    <path d="M-16 -42 C-16 -56 16 -56 16 -42" strokeWidth={6} />
    <path d="M-16 -42 C-16 -56 16 -56 16 -42" stroke="#fff7ea" strokeWidth={3.2} />
    <path d="M-5 -32 h10 v9 c0 3 -10 3 -10 0 Z" fill={YELLOW} strokeWidth={1.8} />
    <path d="M-16 -19 v8 M-20 -15 h8 M-19 -18 l6 6 M-13 -18 l-6 6" stroke="#eaf4ff" strokeWidth={1.8} />
  </>
));

/** 누워서 별을 보는 베개 */
export const Pillow = sized(0.72, ({ color = LAVENDER }: { color?: string }) => (
  <>
    <path d="M-27 -1 C-30 -5 -27 -8 -24 -8 C-22 -15 -12 -16 0 -16 C12 -16 22 -15 24 -8 C27 -8 30 -5 27 -1 C28 3 24 5 21 3 C10 6 -10 6 -21 3 C-24 5 -28 3 -27 -1 Z" fill={color} strokeWidth={2.4} />
    <path d="M-19 -9 C-12 -12.4 -4 -13 4 -12.8" stroke="#ffffff" strokeWidth={2.4} strokeOpacity={0.8} />
    <path d="M-20 -1 C-10 2 10 2 20 -1" stroke="#ffffff" strokeWidth={1.8} strokeDasharray="3 4" />
    <path d="M0 -3.4 c-3.6 -2.6 -5 -4 -5 -6 c0 -1.8 1.2 -2.6 2.4 -2.6 c1.4 0 2.2 0.8 2.6 1.8 c0.4 -1 1.2 -1.8 2.6 -1.8 c1.2 0 2.4 0.8 2.4 2.6 c0 2 -1.4 3.4 -5 6 Z" fill="#ffffff" stroke="none" />
  </>
));

/** 멀리 겹쳐 보이는 산줄기 한 줄. line은 M으로 시작하는 윗선이고, 이어 붙는 자리에 세로 선이 생기지 않게 채움과 선을 따로 그린다 */
const ridge = (line: string, fill: string) => <path d={`${line} L1700 600 L-40 600 Z`} fill={fill} stroke="none" />;

const RIDGE_FAR = "M-40 378 C80 350 160 300 260 280 C340 300 420 360 520 380 C640 330 720 260 820 240 C920 270 1000 340 1100 370 C1200 330 1300 290 1380 300 C1460 316 1530 370 1620 378 C1649 371 1675 363 1700 355";
const RIDGE_MID = "M-40 432 C100 420 200 390 320 400 C440 420 520 450 640 440 C760 420 860 380 960 390 C1080 410 1160 450 1280 446 C1400 430 1500 438 1620 432 C1650 429 1676 424 1700 421";
const RIDGE_NEAR = "M-40 496 C120 480 260 470 400 486 C540 500 640 510 780 496 C920 480 1040 470 1180 484 C1320 500 1480 508 1620 496 C1655 492 1680 489 1700 487";

/** 전망대에서 내려다보는 산줄기 세 겹 */
export const PANORAMA = (
  <>
    <g data-mat="ridge">
      {ridge(RIDGE_FAR, "#c3bfe8")}
      {ridge(RIDGE_MID, "#a9c6e8")}
    </g>
    <g data-mat="hill">{ridge(RIDGE_NEAR, "#a9d6a6")}</g>
  </>
);

/** 눈 덮인 먼 산. 굽는 데 오래 걸려서 언덕과 따로 둔다 */
export const SNOW_PEAKS = <g data-mat="peak">{ridge(RIDGE_FAR, "#a4bbdf")}</g>;

export const SNOW_HILLS = (
  <g data-mat="drift">
    {ridge(RIDGE_MID, "#dbe7f6")}
    {ridge(RIDGE_NEAR, "#ecf3fb")}
  </g>
);

const TOWN_ROOFS = [CORAL, BLUE, "#c98f76", LAVENDER, CORAL, MINT, BLUE, "#c98f76"] as const;

/** 골짜기의 작은 마을. 밤에는 창마다 불이 켜진다 */
export const ValleyTown = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-150 6 C-120 -14 -60 -22 0 -20 C60 -22 120 -12 146 6 C90 14 -90 14 -150 6 Z" fill="#bfe0b0" stroke="none" />
    {TOWN_ROOFS.map((roof, index) => (
      <g key={index} transform={`translate(${index * 34 - 120} ${((index * 7) % 3) * 4 - (index % 2) * 10})`} strokeWidth={1.9}>
        {index % 2 === 0 && <path d="M5 -20 V-32 H10 V-16 Z" fill="#dc9c80" strokeWidth={1.6} />}
        <path d="M-13 0 L-13 -16 L13 -16 L13 0 Z" fill={index % 3 ? CREAM : "#fbe3d6"} />
        <path d="M-18 -14 C-12 -22 -5 -29 0 -32 C5 -29 12 -22 18 -14 C10 -17 -10 -17 -18 -14 Z" fill={roof} />
        <path d="M-9 -20 C-6 -23.5 -3 -26 -1 -27.5" stroke="#ffffff" strokeOpacity={0.6} strokeWidth={1.9} />
        <path d="M-10 -12 h8 v7 h-8 Z" fill={isLit ? LIT : GLASS} strokeWidth={1.3} />
        <path d="M3 0 V-7 C3 -11 9 -11 9 -7 V0 Z" fill={WOOD} strokeWidth={1.3} />
      </g>
    ))}
    <path d="M-31 -20 L-30 -58 L-14 -58 L-13 -20 Z" fill={CREAM} strokeWidth={2} />
    <path d="M-35 -56 C-30 -64 -26 -74 -22 -84 C-18 -74 -14 -64 -9 -56 C-16 -59 -28 -59 -35 -56 Z" fill={CORAL} strokeWidth={2} />
    <path d="M-22 -84 V-92" stroke={YELLOW} strokeWidth={3} />
    <circle cx="-22" cy="-47" r="5.4" fill={isLit ? LIT : "#fffaf0"} strokeWidth={1.5} />
    <path d="M-22 -50 V-47 L-20 -45.6" strokeWidth={1.3} />
    <path d="M-25 -36 C-25 -40 -19 -40 -19 -36 V-29 H-25 Z" fill={isLit ? LIT : GLASS} strokeWidth={1.3} />
    <path d="M-144 6 C-148 -4 -138 -10 -132 -5 C-128 -12 -118 -8 -118 0 C-112 0 -110 5 -113 8 Z M-68 14 C-72 6 -64 0 -58 4 C-54 -3 -44 0 -44 7 C-39 8 -38 13 -41 15 Z M44 12 C40 4 48 -2 54 2 C58 -5 68 -2 68 5 C73 6 74 11 71 13 Z M124 8 C120 0 128 -6 134 -2 C139 -8 148 -4 147 3 C151 4 152 8 149 10 Z" fill={LEAF_DARK} stroke="none" data-mat="leaf" />
  </>
);

/** 난간 한 칸. 폭은 240이다 */
export const Railing = () => (
  <>
    <path d="M-120 -54 C-60 -51 -50 -51 0 -54 C50 -51 60 -51 120 -54 M-120 -28 C-60 -25 -50 -25 0 -28 C50 -25 60 -25 120 -28" stroke={INK} strokeWidth={9} />
    <path d="M-120 -54 C-60 -51 -50 -51 0 -54 C50 -51 60 -51 120 -54 M-120 -28 C-60 -25 -50 -25 0 -28 C50 -25 60 -25 120 -28" stroke="#fff2dd" strokeWidth={6} />
    {[-120, 0, 120].map(x => (
      <g key={x}>
        <path d={`M${x - 9} 1 L${x - 8} -62 L${x + 8} -62 L${x + 9} 1 C${x + 4} 3 ${x - 4} 3 ${x - 9} 1 Z`} fill={WOOD} strokeWidth={2.2} />
        <path d={`M${x - 11} -60 C${x - 11} -66 ${x + 11} -66 ${x + 11} -60 C${x + 6} -57 ${x - 6} -57 ${x - 11} -60 Z`} fill="#a9714b" strokeWidth={2} />
        <circle cx={x} cy="-70" r="7.6" fill={WOOD_LIGHT} strokeWidth={2.2} />
        <path d={`M${x - 2.6} -72.6 v.1`} stroke="#ffffff" strokeOpacity={0.8} strokeWidth={3} />
      </g>
    ))}
  </>
);

/** 자물쇠를 거는 철망. 자물쇠는 걸 때마다 늘어서 prop이 그린다 */
/** 철망의 마름모 무늬. 틀 안쪽(-54..54, -84..-10)만 채운다 */
const MESH = Array.from({ length: 15 }, (_, index) => {
  const from = -128 + index * 18.4;
  const [left, right] = [Math.max(from, -54), Math.min(from + 74, 54)];
  return left < right ? `M${left} ${-10 - (left - from)} L${right} ${-10 - (right - from)} M${-left} ${-10 - (left - from)} L${-right} ${-10 - (right - from)}` : "";
}).join(" ");

export const LockFence = () => (
  <>
    <path d={MESH} stroke="#7e8496" strokeWidth={2} strokeOpacity={0.75} />
    <path d="M-58 0 V-90 M58 0 V-90 M-58 -84 H58 M-58 -10 H58" strokeWidth={9} />
    <path d="M-58 0 V-90 M58 0 V-90 M-58 -84 H58 M-58 -10 H58" stroke="#c9b8ec" strokeWidth={5.6} />
    <circle cx="-58" cy="-93" r="6.6" fill={YELLOW} strokeWidth={2} />
    <circle cx="58" cy="-93" r="6.6" fill={YELLOW} strokeWidth={2} />
    <path d="M0 -84 C-22 -98 -31 -107 -31 -121 C-31 -132 -22 -138 -14 -138 C-7 -138 -2 -133 0 -128 C2 -133 7 -138 14 -138 C22 -138 31 -132 31 -121 C31 -107 22 -98 0 -84 Z" fill={CORAL} />
    <path d="M-22 -124 C-21 -129 -17 -131 -13 -131" stroke="#ffd2c8" strokeWidth={3.4} />
  </>
);

/** 자물쇠를 거는 자리. 철망의 밑에서 잰다 */
export const LOCK_SPOTS = [-64, -42, -20].flatMap((y, row) => [-40, -14, 14, 40].map(x => [x + (row % 2) * 6 - 3, y] as const));

/** 사랑의 종을 매단 문. 종은 따로 흔들려서 LoveBell로 그린다. 매다는 곳은 바닥에서 150만큼 위다 */
export const BellArch = () => (
  <>
    <path d="M-60 0 L-60 -120 C-60 -188 60 -188 60 -120 L60 0 L44 0 L44 -120 C44 -166 -44 -166 -44 -120 L-44 0 Z" fill="#fffaf2" />
    <path d="M-52 -4 V-120 C-52 -177 52 -177 52 -120 V-4" stroke="#f3c9d4" strokeWidth={2.6} />
    {[-52, 52].map(x => (
      <path key={x} d={`M${x - 13} 3 C${x - 13} -11 ${x + 13} -11 ${x + 13} 3 C${x + 6} 6 ${x - 6} 6 ${x - 13} 3 Z`} fill="#f3c9d4" strokeWidth={2.2} />
    ))}
    {[
      [-57, -44, 0],
      [-48, -78, 1],
      [-58, -108, 2],
      [-44, -140, 0],
      [56, -56, 1],
      [48, -92, 0],
      [58, -122, 2],
      [40, -146, 1],
    ].map(([x, y, tint]) => (
      <g key={`${x}${y}`} transform={`translate(${x} ${y})`}>
        <path d="M-7 5 C-15 4 -16 -4 -12 -7 C-6 -7 -3 -1 -7 5 Z M7 5 C15 4 16 -4 12 -7 C6 -7 3 -1 7 5 Z" fill={tint === 1 ? LEAF_DARK : LEAF} strokeWidth={1.4} />
        <circle cx="0" cy="0" r="7" fill={[PINK, CORAL, "#fff2dd"][tint!]} strokeWidth={1.6} />
        <path d="M-3 0 C-2 -4 4 -3 2 0 C1 2 -1 1 0 -.6" strokeWidth={1.2} strokeOpacity={0.55} />
      </g>
    ))}
    <path d="M0 -166 C-20 -179 -28 -187 -28 -200 C-28 -210 -20 -215 -13 -215 C-6 -215 -2 -211 0 -206 C2 -211 6 -215 13 -215 C20 -215 28 -210 28 -200 C28 -187 20 -179 0 -166 Z" fill={PINK} strokeWidth={2.6} />
    <path d="M-20 -203 C-19 -208 -15 -210 -11 -210" stroke="#ffffff" strokeOpacity={0.8} strokeWidth={3} />
  </>
);

/** 종의 줄이 매달린 자리와 줄 끝의 하트 가운데. 종을 매단 곳에서 아래로 잰 거리다 */
export const BELL_CORD = { top: 14, heart: 86 } as const;

/** 종 안쪽에서 내려온 줄. 줄이 매달린 자리가 (0, 0)이고, 하트를 잡고 당긴다 */
export const BellCord = () => (
  <g transform={`translate(0 -${BELL_CORD.top})`}>
    <path d="M0 14 v68" strokeWidth={5} />
    <path d="M0 14 v68" stroke="#c98f2c" strokeWidth={2.6} />
    <circle cx="0" cy="55" r="6" fill="#c98f2c" strokeWidth={2} />
    <path d="M0 94 c-6 -4 -9 -6.6 -9 -10.6 c0 -3 2 -4.6 4 -4.6 c2.4 0 4 1.4 5 3.2 c1 -1.8 2.6 -3.2 5 -3.2 c2 0 4 1.6 4 4.6 c0 4 -3 6.6 -9 10.6 Z" fill={CORAL} strokeWidth={1.8} />
  </g>
);

/** 사랑의 종. 매단 곳이 (0, 0)이다 */
export const LoveBell = () => (
  <>
    <path d="M0 0 v12" strokeWidth={6} />
    <path d="M0 0 v12" stroke="#c98f2c" strokeWidth={3} />
    <path d="M-20 43 C-19 18 -13 9 0 9 C13 9 19 18 20 43 C21 47 25 49 26 52 C14 58 -14 58 -26 52 C-25 49 -21 47 -20 43 Z" fill={YELLOW} />
    <path d="M-20 43 C-10 47 10 47 20 43 M-15.6 22 C-8 25 8 25 15.6 22" stroke="#c98f2c" strokeWidth={2.2} />
    <path d="M-12 37 C-12 26 -9 17 -3 14.6" stroke="#fff6d8" strokeWidth={3.4} />
  </>
);

/** 망원경의 몸통이 도는 축과, 거기서 잰 접안경의 끝. 왼쪽에서 들여다본다 */
export const SCOPE = { pivot: { x: 0, y: -74 }, eye: { x: -51.7, y: 7 } } as const;

/** 전망대 망원경 */
export const Scope = () => (
  <>
    <path d="M-22 3 C-22 -9 22 -9 22 3 C10 6 -10 6 -22 3 Z" fill="#8a8f9c" strokeWidth={2.4} />
    <path d="M-6 -3 L-5 -70 L5 -70 L6 -3 Z" fill="#a9adba" />
    <path d="M-5.8 -18 h11.6 M-5.2 -56 h10.4" stroke={YELLOW} strokeWidth={4} />
    <path d="M-13 -62 C-14 -78 14 -78 13 -62 Z" fill="#8a8f9c" strokeWidth={2.2} />
    <g data-part={`tube@${SCOPE.pivot.x},${SCOPE.pivot.y}`} transform="rotate(-16 0 -82)">
      <path d="M-52 -89 C-55 -89 -55 -75 -52 -75 L-38 -74 L-38 -90 Z" fill="#54505e" strokeWidth={2} />
      <path d="M-38 -93 L-8 -98 L-8 -66 L-38 -71 Z" fill={BLUE} />
      <path d="M-8 -100 L30 -103 C36 -96 36 -68 30 -61 L-8 -64 Z" fill={CORAL} />
      <ellipse cx="30" cy="-82" rx="7.6" ry="21.6" fill={YELLOW} strokeWidth={2.2} />
      <ellipse cx="31" cy="-82" rx="4.6" ry="16.6" fill="#d9eefb" strokeWidth={1.6} />
      <path d="M30 -91 v8" stroke="#ffffff" strokeWidth={2.6} />
      <path d="M-8 -100 V-64 M-32 -94 V-70" stroke={YELLOW} strokeWidth={5} />
      <path d="M-1 -94 C8 -96 16 -96.6 22 -96.6" stroke="#ffb9ac" strokeWidth={3} />
      <path d="M11 -73 c-6 -4 -8.6 -6.4 -8.6 -10 c0 -3 2 -4.4 4 -4.4 c2.2 0 3.8 1.2 4.6 3 c.8 -1.8 2.4 -3 4.6 -3 c2 0 4 1.4 4 4.4 c0 3.6 -2.6 6 -8.6 10 Z" fill="#fff2dd" strokeWidth={1.5} />
    </g>
    <circle cx="0" cy="-68" r="5.6" fill={YELLOW} strokeWidth={1.9} />
  </>
);

/** 정자. 마루에 둘이 앉는다 */
export const Pavilion = () => (
  <>
    <path d="M-138 1 L-130 -13 H130 L138 1 C90 5 -90 5 -138 1 Z" fill={STONE_LIGHT} />
    <path d="M-88 -12 V0 M-36 -12 V2 M20 -12 V2 M76 -12 V0" strokeWidth={1.8} strokeOpacity={0.4} />
    {[-86, 86].map(x => (
      <path key={x} d={`M${x - 5} -18 V-160 h10 V-18 Z`} fill="#c9584c" strokeWidth={2.4} />
    ))}
    <path d="M-88 -66 H88 V-59 H-88 Z M-88 -38 H88 V-31 H-88 Z" fill={WOOD} strokeWidth={2.2} />
    <path d="M-72 -58 L-58 -39 M-58 -58 L-72 -39 M-40 -58 L-26 -39 M-26 -58 L-40 -39 M-7 -58 L7 -39 M7 -58 L-7 -39 M26 -58 L40 -39 M40 -58 L26 -39 M58 -58 L72 -39 M72 -58 L58 -39" strokeWidth={5} />
    <path d="M-72 -58 L-58 -39 M-58 -58 L-72 -39 M-40 -58 L-26 -39 M-26 -58 L-40 -39 M-7 -58 L7 -39 M7 -58 L-7 -39 M26 -58 L40 -39 M40 -58 L26 -39 M58 -58 L72 -39 M72 -58 L58 -39" stroke={WOOD_LIGHT} strokeWidth={2.4} />
    <path d="M-126 -26 H126 V-12 H-126 Z" fill={WOOD_LIGHT} strokeWidth={2.4} />
    <path d="M-84 -25 V-13 M-42 -25 V-13 M0 -25 V-13 M42 -25 V-13 M84 -25 V-13" strokeWidth={1.7} strokeOpacity={0.4} />
    {[-112, 112].map(x => (
      <g key={x}>
        <path d={`M${x - 7.5} -22 V-164 h15 V-22 Z`} fill={CORAL} strokeWidth={2.6} />
        <path d={`M${x - 3} -34 V-140`} stroke="#ffb7a8" strokeWidth={2.4} strokeOpacity={0.8} />
        <path d={`M${x - 12} -14 C${x - 12} -26 ${x + 12} -26 ${x + 12} -14 Z`} fill={STONE} strokeWidth={2.2} />
      </g>
    ))}
    <path d="M-104 -160 C-104 -138 -88 -138 -78 -146 C-68 -152 -58 -140 -46 -146 C-34 -150 -24 -142 -14 -146 L14 -146 C24 -142 34 -150 46 -146 C58 -140 68 -152 78 -146 C88 -138 104 -138 104 -160 Z" fill="#6fb39a" strokeWidth={2.2} />
    <path d="M-132 -174 H132 V-158 H-132 Z" fill="#5fa58b" strokeWidth={2.4} />
    {[-112, -84, -56, -28, 0, 28, 56, 84, 112].map((x, index) => (
      <g key={x}>
        <circle cx={x} cy="-166" r="5" fill={index % 2 ? "#fff4e4" : CORAL} strokeWidth={1.7} />
        <circle cx={x} cy="-166" r="1.7" fill="#f2c14e" stroke="none" />
      </g>
    ))}
    <path d="M-186 -174 C-192 -182 -184 -188 -176 -185 C-150 -184 -128 -192 -110 -202 C-72 -224 -34 -244 0 -262 C34 -244 72 -224 110 -202 C128 -192 150 -184 176 -185 C184 -188 192 -182 186 -174 L172 -163 C100 -174 -100 -174 -172 -163 Z" fill="#6f7a94" />
    <path d="M-142 -178 C-100 -190 -58 -212 -26 -244 M-98 -174 C-68 -188 -38 -212 -14 -250 M-52 -172 C-36 -188 -18 -214 -5 -254 M142 -178 C100 -190 58 -212 26 -244 M98 -174 C68 -188 38 -212 14 -250 M52 -172 C36 -188 18 -214 5 -254 M0 -171 V-258" strokeWidth={2} strokeOpacity={0.36} />
    <path d="M-172 -170 C-100 -181 100 -181 172 -170" stroke="#a9b5d0" strokeWidth={4} />
    <path d="M-124 -188 C-96 -200 -64 -218 -38 -234" stroke="#a9b5d0" strokeWidth={3} strokeOpacity={0.8} />
    <path d="M-15 -256 H15 L10 -266 H-10 Z" fill="#8391b0" strokeWidth={2.2} />
    <circle cx="0" cy="-272" r="7" fill="#f2c14e" strokeWidth={2.4} />
    <path d="M0 -279 V-287" strokeWidth={3.4} />
    {[-168, 168].map(x => (
      <g key={x}>
        <path d={`M${x} -166 v7`} strokeWidth={1.8} />
        <path d={`M${x - 6} -148 C${x - 6} -161 ${x + 6} -161 ${x + 6} -148 Z`} fill="#f2c14e" strokeWidth={1.9} />
        <path d={`M${x} -147 v5`} stroke={CORAL} strokeWidth={2.4} />
      </g>
    ))}
  </>
);

const CABIN_LOGS = [-23, -48, -73, -98, -123, -148];
const CABIN_BULBS = Array.from({ length: 11 }, (_, index) => {
  const t = (index + 0.5) / 5.5 - 1;
  return [t * 148, -221 + Math.abs(t) * 91 + 22, [CORAL, YELLOW, "#8fd0b4", BLUE, "#f7b2c4"][index % 5]!] as const;
});

/** 통나무집. 밤에는 창에 불이 켜지고, 창 아래 의자에 둘이 앉는다. 의자 가운데는 (30, 0)이다 */
export const Cabin = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M70 -170 V-250 H104 V-150 Z" fill={STONE} />
    <path d="M71 -232 h15 M88 -218 h15 M71 -204 h18 M92 -190 h12 M86 -250 v18 M80 -218 v14 M96 -204 v14" strokeWidth={1.8} strokeOpacity={0.4} />
    <path d="M62 -248 C60 -264 74 -268 86 -266 C100 -270 114 -262 112 -248 C104 -243 96 -248 88 -244 C78 -240 70 -244 62 -248 Z" fill={SNOW} data-mat="snow" strokeWidth={2.4} />
    <path d="M-130 -10 V-148 L0 -224 L130 -148 V-10 Z" fill={WOOD} />
    <path d="M-124 -154 L0 -226 L124 -154 Z" fill={WOOD_LIGHT} strokeWidth={2.4} />
    <path d="M-64 -156 V-184 M-32 -156 V-202 M32 -156 V-202 M64 -156 V-184" strokeWidth={1.8} strokeOpacity={0.35} />
    {CABIN_LOGS.map(y => (
      <path key={y} d={`M-128 ${y + 12} C-60 ${y + 14} 60 ${y + 14} 128 ${y + 12}`} strokeWidth={2} strokeOpacity={0.45} />
    ))}
    {CABIN_LOGS.map(y =>
      [-137, 137].map(x => (
        <g key={`${x}${y}`}>
          <circle cx={x} cy={y} r="12" fill={WOOD_LIGHT} strokeWidth={2.4} />
          <circle cx={x} cy={y} r="6" fill="none" strokeWidth={1.5} strokeOpacity={0.45} />
        </g>
      )),
    )}
    <path d="M0 -196 c-12 -9 -17 -14 -17 -21 c0 -6 4 -9 8.4 -9 c4.4 0 7.2 2.6 8.6 6 c1.4 -3.4 4.2 -6 8.6 -6 c4.4 0 8.4 3 8.4 9 c0 7 -5 12 -17 21 Z" fill={isLit ? LIT : GLASS} strokeWidth={5.6} transform="translate(0 32)" />
    <path d="M0 -196 c-12 -9 -17 -14 -17 -21 c0 -6 4 -9 8.4 -9 c4.4 0 7.2 2.6 8.6 6 c1.4 -3.4 4.2 -6 8.6 -6 c4.4 0 8.4 3 8.4 9 c0 7 -5 12 -17 21 Z" fill={isLit ? LIT : GLASS} stroke="#fff4e4" strokeWidth={2.6} transform="translate(0 32)" />
    <path d="M-120 -10 V-114 C-120 -134 -54 -134 -54 -114 V-10 Z" fill="#fff4e4" strokeWidth={2.4} />
    <path d="M-114 -10 V-112 C-114 -127 -60 -127 -60 -112 V-10 Z" fill="#a5673f" strokeWidth={2.4} />
    <path d="M-100.5 -12 V-121 M-87 -12 V-123 M-73.5 -12 V-121" strokeWidth={1.7} strokeOpacity={0.4} />
    <path d="M-113 -98 h15 M-113 -30 h15" stroke="#f2c14e" strokeWidth={4} />
    <circle cx="-66" cy="-54" r="3.2" fill="#f2c14e" strokeWidth={1.7} />
    <g transform="translate(0 -18)">
      <circle cx="-87" cy="-72" r="12.6" fill="none" strokeWidth={10.4} />
      <circle cx="-87" cy="-72" r="12.6" fill="none" stroke={PINE} strokeWidth={6.6} />
      <path d="M-87 -85 v.1 M-76 -78 v.1 M-98 -78 v.1 M-75 -66 v.1 M-99 -66 v.1" stroke={CORAL} strokeWidth={4} />
      <path d="M-87 -59 L-96 -64 L-96 -53 Z M-87 -59 L-78 -64 L-78 -53 Z" fill={CORAL} strokeWidth={1.7} />
    </g>
    <path d="M-28 -128 H88 V-62 H-28 Z" fill="#fff4e4" strokeWidth={2.4} />
    <path d="M-21 -121 H81 V-68 H-21 Z" fill={isLit ? LIT : "#bfe0f3"} strokeWidth={2.2} />
    <path d="M-21 -121 C-12 -108 -10 -92 -21 -80 Z M27 -121 C20 -108 18 -92 27 -80 Z M33 -121 C40 -108 42 -92 33 -80 Z M81 -121 C72 -108 70 -92 81 -80 Z" fill={CORAL} strokeWidth={1.9} />
    <path d="M-8 -74 l16 -34 M4 -74 l9 -18 M48 -74 l16 -34" stroke="#ffffff" strokeWidth={4} strokeOpacity={0.7} />
    <path d="M30 -121 V-68 M-21 -96 H81" stroke="#fff4e4" strokeWidth={4.4} />
    <path d="M-36 -58 C-38 -68 -24 -73 -14 -70 C-6 -76 10 -75 16 -70 C26 -76 44 -75 50 -70 C60 -75 78 -74 84 -69 C96 -72 100 -62 96 -58 C80 -54 -20 -54 -36 -58 Z" fill={SNOW} data-mat="snow" strokeWidth={2.2} />
    <path d="M-154 0 L-154 -11 L154 -11 L154 0 C80 4 -80 4 -154 0 Z" fill={WOOD_LIGHT} />
    <path d="M-110 -10 V1 M-60 -10 V1 M-10 -10 V1 M40 -10 V1 M100 -10 V1" strokeWidth={1.7} strokeOpacity={0.4} />
    <path d="M-20 -10 v-16 M80 -10 v-16" strokeWidth={8} />
    <path d="M-20 -10 v-16 M80 -10 v-16" stroke={BARK} strokeWidth={4.4} />
    <path d="M-34 -24 C-34 -34 94 -34 94 -24 C94 -20 -34 -20 -34 -24 Z" fill={WOOD_LIGHT} strokeWidth={2.4} />
    <path d="M-172 -142 C-184 -128 -172 -114 -158 -118 C-152 -112 -142 -116 -140 -124 L0 -206 L140 -124 C142 -116 152 -112 158 -118 C172 -114 184 -128 172 -142 L18 -242 C8 -250 -8 -250 -18 -242 Z" fill={SNOW} data-mat="snow" />
    <path d="M-118 -136 L-114 -122 L-109 -141 Z M-84 -156 L-79 -138 L-74 -162 Z M-44 -180 L-40 -166 L-35 -185 Z M44 -180 L40 -166 L35 -185 Z M84 -156 L79 -138 L74 -162 Z M118 -136 L114 -122 L109 -141 Z" fill="#d6ecfb" strokeWidth={1.6} />
    {CABIN_BULBS.map(([x, y, color]) => (
      <g key={x}>
        <path d={`M${x} ${y - 7} v4`} strokeWidth={3} />
        <ellipse cx={x} cy={y + 2} rx="4" ry="5.4" fill={isLit ? "#fff0b8" : color} strokeWidth={1.7} />
      </g>
    ))}
    <path d="M100 2 C96 -10 108 -18 118 -15 C124 -24 142 -22 146 -12 C158 -14 166 -4 160 3 C142 6 118 6 100 2 Z M-168 3 C-174 -8 -162 -16 -152 -12 C-144 -20 -130 -16 -128 -6 L-130 2 C-142 6 -156 6 -168 3 Z" fill={SNOW} data-mat="snow" strokeWidth={2.4} />
  </>
);

/** 얼음벽돌 한 줄씩의 아래와 위 높이, 벽돌 수 */
const ICE_ROWS = [
  [0, 34, 8],
  [34, 66, 7],
  [66, 94, 5],
  [94, 113, 3],
] as const;
/** 높이마다 이글루의 반폭 */
const domeAt = (y: number) => 122 * Math.sqrt(Math.max(0, 1 - (y / 118) ** 2));

/** 이글루. 문 앞에 둘이 앉는다 */
export const Igloo = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-124 2 C-130 -80 -76 -118 0 -118 C76 -118 130 -80 124 2 C60 6 -60 6 -124 2 Z" fill="#e6f1fb" />
    {ICE_ROWS.map(([low, high, count], row) =>
      Array.from({ length: count }, (_, index) => {
        const at = (share: number, y: number) => ((share * 2 - 1) * domeAt(y)).toFixed(1);
        const [from, to] = [(index + 0.03 + (row % 2) * 0.0) / count, (index + 0.97) / count];
        const bow = (share: number, y: number) => (-y + (1 - (share * 2 - 1) ** 2) * (y * 0.05)).toFixed(1);
        return (
          <path
            key={`${row}${index}`}
            d={`M${at(from, low + 2)} ${bow(from, low + 2)} L${at(to, low + 2)} ${bow(to, low + 2)} L${at(to, high - 1)} ${bow(to, high - 1)} L${at(from, high - 1)} ${bow(from, high - 1)} Z`}
            fill={(row * 3 + index * 5) % 4 === 0 ? "#d3e6f7" : (row + index) % 3 === 0 ? "#ffffff" : "#eef6fd"}
            strokeWidth={1.5}
            strokeOpacity={0.4}
          />
        );
      }),
    )}
    <path d="M-52 -106 C-56 -120 -34 -128 -20 -124 C-8 -132 18 -131 26 -124 C42 -127 58 -118 52 -106 C40 -100 34 -108 24 -103 C12 -98 4 -106 -6 -102 C-18 -98 -26 -107 -34 -103 C-42 -100 -48 -102 -52 -106 Z" fill={SNOW} data-mat="snow" strokeWidth={2.2} />
    <path d="M-68 2 C-72 -56 -44 -84 0 -84 C44 -84 72 -56 68 2 C40 5 -40 5 -68 2 Z" fill="#cfe2f5" />
    <path d="M-50 2 C-54 -46 -32 -66 0 -66 C32 -66 54 -46 50 2 C30 4 -30 4 -50 2 Z" fill={isLit ? "#e8a45c" : "#5b6a86"} strokeWidth={2.4} />
    <path d="M-57 -34 L-46 -28 M-46 -60 L-37 -49 M-24 -76 L-19 -63 M0 -84 V-66 M24 -76 L19 -63 M46 -60 L37 -49 M57 -34 L46 -28 M-66 -8 h15 M66 -8 h-15" strokeWidth={1.8} strokeOpacity={0.4} />
    <path d="M-62 -22 C-60 -52 -38 -78 -4 -80" stroke="#ffffff" strokeWidth={3.4} strokeOpacity={0.8} />
    <path d="M-50 2 C-51 -8 -50 -14 -48 -20 C-18 -11 18 -11 48 -20 C50 -14 51 -8 50 2 C30 4 -30 4 -50 2 Z" fill={isLit ? "#ffd58a" : "#7c8cab"} stroke="none" />
    <path d="M-30 -4 C-30 -12 30 -12 30 -4 C28 1 -28 1 -30 -4 Z" fill={CORAL} strokeWidth={2} />
    <path d="M-22 -5 C-10 -8 10 -8 22 -5" stroke="#fff4e4" strokeWidth={2} strokeDasharray="3 4" />
    <path d="M0 -65 v8" strokeWidth={2} />
    <path d="M-7 -57 h14 l3 14 C6 -40 -6 -40 -10 -43 Z" fill={isLit ? "#fff1b8" : GLASS} strokeWidth={2} />
    <path d="M-8 -58 h16" stroke="#f2c14e" strokeWidth={4} />
    <path d="M58 -98 V-128" strokeWidth={4.4} />
    <path d="M58 -128 L84 -120 L58 -110 Z" fill={CORAL} strokeWidth={2} />
    <path d="M-138 4 C-144 -8 -130 -16 -120 -12 C-112 -20 -94 -16 -94 -4 L-96 3 C-108 7 -126 7 -138 4 Z M92 3 C90 -8 104 -15 112 -10 C122 -18 140 -12 138 -1 L134 4 C122 7 104 7 92 3 Z" fill={SNOW} data-mat="snow" strokeWidth={2.4} />
  </>
);

export const SnowmanHat = () => (
  <>
    <path d="M-20 -99 C-20 -108 -19 -118 -17 -123 C-8 -126 8 -126 17 -123 C19 -118 20 -108 20 -99 Z" fill="#5b6a8c" strokeWidth={2.2} />
    <path d="M-20 -109 C-8 -106 8 -106 20 -109 L20.5 -100 C8 -97 -8 -97 -20.5 -100 Z" fill={CORAL} strokeWidth={1.9} />
    <path d="M-32 -98 C-24 -104 24 -104 32 -98 C24 -92 -24 -92 -32 -98 Z" fill="#5b6a8c" strokeWidth={2.2} />
  </>
);

/** 눈사람. 만질 때마다 한 단계씩 쌓인다 */
export const Snowman = ({ stage }: { stage: number }) => (
  <>
    {stage === 0 && <path d="M-34 1 C-37 -14 -20 -20 -12 -22 C-4 -27 10 -26 16 -20 C30 -18 37 -10 34 1 C18 4 -18 4 -34 1 Z" fill={SNOW} strokeWidth={2.2} />}
    {stage === 3 && <path d="M-26 -42 L-54 -58 M-44 -52 l-7 -11 M-47 -54 l-12 2 M26 -42 L54 -58 M44 -52 l7 -11 M47 -54 l12 2" stroke="#8a5a3c" strokeWidth={4} />}
    {stage >= 1 && <path d="M-33 -28 C-34 -48 -18 -61 0 -61 C18 -61 34 -48 33 -28 C32 -10 24 2 0 2 C-24 2 -32 -10 -33 -28 Z" fill={SNOW} strokeWidth={2.2} />}
    {stage >= 2 && <path d="M-26 -76 C-26 -92 -14 -100 0 -100 C14 -100 26 -92 26 -76 C26 -61 14 -53 0 -53 C-14 -53 -26 -61 -26 -76 Z" fill={SNOW} strokeWidth={2.2} />}
    {stage === 3 && (
      <>
        <path d="M0 -38 v0.01 M0 -25 v0.01 M0 -12 v0.01" stroke="#4d5570" strokeWidth={6} />
        <path d="M-23 -61 C-12 -53 12 -53 23 -61 C26 -58 26 -53 23 -50 C11 -43 -11 -43 -23 -50 C-26 -53 -26 -58 -23 -61 Z" fill={CORAL} strokeWidth={2} />
        <path d="M11 -48 C14 -40 14 -32 12 -24 L24 -26 C26 -34 25 -44 21 -51 Z" fill={CORAL} strokeWidth={2} />
        <path d="M12.5 -29 l12 -2" stroke={CREAM} strokeWidth={2.6} />
        <Eyes y={-82} gap={9.5} r={3.2} />
        <Blush y={-74} gap={15} r={3.6} />
        <path d="M-2 -79 C4 -81 20 -76 21 -73.5 C18 -71 4 -70 -2 -73 Z" fill="#f6a94a" strokeWidth={1.9} />
        <path d="M-7 -67 C-3 -63.5 3 -63.5 7 -67" strokeWidth={1.9} />
        <SnowmanHat />
      </>
    )}
  </>
);

/** 굴리는 눈덩이. 반지름은 18이다 */
export const Snowball = () => (
  <>
    <circle cx="0" cy="-18" r="18" fill={SNOW} strokeWidth={2.4} />
    <path d="M-10 -25 C-6 -30 0 -31 5 -30 M-13 -14 C-9 -9 -4 -8 1 -9 M4 -20 C8 -18 11 -19 13 -22 M-1 -4 C4 -3 8 -5 10 -8" stroke="#b3cbe6" strokeWidth={2.4} />
    <path d="M-5 -19 v.1 M7 -12 v.1 M8 -26 v.1" stroke="#cfe0f2" strokeWidth={3} />
  </>
);

/** 썰매. 둘이 나란히 앉는다 */
export const Sled = () => (
  <>
    <path d="M70 -34 C88 -40 100 -24 108 -6" stroke="#8d5f3f" strokeWidth={2.8} />
    <path d="M-62 -9 H50 C66 -9 68 -26 56 -29" stroke={INK} strokeWidth={8} />
    <path d="M-62 -9 H50 C66 -9 68 -26 56 -29" stroke="#b8483c" strokeWidth={5} />
    <path d="M-44 -6 v-14 M-4 -6 v-14 M34 -6 v-14" strokeWidth={7} />
    <path d="M-44 -6 v-14 M-4 -6 v-14 M34 -6 v-14" stroke="#c9966b" strokeWidth={4.2} />
    <path d="M-68 0 H60 C80 0 84 -28 66 -34 C58 -36 54 -28 60 -25" stroke={INK} strokeWidth={9} />
    <path d="M-68 0 H60 C80 0 84 -28 66 -34 C58 -36 54 -28 60 -25" stroke={CORAL} strokeWidth={6} />
    <path d="M-60 -1.4 H58" stroke="#ffb9ac" strokeWidth={1.6} />
    <path d="M-60 -26 L52 -26 L56 -19 L-64 -19 Z" fill={WOOD_LIGHT} strokeWidth={2} />
    <path d="M-64 -19 h120 v5.6 h-120 Z" fill={WOOD} strokeWidth={2} />
    <path d="M-34 -28 h30 l1.4 9 h-33 Z" fill={BLUE} strokeWidth={1.8} />
    <path d="M10 -28 h30 l1.4 9 h-33 Z" fill={PINK} strokeWidth={1.8} />
  </>
);

/** 얼어붙은 연못 */
export const IcePond = () => (
  <>
    <path d="M-150 4 C-156 -20 -112 -42 -52 -43 C-10 -50 54 -48 92 -38 C134 -34 158 -14 148 8 C150 30 98 44 46 45 C6 52 -56 49 -92 41 C-130 38 -152 24 -150 4 Z" fill={SNOW} strokeWidth={2.2} strokeOpacity={0.5} />
    <path d="M-129 2 C-132 -16 -92 -33 -44 -34 C-6 -39 50 -37 82 -29 C116 -25 136 -10 128 6 C128 22 86 33 42 34 C4 39 -50 37 -80 31 C-112 28 -130 18 -129 2 Z" fill="#8fc4de" strokeWidth={2} strokeOpacity={0.5} />
    <path d="M-124 7 C-124 -9 -88 -25 -42 -27 C-4 -31 48 -30 78 -22 C108 -18 128 -5 123 9 C122 22 84 32 42 33 C4 38 -50 36 -79 30 C-108 27 -124 19 -124 7 Z" fill="#cdeaf7" stroke="none" />
    <path d="M-88 14 L-42 -20 M-66 20 L-18 -22 M34 26 L88 -14" stroke={SNOW} strokeWidth={7} strokeOpacity={0.55} />
    <path d="M-16 6 L10 -4 L30 2 L54 -8 M10 -4 L4 -16 M30 2 L38 14 M-16 6 L-34 10 M-16 6 L-10 18" stroke="#7fb4d2" strokeWidth={1.6} strokeOpacity={0.75} />
    <path d="M-104 0 c14 -8 26 -12 40 -14 M60 24 c18 -3 32 -7 44 -13" stroke={SNOW} strokeWidth={3} />
  </>
);

/** 눈밭에 찍힌 눈 천사 */
export const SnowAngel = () => (
  // 오른쪽으로 머리를 두고 누운 사람의 크기에 맞춰 길게 눕힌다.
  <g transform="scale(1.6 0.62) rotate(90)">
    <path d="M-11 -6 C-34 -34 -66 -30 -70 -10 C-68 6 -38 14 -13 8 C-16 20 -24 30 -30 37 C-18 42 18 42 30 37 C24 30 16 20 13 8 C38 14 68 6 70 -10 C66 -30 34 -34 11 -6 C20 -14 16 -32 0 -32 C-16 -32 -20 -14 -11 -6 Z" fill="#c9dcf0" strokeWidth={2} strokeOpacity={0.35} />
    <path d="M-58 -10 C-46 -6 -34 -2 -22 0 M-54 -18 C-44 -15 -32 -9 -22 -4 M58 -10 C46 -6 34 -2 22 0 M54 -18 C44 -15 32 -9 22 -4 M-8 14 C-10 22 -13 28 -17 33 M8 14 C10 22 13 28 17 33 M0 14 V34" stroke={SNOW} strokeWidth={2.6} strokeOpacity={0.85} />
  </g>
);

/** 눈 위에 찍힌 발자국 한 줄. 오른쪽으로 걸어간 자국이다 */
export const Footprints = () => (
  <>
    {Array.from({ length: 7 }, (_, index) => (
      <ellipse key={index} cx={index * 30} cy={(index % 2) * 12 - Math.sin(index * 0.5) * 8} rx="7" ry="4" fill="#d3e0f0" strokeWidth={1.6} strokeOpacity={0.35} />
    ))}
  </>
);

/** 눈 무더기 */
export const SnowDrift = ({ k = 1 }: { k?: number }) => (
  <g transform={`scale(${k})`} strokeWidth={3 / k}>
    <path d="M-76 0 C-82 -18 -58 -34 -36 -28 C-26 -48 14 -52 28 -32 C48 -36 66 -24 64 -12 C76 -12 82 -4 78 0 C40 5 -40 5 -76 0 Z" fill={SNOW} data-mat="snow" />
    <path d="M28 -31 C32 -24 33 -18 30 -12 M-37 -27 C-44 -22 -47 -16 -46 -10" stroke="#b9cfe6" strokeOpacity={0.55} strokeWidth={2.2 / k} />
    <path d="M-88 3 C-90 -6 -78 -10 -72 -4 C-66 -4 -64 1 -66 4 Z M74 4 C72 -4 82 -8 88 -3 C95 -3 96 2 94 4 Z" fill={SNOW} strokeWidth={2.2 / k} />
  </g>
);

/** 온천 건물. 밤에는 창에 불이 켜진다 */
export const Bathhouse = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M94 -160 V-258 H124 V-160 Z" fill={STONE} />
    <path d="M95 -240 h13 M110 -226 h13 M95 -212 h16 M112 -198 h12 M108 -258 v18 M103 -226 v14 M116 -212 v14" strokeWidth={1.8} strokeOpacity={0.4} />
    <path d="M87 -272 H131 V-257 H87 Z" fill={STONE_LIGHT} strokeWidth={2.4} />
    <path d="M-150 0 V-152 H150 V0 Z" fill="#f8ead0" />
    <path d="M-150 -34 H150 V0 H-150 Z" fill={WOOD_LIGHT} strokeWidth={2.4} />
    <path d="M-132 -32 V-2 M-114 -32 V-2 M-96 -32 V-2 M-78 -32 V-2 M78 -32 V-2 M96 -32 V-2 M114 -32 V-2 M132 -32 V-2" strokeWidth={1.8} strokeOpacity={0.35} />
    {[-106, 106].map(x => (
      <g key={x}>
        <path d={`M${x - 33} -124 h66 v66 h-66 Z`} fill={WOOD} strokeWidth={2.4} />
        <path d={`M${x - 27} -118 h54 v54 h-54 Z`} fill={isLit ? LIT : "#fffaf0"} strokeWidth={2} />
        <path d={`M${x - 9} -118 v54 M${x + 9} -118 v54 M${x - 27} -100 h54 M${x - 27} -82 h54`} stroke={WOOD} strokeWidth={2.6} />
        <path d={`M${x - 37} -58 h74 v7 h-74 Z`} fill={WOOD_LIGHT} strokeWidth={2} />
      </g>
    ))}
    <path d="M-58 0 V-118 H58 V0 Z" fill={isLit ? "#ffe3a0" : "#6b5048"} strokeWidth={2.6} />
    <path d="M-58 0 V-96 H-36 V0 Z M36 0 V-96 H58 V0 Z" fill={isLit ? "#fff3cf" : "#e9d6b8"} strokeWidth={2} />
    <path d="M-47 -4 V-92 M47 -4 V-92 M-57 -66 H-37 M-57 -36 H-37 M37 -66 H57 M37 -36 H57" stroke={WOOD} strokeWidth={2.4} />
    <path d="M-36 0 L-30 -12 H30 L36 0 Z" fill={STONE_LIGHT} strokeWidth={2} />
    <g data-part="nod@0,-116">
      {[-45, -15, 15, 45].map((x, index) => (
        <path key={x} d={`M${x - 15} -116 h30 V${index % 3 ? -66 : -60} C${x + 8} ${index % 3 ? -62 : -56} ${x - 8} ${index % 3 ? -69 : -63} ${x - 15} ${index % 3 ? -65 : -59} Z`} fill="#5f7fb8" strokeWidth={2.2} />
      ))}
      <path d="M-20 -80 C-20 -66 20 -66 20 -80 M-10 -84 c-5 -6 5 -9 0 -16 M0 -84 c-5 -6 5 -9 0 -16 M10 -84 c-5 -6 5 -9 0 -16" stroke="#fff4e4" strokeWidth={4} />
      <path d="M-62 -117 H62" strokeWidth={6.4} />
      <path d="M-62 -117 H62" stroke={WOOD_LIGHT} strokeWidth={3.4} />
    </g>
    {[-150, -62, 62, 150].map(x => (
      <path key={x} d={`M${x - 6} 0 V-152 h12 V0 Z`} fill={WOOD} strokeWidth={2.4} />
    ))}
    {[-150, 150].map(x => (
      <g key={x}>
        <path d={`M${x} -132 v8`} strokeWidth={2} />
        <path d={`M${x - 8} -124 C${x - 16} -118 ${x - 16} -102 ${x - 8} -96 H${x + 8} C${x + 16} -102 ${x + 16} -118 ${x + 8} -124 Z`} fill={isLit ? "#ffb27a" : CORAL} strokeWidth={2.2} />
        <path d={`M${x - 12} -116 h24 M${x - 13} -109 h26 M${x - 12} -102 h24`} strokeWidth={1.4} strokeOpacity={0.35} />
        <path d={`M${x - 8} -125 h16 M${x - 8} -95 h16`} strokeWidth={5} />
      </g>
    ))}
    <path d="M-190 -146 C-196 -152 -190 -160 -180 -158 C-160 -160 -140 -168 -120 -180 C-86 -202 -44 -222 0 -234 C44 -222 86 -202 120 -180 C140 -168 160 -160 180 -158 C190 -160 196 -152 190 -146 L178 -133 C100 -144 -100 -144 -178 -133 Z" fill="#6f7a94" />
    <path d="M-150 -152 C-108 -168 -62 -192 -30 -222 M-106 -147 C-72 -164 -40 -188 -16 -226 M-60 -144 C-40 -162 -20 -190 -6 -230 M150 -152 C108 -168 62 -192 30 -222 M106 -147 C72 -164 40 -188 16 -226 M60 -144 C40 -162 20 -190 6 -230 M0 -143 V-232" strokeWidth={2} strokeOpacity={0.36} />
    <path d="M-176 -141 C-100 -152 100 -152 176 -141" stroke="#a9b5d0" strokeWidth={4} />
    <path d="M-136 -166 C-104 -180 -70 -200 -40 -214" stroke="#a9b5d0" strokeWidth={3} strokeOpacity={0.8} />
    <path d="M-40 -226 C-20 -238 20 -238 40 -226 L34 -216 C16 -224 -16 -224 -34 -216 Z" fill="#8391b0" strokeWidth={2.4} />
    <path d="M-42 -224 C-50 -230 -46 -238 -38 -234 M42 -224 C50 -230 46 -238 38 -234" strokeWidth={3.4} />
    <g strokeWidth={2.2}>
      <path d="M-28 -176 H28 V-150 H-28 Z" fill="#fff4e4" />
      <path d="M-14 -160 C-14 -152 14 -152 14 -160 M-7 -163 c-3 -3 3 -5 0 -9 M0 -163 c-3 -3 3 -5 0 -9 M7 -163 c-3 -3 3 -5 0 -9" stroke={CORAL} strokeWidth={2.6} />
    </g>
    <path d="M-164 3 C-170 -10 -156 -16 -148 -11 C-142 -19 -126 -15 -128 -3 L-130 3 C-140 6 -154 6 -164 3 Z M130 3 C126 -9 140 -16 147 -11 C154 -18 168 -12 165 0 L162 3 C152 6 140 6 130 3 Z" fill="#8cc68f" strokeWidth={2.2} />
    <path d="M-156 -5 v.1 M-140 -6 v.1 M144 -5 v.1 M156 -4 v.1" stroke="#f7b2c4" strokeWidth={5} />
  </>
);

/** 대나무 울타리 한 칸. 폭은 200이다 */
export const BambooFence = () => (
  <>
    {[-90, -70, -50, -30, -10, 10, 30, 50, 70, 90].map((x, index) => {
      const top = -96 - ((index * 7) % 4) * 5;
      const joints = [-22 - ((index * 5) % 3) * 6, -56 - ((index * 4) % 3) * 5];
      return (
        <g key={x}>
          <path d={`M${x - 9} 1 V${top} C${x - 9} ${top - 6} ${x + 9} ${top - 6} ${x + 9} ${top} V1 Z`} fill={index % 2 ? "#cfdc9c" : "#b8cf86"} strokeWidth={2.2} />
          <ellipse cx={x} cy={top - 1} rx="8.4" ry="3.4" fill="#e9efc2" strokeWidth={1.8} />
          <path d={`M${x - 5} ${top + 8} V-6`} stroke="#f2f7d4" strokeWidth={2.4} strokeOpacity={0.8} />
          {joints.map(y => (
            <path key={y} d={`M${x - 9} ${y} C${x - 4} ${y + 3} ${x + 4} ${y + 3} ${x + 9} ${y}`} strokeWidth={2} strokeOpacity={0.5} />
          ))}
        </g>
      );
    })}
    {[-76, -30].map(y => (
      <g key={y}>
        <path d={`M-101 ${y - 5} H101 V${y + 5} H-101 Z`} fill={WOOD_LIGHT} strokeWidth={2.2} />
        {[-80, -40, 0, 40, 80].map(x => (
          <g key={x}>
            <path d={`M${x - 6} ${y - 7} L${x + 6} ${y + 7} M${x + 6} ${y - 7} L${x - 6} ${y + 7}`} strokeWidth={4.6} />
            <path d={`M${x - 6} ${y - 7} L${x + 6} ${y + 7} M${x + 6} ${y - 7} L${x - 6} ${y + 7}`} stroke="#8a6a55" strokeWidth={2.2} />
          </g>
        ))}
      </g>
    ))}
  </>
);

export const POOL_WATER = "#a5dfdc";
export const POOL_RX = 240;
export const POOL_RY = 58;

const rimRocks = (isFront: boolean) =>
  Array.from({ length: 13 }, (_, index) => {
    const angle = ((index + 0.5) / 13) * Math.PI * (isFront ? 1 : -1);
    const tone = [STONE, STONE_LIGHT, "#b3b9c8"][index % 3];
    return <ellipse key={index} cx={Math.cos(angle) * (POOL_RX + 4)} cy={Math.sin(angle) * (POOL_RY + 4)} rx={30 + (index % 3) * 5} ry={15 + (index % 2) * 4} fill={tone} strokeWidth={2.6} />;
  });

/** 노천탕의 뒤쪽 돌. 물은 bathWater가 그 밑에 그린다. 탕 가운데가 (0, 0)이다 */
export const PoolBack = () => <>{rimRocks(false)}</>;

/** 노천탕의 앞쪽 돌. 탕에 들어간 사람 앞을 가린다 */
export const PoolFront = () => <>{rimRocks(true)}</>;

/** 족욕탕. 긴 의자에 앉아 발을 담근다 */
export const FootBath = () => (
  <>
    <path d="M-80 2 v-26 M80 2 v-26 M-30 2 v-26 M30 2 v-26" strokeWidth={10} />
    <path d="M-80 2 v-26 M80 2 v-26 M-30 2 v-26 M30 2 v-26" stroke="#a9714b" strokeWidth={6.4} />
    <path d="M-93 -33 L93 -33 L98 -24 L-98 -24 Z" fill={WOOD_LIGHT} strokeWidth={2} />
    <path d="M-98 -24 h196 C99.6 -21 99.6 -18 98 -16 h-196 C-99.6 -18 -99.6 -21 -98 -24 Z" fill={WOOD} strokeWidth={2.2} />
    {[-46, 46].map((x, index) => (
      <g key={x}>
        <path d={`M${x - 24} -31 C${x - 22} -39 ${x + 22} -39 ${x + 24} -31 C${x + 26} -27 ${x + 24} -24 ${x + 20} -24 H${x - 20} C${x - 24} -24 ${x - 26} -27 ${x - 24} -31 Z`} fill={index ? "#8fb4e3" : CORAL} strokeWidth={2.2} />
        <path d={`M${x - 16} -33 C${x - 8} -35 ${x + 2} -35.4 ${x + 8} -35`} stroke="#ffffff" strokeOpacity={0.6} strokeWidth={2.4} />
      </g>
    ))}
    <path d="M-92 2 L92 2 L101 26 L-101 26 Z" fill={STONE_LIGHT} />
    <path d="M-101 26 h202 v8 h-202 Z" fill={STONE} strokeWidth={2.2} />
    <path d="M-64 27 v6 M-22 27 v6 M20 27 v6 M62 27 v6" strokeWidth={1.8} strokeOpacity={0.35} />
    <path d="M-84 7 L84 7 L90 21 L-90 21 Z" fill={POOL_WATER} strokeWidth={2} />
    <path d="M-84 7 L84 7 L85 10 L-85 10 Z" fill="#4f9fae" fillOpacity={0.45} stroke="none" />
    <path d="M-60 14 c10 -3 22 -3 30 0 M20 16 c10 -3 22 -3 30 0 M-20 19 c7 -2 14 -2 20 0 M64 12 c5 -1.6 10 -1.6 14 0" stroke={SNOW} strokeWidth={2.4} />
    <path d="M86 1 C82 -8 94 -12 98 -6 C106 -8 110 1 106 4 C98 7 90 6 86 1 Z M-108 4 C-112 -5 -102 -10 -96 -5 C-90 -6 -88 2 -92 5 C-98 7 -104 7 -108 4 Z" fill={STONE} strokeWidth={2.2} />
  </>
);

/** 바가지. 자루를 쥐는 자리가 (0, 0)이고 머리가 위로 간다. 눕혀 들면 물이 담기는 쪽이 위를 보게 open으로 왼쪽과 오른쪽을 고른다 */
export const DIPPER_LONG = 42;
export const Dipper = ({ open, isFull }: { open: -1 | 1; isFull: boolean }) => (
  <>
    <path d={`M0 8 V${-DIPPER_LONG + 8}`} strokeWidth={5.6} />
    <path d={`M0 8 V${-DIPPER_LONG + 8}`} stroke={WOOD_LIGHT} strokeWidth={3} />
    <g transform={`translate(0 ${-DIPPER_LONG}) scale(${open} 1)`}>
      <path d="M7 -12 C-9 -12 -9 12 7 12 Z" fill={WOOD} strokeWidth={2.2} />
      <ellipse cx="7" cy="0" rx="3.6" ry="12" fill={isFull ? POOL_WATER : "#8d5f3f"} strokeWidth={1.8} />
    </g>
  </>
);

/** 나무 바가지와 물통 */
export const Bucket = sized(0.62, () => (
  <>
    <path d="M-23 0 L-27 -34 C-14 -28 14 -28 27 -34 L23 0 C10 4 -10 4 -23 0 Z" fill={WOOD_LIGHT} />
    <path d="M-14 1 L-16 -30 M-4.6 2 L-5 -29 M5 2 L5.4 -29 M14 1 L16 -30" strokeWidth={1.5} strokeOpacity={0.4} />
    <path d="M-26 -25 C-12 -20 12 -20 26 -25 M-24 -8 C-10 -4 10 -4 24 -8" strokeWidth={6} />
    <path d="M-26 -25 C-12 -20 12 -20 26 -25 M-24 -8 C-10 -4 10 -4 24 -8" stroke="#d7a441" strokeWidth={3.4} />
    <ellipse cx="0" cy="-34" rx="27" ry="7.6" fill={WOOD} strokeWidth={2.2} />
    <ellipse cx="0" cy="-33.4" rx="22.6" ry="5.4" fill={POOL_WATER} strokeWidth={1.6} />
    <path d="M-14 -33.6 c5 -2 9 -2 14 0" stroke={SNOW} strokeWidth={1.8} />
    <g data-part="dipper">
      <path d="M4 -34 L40 -61" strokeWidth={5.6} />
      <path d="M4 -34 L40 -61" stroke={WOOD_LIGHT} strokeWidth={3} />
      <path d="M34 -68 C34 -53 58 -53 58 -68 Z" fill={WOOD} strokeWidth={2.2} />
      <ellipse cx="46" cy="-68" rx="12" ry="3.6" fill="#8d5f3f" strokeWidth={1.8} />
    </g>
  </>
));

/** 온천 달걀 바구니. 김(bob)이 오른다 */
export const EggBasket = sized(0.8, () => (
  <>
    <path d="M-21 0 L-16 -20 M21 0 L16 -20" strokeWidth={7} />
    <path d="M-21 0 L-16 -20 M21 0 L16 -20" stroke="#a9714b" strokeWidth={4} />
    <path d="M-31 -18 L-29 -27 L29 -27 L31 -18 C16 -15 -16 -15 -31 -18 Z" fill={WOOD_LIGHT} strokeWidth={2.2} />
    {[
      [-14, -42, -12, "#fffaf2"],
      [2, -46, 4, "#f7e2c6"],
      [16, -42, 14, "#fffaf2"],
    ].map(([x, y, turn, color]) => (
      <g key={x} transform={`translate(${x} ${y}) rotate(${turn})`}>
        <path d="M0 -13 C7 -13 10 -4 10 1 C10 8 5 11 0 11 C-5 11 -10 8 -10 1 C-10 -4 -7 -13 0 -13 Z" fill={color as string} strokeWidth={1.9} />
        <path d="M-5.4 -2 C-5 -6 -3 -8.6 -1 -9.4" stroke="#ffffff" strokeWidth={2.4} />
      </g>
    ))}
    <Eyes x={2} y={-47} gap={3.2} r={1.4} />
    <Blush x={2} y={-44} gap={5.4} r={1.7} />
    <path d="M-25 -42 C-24 -34 -22 -29 -19 -26 L19 -26 C22 -29 24 -34 25 -42 C12 -38 -12 -38 -25 -42 Z" fill="#c98f5c" strokeWidth={2.2} />
    <path d="M-23 -35 C-10 -31.6 10 -31.6 23 -35 M-14 -40 L-12 -26 M-4 -39 L-3 -26 M6 -39 L5 -26 M16 -40.6 L13 -26" stroke="#8d5f3f" strokeWidth={1.5} strokeOpacity={0.6} />
    <g data-part="bob@0,-66" stroke="#aab4c2" strokeWidth={3}>
      <path d="M-8 -64 c-5 -7 5 -11 0 -18 M8 -64 c-5 -7 5 -11 0 -18" />
    </g>
  </>
));

/** 수건을 널어 둔 걸이 */
export const TowelRack = () => (
  <>
    <path d="M-42 2 V-74 M42 2 V-74 M-50 -68 H50" strokeWidth={7.6} />
    <path d="M-42 2 V-74 M42 2 V-74 M-50 -68 H50" stroke="#c9966b" strokeWidth={4.6} />
    <path d="M-52 3 h20 M32 3 h20" strokeWidth={7} />
    <path d="M-52 3 h20 M32 3 h20" stroke="#c9966b" strokeWidth={4} />
    <path d="M-34 -72 C-30 -74 -10 -74 -6 -72 L-5 -26 C-14 -22 -26 -22 -35 -26 Z" fill={PINK} strokeWidth={2.2} />
    <path d="M6 -72 C10 -74 30 -74 34 -72 L35 -18 C26 -14 14 -14 5 -18 Z" fill={BLUE} strokeWidth={2.2} />
    <path d="M-34.8 -34 C-26 -30 -14 -30 -5.2 -34 M5.2 -26 C14 -22 26 -22 34.8 -26" stroke="#fff7ea" strokeWidth={4} />
    <path d="M-33 -66 C-26 -63 -14 -63 -7 -66 M7 -66 C14 -63 26 -63 33 -66" strokeWidth={1.5} strokeOpacity={0.4} />
    <path d="M-20 -42 c-5 -3.4 -7.4 -5.4 -7.4 -8.4 c0 -2.6 1.8 -3.8 3.4 -3.8 c1.9 0 3.2 1 4 2.6 c.8 -1.6 2.1 -2.6 4 -2.6 c1.6 0 3.4 1.2 3.4 3.8 c0 3 -2.4 5 -7.4 8.4 Z M20 -36 c-5 -3.4 -7.4 -5.4 -7.4 -8.4 c0 -2.6 1.8 -3.8 3.4 -3.8 c1.9 0 3.2 1 4 2.6 c.8 -1.6 2.1 -2.6 4 -2.6 c1.6 0 3.4 1.2 3.4 3.8 c0 3 -2.4 5 -7.4 8.4 Z" fill="#fff7ea" strokeWidth={1.3} />
  </>
);

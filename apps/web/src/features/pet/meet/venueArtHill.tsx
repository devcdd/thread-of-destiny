import { frondPath } from "./frond";

/**
 * 숲속, 캠핑장, 전망대, 눈밭, 온천에 놓는 그림 조각. venueArt.tsx와 같은 손그림 선으로 읽는다.
 * 조각마다 바닥에 닿는 가운데가 (0, 0)이고 위쪽이 음수다. 따로 움직이는 부분은 data-part에 이름과 축을 단다
 */

const BARK = "#8a6a55";
const WOOD = "#c9966b";
const WOOD_LIGHT = "#dcae86";
const TRUNK = "#b98a62";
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
    <path d="M-20 0 C-24 -24 -18 -44 -14 -58 L14 -58 C18 -44 24 -24 20 0 Z" fill={CREAM} />
    <path d="M-7 -26 v-1 M7 -26 v-1" strokeWidth={3.4} />
    <path d="M-5 -16 c3 3 7 3 10 0" strokeWidth={2.2} />
    <circle cx="-13" cy="-19" r="3" fill={PINK} stroke="none" />
    <circle cx="13" cy="-19" r="3" fill={PINK} stroke="none" />
    <path d="M-68 -52 C-72 -100 -34 -124 0 -124 C34 -124 72 -100 68 -52 C40 -40 -40 -40 -68 -52 Z" fill={CORAL} />
    <circle cx="-36" cy="-80" r="9" fill={CREAM} strokeWidth={2.2} />
    <circle cx="6" cy="-100" r="11" fill={CREAM} strokeWidth={2.2} />
    <circle cx="40" cy="-72" r="8" fill={CREAM} strokeWidth={2.2} />
    <circle cx="-4" cy="-64" r="6" fill={CREAM} strokeWidth={2.2} />
  </>
);

const SHROOM_CAPS = [CORAL, YELLOW, LAVENDER] as const;

/** 작은 버섯 세 송이 */
export const Mushrooms = ({ tint = 0 }: { tint?: number }) => (
  <>
    {[
      [-16, 1],
      [4, 1.3],
      [22, 0.8],
    ].map(([x, k], index) => (
      <g key={x} transform={`translate(${x} 0) scale(${k})`} strokeWidth={2.4 / k!}>
        <path d="M-4 0 L-3 -12 L3 -12 L4 0 Z" fill={CREAM} />
        <path d="M-12 -11 C-12 -24 12 -24 12 -11 Z" fill={SHROOM_CAPS[(tint + index) % SHROOM_CAPS.length]} />
      </g>
    ))}
  </>
);

/** 앉는 그루터기 */
export const Stump = () => (
  <>
    <path d="M-38 0 l10 -8 M38 0 l-10 -8" strokeWidth={4} />
    <path d="M-30 0 C-34 -8 -28 -20 -26 -26 L26 -26 C28 -20 34 -8 30 0 Z" fill={TRUNK} />
    <path d="M-14 -14 v9 M10 -16 v11" strokeWidth={2} strokeOpacity={0.4} />
    <ellipse cx="0" cy="-26" rx="26" ry="8" fill={WOOD_LIGHT} />
    <ellipse cx="0" cy="-26" rx="14" ry="4" strokeWidth={1.8} strokeOpacity={0.5} />
  </>
);

/** 이끼 낀 통나무. 둘이 나란히 앉는다 */
export const MossLog = () => (
  <>
    <path d="M-84 0 C-92 -4 -92 -26 -84 -30 L84 -30 C92 -26 92 -4 84 0 Z" fill={TRUNK} />
    <ellipse cx="84" cy="-15" rx="8" ry="15" fill={WOOD_LIGHT} />
    <ellipse cx="84" cy="-15" rx="3.4" ry="7" strokeWidth={1.8} strokeOpacity={0.5} />
    <path d="M-50 -12 h24 M-10 -8 h30 M30 -18 h20" strokeWidth={2} strokeOpacity={0.4} />
    <path d="M-76 -30 C-66 -39 -44 -39 -34 -30 C-24 -37 -2 -37 6 -30 Z" fill={LEAF} strokeWidth={2.4} />
    <path d="M44 -30 v-12" strokeWidth={2.4} />
    <path d="M44 -42 c-9 -2 -11 -8 -9 -13 c7 0 9 6 9 13 Z M44 -42 c9 -2 11 -8 9 -13 c-7 0 -9 6 -9 13 Z" fill={LEAF_DARK} strokeWidth={2} />
  </>
);

export const Rabbit = () => (
  <>
    <circle cx="-24" cy="-10" r="6.5" fill={SNOW} strokeWidth={2.2} />
    <path d="M-22 0 C-30 -18 -22 -34 -8 -36 L10 -36 C26 -34 30 -14 22 0 Z" fill={CREAM} />
    <ellipse cx="-8" cy="-2" rx="8" ry="4" fill={CREAM} strokeWidth={2.2} />
    <ellipse cx="12" cy="-2" rx="8" ry="4" fill={CREAM} strokeWidth={2.2} />
    <path d="M-8 -50 C-16 -68 -12 -84 -5 -84 C2 -84 3 -68 0 -52 Z M6 -52 C6 -70 12 -84 19 -82 C26 -78 18 -62 13 -50 Z" fill={CREAM} />
    <path d="M-6 -58 c-3 -8 -2 -16 0 -19 M10 -58 c1 -8 5 -15 7 -17" stroke={PINK} strokeWidth={3.4} />
    <circle cx="2" cy="-42" r="17" fill={CREAM} />
    <path d="M-5 -44 v-1 M9 -44 v-1" strokeWidth={3.2} />
    <path d="M0 -38 l2 2 l2 -2" strokeWidth={2} />
    <circle cx="-9" cy="-37" r="3" fill={PINK} stroke="none" />
    <circle cx="13" cy="-37" r="3" fill={PINK} stroke="none" />
  </>
);

export const Acorn = () => (
  <>
    <path d="M-7 -10 C-8 4 8 4 7 -10 Z" fill="#d9a066" strokeWidth={2.2} />
    <path d="M-9 -9 C-9 -18 9 -18 9 -9 Z" fill="#8a5a3c" strokeWidth={2.2} />
    <path d="M0 -16 v-4" strokeWidth={2.2} />
  </>
);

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
    <path d="M-16 0 L-16 -26 L16 -26 L16 0 Z" fill={CREAM} strokeWidth={2.4} />
    <path d="M-22 -24 L0 -44 L22 -24 Z" fill={CORAL} strokeWidth={2.4} />
    <circle cx="0" cy="-14" r="6" fill="#5b4a4a" strokeWidth={2} />
    <path d="M-4 -4 h8" strokeWidth={2.6} />
  </>
);

/** 앞이 열린 텐트. 밤에는 안에서 불빛이 샌다 */
export const Tent = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-140 0 l-28 8 M140 0 l28 8" strokeWidth={2.4} />
    <path d="M-76 4 L76 4 L90 28 L-90 28 Z" fill={MINT} strokeWidth={2.4} />
    <path d="M-140 0 L0 -170 L140 0 Z" fill="#f6a94a" />
    <path d="M0 -170 L-140 0 L-62 0 Z" fill="#f9c074" strokeWidth={2.4} />
    <path d="M-62 0 L0 -122 L62 0 Z" fill={isLit ? "#ffe9a8" : "#7a5a4a"} />
    <path d="M-62 0 L0 -122 L-18 -72 C-28 -42 -50 -16 -62 0 Z" fill={CREAM} strokeWidth={2.4} />
    <path d="M62 0 L0 -122 L18 -72 C28 -42 50 -16 62 0 Z" fill={CREAM} strokeWidth={2.4} />
    <path d="M0 -170 v-18" strokeWidth={3} />
    <path data-part="flutter@0,-188" d="M0 -188 L22 -181 L0 -174 Z" fill={CORAL} strokeWidth={2.2} />
  </>
);

/** 접이식 의자 */
export const CampChair = ({ color = BLUE }: { color?: string }) => (
  <>
    <path d="M-20 0 L16 -32 M20 0 L-16 -32" strokeWidth={4} />
    <path d="M-20 -34 L-22 -72 L22 -72 L20 -34 Z" fill={color} />
    <path d="M-21 -54 h42" stroke={CREAM} strokeWidth={5} strokeOpacity={0.75} />
    <path d="M-24 -26 L24 -26 L21 -36 L-21 -36 Z" fill={color} strokeWidth={2.6} />
  </>
);

/** 받침대에 세워 둔 기타 */
export const Guitar = () => (
  <>
    <path d="M-16 0 L0 -32 L16 0" strokeWidth={3.4} />
    <g transform="rotate(-9 0 -30)">
      <path d="M-3 -54 L-3 -106 L3 -106 L3 -54 Z" fill="#8a5a3c" strokeWidth={2.2} />
      <path d="M-6 -106 h12 v-15 h-12 Z" fill="#6b4a36" strokeWidth={2.2} />
      <path d="M0 -58 C-17 -58 -17 -42 -11 -36 C-24 -30 -24 -6 0 -6 C24 -6 24 -30 11 -36 C17 -42 17 -58 0 -58 Z" fill="#e8a96a" />
      <circle cx="0" cy="-36" r="6.5" fill="#5b4a4a" strokeWidth={2} />
      <path d="M-7 -18 h14" strokeWidth={3.2} />
      <path d="M-1.6 -106 V-18 M1.6 -106 V-18" strokeWidth={1} strokeOpacity={0.5} />
    </g>
  </>
);

/** 랜턴을 거는 갈고리 장대. 갈고리 끝은 (26, -132)다 */
export const LanternPole = () => <path d="M0 0 V-130 C0 -152 26 -152 26 -132" strokeWidth={4.4} />;

/** 캠핑 랜턴. 매단 곳이 (0, 0)이다 */
export const CampLantern = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M0 0 v6" strokeWidth={2.4} />
    <path d="M-7 6 h14 l3 7 h-20 Z" fill={STEEL} strokeWidth={2.2} />
    <path d="M-9 13 h18 v22 h-18 Z" fill={isLit ? LIT : GLASS} strokeWidth={2.4} />
    <path d="M-11 35 h22 v6 h-22 Z" fill={STEEL} strokeWidth={2.2} />
  </>
);

/** 캠핑카. 밤에는 창에 불이 켜진다 */
export const Camper = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-60 -150 h84 v-18 h-84 Z" fill={WOOD} strokeWidth={2.4} />
    <path d="M-40 -168 h22 v-14 h-22 Z M-12 -168 h28 v-10 h-28 Z" fill={CORAL} strokeWidth={2.2} />
    <path d="M-150 -20 L-150 -122 C-150 -140 -132 -150 -112 -150 L110 -150 C136 -150 150 -134 150 -108 L150 -20 Z" fill={CREAM} />
    <path d="M-150 -74 H150 V-54 H-150 Z" fill="#8fd0c0" strokeWidth={2.4} />
    <path d="M-124 -134 h74 v44 h-74 Z" fill={isLit ? LIT : GLASS} strokeWidth={2.4} />
    <path d="M-124 -134 c10 14 10 30 0 44 M-50 -134 c-10 14 -10 30 0 44" fill={PINK} strokeWidth={2} />
    <path d="M-22 -20 V-128 H28 V-20" fill="#fdf0dc" strokeWidth={2.4} />
    <circle cx="3" cy="-98" r="12" fill={isLit ? LIT : GLASS} strokeWidth={2.2} />
    <path d="M20 -66 v-1" strokeWidth={3.6} />
    <path d="M58 -134 h62 c12 0 18 10 18 26 v18 h-80 Z" fill={isLit ? LIT : GLASS} strokeWidth={2.4} />
    <path d="M150 -44 h10 v14 h-10 Z" fill={YELLOW} strokeWidth={2.2} />
    <path d="M-158 -22 H158" strokeWidth={5} />
    <circle cx="-88" cy="-18" r="19" fill={STEEL} />
    <circle cx="88" cy="-18" r="19" fill={STEEL} />
    <circle cx="-88" cy="-18" r="6" fill={STONE_LIGHT} strokeWidth={2} />
    <circle cx="88" cy="-18" r="6" fill={STONE_LIGHT} strokeWidth={2} />
  </>
);

/** 쌓아 둔 장작 */
export const Firewood = () => (
  <>
    {[
      [-24, -10],
      [0, -10],
      [24, -10],
      [-12, -30],
      [12, -30],
      [0, -50],
    ].map(([x, y]) => (
      <g key={`${x},${y}`}>
        <circle cx={x} cy={y} r="11" fill={WOOD_LIGHT} strokeWidth={2.4} />
        <circle cx={x} cy={y} r="5" strokeWidth={1.6} strokeOpacity={0.5} />
      </g>
    ))}
  </>
);

export const Cooler = () => (
  <>
    <path d="M-26 0 L-26 -28 L26 -28 L26 0 Z" fill={BLUE} />
    <path d="M-28 -28 h56 v-10 h-56 Z" fill={CREAM} strokeWidth={2.4} />
    <path d="M-12 -38 C-12 -50 12 -50 12 -38" strokeWidth={2.6} />
    <path d="M-6 -16 h12" stroke={CREAM} strokeWidth={4} />
  </>
);

/** 누워서 별을 보는 베개 */
export const Pillow = ({ color = LAVENDER }: { color?: string }) => <path d="M-22 -2 C-26 -16 26 -16 22 -2 C26 6 -26 6 -22 -2 Z" fill={color} strokeWidth={2.4} />;

/** 멀리 겹쳐 보이는 산줄기 한 줄. line은 M으로 시작하는 윗선이고, 이어 붙는 자리에 세로 선이 생기지 않게 채움과 선을 따로 그린다 */
const ridge = (line: string, fill: string) => <path d={`${line} L1700 600 L-40 600 Z`} fill={fill} stroke="none" />;

const RIDGE_FAR = "M-40 378 C80 350 160 300 260 280 C340 300 420 360 520 380 C640 330 720 260 820 240 C920 270 1000 340 1100 370 C1200 330 1300 290 1380 300 C1480 320 1580 380 1700 396";
const RIDGE_MID = "M-40 432 C100 420 200 390 320 400 C440 420 520 450 640 440 C760 420 860 380 960 390 C1080 410 1160 450 1280 446 C1400 430 1520 420 1700 440";
const RIDGE_NEAR = "M-40 496 C120 480 260 470 400 486 C540 500 640 510 780 496 C920 480 1040 470 1180 484 C1320 500 1480 500 1700 492";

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
    {TOWN_ROOFS.map((roof, index) => (
      <g key={index} transform={`translate(${index * 34 - 120} ${((index * 7) % 3) * 4 - (index % 2) * 10})`} strokeWidth={2}>
        <path d="M-13 0 L-13 -16 L13 -16 L13 0 Z" fill={CREAM} />
        <path d="M-16 -16 L0 -30 L16 -16 Z" fill={roof} />
        <path d="M-5 -12 h10 v7 h-10 Z" fill={isLit ? LIT : GLASS} strokeWidth={1.4} />
      </g>
    ))}
    <path d="M-30 -22 L-30 -58 L-14 -58 L-14 -22 Z" fill={CREAM} strokeWidth={2} />
    <path d="M-34 -58 L-22 -80 L-10 -58 Z" fill={CORAL} strokeWidth={2} />
    <path d="M-25 -50 h6 v8 h-6 Z" fill={isLit ? LIT : GLASS} strokeWidth={1.4} />
  </>
);

/** 난간 한 칸. 폭은 240이다 */
export const Railing = () => (
  <>
    <path d="M-120 -52 H120 M-120 -28 H120" stroke={INK} strokeWidth={8.4} />
    <path d="M-120 -52 H120 M-120 -28 H120" stroke={CREAM} strokeWidth={4.4} />
    {[-120, 0, 120].map(x => (
      <g key={x}>
        <path d={`M${x - 7} 0 L${x - 7} -62 L${x + 7} -62 L${x + 7} 0 Z`} fill={WOOD} strokeWidth={2.4} />
        <circle cx={x} cy="-67" r="6.5" fill={WOOD_LIGHT} strokeWidth={2.4} />
      </g>
    ))}
  </>
);

/** 자물쇠를 거는 철망. 자물쇠는 걸 때마다 늘어서 prop이 그린다 */
export const LockFence = () => (
  <>
    <path d="M-58 0 V-88 M58 0 V-88" strokeWidth={6} />
    <path d="M-58 -64 L-38 -84 M-58 -40 L-14 -84 M-58 -16 L10 -84 M-42 -8 L34 -84 M-18 -8 L58 -84 M6 -8 L58 -60 M30 -8 L58 -36 M58 -64 L38 -84 M58 -40 L14 -84 M58 -16 L-10 -84 M42 -8 L-34 -84 M18 -8 L-58 -84 M-6 -8 L-58 -60 M-30 -8 L-58 -36" strokeWidth={1.6} strokeOpacity={0.3} />
    <path d="M-58 -84 H58 M-58 -8 H58" strokeWidth={4.4} />
    <path d="M0 -92 c-8 -8 -22 -14 -22 -28 c0 -10 8 -14 14 -14 c4 0 8 3 8 7 c0 -4 4 -7 8 -7 c6 0 14 4 14 14 c0 14 -14 20 -22 28 Z" fill={CORAL} strokeWidth={2.6} />
  </>
);

/** 자물쇠를 거는 자리. 철망의 밑에서 잰다 */
export const LOCK_SPOTS = [-64, -42, -20].flatMap((y, row) => [-40, -14, 14, 40].map(x => [x + (row % 2) * 6 - 3, y] as const));

/** 사랑의 종을 매단 문. 종은 따로 흔들려서 LoveBell로 그린다. 매다는 곳은 바닥에서 150만큼 위다 */
export const BellArch = () => (
  <>
    <path d="M-56 0 L-56 -120 C-56 -182 56 -182 56 -120 L56 0 L42 0 L42 -120 C42 -164 -42 -164 -42 -120 L-42 0 Z" fill={CREAM} />
    <path d="M0 -170 c-7 -7 -18 -12 -18 -24 c0 -8 6 -12 11 -12 c4 0 7 3 7 6 c0 -3 3 -6 7 -6 c5 0 11 4 11 12 c0 12 -11 17 -18 24 Z" fill={PINK} strokeWidth={2.4} />
    <path d="M-68 0 h136" strokeWidth={5} />
  </>
);

/** 사랑의 종. 매단 곳이 (0, 0)이다 */
export const LoveBell = () => (
  <>
    <path d="M0 0 v10" strokeWidth={3} />
    <path d="M0 58 v24" strokeWidth={2.4} />
    <circle cx="0" cy="86" r="4.4" fill={CORAL} strokeWidth={2} />
    <path d="M-18 44 C-18 20 -12 10 0 10 C12 10 18 20 18 44 L24 50 L-24 50 Z" fill={YELLOW} />
    <circle cx="0" cy="54" r="5" fill="#e8a94a" strokeWidth={2.2} />
    <path d="M-9 26 c2 -6 6 -9 10 -9" stroke={CREAM} strokeWidth={2.4} strokeOpacity={0.8} />
  </>
);

/** 전망대 망원경 */
export const Scope = () => (
  <>
    <path d="M-18 0 h36" strokeWidth={5} />
    <path d="M-5 0 L-4 -72 L4 -72 L5 0 Z" fill={STEEL} />
    <g transform="rotate(-16 0 -80)">
      <path d="M-42 -90 h10 v20 h-10 Z" fill={STEEL} strokeWidth={2.2} />
      <path d="M-32 -96 L26 -96 C34 -96 36 -88 36 -80 C36 -72 34 -64 26 -64 L-32 -64 Z" fill={CORAL} />
      <path d="M22 -96 c8 4 8 28 0 32" strokeWidth={2.2} />
      <path d="M-20 -96 v32" strokeWidth={2.2} strokeOpacity={0.5} />
    </g>
    <circle cx="0" cy="-72" r="6.5" fill={STONE_LIGHT} strokeWidth={2.2} />
  </>
);

/** 정자. 마루에 둘이 앉는다 */
export const Pavilion = () => (
  <>
    <path d="M-134 0 L-126 -14 L126 -14 L134 0 Z" fill={STONE_LIGHT} />
    <path d="M-92 -14 V-156 M92 -14 V-156" stroke={INK} strokeWidth={14} />
    <path d="M-92 -14 V-156 M92 -14 V-156" stroke="#d9695c" strokeWidth={9} />
    <path d="M-92 -56 H92 M-92 -38 H92" stroke={INK} strokeWidth={7} />
    <path d="M-92 -56 H92 M-92 -38 H92" stroke={WOOD} strokeWidth={3.4} />
    <path d="M-122 -14 h244 v-9 h-244 Z" fill={WOOD_LIGHT} strokeWidth={2.4} />
    <path d="M-112 -22 V-160 M112 -22 V-160" stroke={INK} strokeWidth={16} />
    <path d="M-112 -22 V-160 M112 -22 V-160" stroke={CORAL} strokeWidth={11} />
    <path d="M-126 -158 h252 v-13 h-252 Z" fill="#6fb39a" strokeWidth={2.4} />
    <path d="M-100 -164 h14 M-60 -164 h14 M-20 -164 h14 M20 -164 h14 M60 -164 h14 M96 -164 h10" stroke={YELLOW} strokeWidth={4} />
    <path d="M-180 -170 C-152 -172 -128 -178 -110 -190 C-70 -216 -30 -238 0 -254 C30 -238 70 -216 110 -190 C128 -178 152 -172 180 -170 L170 -159 C100 -168 -100 -168 -170 -159 Z" fill="#6f7a8c" />
    <path d="M-110 -180 C-70 -190 -40 -206 -20 -224 M110 -180 C70 -190 40 -206 20 -224 M-60 -168 C-40 -180 -20 -196 -8 -214 M60 -168 C40 -180 20 -196 8 -214" strokeWidth={1.8} strokeOpacity={0.4} />
    <circle cx="0" cy="-258" r="6" fill={YELLOW} strokeWidth={2.4} />
  </>
);

/** 통나무집. 밤에는 창에 불이 켜지고, 창 아래 의자에 둘이 앉는다. 의자 가운데는 (30, 0)이다 */
export const Cabin = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M72 -190 L72 -252 L102 -252 L102 -172 Z" fill={CORAL} />
    <path d="M66 -250 h42 v-11 h-42 Z" fill={SNOW} data-mat="snow" strokeWidth={2.4} />
    <path d="M-136 -10 L-136 -150 L0 -226 L136 -150 L136 -10 Z" fill={WOOD} />
    <path d="M-136 -38 H136 M-136 -66 H136 M-136 -94 H136 M-136 -122 H136 M-136 -150 H136" strokeWidth={2} strokeOpacity={0.4} />
    <path d="M-166 -138 L0 -232 L166 -138" stroke={INK} strokeWidth={30} />
    <path d="M-166 -138 L0 -232 L166 -138" stroke={SNOW} strokeWidth={23} />
    <circle cx="0" cy="-178" r="13" fill={isLit ? LIT : GLASS} strokeWidth={2.4} />
    <path d="M-112 -10 v-88 h50 v88" fill="#8a5a3c" strokeWidth={2.6} />
    <circle cx="-87" cy="-74" r="11" fill={PINE} strokeWidth={2.2} />
    <circle cx="-87" cy="-66" r="3.4" fill={CORAL} strokeWidth={1.6} />
    <path d="M-70 -52 v-1" strokeWidth={3.6} />
    <path d="M-22 -122 h104 v56 h-104 Z" fill={isLit ? LIT : GLASS} strokeWidth={2.6} />
    <path d="M30 -122 v56 M-22 -94 h104" strokeWidth={2.4} />
    <path d="M-28 -66 h116 v-9 h-116 Z" fill={SNOW} data-mat="snow" strokeWidth={2.2} />
    <path d="M-154 0 L-154 -10 L154 -10 L154 0 Z" fill={WOOD_LIGHT} />
    <path d="M-22 -10 v-14 M82 -10 v-14" strokeWidth={4.4} />
    <path d="M-32 -24 h124 v-8 h-124 Z" fill={WOOD_LIGHT} strokeWidth={2.4} />
  </>
);

/** 이글루. 문 앞에 둘이 앉는다 */
export const Igloo = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-120 0 C-120 -154 120 -154 120 0 Z" fill="#eef5fc" />
    <path d="M-114 -36 C-60 -46 60 -46 114 -36 M-98 -74 C-50 -84 50 -84 98 -74 M-64 -103 C-30 -110 30 -110 64 -103" strokeWidth={2} strokeOpacity={0.35} />
    <path d="M-84 -42 v-36 M84 -42 v-36 M-36 -82 v-26 M36 -82 v-26 M-96 0 v-38 M96 0 v-38 M0 -108 v-8" strokeWidth={2} strokeOpacity={0.35} />
    <path d="M-66 0 C-66 -108 66 -108 66 0 Z" fill="#dfeaf6" />
    <path d="M-50 0 C-50 -86 50 -86 50 0 Z" fill={isLit ? "#e8a45c" : "#5b6a86"} />
    <path d="M-50 0 C-50 -8 -48 -16 -44 -24 C-16 -14 16 -14 44 -24 C48 -16 50 -8 50 0 Z" fill={isLit ? "#ffd58a" : "#7c8cab"} stroke="none" />
    {isLit && <path d="M-9 -58 C-9 -68 9 -68 9 -58 L7 -44 L-7 -44 Z" fill="#fff1b8" strokeWidth={2} />}
  </>
);

/** 눈사람. 만질 때마다 한 단계씩 쌓인다 */
export const Snowman = ({ stage }: { stage: number }) => (
  <>
    {stage === 0 && <path d="M-34 0 C-36 -16 -14 -24 0 -22 C16 -24 36 -14 34 0 Z" fill={SNOW} />}
    {stage >= 1 && <circle cx="0" cy="-30" r="32" fill={SNOW} />}
    {stage >= 2 && <circle cx="0" cy="-76" r="24" fill={SNOW} />}
    {stage === 3 && (
      <>
        <path d="M-28 -44 l-26 -14 M-44 -52 l-8 -10 M28 -44 l26 -14 M44 -52 l8 -10" strokeWidth={3.4} />
        <path d="M0 -40 v-1 M0 -26 v-1" strokeWidth={4.4} />
        <path d="M-20 -58 C-10 -52 10 -52 20 -58 L22 -50 C10 -44 -10 -44 -22 -50 Z" fill={CORAL} strokeWidth={2.4} />
        <path d="M12 -52 l6 22 l10 -3 l-6 -21 Z" fill={CORAL} strokeWidth={2.4} />
        <path d="M-9 -82 v-1 M9 -82 v-1" strokeWidth={3.6} />
        <path d="M0 -76 L20 -72 L0 -69 Z" fill="#f6a94a" strokeWidth={2.2} />
        <path d="M-9 -64 c4 4 14 4 18 0" strokeWidth={2.2} />
        <path d="M-20 -96 h40 v-22 h-40 Z" fill="#5b6a86" strokeWidth={2.6} />
        <path d="M-30 -96 h60" strokeWidth={5} />
        <path d="M-20 -104 h40" stroke={CORAL} strokeWidth={5} />
      </>
    )}
  </>
);

/** 굴리는 눈덩이. 반지름은 18이다 */
export const Snowball = () => (
  <>
    <circle cx="0" cy="-18" r="18" fill={SNOW} strokeWidth={2.6} />
    <path d="M-9 -24 c3 -5 8 -7 13 -6 M2 -8 c4 1 8 -1 10 -4" stroke="#b9cfe6" strokeWidth={2.2} />
  </>
);

/** 썰매. 둘이 나란히 앉는다 */
export const Sled = () => (
  <>
    <path d="M-66 -2 H56 C72 -2 76 -22 62 -26" stroke={INK} strokeWidth={8} />
    <path d="M-66 -2 H56 C72 -2 76 -22 62 -26" stroke={CORAL} strokeWidth={4.4} />
    <path d="M-44 -2 v-14 M34 -2 v-14" strokeWidth={4} />
    <path d="M-60 -16 h112 v-8 h-112 Z" fill={WOOD_LIGHT} strokeWidth={2.4} />
    <path d="M-30 -24 v8 M0 -24 v8 M30 -24 v8" strokeWidth={1.8} strokeOpacity={0.45} />
    <path d="M62 -26 C84 -30 96 -18 104 -6" strokeWidth={2.2} />
  </>
);

export const Penguin = () => (
  <>
    <path d="M-12 0 l-6 -3 M12 0 l6 -3" stroke="#f6a94a" strokeWidth={6} />
    <path d="M-22 -6 C-28 -40 -20 -68 0 -68 C20 -68 28 -40 22 -6 C14 2 -14 2 -22 -6 Z" fill="#4a5672" />
    <path d="M-14 -6 C-18 -34 -12 -50 0 -50 C12 -50 18 -34 14 -6 C8 0 -8 0 -14 -6 Z" fill={SNOW} strokeWidth={2.2} />
    <path d="M-22 -40 C-34 -30 -34 -18 -28 -12 M22 -40 C34 -30 34 -18 28 -12" strokeWidth={6} stroke="#4a5672" />
    <path d="M-7 -54 v-1 M7 -54 v-1" strokeWidth={3.4} stroke={SNOW} />
    <path d="M-5 -46 L0 -40 L5 -46 Z" fill="#f6a94a" strokeWidth={2} />
    <path d="M-18 -36 C-8 -30 8 -30 18 -36 L19 -29 C8 -23 -8 -23 -19 -29 Z" fill={CORAL} strokeWidth={2.2} />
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
  <>
    <path d="M-10 -4 C-40 -26 -62 -20 -66 -6 C-62 10 -36 14 -10 4 Z M10 -4 C40 -26 62 -20 66 -6 C62 10 36 14 10 4 Z" fill="#d9e6f5" strokeWidth={2} strokeOpacity={0.45} />
    <path d="M-12 0 C-14 14 -22 26 -26 34 L26 34 C22 26 14 14 12 0 Z" fill="#d9e6f5" strokeWidth={2} strokeOpacity={0.45} />
    <circle cx="0" cy="-16" r="13" fill="#d9e6f5" strokeWidth={2} strokeOpacity={0.45} />
  </>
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
    <path d="M-70 0 C-74 -26 -40 -40 -14 -30 C0 -50 44 -46 50 -24 C72 -24 78 -8 70 0 Z" fill={SNOW} data-mat="snow" />
    <path d="M-30 -16 c8 -5 18 -5 24 0 M14 -22 c6 -4 14 -4 20 0" stroke="#b9cfe6" strokeWidth={2.2 / k} />
  </g>
);

/** 온천 건물. 밤에는 창에 불이 켜진다 */
export const Bathhouse = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M96 -160 L96 -262 L122 -262 L122 -160 Z" fill={STONE} />
    <path d="M91 -270 h36 v12 h-36 Z" fill={STONE} />
    <path d="M-150 0 L-150 -150 L150 -150 L150 0 Z" fill="#f3e2c8" />
    <path d="M-150 -40 H150" strokeWidth={2} strokeOpacity={0.35} />
    <path d="M-150 0 V-150 M-62 0 V-150 M62 0 V-150 M150 0 V-150" stroke={INK} strokeWidth={9} />
    <path d="M-150 0 V-150 M-62 0 V-150 M62 0 V-150 M150 0 V-150" stroke={WOOD} strokeWidth={5} />
    <path d="M-134 -118 h56 v54 h-56 Z M78 -118 h56 v54 h-56 Z" fill={isLit ? LIT : CREAM} strokeWidth={2.4} />
    <path d="M-106 -118 v54 M-134 -91 h56 M106 -118 v54 M78 -91 h56" strokeWidth={2} strokeOpacity={0.5} />
    <path d="M-56 0 V-112 H56 V0 Z" fill={isLit ? "#ffe9a8" : "#7a5a4a"} strokeWidth={2.6} />
    <g data-part="nod@0,-112">
      <path d="M-56 -112 H56 V-62 H20 V-70 H-20 V-62 H-56 Z" fill="#5f7fb8" strokeWidth={2.6} />
      <path d="M-20 -112 v42 M20 -112 v42" strokeWidth={2} />
      <path d="M-46 -78 c0 8 16 8 16 0 M-44 -86 c-3 -4 3 -6 0 -10 M-38 -86 c-3 -4 3 -6 0 -10 M-32 -86 c-3 -4 3 -6 0 -10 M30 -78 c0 8 16 8 16 0 M32 -86 c-3 -4 3 -6 0 -10 M38 -86 c-3 -4 3 -6 0 -10 M44 -86 c-3 -4 3 -6 0 -10" stroke={CREAM} strokeWidth={2.4} />
    </g>
    <path d="M-186 -146 C-160 -150 -140 -158 -120 -172 C-80 -196 -40 -214 0 -226 C40 -214 80 -196 120 -172 C140 -158 160 -150 186 -146 L176 -134 C100 -144 -100 -144 -176 -134 Z" fill="#6f7a8c" />
    <path d="M-120 -160 C-80 -172 -50 -188 -24 -206 M120 -160 C80 -172 50 -188 24 -206 M-66 -146 C-44 -160 -24 -178 -10 -196 M66 -146 C44 -160 24 -178 10 -196" strokeWidth={1.8} strokeOpacity={0.4} />
    <path d="M-160 0 h320" strokeWidth={5} />
  </>
);

/** 대나무 울타리 한 칸. 폭은 200이다 */
export const BambooFence = () => (
  <>
    {[-90, -70, -50, -30, -10, 10, 30, 50, 70, 90].map((x, index) => (
      <path key={x} d={`M${x - 9} 0 L${x - 9} ${-92 - (index % 3) * 6} L${x + 9} ${-92 - (index % 3) * 6} L${x + 9} 0 Z`} fill={index % 2 ? "#cfdc9c" : "#bfd28c"} strokeWidth={2.2} />
    ))}
    <path d="M-100 -70 H100 M-100 -26 H100" stroke={INK} strokeWidth={8} />
    <path d="M-100 -70 H100 M-100 -26 H100" stroke={WOOD} strokeWidth={4.4} />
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

/** 물에 몸을 담근 카피바라. 머리에 유자를 얹었다 */
export const Capybara = () => (
  <>
    <ellipse cx="0" cy="0" rx="44" ry="9" stroke={SNOW} strokeWidth={2.4} strokeOpacity={0.9} />
    <path d="M-34 0 C-40 -24 -26 -42 -6 -42 L16 -42 C36 -42 44 -26 40 -10 C40 -4 36 0 34 0 Z" fill="#c9966b" />
    <path d="M-24 -40 l-4 -8 l8 3 M-6 -42 l0 -8 l7 5" fill="#b98a62" strokeWidth={2.4} />
    <path d="M22 -20 C22 -30 44 -30 44 -18 C44 -10 38 -6 32 -6 C26 -6 22 -12 22 -20 Z" fill="#b98a62" strokeWidth={2.4} />
    <path d="M30 -18 v-1 M38 -18 v-1" strokeWidth={2.8} />
    <path d="M-2 -26 c4 -4 8 -4 12 0" strokeWidth={2.4} />
    <circle cx="-10" cy="-52" r="10" fill={YELLOW} strokeWidth={2.4} />
    <path d="M-10 -62 c2 -4 6 -5 9 -3" strokeWidth={2.2} stroke="#5f9a5c" />
  </>
);

/** 족욕탕. 긴 의자에 앉아 발을 담근다 */
export const FootBath = () => (
  <>
    <path d="M-80 0 v-24 M80 0 v-24" strokeWidth={5} />
    <path d="M-92 -22 h184 v-9 h-184 Z" fill={WOOD_LIGHT} strokeWidth={2.4} />
    <path d="M-96 26 L-90 4 L90 4 L96 26 Z" fill={WOOD} />
    <path d="M-84 8 L84 8 L88 20 L-88 20 Z" fill={POOL_WATER} strokeWidth={2.2} />
    <path d="M-50 13 c10 -3 22 -3 30 0 M20 15 c10 -3 22 -3 30 0" stroke={SNOW} strokeWidth={2.4} />
  </>
);

/** 나무 바가지와 물통 */
export const Bucket = () => (
  <>
    <path d="M-22 0 L-26 -34 L26 -34 L22 0 Z" fill={WOOD_LIGHT} />
    <path d="M-25 -24 h50 M-23 -8 h46" stroke={STEEL} strokeWidth={3} />
    <ellipse cx="0" cy="-34" rx="26" ry="7" fill={POOL_WATER} strokeWidth={2.4} />
    <path d="M10 -36 L42 -58" strokeWidth={4} />
    <path d="M36 -66 C36 -54 56 -54 56 -66 Z" fill={WOOD} strokeWidth={2.4} />
  </>
);

/** 온천 달걀 바구니. 김(bob)이 오른다 */
export const EggBasket = () => (
  <>
    <path d="M-20 0 L-16 -18 M20 0 L16 -18" strokeWidth={4} />
    <path d="M-28 -18 h56 v-7 h-56 Z" fill={WOOD_LIGHT} strokeWidth={2.4} />
    <circle cx="-12" cy="-40" r="9" fill={CREAM} strokeWidth={2.2} />
    <circle cx="4" cy="-44" r="9" fill={CREAM} strokeWidth={2.2} />
    <circle cx="14" cy="-38" r="9" fill="#f6e3c8" strokeWidth={2.2} />
    <path d="M-24 -42 L-20 -25 L20 -25 L24 -42 Z" fill={WOOD} strokeWidth={2.4} />
    <path d="M-22 -34 h44" strokeWidth={1.8} strokeOpacity={0.45} />
    <g data-part="bob@0,-60" stroke="#aab4c2" strokeWidth={3}>
      <path d="M-8 -58 c-5 -7 5 -11 0 -18 M8 -58 c-5 -7 5 -11 0 -18" />
    </g>
  </>
);

/** 수건을 널어 둔 걸이 */
export const TowelRack = () => (
  <>
    <path d="M-40 0 V-70 M40 0 V-70 M-46 -66 H46" strokeWidth={4.4} />
    <path d="M-30 -66 h24 v40 h-24 Z" fill={PINK} strokeWidth={2.4} />
    <path d="M6 -66 h24 v48 h-24 Z" fill={BLUE} strokeWidth={2.4} />
    <path d="M-30 -34 h24 M6 -28 h24" stroke={CREAM} strokeWidth={3} />
  </>
);

/** 항구, 강변, 폭포에서 쓰는 그림 조각. 서 있는 것은 발밑 가운데가 (0, 0)이다 */

const INK = "#2d2b28";
const CREAM = "#fff6ec";
const CORAL = "#e8695a";
const YELLOW = "#f6cf5f";
const WOOD = "#b8845a";
const WOOD_LIGHT = "#d9a878";
const STONE = "#c5cad6";
const STONE_DARK = "#a9afc0";
const NAVY = "#5f6f95";
const SKY = "#8fb4e3";
const LEAF = "#9ccf9a";
const LIT = "#ffe08a";
const GLASS = "#cfe6f7";

/** 색 선에 먹선 테두리를 둘러 그린다 */
const outlined = (d: string, color: string, width: number) => (
  <>
    <path d={d} stroke={INK} strokeWidth={width + 3.4} />
    <path d={d} stroke={color} strokeWidth={width} />
  </>
);

/** 등대의 불빛이 나오는 높이 */
export const LIGHTHOUSE_LAMP = 282;

export const Lighthouse = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-76 0 C-80 -16 -62 -26 -40 -26 L40 -26 C62 -26 80 -16 76 0 Z" fill={STONE} />
    <path d="M-52 -8 c8 -6 18 -6 26 0 M22 -10 c8 -5 16 -5 24 0" strokeWidth={2.2} strokeOpacity={0.4} />
    <path d="M-34 -26 L-24 -250 L24 -250 L34 -26 Z" fill={CREAM} />
    <path d="M-31.5 -82 L-29 -138 L29 -138 L31.5 -82 Z" fill={CORAL} />
    <path d="M-26.7 -190 L-24.5 -240 L24.5 -240 L26.7 -190 Z" fill={CORAL} />
    <path d="M-11 -26 v-30 c0 -14 22 -14 22 0 v30 Z" fill={WOOD} />
    <circle cx="5" cy="-44" r="2.4" fill={YELLOW} strokeWidth={1.6} />
    <circle cx="0" cy="-164" r="8" fill={isLit ? LIT : GLASS} strokeWidth={2.4} />
    <path d="M-36 -250 h72 v-11 h-72 Z" fill={NAVY} />
    <path d="M-32 -261 v-14 M32 -261 v-14 M-36 -275 h72 M-11 -261 v-14 M11 -261 v-14" strokeWidth={2.4} />
    <path d="M-18 -261 v-42 h36 v42 Z" fill={isLit ? "#ffe9a8" : "#dff0fb"} />
    <path d="M-6 -261 v-42 M6 -261 v-42" strokeWidth={2} strokeOpacity={0.45} />
    <path d="M-27 -303 C-20 -330 20 -330 27 -303 Z" fill={CORAL} />
    <circle cx="0" cy="-328" r="5" fill={YELLOW} strokeWidth={2.2} />
  </>
);

/** 부두에 매어 둔 고깃배. 물에 뜬 자리 가운데가 (0, 0)이다 */
export const FishingBoat = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M78 -46 V-176" strokeWidth={4.4} />
    <path d="M78 -172 L156 -50 M78 -172 L-142 -44" strokeWidth={1.8} strokeOpacity={0.55} />
    <path d="M78 -172 l42 14 l-42 14 Z" fill={YELLOW} />
    <path d="M-62 -44 v-52 h96 v52 Z" fill={CREAM} />
    <path d="M-72 -96 h116 v-11 h-116 Z" fill={CORAL} />
    <path d="M-50 -84 h26 v22 h-26 Z M-12 -84 h32 v22 h-32 Z" fill={isLit ? LIT : GLASS} strokeWidth={2.4} />
    <path d="M-158 -44 C-148 -10 -126 0 -104 0 L112 0 C146 0 168 -22 178 -52 Z" fill="#6f9fd0" />
    <path d="M-154 -32 C-60 -30 80 -34 172 -40" stroke={CREAM} strokeWidth={5} />
    <circle cx="-108" cy="-24" r="12" fill={CORAL} />
    <circle cx="-108" cy="-24" r="5" fill={CREAM} strokeWidth={2} />
    <path d="M-150 2 c10 -6 20 -6 30 0 c10 6 20 6 30 0 M60 3 c10 -6 20 -6 30 0 c10 6 20 6 30 0" stroke="#ffffff" strokeWidth={2.6} strokeOpacity={0.9} />
  </>
);

export const Bollard = () => (
  <>
    <path d="M-10 0 L-8 -22 C-15 -26 -15 -37 0 -37 C15 -37 15 -26 8 -22 L10 0 Z" fill={NAVY} />
    <path d="M-8 -13 h16" strokeWidth={2.2} strokeOpacity={0.5} />
    <path d="M10 -8 C30 -2 44 -10 60 -2" stroke={WOOD_LIGHT} strokeWidth={3.4} />
  </>
);

/** 얼음에 재운 생선 상자 */
export const FishCrates = () => (
  <>
    <path d="M-46 0 v-28 h46 v28 Z" fill={SKY} />
    <path d="M-46 -14 h46" strokeWidth={2} strokeOpacity={0.45} />
    <path d="M2 0 v-28 h46 v28 Z" fill={WOOD_LIGHT} />
    <path d="M2 -14 h46 M25 -28 v28" strokeWidth={2} strokeOpacity={0.45} />
    <path d="M-23 -28 v-28 h46 v28 Z" fill={SKY} />
    <path d="M-23 -42 h46" strokeWidth={2} strokeOpacity={0.45} />
    <path d="M-19 -56 c5 -8 12 -8 16 -1 c4 -7 12 -7 16 0 c4 -6 10 -6 14 1 Z" fill="#ffffff" strokeWidth={2.2} />
    <path d="M-12 -60 c5 -11 16 -13 25 -6 l9 -7 l-2 13 c-10 6 -24 6 -32 0 Z" fill="#c7d3e8" strokeWidth={2.2} />
    <circle cx="-3" cy="-64" r="1.7" fill={INK} stroke="none" />
  </>
);

const SQUIDS = [-76, -38, 0, 38, 76] as const;

/** 오징어를 말리는 줄. 장대는 가운데에서 110씩 떨어져 있다 */
export const SquidLine = () => (
  <>
    <path d="M-110 0 V-124 M110 0 V-124" strokeWidth={4.4} />
    <path d="M-110 -120 C-50 -106 50 -106 110 -120" strokeWidth={2} />
    {SQUIDS.map(x => {
      const y = -109 - (Math.abs(x) / 76) ** 2 * 6;
      return (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path d="M0 -2 v6" strokeWidth={2} />
          <path d="M0 2 L-10 24 H10 Z" fill="#f6dcc8" strokeWidth={2.2} />
          <path d="M-7 24 v9 M-2.4 24 v12 M2.4 24 v12 M7 24 v9" strokeWidth={2} />
        </g>
      );
    })}
  </>
);

/** 어묵과 생선을 파는 포장마차 */
export const FishStall = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-94 0 V-152 M94 0 V-152" strokeWidth={5} />
    <path d="M-98 0 v-62 h196 v62 Z" fill={WOOD_LIGHT} />
    <path d="M-98 -30 h196" strokeWidth={2} strokeOpacity={0.35} />
    <path d="M-102 -62 h204 v-10 h-204 Z" fill={CREAM} />
    <path d="M-50 -98 v-20 M-38 -98 v-24 M-26 -98 v-20 M-14 -98 v-22" stroke={WOOD} strokeWidth={3} />
    <path d="M-55 -110 h10 v-10 h-10 Z M-43 -114 h10 v-10 h-10 Z M-31 -110 h10 v-10 h-10 Z M-19 -112 h10 v-10 h-10 Z" fill="#f4d9a8" strokeWidth={1.8} />
    <path d="M-66 -72 v-26 h64 v26 Z" fill={STONE} />
    <path d="M-66 -86 h64" strokeWidth={2} strokeOpacity={0.4} />
    <path d="M14 -72 h74 l-7 -15 h-60 Z" fill="#e6f3fb" />
    <path d="M26 -80 c6 -9 18 -9 26 -3 l8 -5 l-2 10 c-8 5 -24 5 -32 -2 Z" fill={SKY} strokeWidth={2} />
    <path d="M56 -78 c5 -7 14 -7 20 -2 l6 -4 l-1 8 c-7 4 -19 4 -25 -2 Z" fill={CORAL} strokeWidth={2} />
    <path d="M-112 -152 L-98 -198 H98 L112 -152 Z" fill={NAVY} />
    <path d="M-68 -152 L-60 -198 H-20 L-23 -152 Z M23 -152 L20 -198 H60 L68 -152 Z" fill={CREAM} strokeWidth={2.4} />
    <path d="M-112 -152 c7 12 30 12 37 0 c7 12 30 12 38 0 c7 12 30 12 37 0 c7 12 30 12 37 0 c7 12 30 12 38 0 c7 12 30 12 37 0" fill={NAVY} />
    <path d="M0 -140 v10" strokeWidth={2} />
    <circle cx="0" cy="-120" r="10" fill={isLit ? LIT : CREAM} strokeWidth={2.4} />
  </>
);

export const Anchor = () => (
  <g transform="rotate(-14 0 0)">
    {outlined("M0 -6 V-70 M-17 -56 H17 M-32 -32 C-30 -4 30 -4 32 -32 M-32 -32 l-7 11 M-32 -32 l11 5 M32 -32 l7 11 M32 -32 l-11 5", NAVY, 5)}
    <circle cx="0" cy="-79" r="8" strokeWidth={5} fill={CREAM} />
  </g>
);

export const Buoy = ({ color = CORAL }: { color?: string }) => (
  <>
    <circle cx="0" cy="-15" r="15" fill={color} />
    <path d="M-14 -19 C-6 -14 6 -14 14 -19 M-14 -10 C-6 -5 6 -5 14 -10" stroke={CREAM} strokeWidth={3} />
    <path d="M0 -30 v-8" strokeWidth={3} />
  </>
);

export const NetPile = () => (
  <>
    <path d="M-44 0 C-42 -30 -14 -34 0 -28 C16 -36 42 -28 44 0 Z" fill="#a8dcc8" />
    <path d="M-28 -4 L-6 -24 M-8 -2 L16 -22 M12 -2 L32 -14 M-30 -16 L-2 -2 M-10 -24 L24 -4" strokeWidth={1.8} strokeOpacity={0.45} />
    <circle cx="-30" cy="-6" r="5" fill={YELLOW} strokeWidth={2} />
    <circle cx="30" cy="-8" r="5" fill={CORAL} strokeWidth={2} />
  </>
);

export const Seagull = () => (
  <>
    <path d="M-4 0 v-11 M6 0 v-11" stroke="#f2a65a" strokeWidth={3} />
    <path d="M-24 -24 C-22 -38 -4 -44 10 -38 C14 -48 32 -48 33 -35 C33 -28 28 -24 21 -22 C14 -8 -16 -6 -24 -24 Z" fill="#ffffff" />
    <path d="M-28 -26 C-16 -38 4 -37 11 -26 C2 -17 -16 -16 -28 -26 Z" fill={STONE} />
    <path d="M32 -37 l13 3 l-13 5 Z" fill={YELLOW} strokeWidth={2.2} />
    <circle cx="24" cy="-37" r="2.1" fill={INK} stroke="none" />
  </>
);

/** 바다와 맞닿은 부두 턱 */
export const QUAY = (
  <>
    <path d="M-80 582 H2280 V608 H-80 Z" fill="#cfc6b6" stroke="none" />
    <path d="M-80 582 H2280 M-80 608 H2280" strokeWidth={2.6} strokeOpacity={0.55} />
    {Array.from({ length: 24 }, (_, index) => (
      <path key={index} d={`M${index * 100 - 30} 582 v26`} strokeWidth={2} strokeOpacity={0.3} />
    ))}
  </>
);

const TOWERS: readonly (readonly [x: number, width: number, height: number, color: string])[] = [
  [20, 70, 96, "#c9d3e6"],
  [100, 54, 150, "#b9c6de"],
  [164, 84, 80, "#d8dfee"],
  [262, 60, 184, "#c2cde4"],
  [334, 96, 112, "#d0d8ea"],
  [520, 64, 132, "#b9c6de"],
  [594, 90, 76, "#d8dfee"],
  [700, 58, 204, "#c9d3e6"],
  [770, 80, 120, "#c2cde4"],
  [930, 72, 90, "#d0d8ea"],
  [1012, 60, 166, "#b9c6de"],
  [1082, 100, 104, "#d8dfee"],
  [1260, 66, 140, "#c9d3e6"],
  [1336, 86, 84, "#c2cde4"],
  [1432, 58, 190, "#d0d8ea"],
  [1500, 90, 110, "#b9c6de"],
];

/** 강 건너 도시. 옆으로 이어 붙어서 양 끝에 건물을 걸치지 않는다 */
export const CitySkyline = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M440 478 C456 440 492 440 508 478 Z" fill="#b6dea6" strokeWidth={2.6} />
    <path d="M474 446 V396" strokeWidth={3.4} />
    <path d="M466 418 h16 l-3 -12 h-10 Z" fill={CREAM} strokeWidth={2.2} />
    {TOWERS.map(([x, width, height, color], index) => (
      <g key={x} strokeWidth={2.6}>
        <path d={`M${x} 478 V${478 - height} H${x + width} V478 Z`} fill={color} />
        {Array.from({ length: Math.floor(height / 26) }, (_, row) =>
          Array.from({ length: Math.floor(width / 22) }, (_, column) => (
            <path
              key={`${row}-${column}`}
              d={`M${x + 9 + column * 22} ${478 - height + 12 + row * 26} h9 v11 h-9 Z`}
              fill={isLit && (row * 3 + column * 5 + index) % 3 !== 0 ? LIT : "#eef3fa"}
              stroke="none"
            />
          )),
        )}
      </g>
    ))}
    <path d="M0 478 H1660 V486 H0 Z" fill="#b6dea6" stroke="none" />
    <path d="M0 478 H1660" strokeWidth={2.6} strokeOpacity={0.6} />
  </>
);

/** 강을 가로지르는 다리. 옆으로 이어 붙는다 */
export const Bridge = ({ isLit }: { isLit: boolean }) => (
  <>
    {Array.from({ length: 8 }, (_, index) => {
      const x = index * 207.5;
      return (
        <g key={index}>
          <path d={`M${x + 14} 538 C${x + 40} 506 ${x + 168} 506 ${x + 193.5} 538`} strokeWidth={3} />
          <path d={`M${x} 512 h28 v40 h-28 Z`} fill="#d9dde8" />
          <path d={`M${x + 104} 512 v-22`} strokeWidth={2.6} />
          <circle cx={x + 104} cy={486} r="5" fill={isLit ? LIT : CREAM} strokeWidth={2} />
        </g>
      );
    })}
    <path d="M0 500 H1660 V514 H0 Z" fill="#eceff5" stroke="none" />
    <path d="M0 500 H1660 M0 514 H1660" strokeWidth={2.6} />
  </>
);

/** 라면을 끓여 먹는 강변 매점 */
export const RamenStand = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-92 0 V-150 H92 V0 Z" fill={CREAM} />
    <path d="M-92 -36 H92" strokeWidth={2.2} strokeOpacity={0.35} />
    <path d="M-92 -36 V0 H92 V-36 Z" fill="#f6c56b" />
    <path d="M-70 -124 h96 v64 h-96 Z" fill={isLit ? LIT : GLASS} />
    <path d="M-22 -124 v64" strokeWidth={2.4} />
    <path d="M-78 -60 h112 v-8 h-112 Z" fill={WOOD_LIGHT} />
    <path d="M44 0 v-112 h34 v112 Z" fill={WOOD} />
    <circle cx="52" cy="-56" r="3" fill={YELLOW} strokeWidth={1.8} />
    <path d="M-104 -150 H104 L96 -172 H-96 Z" fill={CORAL} />
    <path d="M-34 -172 v-18 h68 v18 Z" fill={CREAM} />
    <path d="M-18 -192 C-18 -176 18 -176 18 -192 Z" fill={CORAL} strokeWidth={2.2} />
    <path d="M-22 -192 h44" strokeWidth={2.6} />
    <path d="M-8 -198 c-4 -5 4 -7 0 -12 M6 -198 c-4 -5 4 -7 0 -12" strokeWidth={2} strokeOpacity={0.6} />
    <path d="M-56 -76 c0 -9 22 -9 22 0 Z M-12 -76 c0 -9 22 -9 22 0 Z" fill={CORAL} strokeWidth={2} />
  </>
);

const BIKE_FRAME = "M-60 -19 L-24 -48 H42 L60 -19 M-60 -19 H22 L42 -48 M-24 -48 L-8 -19 M22 -19 L24 -52 M-24 -48 V-54 M42 -48 L38 -66 M30 -66 h16";

/** 둘이 타는 자전거. 안장은 가운데에서 24씩 떨어져 있고 오른쪽을 보고 있다 */
export const TandemBike = ({ color = CORAL }: { color?: string }) => (
  <>
    {[-60, 60].map(x => (
      <g key={x}>
        <circle cx={x} cy="-19" r="19" fill="none" strokeWidth={4.6} />
        <path d={`M${x} -38 v38 M${x - 19} -19 h38`} strokeWidth={1.4} strokeOpacity={0.35} />
        <circle cx={x} cy="-19" r="3.6" fill={STONE} strokeWidth={2} />
      </g>
    ))}
    {outlined(BIKE_FRAME, color, 4)}
    <path d="M-36 -54 h22 c5 0 5 -7 0 -7 h-16 c-7 0 -10 7 -6 7 Z M12 -52 h22 c5 0 5 -7 0 -7 h-16 c-7 0 -10 7 -6 7 Z" fill={INK} strokeWidth={2} />
    <path d="M48 -62 h24 l-4 18 h-16 Z" fill={WOOD_LIGHT} strokeWidth={2.4} />
    <circle cx="60" cy="-66" r="5" fill="#f7b2c4" strokeWidth={2} />
    <circle cx="60" cy="-66" r="1.6" fill={YELLOW} stroke="none" />
  </>
);

/** 연의 몸. 가운데가 (0, 0)이다 */
export const KITE_PATH = "M0 -34 L24 0 L0 44 L-24 0 Z";

/** 땅에 내려놓은 연과 얼레 */
export const KiteStand = () => (
  <>
    <g transform="translate(6 -30) rotate(18)">
      <path d={KITE_PATH} fill={CORAL} />
      <path d="M0 -34 V44 M-24 0 H24" strokeWidth={2} strokeOpacity={0.5} />
      <path d="M0 -34 L24 0 L0 0 Z" fill={YELLOW} strokeWidth={2} />
    </g>
    <path d="M-30 0 v-16 h18 v16 Z" fill={WOOD_LIGHT} strokeWidth={2.4} />
    <path d="M-34 -8 h26" strokeWidth={3} />
  </>
);

/** 비눗방울 놀이. 작은 걸상에 올려 둔 통과 막대다 */
export const BubbleKit = () => (
  <>
    <path d="M-16 0 l4 -22 M16 0 l-4 -22" strokeWidth={3.4} />
    <path d="M-20 -22 h40 v-7 h-40 Z" fill={WOOD_LIGHT} />
    <path d="M-12 -29 v-20 c0 -5 16 -5 16 0 v20 Z" fill="#b9e4f0" />
    <path d="M-12 -40 h16" strokeWidth={2} strokeOpacity={0.4} />
    <path d="M10 -29 L20 -58" strokeWidth={3} />
    <circle cx="22" cy="-65" r="7" fill="none" strokeWidth={2.6} />
    <circle cx="-22" cy="-62" r="6" fill="#ffffff" fillOpacity={0.6} strokeWidth={1.8} />
    <circle cx="-8" cy="-74" r="4" fill="#ffffff" fillOpacity={0.6} strokeWidth={1.6} />
  </>
);

const ROCK = "#b9c2b0";
const ROCK_DARK = "#a3ae9c";
const MOSS = "#8cc68f";

const CLIFF_TOPS = [
  "M-80 356 C40 330 120 352 220 340 C330 326 400 296 520 306 C640 316 720 276 840 284 C900 288 950 276 990 280",
  "M1210 280 C1260 274 1330 292 1400 286 C1520 276 1600 318 1720 310 C1840 302 1920 340 2040 334 C2140 330 2220 350 2280 346",
] as const;

/** 절벽에 늘어진 덩굴 */
const Vine = ({ x, y, length }: { x: number; y: number; length: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d={`M0 0 C-8 ${length * 0.4} 8 ${length * 0.7} -2 ${length}`} stroke="#5f9a62" strokeWidth={3} />
    {[0.25, 0.5, 0.75, 1].map((t, index) => (
      <path key={t} d={`M0 0 c${index % 2 ? 12 : -12} -3 ${index % 2 ? 15 : -15} 7 ${index % 2 ? 4 : -4} 10 Z`} transform={`translate(${index % 2 ? 3 : -3} ${length * t - 6})`} fill={MOSS} strokeWidth={1.8} />
    ))}
  </g>
);

/** 폭포가 떨어지는 절벽. 장소 좌표로 그리고 폭포는 x 990에서 1210 사이로 떨어진다 */
export const CliffWall = (
  <>
    <path d={`${CLIFF_TOPS[0]} L1210 280 ${CLIFF_TOPS[1].slice(10)} V620 H-80 Z`} fill={ROCK} />
    <path d="M-80 560 C160 548 400 570 700 556 C820 550 920 560 990 556 V620 H-80 Z M1210 554 C1400 546 1640 570 1900 558 C2060 552 2200 564 2280 560 V620 H1210 Z" fill={ROCK_DARK} stroke="none" fillOpacity={0.55} />
    <path
      d="M-80 440 C60 430 160 452 300 440 C420 430 520 410 640 420 C760 430 860 400 980 408 M1220 404 C1340 396 1440 420 1560 412 C1700 402 1800 436 1940 430 C2060 424 2180 444 2280 438 M-80 500 C80 490 200 510 360 498 C520 486 640 506 800 494 C880 488 940 496 990 492 M1210 490 C1300 484 1400 504 1540 494 C1700 482 1840 506 2000 496 C2120 488 2220 502 2280 498"
      strokeWidth={2.4}
      strokeOpacity={0.26}
    />
    <path
      d="M250 344 l-12 56 l16 44 l-8 50 M600 312 l10 66 l-14 44 M880 290 l-8 60 l12 62 l-6 80 M1330 292 l10 70 l-12 50 M1620 316 l-10 66 l14 50 l-8 60 M1960 340 l10 60 l-12 44 M110 452 l8 60 M430 436 l-8 64 M760 428 l8 70 M1460 420 l-8 76 M1800 440 l8 62 M2130 444 l-8 60"
      strokeWidth={2.2}
      strokeOpacity={0.22}
    />
    <path d="M300 470 c30 -6 60 -4 84 2 c-24 8 -60 8 -84 -2 Z M1640 450 c30 -6 60 -4 84 2 c-24 8 -60 8 -84 -2 Z M700 520 c26 -5 52 -3 72 2 c-20 7 -52 7 -72 -2 Z M1900 520 c26 -5 52 -3 72 2 c-20 7 -52 7 -72 -2 Z M90 404 c24 -5 48 -3 66 2 c-18 6 -48 6 -66 -2 Z" fill={MOSS} strokeWidth={2} />
    <path d="M990 280 C984 400 970 520 950 620 H1250 C1230 520 1216 400 1210 280 Z" fill={ROCK_DARK} stroke="none" />
    {CLIFF_TOPS.map(d => (
      <g key={d}>
        <path d={d} stroke={INK} strokeWidth={17} />
        <path d={d} stroke={LEAF} strokeWidth={11.6} />
      </g>
    ))}
    <Vine x={340} y={334} length={90} />
    <Vine x={812} y={290} length={120} />
    <Vine x={930} y={286} length={70} />
    <Vine x={1262} y={286} length={110} />
    <Vine x={1560} y={300} length={80} />
    <Vine x={1930} y={340} length={100} />
  </>
);

/** 떨어지는 물줄기의 바탕 */
export const FALLS_WATER = "#dff3fb";
export const FallsWater = (
  <>
    <path d="M1010 280 C1004 400 992 520 976 632 H1224 C1208 520 1196 400 1190 280 Z" fill={FALLS_WATER} stroke="none" />
    <path d="M1010 280 C1004 400 992 520 976 632 M1190 280 C1196 400 1208 520 1224 632" strokeWidth={2.6} strokeOpacity={0.5} />
  </>
);

export const FALLS_POOL = "#a8dfe8";

/** 폭포 아래 소. 가운데가 (0, 0)이다 */
export const FallsPool = ({ rx, ry }: { rx: number; ry: number }) => (
  <>
    <ellipse cx="0" cy="0" rx={rx} ry={ry} fill={FALLS_POOL} />
    <ellipse cx="0" cy={-ry * 0.5} rx={rx * 0.46} ry={ry * 0.3} fill="#ffffff" fillOpacity={0.7} stroke="none" />
    <path d={`M${-rx * 0.6} ${ry * 0.2} c14 -7 28 -7 42 0 M${rx * 0.3} ${ry * 0.34} c14 -7 28 -7 42 0 M${-rx * 0.14} ${ry * 0.58} c14 -7 28 -7 42 0`} stroke="#ffffff" strokeWidth={2.6} />
  </>
);

/** 돌탑. stage 0은 밑돌 하나고 3이면 다 쌓은 것이다 */
export const Cairn = ({ stage }: { stage: number }) => {
  const stones: readonly (readonly [y: number, rx: number, ry: number, color: string])[] = [
    [-10, 26, 11, STONE_DARK],
    [-28, 20, 9, STONE],
    [-43, 15, 7.5, STONE_DARK],
    [-55, 10, 6, STONE],
    [-64, 6, 4.4, "#e3e6ee"],
  ];
  return (
    <>
      {stones.slice(0, stage + 2).map(([y, rx, ry, color]) => (
        <ellipse key={y} cx={y % 4 === 0 ? 2 : -2} cy={y} rx={rx} ry={ry} fill={color} />
      ))}
    </>
  );
};

export const Frog = () => (
  <>
    <path d="M-22 0 C-30 -4 -30 -14 -20 -16 C-20 -30 20 -30 20 -16 C30 -14 30 -4 22 0 Z" fill={LEAF} />
    <circle cx="-11" cy="-27" r="7" fill={LEAF} />
    <circle cx="11" cy="-27" r="7" fill={LEAF} />
    <circle cx="-11" cy="-28" r="2.6" fill={INK} stroke="none" />
    <circle cx="11" cy="-28" r="2.6" fill={INK} stroke="none" />
    <path d="M-8 -14 C-3 -10 3 -10 8 -14" strokeWidth={2.2} />
    <circle cx="-17" cy="-15" r="3" fill="#f7b2c4" stroke="none" fillOpacity={0.8} />
    <circle cx="17" cy="-15" r="3" fill="#f7b2c4" stroke="none" fillOpacity={0.8} />
  </>
);

/** 산딸기 */
export const Berries = () => (
  <>
    <path d="M0 0 C-2 -12 -10 -18 -16 -20 M0 0 C2 -12 10 -20 14 -24" strokeWidth={2.4} stroke="#5f9a62" />
    <path d="M-4 -8 c-10 -4 -14 2 -12 8 c6 2 12 0 12 -8 Z" fill={LEAF} strokeWidth={2} />
    <circle cx="-17" cy="-23" r="6.4" fill={CORAL} strokeWidth={2.2} />
    <circle cx="15" cy="-27" r="6.4" fill={CORAL} strokeWidth={2.2} />
    <circle cx="-2" cy="-20" r="5.4" fill="#f08a7c" strokeWidth={2.2} />
  </>
);

/** 앉아 쉬는 너럭바위 */
export const FlatRock = () => (
  <>
    <path d="M-62 0 C-66 -16 -52 -24 -30 -24 L34 -26 C56 -26 68 -14 62 0 Z" fill={STONE} />
    <path d="M-40 -10 c10 -5 20 -5 30 0 M10 -12 c10 -4 20 -4 28 0" strokeWidth={2.2} strokeOpacity={0.4} />
    <path d="M-58 -4 c6 -8 14 -8 20 0 Z" fill={MOSS} strokeWidth={2} />
  </>
);

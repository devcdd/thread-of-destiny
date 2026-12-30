/**
 * 시장과 놀이공원에 놓는 그림 조각. venueArt.tsx와 같은 손그림 선으로 읽는다.
 * 조각마다 바닥에 닿는 가운데가 (0, 0)이고 위쪽이 음수다. 따로 움직이는 부분은 data-part에 이름과 축을 단다
 */

import { BloomHead } from "./venueArt";

const WOOD = "#c9966b";
const WOOD_LIGHT = "#dcae86";
const TRUNK = "#b98a62";
const LEAF = "#9ccf9a";
const LEAF_DARK = "#8cc68f";
const CREAM = "#fff6ec";
const STONE_LIGHT = "#d9dde6";
const CORAL = "#e8695a";
const PINK = "#f7b2c4";
const BLUE = "#8fb4e3";
const YELLOW = "#f6cf5f";
const LAVENDER = "#b9a4e6";
const MINT = "#a8dcc8";
const GLASS = "#cfe6f7";
const LIT = "#ffe08a";
const STEEL = "#6b6f7a";
const BUN = "#e8a96a";

const SCALLOPS = "c0 14 26 14 26 0 ".repeat(8);

/** 가게 지붕의 줄무늬 차양. 폭 208이고 기둥 위(-176)에 얹는다 */
const Awning = ({ color }: { color: string }) => (
  <>
    <path d="M-80 -90 V-176 M80 -90 V-176" strokeWidth={5} />
    <path d={`M-104 -176 ${SCALLOPS}Z`} fill={color} />
    <path d="M-104 -176 L104 -176 L94 -216 L-94 -216 Z" fill={color} />
    <path d="M-62 -216 L-66 -176 L-22 -176 L-21 -216 Z M21 -216 L22 -176 L66 -176 L62 -216 Z" fill={CREAM} strokeWidth={2.2} />
  </>
);

const bunPath = (x: number, y: number, k = 1) => `M${x - 13 * k} ${y} c${6 * k} ${-9 * k} ${20 * k} ${-9 * k} ${26 * k} 0 c${-6 * k} ${9 * k} ${-20 * k} ${9 * k} ${-26 * k} 0 Z M${x + 13 * k} ${y} l${8 * k} ${-6 * k} v${12 * k} Z`;

/** 붕어빵 수레. 김(bob)이 오른다 */
export const BunStall = () => (
  <>
    <circle cx="-56" cy="-14" r="14" fill={STEEL} />
    <circle cx="56" cy="-14" r="14" fill={STEEL} />
    <circle cx="-56" cy="-14" r="4" fill={STONE_LIGHT} strokeWidth={2} />
    <circle cx="56" cy="-14" r="4" fill={STONE_LIGHT} strokeWidth={2} />
    <path d="M-84 -20 L-84 -82 L84 -82 L84 -20 Z" fill={YELLOW} />
    <path d={bunPath(-4, -50, 1.7)} fill={BUN} strokeWidth={2.4} />
    <path d="M-17 -54 v-1" strokeWidth={3.4} />
    <path d="M-2 -60 c5 6 5 14 0 20 M9 -58 c4 5 4 11 0 16" strokeWidth={1.8} strokeOpacity={0.5} />
    <path d="M-92 -82 L92 -82 L92 -94 L-92 -94 Z" fill={WOOD_LIGHT} />
    {[-58, -24, 10].map(x => (
      <path key={x} d={bunPath(x, -100)} fill={BUN} strokeWidth={2} />
    ))}
    <path d="M48 -94 h36 v-9 h-36 Z" fill={STEEL} strokeWidth={2.2} />
    <g data-part="bob@66,-116" stroke="#aab4c2" strokeWidth={3}>
      <path d="M58 -110 c-5 -7 5 -11 0 -18 M74 -110 c-5 -7 5 -11 0 -18" />
    </g>
    <Awning color={CORAL} />
  </>
);

const BUCKET_BLOOMS = [PINK, YELLOW, CORAL, LAVENDER, CREAM] as const;

/** 꽃 양동이 하나. 밑이 (0, 0)이다 */
const FlowerBucket = ({ x, y, tint }: { x: number; y: number; tint: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M-10 -22 l-4 -18 M0 -22 v-22 M10 -22 l4 -18" stroke="#5f9a5c" strokeWidth={2.6} />
    <path d="M-12 -22 C-24 -26 -26 -36 -22 -42 C-14 -38 -8 -32 -6 -24 Z M12 -22 C24 -26 26 -36 22 -42 C14 -38 8 -32 6 -24 Z" fill={LEAF} strokeWidth={1.8} />
    {[-15, 15, 0].map((dx, index) => (
      <BloomHead key={dx} x={dx} y={dx === 0 ? -52 : -44} r={12} turn={dx * 2} color={BUCKET_BLOOMS[(tint + index) % BUCKET_BLOOMS.length]!} />
    ))}
    <path d="M-14 -24 L-11 0 L11 0 L14 -24 Z" fill={STONE_LIGHT} strokeWidth={2.4} />
  </g>
);

/** 꽃 가게 */
export const FlowerStall = () => (
  <>
    <path d="M-88 0 L-88 -60 L88 -60 L88 0 Z" fill={WOOD_LIGHT} />
    <path d="M-88 -30 h176 M-44 -60 v60 M0 -60 v60 M44 -60 v60" strokeWidth={2.2} strokeOpacity={0.4} />
    <path d="M-94 -60 L94 -60 L94 -72 L-94 -72 Z" fill={WOOD} />
    <FlowerBucket x={-58} y={-72} tint={0} />
    <FlowerBucket x={-18} y={-72} tint={2} />
    <FlowerBucket x={22} y={-72} tint={1} />
    <FlowerBucket x={62} y={-72} tint={3} />
    <FlowerBucket x={-108} y={0} tint={4} />
    <FlowerBucket x={110} y={0} tint={2} />
    <Awning color="#8cc68f" />
  </>
);

/** 사진 부스. 커튼(nod)이 살랑거리고, 밤에는 간판에 불이 들어온다 */
export const PhotoBooth = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-62 0 L-62 -186 C-62 -198 62 -198 62 -186 L62 0 Z" fill={PINK} />
    <path d="M-50 -150 h100 v-30 h-100 Z" fill={isLit ? LIT : CREAM} strokeWidth={2.4} />
    <path d="M-12 -158 c-4 -3 -6 -5 -6 -8 c0 -3 2 -4 4 -4 c1 0 2 1 2 2 c1 -1 2 -2 3 -2 c2 0 4 1 4 4 c0 3 -2 5 -7 8 Z" fill={CORAL} strokeWidth={1.8} />
    <path d="M6 -172 h22 v14 h-22 Z" fill={STEEL} strokeWidth={2} />
    <circle cx="17" cy="-165" r="4.4" fill={GLASS} strokeWidth={1.8} />
    <path d="M-50 0 L-50 -140 L50 -140 L50 0 Z" fill="#5b4a66" />
    <g data-part="nod@0,-140">
      <path d="M-50 -140 L6 -140 C10 -96 2 -50 10 0 L-50 0 Z" fill={CORAL} />
      <path d="M-34 -138 c4 44 0 90 4 136 M-14 -138 c4 44 0 90 6 136" strokeWidth={2.2} strokeOpacity={0.4} />
    </g>
    <path d="M24 -112 h20 v70 h-20 Z" fill={CREAM} strokeWidth={2.2} />
    <path d="M27 -106 h14 v16 h-14 Z M27 -86 h14 v16 h-14 Z M27 -66 h14 v16 h-14 Z" fill={GLASS} strokeWidth={1.6} />
    <path d="M-70 0 h140" strokeWidth={5} />
  </>
);

/** 인형 뽑기 기계의 몸통. 집게는 따로 움직여서 prop이 그린다. 유리창은 -160부터 -70까지다 */
export const ClawMachine = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-44 0 L-44 -168 C-44 -178 44 -178 44 -168 L44 0 Z" fill={LAVENDER} />
    <path d="M-36 -70 L-36 -160 L36 -160 L36 -70 Z" fill={isLit ? "#fff3c4" : GLASS} />
    <circle cx="-20" cy="-84" r="13" fill={PINK} strokeWidth={2.2} />
    <circle cx="6" cy="-82" r="15" fill={YELLOW} strokeWidth={2.2} />
    <circle cx="26" cy="-86" r="11" fill={MINT} strokeWidth={2.2} />
    <path d="M-25 -88 v-1 M-15 -88 v-1 M1 -86 v-1 M11 -86 v-1 M22 -89 v-1 M30 -89 v-1" strokeWidth={2.8} />
    <path d="M-30 -96 l-4 -8 M-10 -96 l4 -8 M-6 -96 l-4 -9 M18 -96 l4 -9" strokeWidth={2.4} />
    <path d="M-36 -70 L36 -70 L40 -58 L-40 -58 Z" fill={CREAM} strokeWidth={2.4} />
    <path d="M-14 -58 v-10" strokeWidth={3.4} />
    <circle cx="-14" cy="-70" r="5" fill={CORAL} strokeWidth={2} />
    <circle cx="14" cy="-64" r="4.4" fill={YELLOW} strokeWidth={2} />
    <path d="M-22 -40 h44 v26 h-44 Z" fill="#5b4a66" strokeWidth={2.4} />
    <path d="M-50 0 h100" strokeWidth={5} />
  </>
);

/** 둥근 탁자와 의자 둘. 의자는 가운데에서 56씩 떨어져 있다 */
export const StallTable = ({ cloth = CORAL }: { cloth?: string }) => (
  <>
    {[-56, 56].map(x => (
      <g key={x} transform={`translate(${x} 2)`}>
        <path d="M-12 0 L-10 -20 M12 0 L10 -20" strokeWidth={3.6} />
        <ellipse cx="0" cy="-22" rx="20" ry="7" fill={WOOD_LIGHT} strokeWidth={2.6} />
      </g>
    ))}
    <path d="M-5 0 L-4 -48 L4 -48 L5 0 Z" fill={TRUNK} />
    <path d="M-18 0 h36" strokeWidth={4.4} />
    <path d="M-40 -52 C-40 -30 40 -30 40 -52 Z" fill={cloth} />
    <ellipse cx="0" cy="-52" rx="40" ry="12" fill={CREAM} />
    <path d="M-14 -54 l-2 -15 h12 l-2 15 Z" fill={GLASS} strokeWidth={2} />
    <path d="M8 -52 c0 -8 16 -8 16 0 Z" fill={BUN} strokeWidth={2} />
  </>
);

/** 줄에 매단 등 다섯 개. 양쪽 장대 밑 사이의 가운데가 (0, 0)이고 폭은 300이다 */
export const LanternLine = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-150 0 V-300 M150 0 V-300" strokeWidth={5} />
    <path d="M-150 -296 C-80 -262 80 -262 150 -296" strokeWidth={2.4} />
    {[-100, -50, 0, 50, 100].map((x, index) => {
      const y = -271 + Math.abs(x) * 0.13;
      const tint = isLit ? LIT : [CORAL, YELLOW, PINK][index % 3]!;
      return (
        <g key={x} data-part={`hang@${x},${y}`}>
          <path d={`M${x} ${y} v8`} strokeWidth={2} />
          <ellipse cx={x} cy={y + 20} rx="10" ry="12" fill={tint} strokeWidth={2.4} />
          <path d={`M${x - 5} ${y + 9} h10 M${x - 5} ${y + 31} h10`} strokeWidth={2.6} />
        </g>
      );
    })}
  </>
);

/** 나무 상자를 쌓아 둔 것 */
export const Crates = () => (
  <>
    <path d="M-44 0 L-44 -40 L4 -40 L4 0 Z" fill={WOOD_LIGHT} />
    <path d="M-44 -20 h48 M-28 -40 v40 M-12 -40 v40" strokeWidth={2} strokeOpacity={0.45} />
    <path d="M8 0 L8 -34 L50 -34 L50 0 Z" fill={WOOD} />
    <path d="M8 -17 h42 M22 -34 v34 M36 -34 v34" strokeWidth={2} strokeOpacity={0.45} />
    <path d="M-26 -40 L-26 -72 L16 -72 L16 -40 Z" fill={WOOD} />
    <path d="M-26 -56 h42 M-12 -72 v32 M2 -72 v32" strokeWidth={2} strokeOpacity={0.45} />
    <circle cx="-8" cy="-78" r="8" fill={CORAL} strokeWidth={2.2} />
    <circle cx="6" cy="-80" r="8" fill={YELLOW} strokeWidth={2.2} />
    <circle cx="26" cy="-40" r="7" fill="#f6a94a" strokeWidth={2.2} />
    <circle cx="38" cy="-41" r="7" fill="#f6a94a" strokeWidth={2.2} />
  </>
);

/** 꽃을 심은 나무 화분 */
export const Planter = ({ k = 1, leaf = LEAF_DARK }: { k?: number; leaf?: string }) => (
  <g transform={`scale(${k})`} strokeWidth={3 / k}>
    <path d="M-46 -36 C-58 -62 -38 -84 -14 -76 C-6 -98 32 -96 38 -72 C60 -72 64 -46 48 -36 Z" fill={leaf} data-mat="leaf" />
    <BloomHead x={-25} y={-56} r={11} color={PINK} turn={-12} />
    <BloomHead x={6} y={-72} r={11} color={CREAM} turn={8} />
    <BloomHead x={33} y={-54} r={11} color={YELLOW} turn={20} />
    <BloomHead x={4} y={-47} r={9} color={CORAL} turn={30} />
    <path d="M-52 -38 L-46 0 L46 0 L52 -38 Z" fill={WOOD} />
    <path d="M-50 -24 h100" strokeWidth={2.2 / k} strokeOpacity={0.45} />
  </g>
);

const TOWN_WALLS = ["#fbe3d6", "#e4eefb", "#fdf3e6", "#e3f4ec", "#ece6f8", "#fff4cc"] as const;
const TOWN_ROOFS = [CORAL, BLUE, "#c98f76", LEAF_DARK, LAVENDER, "#e3b9a0"] as const;
const TOWN_HOUSES = [130, 96, 150, 110, 136, 90, 144, 104, 126, 98] as const;

const FAR_WALL = "#dfe4f2";
const FAR_ROOF = "#c3c8e4";

/** 창 하나. 흰 창틀에 창살이 있고 hasBox면 꽃 상자가 달린다 */
const TownWindow = ({ x, y, isOn, hasBox = false }: { x: number; y: number; isOn: boolean; hasBox?: boolean }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M-4 -4 h42 v40 h-42 Z" fill={CREAM} strokeWidth={2} />
    <path d="M0 0 h34 v32 h-34 Z" fill={isOn ? LIT : GLASS} strokeWidth={1.8} />
    <path d="M17 0 v32 M0 15 h34" stroke={CREAM} strokeWidth={3} />
    {hasBox && (
      <>
        {[2, 12, 22, 32].map((dx, index) => (
          <circle key={dx} cx={dx} cy={33} r="6.4" fill={[PINK, LEAF, YELLOW, LEAF_DARK][index]} strokeWidth={1.6} />
        ))}
        <path d="M-7 35 h48 v9 h-48 Z" fill={WOOD} strokeWidth={2} />
      </>
    )}
  </g>
);

/** 멀리 보이는 가게와 집들. 폭 1660으로 이어 붙는다. 뒤에는 흐린 지붕과 시계탑이 서고, 밤에는 창에 불이 켜진다 */
export const TownRow = ({ isLit }: { isLit: boolean }) => (
  <>
    {Array.from({ length: 12 }, (_, index) => {
      const [x, top] = [-70 + index * 150, 392 - ((index * 47) % 54)];
      return (
        <g key={index} strokeOpacity={0.35} strokeWidth={2}>
          <path d={`M${x} 566 V${top} H${x + 118} V566 Z`} fill={FAR_WALL} />
          <path d={`M${x - 10} ${top} L${x + 59} ${top - 44} L${x + 128} ${top} Z`} fill={FAR_ROOF} />
          <path d={`M${x + 48} ${top + 12} h22 v20 h-22 Z`} fill={isLit && index % 2 === 0 ? LIT : "#cfd8ee"} />
        </g>
      );
    })}
    <g strokeWidth={2.2}>
      <path d="M742 566 V312 H818 V566 Z" fill="#f1e3da" />
      <path d="M732 312 h96 v-12 h-96 Z" fill={CREAM} />
      <path d="M734 300 L780 226 L826 300 Z" fill={CORAL} data-mat="roof" />
      <path d="M780 226 v-20" strokeWidth={3} />
      <circle cx="780" cy="204" r="5" fill={YELLOW} />
      <circle cx="780" cy="344" r="24" fill={isLit ? LIT : CREAM} />
      <path d="M780 344 v-15 M780 344 l10 6" strokeWidth={3} />
    </g>
    {TOWN_HOUSES.map((height, index) => {
      const x = -40 + index * 174;
      const top = 566 - height;
      const roof = TOWN_ROOFS[index % TOWN_ROOFS.length]!;
      const isFlat = index % 3 === 1;
      const isTall = height > 120;
      return (
        <g key={index}>
          {!isFlat && index % 2 === 0 && <path d={`M${x + 118} ${top - 14} v-42 h20 v42 Z`} fill="#d99a80" strokeWidth={2.2} />}
          <path d={`M${x} 566 V${top} H${x + 166} V566 Z`} fill={TOWN_WALLS[index % TOWN_WALLS.length]} strokeWidth={2.6} />
          {isFlat ? (
            <>
              <path d={`M${x - 6} ${top} h178 v-14 h-178 Z`} fill={roof} strokeWidth={2.6} />
              <path d={`M${x + 42} ${top - 14} v-20 h82 v20 Z`} fill={CREAM} strokeWidth={2.2} />
              <path d={`M${x + 54} ${top - 24} h58`} stroke={roof} strokeWidth={5} />
            </>
          ) : (
            <path d={`M${x - 12} ${top + 4} L${x + 83} ${top - 54} L${x + 178} ${top + 4} Z`} fill={roof} strokeWidth={2.6} data-mat="roof" />
          )}
          {[26, 106].map(dx => (
            <TownWindow key={dx} x={x + dx} y={top + 18} isOn={isLit && (index + dx) % 3 !== 0} hasBox={isTall} />
          ))}
          <path d={`M${x + 66} 566 v-46 c0 -12 34 -12 34 0 v46 Z`} fill={isTall ? WOOD : roof} strokeWidth={2.4} />
          <circle cx={x + 92} cy={544} r="2.6" fill={YELLOW} strokeWidth={1.4} />
          {!isTall && <path d={`M${x + 50} 524 h66 l8 16 h-82 Z`} fill={CREAM} strokeWidth={2.2} />}
          {!isTall && <path d={`M${x + 61} 524 h13 l-1 16 h-16 Z M${x + 87} 524 h13 l4 16 h-16 Z`} fill={roof} strokeWidth={1.8} />}
        </g>
      );
    })}
    {TOWN_HOUSES.map((_, index) => (
      <path key={index} d={`M${index * 174 - 66} 568 c-8 -22 10 -36 26 -28 c8 -16 34 -12 36 6 c18 0 20 18 8 22 Z`} fill={index % 2 ? LEAF : LEAF_DARK} strokeWidth={2.2} data-mat="leaf" />
    ))}
  </>
);


export const WHEEL_RADIUS = 216;
/** 관람차 바퀴의 가운데가 바닥에서 떨어진 높이 */
export const WHEEL_HUB = 300;
export const WHEEL_CARS = 8;

/** 관람차의 다리. 바퀴와 칸은 따로 돌려서 WheelRim과 WheelCar로 그린다 */
export const WheelLegs = () => (
  <>
    <path d={`M-150 0 L-8 ${-WHEEL_HUB} L8 ${-WHEEL_HUB} L-128 0 Z M150 0 L8 ${-WHEEL_HUB} L-8 ${-WHEEL_HUB} L128 0 Z`} fill={STONE_LIGHT} />
    <path d="M-104 -80 h208" strokeWidth={5} />
    <path d="M-176 0 h352" strokeWidth={6} />
    <path d="M-60 0 L-60 -40 L60 -40 L60 0 Z" fill={PINK} />
    <path d="M-66 -40 L66 -40 L58 -56 L-58 -56 Z" fill={CORAL} strokeWidth={2.4} />
    <path d="M-16 0 v-28 h32 v28" fill={CREAM} strokeWidth={2.4} />
  </>
);

/** 관람차 바퀴. 가운데가 (0, 0)이다 */
export const WheelRim = () => (
  <>
    <circle cx="0" cy="0" r={WHEEL_RADIUS} strokeWidth={7} stroke="#2d2b28" />
    <circle cx="0" cy="0" r={WHEEL_RADIUS} strokeWidth={3} stroke={CREAM} />
    <circle cx="0" cy="0" r={WHEEL_RADIUS - 40} strokeWidth={2.4} />
    {Array.from({ length: WHEEL_CARS }, (_, index) => {
      const angle = (index / WHEEL_CARS) * Math.PI * 2;
      return <path key={index} d={`M0 0 L${Math.cos(angle) * WHEEL_RADIUS} ${Math.sin(angle) * WHEEL_RADIUS}`} strokeWidth={3} />;
    })}
    <circle cx="0" cy="0" r="26" fill={YELLOW} />
    <path d="M0 -14 l4 9 l10 1 l-8 6 l3 10 l-9 -6 l-9 6 l3 -10 l-8 -6 l10 -1 Z" fill={CREAM} strokeWidth={2} />
  </>
);

/** 관람차 한 칸. 바퀴에 매단 곳이 (0, 0)이다 */
export const WheelCar = ({ color }: { color: string }) => (
  <>
    <path d="M0 0 v10" strokeWidth={3} />
    <path d="M-24 12 C-22 2 22 2 24 12 Z" fill={color} strokeWidth={2.6} />
    <path d="M-22 12 L-20 46 C-10 52 10 52 20 46 L22 12 Z" fill={CREAM} strokeWidth={2.6} />
    <path d="M-13 18 h26 v14 h-26 Z" fill={GLASS} strokeWidth={2} />
    <path d="M-21 38 C-10 42 10 42 21 38" stroke={color} strokeWidth={5} />
  </>
);

/** 회전목마의 발판. 가운데가 (0, 0)이고 말은 따로 돌려서 그린다 */
export const CarouselBase = () => (
  <>
    <path d="M-150 0 C-150 44 150 44 150 0 L150 14 C150 58 -150 58 -150 14 Z" fill={PINK} />
    <ellipse cx="0" cy="0" rx="150" ry="38" fill={CREAM} />
    <ellipse cx="0" cy="0" rx="118" ry="28" strokeWidth={2.2} strokeOpacity={0.35} />
    <path d="M-120 44 v12 M-60 54 v12 M0 58 v12 M60 54 v12 M120 44 v12" stroke={CREAM} strokeWidth={5} strokeOpacity={0.8} />
  </>
);

/** 회전목마의 기둥. 발판 가운데가 (0, 0)이다 */
export const CarouselPole = () => (
  <>
    <path d="M-22 6 L-18 -196 L18 -196 L22 6 Z" fill={YELLOW} />
    <path d="M-20 -150 h40 M-21 -100 h42 M-21 -50 h42" stroke={CORAL} strokeWidth={6} />
    <path d="M-9 -138 h18 v26 h-18 Z M-9 -88 h18 v26 h-18 Z" fill={GLASS} strokeWidth={2} />
  </>
);

/** 회전목마의 지붕. 발판 가운데가 (0, 0)이다. 밤에는 처마의 전구가 켜진다 */
export const CarouselTop = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M0 -318 v-30" strokeWidth={3.4} />
    <path data-part="flutter@0,-348" d="M0 -348 L30 -338 L0 -328 Z" fill={CORAL} strokeWidth={2.4} />
    <path d="M-176 -214 C-110 -262 -50 -300 0 -320 C50 -300 110 -262 176 -214 C110 -228 -110 -228 -176 -214 Z" fill={CORAL} />
    <path d="M0 -320 L-122 -220 Q-84 -223 -44 -224 Z M0 -320 L122 -220 Q84 -223 44 -224 Z" fill={CREAM} strokeWidth={2.2} />
    <path d="M-176 -214 C-110 -228 110 -228 176 -214 L170 -190 C150 -180 134 -184 128 -196 C116 -180 96 -180 86 -198 C74 -180 54 -182 44 -200 C30 -182 12 -182 0 -200 C-12 -182 -30 -182 -44 -200 C-54 -182 -74 -180 -86 -198 C-96 -180 -116 -180 -128 -196 C-134 -184 -150 -180 -170 -190 Z" fill={YELLOW} />
    {[-150, -106, -64, -22, 22, 64, 106, 150].map(x => (
      <circle key={x} cx={x} cy={-207 - (1 - Math.abs(x) / 176) * 10} r="5.6" fill={isLit ? "#fff3c4" : CREAM} strokeWidth={2} />
    ))}
  </>
);

/** 회전목마의 말. 발판에 닿는 장대 밑이 (0, 0)이고 오른쪽을 본다 */
export const CarouselHorse = ({ saddle }: { saddle: string }) => (
  <>
    <path d="M0 0 V-206" strokeWidth={4} stroke="#2d2b28" />
    <path d="M0 0 V-206" strokeWidth={1.8} stroke={YELLOW} />
    <path d="M-30 -26 l-6 20 M-16 -24 l2 20 M18 -24 l8 18 M30 -28 l12 14" strokeWidth={6} stroke="#2d2b28" />
    <path d="M-30 -26 l-6 20 M-16 -24 l2 20 M18 -24 l8 18 M30 -28 l12 14" strokeWidth={3} stroke={CREAM} />
    <path d="M-38 -46 C-44 -30 -30 -20 -10 -22 L22 -22 C40 -22 44 -36 38 -48 C36 -60 40 -70 48 -78 L36 -90 C22 -80 18 -66 16 -56 L-22 -56 C-32 -56 -38 -52 -38 -46 Z" fill={CREAM} />
    <path d="M36 -90 C40 -100 54 -98 56 -86 L64 -72 C64 -66 58 -64 54 -68 L48 -78 Z" fill={CREAM} />
    <path d="M40 -98 l2 -10 l6 8" fill={CREAM} strokeWidth={2.4} />
    <path d="M50 -84 v-1" strokeWidth={3.2} />
    <path d="M34 -90 C24 -86 18 -74 16 -60" stroke={saddle} strokeWidth={6} />
    <path d="M-38 -48 C-52 -46 -54 -30 -48 -20" stroke={saddle} strokeWidth={6} />
    <path d="M-14 -58 C-12 -38 12 -38 14 -58 Z" fill={saddle} strokeWidth={2.4} />
    <path d="M-10 -58 h20" stroke={YELLOW} strokeWidth={4} />
  </>
);

/** 힘자랑 기계의 기둥. 추(puck)는 따로 올려서 그린다. 밑이 (0, 0)이고 눈금은 -40부터 -230까지다 */
export const Striker = () => (
  <>
    <path d="M-40 0 C-40 -16 40 -16 40 0 Z" fill={STEEL} />
    <path d="M-20 -10 L-18 -240 L18 -240 L20 -10 Z" fill={CREAM} />
    <path d="M-18 -200 h36 M-18 -160 h36 M-18 -120 h36 M-18 -80 h36 M-19 -40 h38" strokeWidth={2} strokeOpacity={0.45} />
    <path d="M-18 -240 L-18 -196 L18 -196 L18 -240 Z" fill={CORAL} strokeWidth={2.4} />
    <path d="M-18 -196 L-18 -120 L18 -120 L18 -196 Z" fill={YELLOW} strokeWidth={2.4} fillOpacity={0.7} />
    <path d="M0 -236 V-40" strokeWidth={2.4} />
    <path d="M-26 -240 C-22 -262 22 -262 26 -240 Z" fill={STONE_LIGHT} />
    <circle cx="0" cy="-268" r="15" fill={YELLOW} />
    <path d="M-6 -272 c2 -5 8 -6 11 -2" stroke={CREAM} strokeWidth={2.4} />
    <path d="M44 -4 L74 -30" strokeWidth={5} />
    <path d="M62 -44 l22 12 l-10 16 l-22 -12 Z" fill={WOOD} strokeWidth={2.6} />
  </>
);

/** 솜사탕 수레 */
export const CandyCart = () => (
  <>
    <circle cx="-40" cy="-16" r="16" fill={CREAM} />
    <circle cx="40" cy="-16" r="16" fill={CREAM} />
    <path d="M-40 -32 v32 M-56 -16 h32 M40 -32 v32 M24 -16 h32" strokeWidth={2} />
    <path d="M-58 -26 L-58 -76 L58 -76 L58 -26 Z" fill={BLUE} />
    <path d="M-40 -76 L-40 -26 M-10 -76 v50 M20 -76 v50 M48 -76 v50" stroke={CREAM} strokeWidth={7} strokeOpacity={0.85} />
    <path d="M-64 -76 L64 -76 L64 -86 L-64 -86 Z" fill={WOOD_LIGHT} />
    {[
      [-38, PINK],
      [0, "#bfe3f5"],
      [38, YELLOW],
    ].map(([x, color]) => (
      <g key={x} transform={`translate(${x} -86)`}>
        <path d="M-4 0 L0 -24 L4 0 Z" fill={CREAM} strokeWidth={2} />
        <path d="M-16 -30 C-24 -44 -10 -58 2 -52 C12 -62 26 -48 18 -36 C24 -26 6 -18 0 -24 C-8 -18 -20 -22 -16 -30 Z" fill={color as string} strokeWidth={2.4} />
      </g>
    ))}
    <path d="M-56 -86 V-158 M56 -86 V-158" strokeWidth={4} />
    <path d="M-72 -158 C-40 -184 40 -184 72 -158 Z" fill={PINK} />
    <path d="M-30 -176 L-36 -158 L-8 -158 L-8 -179 Z M30 -176 L36 -158 L8 -158 L8 -179 Z" fill={CREAM} strokeWidth={2.2} />
  </>
);

/** 풍선 한 개. 매듭이 (0, 0)이다 */
export const Balloon = ({ color }: { color: string }) => (
  <>
    <path d="M0 -4 C-22 -14 -22 -52 0 -54 C22 -52 22 -14 0 -4 Z" fill={color} strokeWidth={2.6} />
    <path d="M-4 0 L0 -5 L4 0 Z" fill={color} strokeWidth={2} />
    <path d="M-9 -40 c1 -5 4 -8 8 -9" stroke="#ffffff" strokeWidth={2.4} strokeOpacity={0.8} />
  </>
);

export const BALLOON_COLORS = [CORAL, YELLOW, BLUE, PINK, MINT, LAVENDER] as const;

/** 풍선 장수의 수레. 풍선 다발(nod)이 흔들린다 */
export const BalloonCart = () => (
  <>
    <path d="M-4 0 L-3 -84 L3 -84 L4 0 Z" fill={TRUNK} />
    <path d="M-26 0 h52" strokeWidth={5} />
    <path d="M-22 0 L-22 -34 L22 -34 L22 0 Z" fill={MINT} />
    <path d="M-22 -18 h44" stroke={CREAM} strokeWidth={5} strokeOpacity={0.8} />
    <g data-part="nod@0,-84">
      <path d="M0 -84 L-46 -150 M0 -84 L-18 -176 M0 -84 L14 -186 M0 -84 L44 -160 M0 -84 L62 -128" strokeWidth={1.8} />
      {[
        [-46, -150, 0],
        [62, -128, 3],
        [44, -160, 2],
        [-18, -176, 1],
        [14, -186, 4],
      ].map(([x, y, tint]) => (
        <g key={tint} transform={`translate(${x} ${y})`}>
          <Balloon color={BALLOON_COLORS[tint!]!} />
        </g>
      ))}
    </g>
  </>
);

/** 줄에 매단 세모 깃발. 양쪽 장대 밑 사이의 가운데가 (0, 0)이고 폭은 320이다 */
export const Bunting = () => (
  <>
    <path d="M-160 0 V-236 M160 0 V-236" strokeWidth={5} />
    <circle cx="-160" cy="-242" r="7" fill={YELLOW} strokeWidth={2.4} />
    <circle cx="160" cy="-242" r="7" fill={YELLOW} strokeWidth={2.4} />
    <path d="M-160 -232 C-80 -196 80 -196 160 -232" strokeWidth={2.4} />
    {[-128, -90, -52, -14, 24, 62, 100, 138].map((x, index) => {
      const y = -232 + (1 - (x / 160) ** 2) * 27;
      return <path key={x} data-part={`flutter@${x},${y}`} d={`M${x - 13} ${y} L${x + 13} ${y} L${x} ${y + 26} Z`} fill={BALLOON_COLORS[index % BALLOON_COLORS.length]} strokeWidth={2.2} />;
    })}
  </>
);

/** 표 파는 곳 */
export const TicketBooth = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-52 0 L-52 -120 L52 -120 L52 0 Z" fill={CREAM} />
    <path d="M-52 -40 h104" strokeWidth={2.2} strokeOpacity={0.4} />
    <path d="M-34 -104 h68 v50 h-68 Z" fill={isLit ? LIT : GLASS} strokeWidth={2.6} />
    <path d="M-40 -54 h80 v10 h-80 Z" fill={WOOD_LIGHT} strokeWidth={2.4} />
    <path d="M-66 -120 C-40 -168 40 -168 66 -120 Z" fill={CORAL} />
    <path d="M-22 -150 C-28 -140 -30 -130 -30 -120 L-8 -120 L-8 -156 Z M22 -150 C28 -140 30 -130 30 -120 L8 -120 L8 -156 Z" fill={CREAM} strokeWidth={2.2} />
    <path d="M0 -156 v-18" strokeWidth={3} />
    <path data-part="flutter@0,-174" d="M0 -174 L22 -166 L0 -158 Z" fill={YELLOW} strokeWidth={2.2} />
    <path d="M-16 -30 h32 v16 h-32 Z" fill={YELLOW} strokeWidth={2.2} />
    <path d="M-8 -22 h16" strokeWidth={2} />
  </>
);

const COASTER = "M-20 520 C40 440 100 380 150 398 C210 420 220 500 300 520 C380 540 420 470 480 462 C540 410 600 380 640 420 C690 470 720 530 780 548";
/** 레일이 지나는 높이에 맞춘 기둥 자리 */
const COASTER_LEGS = [[20, 474], [68, 422], [116, 396], [164, 402], [212, 458], [260, 500], [330, 526], [420, 496], [470, 464], [530, 424], [590, 398], [640, 420], [690, 474], [736, 526]] as const;

/** 성의 탑 하나. 꼭대기에 뾰족한 지붕과 깃발이 있다 */
const CastleTower = ({ x, top, half, roof }: { x: number; top: number; half: number; roof: string }) => (
  <g strokeWidth={2.2}>
    <path d={`M${x - half} 566 V${top} H${x + half} V566 Z`} fill="#f4ecf8" />
    <path d={`M${x - half - 5} ${top + 10} v-14 h${half * 2 + 10} v14 Z`} fill="#fffaff" />
    <path d={`M${x - half - 7} ${top - 4} L${x} ${top - 4 - half * 2.7} L${x + half + 7} ${top - 4} Z`} fill={roof} data-mat="roof" />
    <path d={`M${x} ${top - 4 - half * 2.7} v-20`} strokeWidth={2.6} />
    <path d={`M${x} ${top - 24 - half * 2.7} l18 6 l-18 7 Z`} fill={YELLOW} strokeWidth={1.8} />
    <path d={`M${x - 6} ${top + 48} v-14 c0 -9 12 -9 12 0 v14 Z`} fill="#a9b8e4" strokeWidth={1.8} />
  </g>
);

/** 멀리 보이는 청룡열차와 성, 천막 */
export const FairSkyline = () => (
  <>
    <path d={COASTER_LEGS.map(([x, y]) => `M${x} 566 V${y}`).join(" ")} stroke="#d6d0ea" strokeWidth={5} />
    <path d={COASTER_LEGS.slice(1).map(([x, y], index) => `M${COASTER_LEGS[index]![0]} 562 L${x} ${Math.max(y, COASTER_LEGS[index]![1]) + 12}`).join(" ")} stroke="#e2ddf1" strokeWidth={3} />
    <path d={COASTER} stroke="#8f7cc4" strokeWidth={11} />
    <path d={COASTER} transform="translate(0 -2.5)" stroke="#d3c4f6" strokeWidth={5} />
    {[[556, 404, -34], [584, 390, -18], [613, 389, 14]].map(([x, y, turn], index) => (
      <g key={x} transform={`translate(${x} ${y}) rotate(${turn})`} strokeWidth={2}>
        <path d="M-14 0 C-15 -16 -11 -17 -2 -16 L13 -14 C16 -8 15 -2 13 0 Z" fill={[CORAL, YELLOW, BLUE][index]} />
        <circle cx="0" cy="-20" r="5.5" fill="#ffe3cf" />
      </g>
    ))}
    <CastleTower x={926} top={428} half={22} roof={BLUE} />
    <CastleTower x={1074} top={428} half={22} roof={BLUE} />
    <CastleTower x={962} top={380} half={24} roof={PINK} />
    <CastleTower x={1038} top={380} half={24} roof={PINK} />
    <CastleTower x={1000} top={330} half={28} roof={CORAL} />
    <path d="M904 566 V476 h14 v-14 h16 v14 h14 v-14 h16 v14 h16 v-14 h16 v14 h16 v-14 h16 v14 h16 v-14 h16 v14 h16 v-14 h16 v14 h14 V566 Z" fill="#fbf5fd" strokeWidth={2.4} />
    <path d="M974 566 v-44 c0 -30 52 -30 52 0 v44 Z" fill={WOOD} strokeWidth={2.4} />
    {[
      [840, MINT],
      [1190, CORAL],
      [1330, BLUE],
    ].map(([x, color]) => (
      <g key={x} transform={`translate(${x} 566)`}>
        <path d="M-60 0 L-60 -50 L60 -50 L60 0 Z" fill={CREAM} strokeWidth={2.4} />
        <path d="M-60 -50 h24 v50 h-24 Z M-12 -50 h24 v50 h-24 Z M36 -50 h24 v50 h-24 Z" fill={color as string} strokeWidth={0} />
        <path d="M-72 -50 C-40 -70 -14 -92 0 -116 C14 -92 40 -70 72 -50 Z" fill={color as string} strokeWidth={2.4} />
        <path d="M0 -116 C-8 -92 -18 -70 -26 -50 L26 -50 C18 -70 8 -92 0 -116 Z" fill={CREAM} strokeWidth={1.8} />
        <path d="M-72 -50 c0 12 18 12 18 0 c0 12 18 12 18 0 c0 12 18 12 18 0 c0 12 18 12 18 0 c0 12 18 12 18 0 c0 12 18 12 18 0 c0 12 18 12 18 0 c0 12 18 12 18 0 Z" fill={YELLOW} strokeWidth={1.8} />
        <path d="M0 -116 v-18" strokeWidth={2.6} />
        <path d="M0 -134 L18 -128 L0 -121 Z" fill={YELLOW} strokeWidth={1.8} />
        <path d="M-12 0 v-28 c0 -12 24 -12 24 0 v28" fill="#5b4a66" strokeWidth={2} />
      </g>
    ))}
    {Array.from({ length: 15 }, (_, index) => (
      <path key={index} d={`M${index * 116 - 74} 570 c-10 -24 10 -40 28 -30 c8 -18 38 -14 40 6 c20 0 22 20 8 24 Z`} fill={index % 2 ? LEAF : LEAF_DARK} strokeWidth={2.2} data-mat="leaf" />
    ))}
  </>
);


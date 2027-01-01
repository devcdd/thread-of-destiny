/**
 * 시장과 놀이공원에 놓는 그림 조각. venueArt.tsx와 같은 손그림 선으로 읽는다.
 * 조각마다 바닥에 닿는 가운데가 (0, 0)이고 위쪽이 음수다. 따로 움직이는 부분은 data-part에 이름과 축을 단다
 */

import { BloomHead } from "./venueArt";
import { Blush, Eye, Eyes } from "./venueArtCritters";
import { sized } from "./sized";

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
const BUN = "#e8a96a";

/** 차양의 줄무늬와 그 아래 늘어진 물결. 같은 번호끼리 색이 이어진다 */
const AWNING_BANDS = Array.from({ length: 8 }, (_, index) => {
  const [top, low] = [-94 + index * 23.5, -104 + index * 26];
  return { roof: `M${top} -218 L${top + 23.5} -218 L${low + 26} -178 L${low} -178 Z`, drop: `M${low} -180 h26 v11 c0 13 -26 13 -26 0 Z` };
});

/** 가게 지붕의 줄무늬 차양. 폭 208이고 기둥 위(-176)에 얹는다 */
const Awning = ({ color }: { color: string }) => (
  <>
    <path d="M-80 -90 V-176 M80 -90 V-176" strokeWidth={8} />
    <path d="M-80 -90 V-176 M80 -90 V-176" stroke="#f3dcbd" strokeWidth={5} />
    {AWNING_BANDS.map(({ roof, drop }, index) => (
      <g key={roof} fill={index % 2 ? "#fff2dd" : color} strokeWidth={2}>
        <path d={drop} />
        <path d={roof} />
      </g>
    ))}
    <path d="M-95 -219 C-50 -223 50 -223 95 -219" strokeWidth={9} />
    <path d="M-95 -219 C-50 -223 50 -223 95 -219" stroke={color} strokeWidth={6} />
  </>
);


/** 붕어빵 수레. 김(bob)이 오른다 */
const Bun = ({ x, y, k = 1 }: { x: number; y: number; k?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`} strokeWidth={1.8 / k}>
    <path d="M-15 0 C-12 -9 6 -10 12 -2 C15 -6 20 -8 22 -7 C20.6 -3 20.6 3 22 7 C20 8 15 6 12 2 C6 10 -12 9 -15 0 Z" fill={BUN} />
    <path d="M-1 -4 c2 2.4 2 5.6 0 8 M5 -3.6 c1.6 2 1.6 5 0 7.2" stroke="#b8743c" strokeWidth={1.3} />
    <path d="M-10 -5 C-6 -7 0 -7.6 4 -6" stroke="#ffd9a6" strokeWidth={1.8} />
    <Eye x={-8} y={-1} r={1.5} />
  </g>
);

export const BunStall = () => (
  <>
    {[-56, 56].map(x => (
      <g key={x}>
        <circle cx={x} cy="-15" r="15" fill="#8d5f3f" />
        <circle cx={x} cy="-15" r="9.6" fill="#f3dcbd" strokeWidth={1.8} />
        <path d={`M${x} -24 v18 M${x - 9} -15 h18`} stroke="#8d5f3f" strokeWidth={2.4} />
        <circle cx={x} cy="-15" r="3.4" fill={GOLD} strokeWidth={1.4} />
      </g>
    ))}
    <path d="M-86 -24 C-87 -40 -87 -66 -85 -84 L85 -84 C87 -66 87 -40 86 -24 C40 -20 -40 -20 -86 -24 Z" fill={YELLOW} />
    <path d="M-85 -33 C-40 -29 40 -29 85 -33" stroke={CORAL} strokeWidth={5} />
    <path d="M-46 -54 C-46 -76 46 -76 46 -54 C46 -33 -46 -33 -46 -54 Z" fill="#fff2dd" strokeWidth={2} />
    <Bun x={-4} y={-54} k={1.9} />
    <ellipse cx="-14" cy="-49.6" rx="2.6" ry="1.7" fill="#f58f80" fillOpacity={0.7} stroke="none" />
    <path d="M-70 -62 c-4 -3 -6 -5 -6 -7.6 c0 -2 1.4 -3 2.8 -3 c1.6 0 2.6 .8 3.2 2 c.6 -1.2 1.6 -2 3.2 -2 c1.4 0 2.8 1 2.8 3 c0 2.6 -2 4.6 -6 7.6 Z M68 -62 c-4 -3 -6 -5 -6 -7.6 c0 -2 1.4 -3 2.8 -3 c1.6 0 2.6 .8 3.2 2 c.6 -1.2 1.6 -2 3.2 -2 c1.4 0 2.8 1 2.8 3 c0 2.6 -2 4.6 -6 7.6 Z" fill={CORAL} strokeWidth={1.4} />
    <path d="M-93 -84 L93 -84 L91 -96 L-91 -96 Z" fill={WOOD_LIGHT} />
    {[-62, -30, 2].map(x => (
      <Bun key={x} x={x} y={-103} k={1.05} />
    ))}
    <path d="M44 -96 L42 -108 L86 -108 L84 -96 Z" fill="#5d616c" strokeWidth={2} />
    <path d="M46 -108 C50 -114 60 -114 64 -108 M64 -108 C68 -114 78 -114 82 -108" fill={BUN} strokeWidth={1.6} />
    <g data-part="bob@66,-122" stroke="#aab4c2" strokeWidth={3}>
      <path d="M58 -118 c-5 -7 5 -11 0 -18 M74 -118 c-5 -7 5 -11 0 -18" />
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
    <path d="M-88 0 L-88 -60 L88 -60 L88 0 Z" fill="#b98a62" />
    {[-86, -51.5, -17, 17.5, 52].map(x => (
      <path key={x} d={`M${x} -2 V-60 H${x + 34} V-2 Z`} fill={WOOD_LIGHT} strokeWidth={1.6} />
    ))}
    <path d="M-88 -12 h176 v-8 h-176 Z" fill={WOOD} strokeWidth={1.8} />
    <path d="M-34 -52 C-34 -56 34 -56 34 -52 L34 -26 C34 -22 -34 -22 -34 -26 Z" fill="#fff2dd" strokeWidth={2} />
    <BloomHead x={0} y={-39} r={9} color={PINK} turn={12} />
    <path d="M-25 -39 c3 -6 9 -6 12 -2 c-3 5 -9 6 -12 2 Z M25 -39 c-3 -6 -9 -6 -12 -2 c3 5 9 6 12 2 Z" fill={LEAF_DARK} strokeWidth={1.4} />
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
    <path d="M-70 2 L-66 -8 L66 -8 L70 2 Z" fill="#d98ba4" />
    <path d="M-62 -6 L-63 -182 L63 -182 L62 -6 Z" fill={PINK} />
    <path d="M-58 -178 V-8 M58 -178 V-8" stroke="#fff2dd" strokeOpacity={0.8} strokeWidth={4} />
    <path d="M-50 -7 L-50 -136 L50 -136 L50 -7 Z" fill="#54456a" />
    <path d="M14 -7 v-34 h32 v34 Z" fill="#fff2dd" strokeWidth={2} />
    <path d="M12 -41 C12 -48 48 -48 48 -41 C48 -36 12 -36 12 -41 Z" fill={CORAL} strokeWidth={2} />
    <g data-part="nod@0,-136">
      <path d="M-50 -136 L8 -136 C12 -96 2 -50 12 -8 q-7.7 5 -15.5 0 q-7.7 5 -15.5 0 q-7.7 5 -15.5 0 q-7.7 5 -15.5 0 Z" fill={CORAL} />
      <path d="M-36 -134 c5 44 -2 90 3 124 M-20 -134 c5 44 -2 90 3 124 M-4 -134 c5 44 -4 90 1 124" stroke="#a23a35" strokeWidth={2.4} strokeOpacity={0.5} />
      <path d="M-43 -130 c3 40 -1 80 1 116 M-27 -130 c4 40 -1 80 1 116 M-11 -130 c4 40 -3 80 0 116" stroke="#ff9d8f" strokeWidth={2.4} strokeOpacity={0.7} />
    </g>
    <path d="M-52 -137 h104" stroke={GOLD_DARK} strokeWidth={6} />
    <path d="M-52 -137 h104" stroke={GOLD} strokeWidth={3.6} />
    <g transform="rotate(4 31 -90)">
      <path d="M21 -126 h21 v72 h-21 Z" fill="#fffaf2" strokeWidth={1.8} />
      {[PINK, "#bfe3f5", YELLOW].map((color, index) => (
        <g key={color} transform={`translate(31.5 ${-114 + index * 21})`}>
          <path d="M-8 -8 h16 v17 h-16 Z" fill={color} strokeWidth={1.2} />
          <path d="M-6.5 9 C-7 -1 0 -1 0 9 Z M0 9 C0 -1 7 -1 6.5 9 Z" fill={index % 2 ? "#7fa8e0" : "#fff2dd"} strokeWidth={1} />
          <circle cx="-3.4" cy="0" r="3.6" fill="#fbd9c2" strokeWidth={1} />
          <circle cx="3.4" cy="0" r="3.6" fill="#fbd9c2" strokeWidth={1} />
          <path d="M-7 -.6 C-7 -5.6 .2 -5.6 .2 -.6 C-2 -2.4 -5 -2.4 -7 -.6 Z M7 -.6 C7 -5.6 -.2 -5.6 -.2 -.6 C2 -2.4 5 -2.4 7 -.6 Z" fill="#4c3a38" stroke="none" />
        </g>
      ))}
    </g>
    <path d="M-70 -150 L-70 -188 C-70 -198 -50 -198 -30 -198 C-18 -212 18 -212 30 -198 C50 -198 70 -198 70 -188 L70 -150 C40 -146 -40 -146 -70 -150 Z" fill={CORAL} />
    <path d="M-61 -156 L-61 -188 C-40 -191 -30 -190 -26 -191 C-14 -203 14 -203 26 -191 C30 -190 40 -191 61 -188 L61 -156 C30 -153 -30 -153 -61 -156 Z" fill={isLit ? LIT : "#fff2dd"} strokeWidth={2} />
    {[-65.6, 65.6].flatMap(x => [-158, -171, -184].map(y => <circle key={`${x}${y}`} cx={x} cy={y} r="2.8" fill={isLit ? "#fffbe2" : GOLD} strokeWidth={1.2} />))}
    <path d="M-18 -182 L-13 -188 L-3 -188 L1 -182 L16 -182 C19 -182 20 -181 20 -178 L20 -164 C20 -161 19 -160 16 -160 L-24 -160 C-27 -160 -28 -161 -28 -164 L-28 -178 C-28 -181 -27 -182 -24 -182 Z" transform="translate(4 0)" fill="#6b6f7a" strokeWidth={2} />
    <circle cx="0" cy="-171" r="9" fill="#fff2dd" strokeWidth={1.8} />
    <circle cx="0" cy="-171" r="6" fill="#7fb2e0" strokeWidth={1.4} />
    <path d="M-2 -173.4 v.1" stroke="#ffffff" strokeWidth={3} />
    {[-43, 43].map(x => (
      <path key={x} d={`M${x} -163 c-6 -4 -9 -6.6 -9 -10.6 c0 -3 2 -4.6 4 -4.6 c2.4 0 4 1.4 5 3.2 c1 -1.8 2.6 -3.2 5 -3.2 c2 0 4 1.6 4 4.6 c0 4 -3 6.6 -9 10.6 Z`} fill={CORAL} strokeWidth={1.6} />
    ))}
  </>
);

/** 조이스틱의 손잡이, 누르는 단추, 배출구의 자리. 기계의 가운데에서 잰 장소 좌표다(판정은 venuePropsTown의 clawGame) */
export const CLAW_PARTS = { stick: { x: -12, y: -62 }, button: { x: 10, y: -53 }, hole: { x: 0, y: -24 } } as const;

/** 인형 뽑기 기계의 몸통. 집게는 따로 움직여서 prop이 그린다. 유리창은 -160부터 -70까지다 */
export const ClawMachine = sized(0.75, ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-50 2 L-47 -8 L47 -8 L50 2 Z" fill="#7d68b4" />
    <path d="M-45 -6 L-46 -166 C-46 -176 46 -176 46 -166 L45 -6 Z" fill={LAVENDER} />
    <path d="M-37 -70 L-37 -156 C-37 -162 37 -162 37 -156 L37 -70 Z" fill={isLit ? "#fff3c4" : "#d9eefb"} />
    <g strokeWidth={1.8}>
      <path d="M-34 -88 C-36 -98 -28 -99 -27 -95 C-24 -97 -20 -97 -17 -95 C-15 -99 -8 -97 -10 -88 C-9 -74 -35 -74 -34 -88 Z" fill={PINK} />
      <path d="M-9 -88 C-15 -108 -3 -110 -1 -97 C1 -98 5 -98 7 -97 C9 -110 20 -108 15 -88 C18 -72 -12 -72 -9 -88 Z" fill="#fffaf2" />
      <path d="M13 -84 C12 -94 18 -99 25 -98 C33 -98 38 -92 36 -84 C36 -72 14 -72 13 -84 Z" fill={YELLOW} />
      <path d="M34 -88 L42 -86 L35 -83 Z" fill="#f3a04a" strokeWidth={1.4} />
    </g>
    <Eyes x={-22} y={-87} gap={4.6} r={1.9} />
    <Eyes x={3} y={-88} gap={5} r={2} />
    <Eyes x={27} y={-88} gap={4.4} r={1.9} />
    <Blush x={-22} y={-82.4} gap={7} r={2.2} />
    <Blush x={3} y={-83} gap={8} r={2.2} />
    <Blush x={25} y={-83} gap={7} r={2.2} />
    <path d="M-23.4 -83.6 c.8 1 2 1 2.8 0 M1.6 -84 c.8 1 2 1 2.8 0" strokeWidth={1.3} />
    <path d="M-30 -100 L-10 -152 M-20 -100 L-6 -136" stroke="#ffffff" strokeOpacity={0.55} strokeWidth={5} />
    <path d="M-42 -72 L42 -72 L47 -56 L-47 -56 Z" fill="#fff2dd" strokeWidth={2.2} />
    <path d="M-16 -62 v-13" stroke="#6b6f7a" strokeWidth={4} />
    <circle cx="-16" cy="-77" r="5.6" fill={CORAL} strokeWidth={2} />
    <path d="M-18 -79 v.1" stroke="#ffffff" strokeWidth={2.4} />
    <ellipse cx="13" cy="-64" rx="5.6" ry="4" fill={GOLD} strokeWidth={1.8} />
    <ellipse cx="28" cy="-64" rx="5.6" ry="4" fill={MINT} strokeWidth={1.8} />
    <path d="M-25 -44 C-25 -47 25 -47 25 -44 L24 -14 L-24 -14 Z" fill="#fff2dd" strokeWidth={2.2} />
    <path d="M-19 -39 h38 v20 h-38 Z" fill="#4f4260" strokeWidth={1.8} />
    <path d="M-19 -39 L-14 -28 H14 L19 -39 Z" fill="#7d68b4" strokeWidth={1.6} />
    <path d="M-38 -44 v24 M38 -44 v24" stroke="#fff2dd" strokeOpacity={0.7} strokeWidth={4} />
    <path d="M-50 -160 C-52 -190 -30 -194 0 -194 C30 -194 52 -190 50 -160 C30 -165 -30 -165 -50 -160 Z" fill={CORAL} />
    <path d="M-43 -168 C-44 -186 -26 -187 0 -187 C26 -187 44 -186 43 -168 C26 -171.6 -26 -171.6 -43 -168 Z" stroke={GOLD} strokeWidth={2.4} />
    {[-30, 0, 30].map(x => (
      <path key={x} d={`M${x} -186 l2.6 4.8 5.4 .8 -3.9 3.8 .9 5.3 -5 -2.5 -5 2.5 .9 -5.3 -3.9 -3.8 5.4 -.8 Z`} fill={isLit ? "#fffbe2" : "#fff2dd"} strokeWidth={1.4} />
    ))}
  </>
));

/** 둥근 탁자와 의자 둘. 의자는 가운데에서 56씩 떨어져 있다 */
export const StallTable = ({ cloth = CORAL }: { cloth?: string }) => (
  <>
    {[-56, 56].map(x => (
      <g key={x} transform={`translate(${x} 2)`}>
        <path d="M-11 0 L-8 -20 M11 0 L8 -20 M0 2 V-18" strokeWidth={5.6} />
        <path d="M-11 0 L-8 -20 M11 0 L8 -20 M0 2 V-18" stroke="#c9966b" strokeWidth={3} />
        <path d="M-19 -23 C-19 -14 19 -14 19 -23 Z" fill="#c9966b" strokeWidth={2} />
        <path d="M-20 -25 C-20 -34 20 -34 20 -25 C20 -17 -20 -17 -20 -25 Z" fill={cloth} strokeWidth={2} />
        <path d="M-12 -28 C-7 -30.6 0 -31 5 -30.4" stroke="#ffffff" strokeOpacity={0.6} strokeWidth={2.2} />
      </g>
    ))}
    <g transform="scale(0.82)">
      <path d="M-15 2 C-14 -4 -6 -6 -5 -12 L-4 -46 L4 -46 L5 -12 C6 -6 14 -4 15 2 C6 5 -6 5 -15 2 Z" fill={TRUNK} />
      <path d="M-42 -52 C-42 -38 42 -38 42 -52 L43 -40 q-7 8 -14.3 3.4 q-7 7 -14.3 2.4 q-7 6 -14.4 .6 q-7 5 -14.4 -.6 q-7 3 -14.3 -2.4 q-7 2 -14.3 -3.4 Z" fill={cloth} />
      <ellipse cx="0" cy="-53" rx="42" ry="12.6" fill="#fff2dd" />
      <ellipse cx="0" cy="-53" rx="34" ry="9.4" stroke={cloth} strokeOpacity={0.6} strokeWidth={2} />
      <ellipse cx="15" cy="-52" rx="13" ry="4.4" fill="#ffffff" strokeWidth={1.6} />
      <Bun x={13} y={-57} k={0.62} />
      <path d="M-10 -72 L-5 -84 L0 -86" stroke={CORAL} strokeWidth={2.6} />
      <path d="M-21 -72 L-18.4 -52 C-15 -50 -9 -50 -5.6 -52 L-3 -72 Z" fill="#fdf3e2" fillOpacity={0.9} strokeWidth={1.9} />
      <path d="M-19.8 -64 L-18.4 -52 C-15 -50 -9 -50 -5.6 -52 L-4.2 -64 C-9 -61.6 -15 -61.6 -19.8 -64 Z" fill="#f7b98a" strokeWidth={1.2} />
    </g>
  </>
);

/** 줄에 매단 등 다섯 개. 양쪽 장대 밑 사이의 가운데가 (0, 0)이고 폭은 300이다 */
export const LanternLine = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-150 0 V-300 M150 0 V-300" strokeWidth={11} />
    <path d="M-150 0 V-300 M150 0 V-300" stroke="#b98a62" strokeWidth={7.6} />
    <path d="M-152 -14 V-290 M148 -14 V-290" stroke="#dcae86" strokeWidth={2} strokeOpacity={0.8} />
    {[-150, 150].map(x => (
      <g key={x}>
        <path d={`M${x - 6} -40 h12 M${x - 6} -46 h12 M${x - 6} -268 h12`} strokeWidth={5.4} />
        <path d={`M${x - 6} -40 h12 M${x - 6} -46 h12 M${x - 6} -268 h12`} stroke={GOLD} strokeWidth={3} />
        <path d={`M${x - 13} -299 C${x - 8} -309 ${x + 8} -309 ${x + 13} -299 C${x + 6} -296 ${x - 6} -296 ${x - 13} -299 Z`} fill={CORAL} strokeWidth={2} />
        <circle cx={x} cy="-310" r="5" fill={GOLD} strokeWidth={1.9} />
        <path d={`M${x - 16} 3 C${x - 15} -10 ${x + 15} -10 ${x + 16} 3 C${x + 8} 6 ${x - 8} 6 ${x - 16} 3 Z`} fill={STONE_LIGHT} strokeWidth={2.2} />
      </g>
    ))}
    <path d="M-150 -296 C-80 -262 80 -262 150 -296" strokeWidth={4.2} />
    <path d="M-150 -296 C-80 -262 80 -262 150 -296" stroke="#e8cfa6" strokeWidth={2} />
    {[-100, -50, 0, 50, 100].map((x, index) => {
      const y = -271 - Math.abs(x) * 0.13;
      const tint = [CORAL, YELLOW, PINK][index % 3]!;
      return (
        <g key={x} data-part={`hang@${x},${y}`}>
          <path d={`M${x} ${y} v8 M${x} ${y + 40} v12`} stroke={GOLD_DARK} strokeWidth={2.8} />
          <path d={`M${x - 9} ${y + 9} C${x - 21} ${y + 16} ${x - 21} ${y + 32} ${x - 9} ${y + 39} L${x + 9} ${y + 39} C${x + 21} ${y + 32} ${x + 21} ${y + 16} ${x + 9} ${y + 9} Z`} fill={isLit ? LIT : tint} strokeWidth={2} />
          <path d={`M${x - 4} ${y + 9} C${x - 9} ${y + 18} ${x - 9} ${y + 30} ${x - 4} ${y + 39} M${x + 4} ${y + 9} C${x + 9} ${y + 18} ${x + 9} ${y + 30} ${x + 4} ${y + 39}`} stroke={isLit ? tint : "#8a4a3c"} strokeOpacity={isLit ? 0.9 : 0.4} strokeWidth={1.6} />
          <path d={`M${x - 12} ${y + 19} C${x - 13} ${y + 23} ${x - 13} ${y + 26} ${x - 12} ${y + 29}`} stroke="#ffffff" strokeOpacity={0.85} strokeWidth={2.8} />
          <path d={`M${x - 8} ${y + 8} h16 M${x - 8} ${y + 40} h16`} strokeWidth={6.4} />
          <path d={`M${x - 8} ${y + 8} h16 M${x - 8} ${y + 40} h16`} stroke={GOLD} strokeWidth={3.8} />
        </g>
      );
    })}
  </>
);

/** 나무 상자를 쌓아 둔 것 */
/** 짐 상자 하나. 밑변 왼쪽이 (x, y)다 */
const Crate = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) => (
  <g transform={`translate(${x} ${y})`} strokeWidth={2}>
    <path d={`M0 0 V${-h} H${w} V0 Z`} fill="#b98a62" />
    {[0, 1, 2].map(row => (
      <path key={row} d={`M3 ${-h + 3 + (row * (h - 3)) / 3} h${w - 6} v${(h - 3) / 3 - 3} h${6 - w} Z`} fill={WOOD_LIGHT} strokeWidth={1.5} />
    ))}
    <path d={`M0 0 V${-h} h7 V0 Z M${w} 0 V${-h} h-7 V0 Z`} fill={WOOD} />
    <path d={`M3.5 -5 v.1 M3.5 ${5 - h} v.1 M${w - 3.5} -5 v.1 M${w - 3.5} ${5 - h} v.1`} strokeWidth={2} />
  </g>
);

export const Crates = sized(0.6, () => (
  <>
    <Crate x={-46} y={0} w={50} h={38} />
    <Crate x={8} y={0} w={44} h={32} />
    <g strokeWidth={1.8}>
      <circle cx="-14" cy="-76" r="8" fill={CORAL} />
      <circle cx="3" cy="-77" r="8.6" fill={CORAL} />
      <circle cx="-5" cy="-84" r="8" fill="#f07f6a" />
      <path d="M-5 -91 c0 -3 1 -5 3 -6" strokeWidth={2} />
      <path d="M-4 -92 c3 -5 8 -5 10 -3 c-2 4 -7 5 -10 3 Z" fill={LEAF_DARK} strokeWidth={1.4} />
      <circle cx="20" cy="-38" r="7.6" fill="#f6a94a" />
      <circle cx="41" cy="-38" r="7.6" fill="#f6a94a" />
      <circle cx="31" cy="-42" r="8" fill="#f9b95e" />
      <path d="M31 -48 v.1" stroke={LEAF_DARK} strokeWidth={3.4} />
    </g>
    <path d="M-8 -87 v.1 M-16 -79 v.1 M28 -45 v.1 M17.6 -40 v.1" stroke="#ffffff" strokeOpacity={0.8} strokeWidth={2.6} />
    <Crate x={-28} y={-38} w={46} h={32} />
  </>
));

/** 꽃을 심은 나무 화분 */
export const Planter = ({ k = 1, leaf = LEAF_DARK }: { k?: number; leaf?: string }) => (
  <g transform={`scale(${k})`} strokeWidth={3 / k}>
    <path d="M-46 -36 C-62 -60 -40 -86 -16 -78 C-6 -102 32 -98 40 -74 C62 -72 66 -46 48 -36 Z" fill={leaf} data-mat="leaf" />
    <BloomHead x={-27} y={-60} r={12} color={PINK} turn={-12} />
    <BloomHead x={6} y={-77} r={12} color={CREAM} turn={8} />
    <BloomHead x={36} y={-58} r={12} color={YELLOW} turn={20} />
    <BloomHead x={5} y={-50} r={10} color={CORAL} turn={30} />
    <BloomHead x={-12} y={-42} r={6.6} color={LAVENDER} turn={12} />
    <BloomHead x={24} y={-41} r={6.6} color={PINK} turn={-20} />
    <path d="M-40 2 v5 M40 2 v5" strokeWidth={11 / k} />
    <path d="M-49 -34 L-45 2 C-20 5 20 5 45 2 L49 -34 Z" fill={WOOD} />
    <path d="M-46.8 -16 C-20 -14 20 -14 46.8 -16 M-16 -33 L-15 3 M17 -33 L16 3" strokeWidth={2 / k} strokeOpacity={0.32} />
    <path d="M-55 -41 C-20 -44 20 -44 55 -41 C56.6 -37 56.6 -34 55 -30 C20 -28 -20 -28 -55 -30 C-56.6 -34 -56.6 -37 -55 -41 Z" fill={WOOD_LIGHT} strokeWidth={2.4 / k} />
    <path d="M-48 -37.6 C-24 -39.6 4 -40 22 -39.4" stroke="#ffffff" strokeOpacity={0.45} strokeWidth={2.4} />
    <path d="M0 -4 C-9 -10 -12 -14 -12 -18 C-12 -22 -9 -24 -6 -24 C-3 -24 -1 -22 0 -20 C1 -22 3 -24 6 -24 C9 -24 12 -22 12 -18 C12 -14 9 -10 0 -4 Z" fill={CREAM} strokeWidth={1.9 / k} />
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
          <BloomHead key={dx} x={dx} y={31} r={7.6} color={[PINK, CREAM, YELLOW, CORAL][index]!} turn={dx * 3} />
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
    <path d="M-168 4 C-168 -10 -104 -10 -104 4 Z M168 4 C168 -10 104 -10 104 4 Z" fill="#c9b8ec" />
    <path d={`M-150 -2 L-11 ${-WHEEL_HUB} L11 ${-WHEEL_HUB} L-122 -2 Z M150 -2 L11 ${-WHEEL_HUB} L-11 ${-WHEEL_HUB} L122 -2 Z`} fill="#fbe9ee" />
    {[-1, 1].flatMap(side =>
      [0.12, 0.3, 0.48, 0.66, 0.84].map(from => {
        const edgeOf = (rise: number) => [`${side * (150 - 139 * rise)} ${-WHEEL_HUB * rise}`, `${side * (122 - 111 * rise)} ${-WHEEL_HUB * rise}`];
        const [[outer, inner], [outerUp, innerUp]] = [edgeOf(from), edgeOf(from + 0.055)];
        return <path key={`${side}${from}`} d={`M${outer} L${inner} L${innerUp} L${outerUp} Z`} fill={CORAL} strokeWidth={1.6} />;
      }),
    )}
    <path d="M-104 -84 C-40 -76 40 -76 104 -84" strokeWidth={9} />
    <path d="M-104 -84 C-40 -76 40 -76 104 -84" stroke="#fbe9ee" strokeWidth={5.4} />
    <path d="M-84 4 L-80 -8 L80 -8 L84 4 Z" fill="#d9c3a8" />
    <path d="M-62 -8 L-62 -46 L62 -46 L62 -8 Z" fill={PINK} />
    <path d="M-62 -20 h124" stroke="#fff2dd" strokeWidth={4} />
    <path d="M-46 -22 v-16 h22 v16 Z M46 -22 v-16 h-22 v16 Z" fill={GLASS} strokeWidth={2} />
    <path d="M-15 -8 V-32 C-15 -42 15 -42 15 -32 V-8 Z" fill="#fff2dd" strokeWidth={2.2} />
    <path d="M9 -21 v.1" stroke={GOLD_DARK} strokeWidth={4} />
    <path d="M-72 -44 C-68 -60 -58 -66 -44 -66 L44 -66 C58 -66 68 -60 72 -44 Z" fill={CORAL} />
    <path d="M-48 -66 C-54 -58 -56 -52 -56 -44 L-34 -44 L-28 -66 Z M-8 -66 L-10 -44 L12 -44 L10 -66 Z M30 -66 L36 -44 L58 -44 C57 -52 54 -60 48 -66 Z" fill="#fff2dd" stroke="none" />
    <path d="M-74 -45 q9.2 9 18.5 0 q9.2 9 18.5 0 q9.2 9 18.5 0 q9.2 9 18.5 0 q9.2 9 18.5 0 q9.2 9 18.5 0 q9.2 9 18.5 0 q9.2 9 18.5 0 Z" fill={GOLD} strokeWidth={1.8} />
  </>
);

/** 관람차 바퀴. 가운데가 (0, 0)이다 */
const spokeAt = (turn: number, reach: number) => `${(Math.cos(turn * Math.PI * 2) * reach).toFixed(1)} ${(Math.sin(turn * Math.PI * 2) * reach).toFixed(1)}`;
const WHEEL_INNER = WHEEL_RADIUS - 40;
const SPOKES = Array.from({ length: WHEEL_CARS }, (_, index) => `M${spokeAt(index / WHEEL_CARS, 20)} L${spokeAt(index / WHEEL_CARS, WHEEL_RADIUS)}`).join(" ");
/** 바깥 테와 안쪽 테 사이를 지그재그로 잇는 살 */
const TRUSS = `M${Array.from({ length: WHEEL_CARS * 4 + 1 }, (_, index) => spokeAt(index / (WHEEL_CARS * 4), index % 2 ? WHEEL_INNER : WHEEL_RADIUS)).join(" L")}`;

export const WheelRim = () => (
  <>
    <path d={TRUSS} stroke="#d98ba4" strokeWidth={3} />
    <path d={SPOKES} stroke="#a9657d" strokeWidth={6.6} />
    <path d={SPOKES} stroke="#fbd7e0" strokeWidth={3.8} />
    {[WHEEL_RADIUS, WHEEL_INNER].map(radius => (
      <g key={radius}>
        <circle cx="0" cy="0" r={radius} strokeWidth={radius === WHEEL_RADIUS ? 11 : 7.6} stroke="#a9657d" />
        <circle cx="0" cy="0" r={radius} strokeWidth={radius === WHEEL_RADIUS ? 7.6 : 4.6} stroke={CREAM} />
      </g>
    ))}
    {Array.from({ length: WHEEL_CARS * 3 }, (_, index) => {
      const angle = ((index + 0.5) / (WHEEL_CARS * 3)) * Math.PI * 2;
      return <circle key={index} cx={Math.cos(angle) * WHEEL_RADIUS} cy={Math.sin(angle) * WHEEL_RADIUS} r="4.4" fill={[CORAL, GOLD, BLUE][index % 3]} strokeWidth={1.4} />;
    })}
    <circle cx="0" cy="0" r="34" fill={CORAL} />
    <circle cx="0" cy="0" r="26" fill={GOLD} strokeWidth={2.2} />
    <path d="M0 -17 C2 -13 3.4 -8 5.4 -6.4 C8 -5.6 14 -6 16.4 -4.4 C16 -1.4 9.6 2 9 4.6 C9 7.4 12 13 10.4 15.4 C7.4 15.8 2.8 11.4 0 11.4 C-2.8 11.4 -7.4 15.8 -10.4 15.4 C-12 13 -9 7.4 -9 4.6 C-9.6 2 -16 -1.4 -16.4 -4.4 C-14 -6 -8 -5.6 -5.4 -6.4 C-3.4 -8 -2 -13 0 -17 Z" fill="#fff6dc" strokeWidth={2} />
  </>
);

/** 관람차 한 칸. 바퀴에 매단 곳이 (0, 0)이다 */
export const WheelCar = ({ color }: { color: string }) => (
  <>
    <path d="M0 0 v12" stroke="#a9657d" strokeWidth={5} />
    <circle cx="0" cy="0" r="5" fill={GOLD} strokeWidth={1.8} />
    <path d="M-23 24 V40 M23 24 V40" stroke={GOLD_DARK} strokeWidth={3.4} />
    <path d="M-21 22 h42 v20 h-42 Z" fill={GLASS} fillOpacity={0.75} strokeWidth={1.6} />
    <path d="M-13 38 l9 -13 M-4 38 l5 -7" stroke="#ffffff" strokeWidth={2.6} />
    <path d="M-28 40 C-30 56 -18 64 0 64 C18 64 30 56 28 40 C18 44 -18 44 -28 40 Z" fill={color} strokeWidth={2.4} />
    <path d="M-28.4 43 C-18 47.6 18 47.6 28.4 43" stroke="#fff2dd" strokeWidth={4} />
    <path d="M0 60 c-5 -3.4 -7.6 -5.4 -7.6 -8.4 c0 -2.6 1.8 -3.8 3.4 -3.8 c2 0 3.2 1 4.2 2.6 c1 -1.6 2.2 -2.6 4.2 -2.6 c1.6 0 3.4 1.2 3.4 3.8 c0 3 -2.6 5 -7.6 8.4 Z" fill="#fff2dd" strokeWidth={1.4} />
    <path d="M-31 25 C-29 13 -14 8 0 8 C14 8 29 13 31 25 q-5.2 5 -10.3 0 q-5.2 5 -10.3 0 q-5.2 5 -10.4 0 q-5.2 5 -10.3 0 q-5.2 5 -10.3 0 q-5.2 5 -10.4 0 Z" fill={color} strokeWidth={2.4} />
    <path d="M-20 15.4 C-14 12.4 -7 11.4 -1 11.4" stroke="#ffffff" strokeOpacity={0.6} strokeWidth={2.4} />
  </>
);

/** 회전목마의 발판. 가운데가 (0, 0)이고 말은 따로 돌려서 그린다 */
const GOLD = "#f2c14e";
const GOLD_DARK = "#c98f2c";
/** 발판 앞쪽 테두리를 따라 고르게 놓은 자리. 가장자리로 갈수록 촘촘해 보인다 */
const RIM_SPOTS = Array.from({ length: 13 }, (_, index) => {
  const angle = ((index + 0.5) / 13) * Math.PI;
  return { x: Math.cos(angle) * 151, y: Math.sin(angle) * 39 + 6.5 };
});

export const CarouselBase = () => (
  <>
    <path d="M-162 14 C-162 70 162 70 162 14 L162 23 C162 79 -162 79 -162 23 Z" fill="#d98ba4" />
    <ellipse cx="0" cy="14" rx="162" ry="42" fill="#f3a9bf" />
    <path d="M-152 0 C-152 52 152 52 152 0 L152 13 C152 65 -152 65 -152 13 Z" fill={PINK} />
    <path d="M-152 13 C-152 65 152 65 152 13" stroke={GOLD} strokeWidth={3} />
    <ellipse cx="0" cy="0" rx="152" ry="39" fill="#fff2dd" />
    {RIM_SPOTS.map(({ x, y }) => (
      <circle key={x} cx={x} cy={y} r={3.2} fill={CREAM} stroke={GOLD_DARK} strokeWidth={1.4} />
    ))}
    <path d="M0 0 L-150 6 M0 0 L-122 24 M0 0 L-68 35 M0 0 L0 39 M0 0 L68 35 M0 0 L122 24 M0 0 L150 6 M0 0 L-122 -24 M0 0 L-68 -35 M0 0 V-39 M0 0 L68 -35 M0 0 L122 -24" stroke="#dcb98c" strokeWidth={1.8} strokeOpacity={0.55} />
    <ellipse cx="0" cy="0" rx="134" ry="33" stroke={GOLD} strokeWidth={3} />
    <ellipse cx="0" cy="2" rx="52" ry="13" fill="#f3a9bf" strokeWidth={2} />
  </>
);

/** 회전목마의 기둥. 발판 가운데가 (0, 0)이다 */
export const CarouselPole = () => (
  <>
    <path d="M-32 6 C-20 11 20 11 32 6 L27 -200 L-27 -200 Z" fill="#fbd7e0" />
    <path d="M-11 8 L-9 -198 M11 8 L9 -198" stroke="#e79db2" strokeWidth={2} strokeOpacity={0.7} />
    <path d="M-27 -190 C-10 -186 10 -186 27 -190 M-28.6 -136 C-10 -132 10 -132 28.6 -136 M-30.4 -68 C-10 -64 10 -64 30.4 -68 M-32 -2 C-20 4 20 4 32 -2" stroke={GOLD} strokeWidth={6.4} />
    {[-162, -101].map(y => (
      <g key={y}>
        <ellipse cx="0" cy={y} rx="14" ry="20" fill={GOLD} strokeWidth={2} />
        <ellipse cx="0" cy={y} rx="9.6" ry="15" fill="#e2f1fb" strokeWidth={1.4} />
        <path d={`M-4.6 ${y + 3} l7 -10 M0 ${y + 7} l5 -7`} stroke="#ffffff" strokeWidth={2.2} />
      </g>
    ))}
    <path d="M0 -24 c-9 -6 -14 -10 -14 -16 c0 -5 3 -7 6 -7 c4 0 6 2 8 5 c2 -3 4 -5 8 -5 c3 0 6 2 6 7 c0 6 -5 10 -14 16 Z" fill={CORAL} strokeWidth={2} />
  </>
);

/** 회전목마의 지붕. 발판 가운데가 (0, 0)이다. 밤에는 처마의 전구가 켜진다 */
const CANOPY = 9;
/** 지붕 처마 위의 한 점. u는 왼쪽 끝 -1부터 오른쪽 끝 1까지다 */
const eaveAt = (u: number) => ({ x: 176 * u, y: -214 - 11 * (1 - u * u) });
/** 둥근 지붕이라 가운데 줄무늬가 넓고 가장자리로 갈수록 좁아 보인다 */
const CANOPY_STRIPES = Array.from({ length: CANOPY }, (_, index) => {
  const [from, to] = [index, index + 1].map(k => Math.sin((k / CANOPY - 0.5) * Math.PI)) as [number, number];
  const [a, b] = [eaveAt(from), eaveAt(to)];
  const mid = (a.y + b.y) / 2 - 11 * ((to - from) / 2) ** 2;
  return `M0 -322 C${50 * from} ${-300 - 4 * (1 - Math.abs(from))} ${112 * from} ${-262 - 9 * (1 - Math.abs(from))} ${a.x} ${a.y} Q${(a.x + b.x) / 2} ${mid} ${b.x} ${b.y} C${112 * to} ${-262 - 9 * (1 - Math.abs(to))} ${50 * to} ${-300 - 4 * (1 - Math.abs(to))} 0 -322 Z`;
});
/** 처마에 늘어진 물결 장식 한 조각씩 */
const VALANCE = Array.from({ length: 12 }, (_, index) => {
  const [a, b] = [eaveAt(index / 6 - 1), eaveAt((index + 1) / 6 - 1)];
  const middle = (a.x + b.x) / 2;
  return `M${a.x} ${a.y} L${b.x} ${b.y} L${b.x * 0.985} ${b.y + 15} C${b.x * 0.985} ${b.y + 29} ${middle + 5} ${b.y + 34} ${middle} ${(a.y + b.y) / 2 + 34} C${middle - 5} ${a.y + 34} ${a.x * 0.985} ${a.y + 29} ${a.x * 0.985} ${a.y + 15} Z`;
});
const EAVE_BULBS = [-0.92, -0.75, -0.58, -0.42, -0.25, -0.083, 0.083, 0.25, 0.42, 0.58, 0.75, 0.92].map(eaveAt);

export const CarouselTop = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M0 -330 v-34" stroke={GOLD_DARK} strokeWidth={4.4} />
    <path data-part="flutter@0,-364" d="M0 -364 C12 -368 22 -358 36 -362 C32 -356 32 -350 36 -344 C22 -340 12 -350 0 -346 Z" fill={LAVENDER} strokeWidth={2.2} />
    {CANOPY_STRIPES.map((d, index) => (
      <path key={d} d={d} fill={index % 2 ? CREAM : CORAL} strokeWidth={2} />
    ))}
    <path d="M-15 -314 C-8 -308 8 -308 15 -314 L9 -325 L-9 -325 Z" fill={GOLD} strokeWidth={2} />
    <circle cx="0" cy="-331" r="8.6" fill={GOLD} strokeWidth={2.2} />
    <path d="M-3.4 -334 v.1" stroke="#fff6d8" strokeWidth={3} />
    {VALANCE.map((d, index) => (
      <path key={d} d={d} fill={index % 2 ? "#fff2dd" : PINK} strokeWidth={2} />
    ))}
    <path d="M-176 -214 C-110 -228.6 110 -228.6 176 -214" stroke={GOLD_DARK} strokeWidth={12} />
    <path d="M-176 -214 C-110 -228.6 110 -228.6 176 -214" stroke={GOLD} strokeWidth={8.6} />
    {EAVE_BULBS.map(({ x, y }) => (
      <circle key={x} cx={x} cy={y} r="4.6" fill={isLit ? "#fffbe2" : CREAM} stroke={GOLD_DARK} strokeWidth={1.5} />
    ))}
  </>
);

/** 회전목마의 말. 발판에 닿는 장대 밑이 (0, 0)이고 오른쪽을 본다 */
export const CarouselHorse = ({ saddle }: { saddle: string }) => (
  <>
    <path d="M0 0 V-206" strokeWidth={5.4} stroke={GOLD_DARK} />
    <path d="M0 0 V-206" strokeWidth={3} stroke={GOLD} />
    <path d="M-38 -50 C-54 -58 -66 -44 -58 -30 C-54 -22 -60 -16 -66 -13 C-54 -8 -43 -18 -45 -30 C-46 -38 -42 -42 -36 -42 Z" fill={saddle} strokeWidth={2} />
    <path d="M-30 -28 C-35 -20 -40 -14 -46 -9 M30 -30 C38 -28 45 -22 43 -11" strokeWidth={10.4} />
    <path d="M-30 -28 C-35 -20 -40 -14 -46 -9 M30 -30 C38 -28 45 -22 43 -11" strokeWidth={6.6} stroke="#efe3d8" />
    <path d="M-20 -26 C-19 -17 -17 -11 -21 -4 M20 -26 C22 -18 24 -12 30 -5" strokeWidth={10.4} />
    <path d="M-20 -26 C-19 -17 -17 -11 -21 -4 M20 -26 C22 -18 24 -12 30 -5" strokeWidth={6.6} stroke={CREAM} />
    <path d="M-45 -10 L-47 -8 M43 -13 V-10 M-20 -6 L-21.4 -3.4 M28.6 -6.6 L30.6 -4.4" strokeWidth={6.8} stroke={GOLD_DARK} />
    <path d="M-41 -43 C-45 -61 -22 -63 -6 -59 C8 -57 14 -63 19 -73 C24 -87 33 -99 47 -100 C60 -101 67 -91 71 -81 C75 -72 70 -65 62 -65 C56 -66 51 -69 47 -68 C45 -58 45 -47 40 -37 C34 -21 14 -19 -4 -19 C-25 -19 -39 -25 -41 -43 Z" fill={CREAM} strokeWidth={2.4} />
    <path d="M61 -66 C56 -67 54 -73 58 -78 C64 -82 71 -79 72 -74 C72 -68 67 -65 61 -66 Z" fill="#f8d9cf" stroke="none" />
    <path d="M39 -97 C36 -107 42 -113 49 -100 Z" fill={CREAM} strokeWidth={2.2} />
    <path d="M42 -98 C40 -104 42.4 -107 45.6 -100 Z" fill={PINK} stroke="none" />
    <path d="M44 -101 C33 -103 20 -91 16 -77 C12 -68 7 -63 1 -60 C12 -55 23 -60 27 -70 C31 -79 34 -87 42 -91 C47 -93 48 -98 44 -101 Z" fill={saddle} strokeWidth={2} />
    <path d="M36 -96 C28 -90 24 -82 21 -74 M27 -88 C22 -80 19 -71 13 -65" strokeWidth={1.4} strokeOpacity={0.45} />
    <path d="M46 -101 C55 -103 61 -96 58 -91 C53 -90 47 -94 46 -101 Z" fill={saddle} strokeWidth={1.8} />
    <Eye x={54} y={-83} r={3.6} />
    <ellipse cx="50" cy="-75.4" rx="3.8" ry="2.4" fill="#f79aa6" fillOpacity={0.7} stroke="none" />
    <path d="M66 -76 v.1" strokeWidth={2} />
    <path d="M60 -69.4 c2 1.4 4.6 1.4 6.4 .4" strokeWidth={1.6} />
    <path d="M46 -92 C44 -82 48 -72 57 -68 M57 -68 C52 -76 54 -82 60 -88" stroke={GOLD} strokeWidth={2.4} />
    <path d="M-19 -61 C-21 -47 -18 -37 -13 -34 L14 -34 C19 -37 20 -47 17 -59 C6 -63 -8 -63 -19 -61 Z" fill={saddle} strokeWidth={2.2} />
    <path d="M-18 -44 C-6 -39 8 -39 18 -44" stroke={GOLD} strokeWidth={3} />
    <path d="M-10 -36.6 v.1 M-3 -35.4 v.1 M4 -35.4 v.1 M11 -36.6 v.1" stroke={GOLD} strokeWidth={3.4} />
    <path d="M-17 -61 C-18 -70 -10 -69 -7 -64.6 C-3 -63 3 -63 7 -64.6 C10 -70 18 -69 16 -59.4 C6 -56 -8 -57 -17 -61 Z" fill="#fff2dd" strokeWidth={2.2} />
  </>
);

/** 힘자랑 기계에서 망치로 치는 판의 윗면 가운데와, 그 옆에 세워 둔 망치의 x. 기둥의 밑에서 잰다 */
export const STRIKER_PAD = { x: 42, y: -13 } as const;
export const MALLET_X = 76;
/** 망치 머리의 가운데와 자루 끝이 바닥에서 떨어진 높이. 세워 뒀을 때다 */
export const MALLET = { head: 11, end: 56 } as const;

/** 머리를 바닥에 대고 세운 나무망치. 머리 밑이 (0, 0)이다 */
export const Mallet = () => (
  <>
    <path d={`M0 -18 V-${MALLET.end}`} strokeWidth={7} />
    <path d={`M0 -18 V-${MALLET.end}`} stroke="#dcae86" strokeWidth={4.2} />
    <path d={`M0 -${MALLET.end - 1} v5`} stroke={CORAL} strokeWidth={4.2} />
    <path d="M-16 -19 C-16 -23 16 -23 16 -19 L16 -3 C16 1 -16 1 -16 -3 Z" fill="#c9966b" strokeWidth={2.2} />
    <path d="M-16 -19 C-16 -21.500 -12 -22 -10 -22 V0 C-12 0 -16 -.500 -16 -3 Z M16 -19 C16 -21.500 12 -22 10 -22 V0 C12 0 16 -.500 16 -3 Z" fill={CORAL} strokeWidth={1.8} />
  </>
);

/** 힘자랑 기계의 기둥. 추(puck)는 따로 올려서 그린다. 밑이 (0, 0)이고 눈금은 -40부터 -230까지다 */
export const Striker = () => (
  <>
    <path d="M-46 4 L-42 -8 L42 -8 L46 4 C20 8 -20 8 -46 4 Z" fill="#7d68b4" />
    <path d="M-34 -8 C-32 -18 32 -18 34 -8 Z" fill={LAVENDER} strokeWidth={2.4} />
    <path d="M-24 -12 L-21 -246 L21 -246 L24 -12 Z" fill="#fff2dd" />
    {[LEAF, "#cfe08a", YELLOW, "#f6b05a", CORAL].map((color, index) => (
      <path key={color} d={`M-17 ${-34 - index * 41} h34 v-35 h-34 Z`} fill={color} strokeWidth={1.8} />
    ))}
    <path d="M0 -240 V-36" stroke="#8d7a6c" strokeWidth={5} />
    <path d="M0 -240 V-36" stroke="#fff6e4" strokeWidth={2.2} />
    <path d="M-20.6 -226 v.1 M20.6 -226 v.1 M-21.6 -146 v.1 M21.6 -146 v.1 M-22.6 -66 v.1 M22.6 -66 v.1" stroke={GOLD_DARK} strokeWidth={3} />
    <path d="M-30 -244 C-30 -254 30 -254 30 -244 L26 -238 L-26 -238 Z" fill={LAVENDER} strokeWidth={2.4} />
    <path d="M-19 -252 C-18 -258 -15 -262 -14.6 -270 C-14 -290 14 -290 14.6 -270 C15 -262 18 -258 19 -252 C8 -248 -8 -248 -19 -252 Z" fill={GOLD} strokeWidth={2.4} />
    <circle cx="0" cy="-287" r="4.6" fill={GOLD} strokeWidth={2} />
    <path d="M-8.6 -268 C-8 -275 -5 -279 -1 -280" stroke="#fff6d8" strokeWidth={3} />
    <path d="M-18 -256 C-8 -252.4 8 -252.4 18 -256" stroke={GOLD_DARK} strokeWidth={2.4} />
    <path d="M24 4 C24 -5 60 -5 60 4 C52 8 32 8 24 4 Z" fill="#7d68b4" strokeWidth={2.4} />
    <g data-part={`pad@${STRIKER_PAD.x},2`}>
      <path d="M28 2 V-9 C28 -15 56 -15 56 -9 V2 C50 5 34 5 28 2 Z" fill={CORAL} strokeWidth={2.4} />
      <path d="M33 -10.500 C38 -12 46 -12 51 -10.500" stroke="#ffb7a8" strokeWidth={2.4} />
    </g>
    <g data-part="mallet" transform={`translate(${MALLET_X} 2)`}>
      <Mallet />
    </g>
  </>
);

/** 솜사탕 수레 */
const CART_STRIPES = Array.from({ length: 7 }, (_, index) => {
  const [from, to] = [index, index + 1].map(k => Math.sin((k / 7 - 0.5) * Math.PI)) as [number, number];
  return `M0 -200 C${40 * from} -199 ${70 * from} -182 ${76 * from} -158 L${76 * to} -158 C${70 * to} -182 ${40 * to} -199 0 -200 Z`;
});

export const CandyCart = sized(0.8, () => (
  <>
    {[-38, 38].map(x => (
      <g key={x}>
        <circle cx={x} cy="-17" r="17" fill="#d98ba4" />
        <circle cx={x} cy="-17" r="11.6" fill="#fff2dd" strokeWidth={1.8} />
        <path d={`M${x} -28 v22 M${x - 11} -17 h22 M${x - 8} -25 l16 16 M${x + 8} -25 l-16 16`} stroke="#d98ba4" strokeWidth={2.2} />
        <circle cx={x} cy="-17" r="4" fill={GOLD} strokeWidth={1.5} />
      </g>
    ))}
    <path d="M-58 -28 L-60 -78 L60 -78 L58 -28 C30 -23 -30 -23 -58 -28 Z" fill={BLUE} />
    <path d="M-42 -76 L-41 -28 M-14 -76 V-26 M14 -76 V-26 M42 -76 L41 -28" stroke="#fff2dd" strokeWidth={8} strokeOpacity={0.9} />
    <path d="M0 -36 c-10 -7 -15 -11 -15 -17 c0 -5 3.4 -7.4 6.8 -7.4 c4 0 6.6 2 8.2 5 c1.6 -3 4.2 -5 8.2 -5 c3.4 0 6.8 2.4 6.8 7.4 c0 6 -5 10 -15 17 Z" fill={PINK} strokeWidth={2} />
    <path d="M-67 -76 L67 -76 L65 -88 L-65 -88 Z" fill={WOOD_LIGHT} />
    <path d="M-58 -88 V-160 M58 -88 V-160" strokeWidth={7} />
    <path d="M-58 -88 V-160 M58 -88 V-160" stroke="#fff2dd" strokeWidth={4.2} />
    {[
      [-37, "#fbc4d4", "#e8879f"],
      [0, "#c4e6f8", "#7db5d8"],
      [37, "#fbe29a", "#dba93e"],
    ].map(([x, color, swirl]) => (
      <g key={x} transform={`translate(${x} -88)`}>
        <path d="M-5.4 0 L-2 -26 L2 -26 L5.4 0 Z" fill="#fffaf2" strokeWidth={1.8} />
        <path d="M-4.6 -7 l8.6 -4 M-3.8 -14 l7 -4" stroke={color as string} strokeWidth={2.4} />
        <path d="M-15 -30 C-24 -34 -23 -46 -15 -48 C-16 -58 -5 -63 1 -58 C8 -64 19 -58 17 -48 C24 -45 23 -34 15 -30 C11 -22 3 -22 0 -25 C-4 -21 -12 -22 -15 -30 Z" fill={color as string} strokeWidth={2} />
        <path d="M-12 -36 C-8 -29 6 -29 11 -37 C13 -43 6 -49 -1 -47 C-7 -45 -7 -38 -1 -38 C2 -38 4 -40 3 -42" stroke={swirl as string} strokeWidth={2} strokeOpacity={0.7} />
        <path d="M-10 -51 C-7 -55 -3 -56 0 -55" stroke="#ffffff" strokeOpacity={0.8} strokeWidth={2.4} />
      </g>
    ))}
    {CART_STRIPES.map((d, index) => (
      <path key={d} d={d} fill={index % 2 ? "#fff2dd" : PINK} strokeWidth={2} />
    ))}
    <path d="M-78 -159 q11.1 13 22.3 0 q11.1 13 22.3 0 q11.1 13 22.3 0 q11.1 13 22.2 0 q11.1 13 22.3 0 q11.1 13 22.3 0 q11.1 13 22.3 0 Z" fill={BLUE} strokeWidth={2} />
    <circle cx="0" cy="-202" r="6" fill={GOLD} strokeWidth={2} />
  </>
));

/** 풍선 한 개. 매듭이 (0, 0)이다 */
export const Balloon = ({ color }: { color: string }) => (
  <>
    <path d="M0 -4 C-22 -14 -22 -52 0 -54 C22 -52 22 -14 0 -4 Z" fill={color} strokeWidth={2.6} />
    <path d="M-4 0 L0 -5 L4 0 Z" fill={color} strokeWidth={2} />
    <path d="M-9 -40 c1 -5 4 -8 8 -9" stroke="#ffffff" strokeWidth={2.4} strokeOpacity={0.8} />
  </>
);

/** 손에 쥔 풍선. 줄의 끝이 (0, 0)이다 */
export const BALLOON_STRING = 44;
export const BalloonOnString = ({ color }: { color: string }) => (
  <>
    <path d={`M0 2 C-5 -12 5 -28 0 ${-BALLOON_STRING}`} strokeWidth={1.8} />
    <g transform={`translate(0 ${-BALLOON_STRING})`}>
      <Balloon color={color} />
    </g>
  </>
);

export const BALLOON_COLORS = [CORAL, YELLOW, BLUE, PINK, MINT, LAVENDER] as const;

/** 풍선 장수의 수레. 풍선 다발(nod)이 흔들린다 */
export const BalloonCart = () => (
  <>
    <path d="M-3.4 -30 L-2.6 -86 L2.6 -86 L3.4 -30 Z" fill={TRUNK} />
    <path d="M28 -38 C40 -40 42 -48 46 -52" strokeWidth={6} />
    <path d="M28 -38 C40 -40 42 -48 46 -52" stroke={GOLD} strokeWidth={3.4} />
    <path d="M24 -10 V0" strokeWidth={6} />
    <path d="M24 -10 V0" stroke={GOLD} strokeWidth={3.4} />
    <path d="M-32 -12 L-34 -44 L34 -44 L32 -12 C12 -8 -12 -8 -32 -12 Z" fill={MINT} />
    <path d="M-34 -44 q5.7 9 11.3 0 q5.7 9 11.3 0 q5.7 9 11.4 0 q5.7 9 11.4 0 q5.7 9 11.3 0 q5.7 9 11.3 0 Z" fill="#fff2dd" strokeWidth={1.8} />
    <path d="M4 -16 c-7 -5 -10.6 -7.8 -10.6 -12 c0 -3.6 2.4 -5.2 4.8 -5.2 c2.8 0 4.6 1.4 5.8 3.6 c1.2 -2.2 3 -3.6 5.8 -3.6 c2.4 0 4.8 1.6 4.8 5.2 c0 4.2 -3.6 7 -10.6 12 Z" fill={CORAL} strokeWidth={1.6} />
    <circle cx="-16" cy="-13" r="13" fill="#d98ba4" />
    <circle cx="-16" cy="-13" r="8.4" fill="#fff2dd" strokeWidth={1.6} />
    <path d="M-16 -21 v16 M-24 -13 h16" stroke="#d98ba4" strokeWidth={2} />
    <circle cx="-16" cy="-13" r="3" fill={GOLD} strokeWidth={1.4} />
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
    <path d="M-160 0 V-236 M160 0 V-236" strokeWidth={9.6} />
    <path d="M-160 0 V-236 M160 0 V-236" stroke="#fff4e4" strokeWidth={6.4} />
    <path d={Array.from({ length: 11 }, (_, index) => -20 - index * 20).map(y => `M-162.4 ${y + 2} l4.8 -5 M157.6 ${y + 2} l4.8 -5`).join(" ")} stroke={CORAL} strokeWidth={4.6} strokeLinecap="butt" />
    {[-160, 160].map(x => (
      <g key={x}>
        <circle cx={x} cy="-243" r="8.6" fill={GOLD} strokeWidth={2.2} />
        <path d={`M${x - 3} -246 v.1`} stroke="#ffffff" strokeWidth={3.2} />
        <path d={`M${x - 17} 3 C${x - 16} -12 ${x + 16} -12 ${x + 17} 3 C${x + 8} 6 ${x - 8} 6 ${x - 17} 3 Z`} fill={BLUE} strokeWidth={2.2} />
        <path d={`M${x - 9} -4 C${x - 5} -7 ${x + 1} -8 ${x + 5} -7`} stroke="#ffffff" strokeWidth={2.4} strokeOpacity={0.7} />
      </g>
    ))}
    <path d="M-160 -232 C-80 -196 80 -196 160 -232" strokeWidth={4.6} />
    <path d="M-160 -232 C-80 -196 80 -196 160 -232" stroke="#fff4e4" strokeWidth={2.4} />
    {[-128, -90, -52, -14, 24, 62, 100, 138].map((x, index) => {
      const y = -232 + (1 - (x / 160) ** 2) * 27;
      return (
        <g key={x} data-part={`flutter@${x},${y}`}>
          <path d={`M${x - 15} ${y - 1} C${x - 6} ${y - 3} ${x + 6} ${y - 3} ${x + 15} ${y - 1} C${x + 11} ${y + 12} ${x + 5} ${y + 24} ${x} ${y + 31} C${x - 5} ${y + 24} ${x - 11} ${y + 12} ${x - 15} ${y - 1} Z`} fill={BALLOON_COLORS[index % BALLOON_COLORS.length]} strokeWidth={2.2} />
          <path d={`M${x - 4} ${y + 9} v.1 M${x + 4} ${y + 9} v.1 M${x} ${y + 17} v.1`} stroke="#ffffff" strokeWidth={3.6} strokeOpacity={0.9} />
        </g>
      );
    })}
  </>
);

/** 표 파는 곳 */
/** 매표소 지붕의 줄무늬. 가장자리로 갈수록 좁아진다 */
const BOOTH_STRIPES = Array.from({ length: 7 }, (_, index) => {
  const [from, to] = [index, index + 1].map(k => Math.sin((k / 7 - 0.5) * Math.PI)) as [number, number];
  return `M0 -174 C${38 * from} -172 ${66 * from} -150 ${70 * from} -122 L${70 * to} -122 C${66 * to} -150 ${38 * to} -172 0 -174 Z`;
});

export const TicketBooth = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-60 2 L-56 -8 L56 -8 L60 2 Z" fill="#7fa3d6" />
    <path d="M-50 -6 L-52 -124 L52 -124 L50 -6 Z" fill="#fff2dd" />
    <path d="M-50 -6 L-50.6 -46 L50.6 -46 L50 -6 Z" fill={BLUE} />
    <path d="M-34 -44 V-8 M-12 -44 V-8 M12 -44 V-8 M34 -44 V-8" stroke="#fff2dd" strokeWidth={6} strokeOpacity={0.85} />
    <path d="M-34 -52 V-92 C-34 -116 34 -116 34 -92 V-52 Z" fill={GOLD} strokeWidth={2.4} />
    <path d="M-28 -54 V-90 C-28 -110 28 -110 28 -90 V-54 Z" fill={isLit ? LIT : "#d9eefb"} strokeWidth={2} />
    <path d="M-19 -60 l15 -28 M-7 -60 l9 -16" stroke="#ffffff" strokeOpacity={0.75} strokeWidth={4} />
    <path d="M-45 -54 L45 -54 L48 -44 L-48 -44 Z" fill={WOOD_LIGHT} strokeWidth={2.2} />
    <g transform="rotate(-6 0 -25)">
      <path d="M-24 -36 H24 V-29 C19 -29 19 -21 24 -21 V-14 H-24 V-21 C-19 -21 -19 -29 -24 -29 Z" fill={GOLD} strokeWidth={2} />
      <path d="M12 -35 V-15" strokeWidth={1.4} strokeDasharray="2 2.4" />
      <path d="M-5 -18 c-5 -3.4 -7.6 -5.6 -7.6 -8.8 c0 -2.6 1.8 -3.8 3.4 -3.8 c2 0 3.2 1 4.2 2.6 c1 -1.6 2.2 -2.6 4.2 -2.6 c1.6 0 3.4 1.2 3.4 3.8 c0 3.2 -2.6 5.4 -7.6 8.8 Z" fill={CORAL} strokeWidth={1.4} />
    </g>
    {BOOTH_STRIPES.map((d, index) => (
      <path key={d} d={d} fill={index % 2 ? "#fff2dd" : CORAL} strokeWidth={2} />
    ))}
    <path d="M-72 -124 q10.3 13 20.6 0 q10.3 13 20.6 0 q10.3 13 20.6 0 q10.3 13 20.6 0 q10.3 13 20.6 0 q10.3 13 20.6 0 q10.3 13 20.6 0 Z" fill={GOLD} strokeWidth={2} />
    <path d="M0 -178 v-22" stroke={GOLD_DARK} strokeWidth={3.6} />
    <path data-part="flutter@0,-200" d="M0 -200 C8 -203 14 -196 24 -199 C21 -195 21 -191 24 -187 C14 -184 8 -191 0 -188 Z" fill={LAVENDER} strokeWidth={2} />
    <circle cx="0" cy="-177" r="6" fill={GOLD} strokeWidth={2} />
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


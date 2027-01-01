import { Blush, Eye, Eyes } from "./venueArtCritters";
import { sized } from "./sized";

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
export const LIGHTHOUSE_LAMP = 287;

/** 등대 불을 켜고 끄는 손잡이. 등대 밑에서 잰 기둥의 x와, 손잡이가 도는 축이 바닥에서 떨어진 높이, 축에서 쥐는 데까지의 길이다 */
export const SWITCH = { x: -62, pivot: 46, arm: 27, /** 꺼졌을 때와 켜졌을 때 곧게 선 데에서 왼쪽으로 기운 각(rad) */ off: 0.35, on: 1.95 } as const;

/** 손잡이가 달린 기둥. 밑이 (0, 0)이다 */
export const SwitchPost = () => (
  <>
    <path d="M-13 2 C-13 -6 13 -6 13 2 C6 5 -6 5 -13 2 Z" fill={STONE_DARK} strokeWidth={2.4} />
    <path d="M-5 -2 V-34 H5 V-2 Z" fill={NAVY} strokeWidth={2.4} />
    <path d="M-10 -32 H12 C14 -32 14 -58 12 -58 H-10 C-12 -58 -12 -32 -10 -32 Z" fill={CREAM} strokeWidth={2.4} />
    <path d="M6 -52 v.1" stroke={CORAL} strokeWidth={4.4} />
    <path d="M6 -40 v.1" stroke={YELLOW} strokeWidth={4.4} />
  </>
);

/** 손잡이. 축이 (0, 0)이고 위로 곧게 섰다 */
export const SwitchLever = () => (
  <>
    <path d={`M0 0 V-${SWITCH.arm - 2}`} strokeWidth={7} />
    <path d={`M0 0 V-${SWITCH.arm - 2}`} stroke={STONE} strokeWidth={3.8} />
    <circle cx="0" cy="0" r="5" fill={NAVY} strokeWidth={2.2} />
    <circle cx="0" cy={-SWITCH.arm} r="5.4" fill={CORAL} strokeWidth={2.4} />
    <path d={`M-2 -${SWITCH.arm + 2} v.1`} stroke="#ffb7a8" strokeWidth={2.4} />
  </>
);

/** 등대 몸통의 반지름. 위로 갈수록 좁아진다 */
const towerAt = (y: number) => 35 - ((y - 26) / 224) * 11;
/** 몸통을 감은 띠. 위아래 가장자리가 둥글게 처져서 원통으로 보인다 */
const towerBand = (low: number, high: number) => {
  const [a, b] = [towerAt(low), towerAt(high)];
  return `M${-a} ${-low} C${-a * 0.5} ${7 - low} ${a * 0.5} ${7 - low} ${a} ${-low} L${b} ${-high} C${b * 0.5} ${6 - high} ${-b * 0.5} ${6 - high} ${-b} ${-high} Z`;
};

export const Lighthouse = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-84 0 C-88 -14 -74 -22 -62 -20 C-58 -32 -40 -34 -34 -26 L34 -26 C42 -36 60 -32 62 -20 C76 -22 88 -12 84 0 Z" fill={STONE_DARK} />
    <path d="M-82 0 C-84 -12 -66 -18 -56 -9 C-50 -20 -26 -20 -22 -8 C-14 -16 10 -16 14 -7 C22 -18 46 -18 50 -8 C60 -17 82 -12 82 0 Z" fill={STONE} strokeWidth={2.4} />
    <path d="M-72 -8 c5 -4 10 -4 14 -1 M-42 -13 c5 -2 10 -1 13 2 M30 -12 c5 -2 9 -1 12 2" stroke="#ffffff" strokeWidth={2.4} strokeOpacity={0.7} />
    <path d={`M-35 -24 L-24 -250 H24 L35 -24 C16 -16 -16 -16 -35 -24 Z`} fill="#fff4e4" />
    <g strokeWidth={2.4}>
      <path d={towerBand(78, 132)} fill={CORAL} />
      <path d={towerBand(184, 236)} fill={CORAL} />
    </g>
    <path d="M-16 -19 V-54 C-16 -76 16 -76 16 -54 V-19 Z" fill="#fff4e4" strokeWidth={2.4} />
    <path d="M-11 -18 V-53 C-11 -69 11 -69 11 -53 V-18 Z" fill={WOOD} strokeWidth={2.2} />
    <path d="M-4 -19 V-63 M4 -19 V-63" strokeWidth={1.4} strokeOpacity={0.4} />
    <circle cx="6.4" cy="-40" r="2.4" fill={YELLOW} strokeWidth={1.4} />
    <path d="M-22 -14 h44 v-6 h-44 Z M-28 -7 h56 v-7 h-56 Z" fill="#e6e9f0" strokeWidth={2} />
    <path d="M-10 -152 C-10 -172 10 -172 10 -152 V-144 H-10 Z" fill={isLit ? LIT : GLASS} strokeWidth={5.4} />
    <path d="M-10 -152 C-10 -172 10 -172 10 -152 V-144 H-10 Z" fill={isLit ? LIT : GLASS} stroke="#fff4e4" strokeWidth={2.6} />
    <path d="M0 -166 V-145 M-9 -154 H9" stroke="#fff4e4" strokeWidth={2} />
    <path d="M-15 -141 H15" strokeWidth={6.4} />
    <path d="M-15 -141 H15" stroke="#e6e9f0" strokeWidth={3.4} />
    <path d="M-26 -250 L-36 -262 H36 L26 -250 C12 -245 -12 -245 -26 -250 Z" fill="#7f92ba" strokeWidth={2.4} />
    <path d="M-41 -262 h82 v-8 h-82 Z" fill={NAVY} />
    <path d="M-37 -270 V-290 M-24 -270 V-290 M24 -270 V-290 M37 -270 V-290" strokeWidth={3} />
    <path d="M-18 -270 V-306 H18 V-270 Z" fill={isLit ? "#ffe9a8" : "#dff0fb"} />
    <ellipse cx="0" cy="-287" rx="7" ry="10" fill={isLit ? "#fffbe0" : "#f7e6a8"} strokeWidth={1.8} />
    <path d="M-13 -302 l7 -2 l-8 28 l-3 0 Z" fill="#ffffff" fillOpacity={0.7} stroke="none" />
    <path d="M-9 -270 V-306 M9 -270 V-306" strokeWidth={2.2} strokeOpacity={0.7} />
    <path d="M-39 -290 H39" strokeWidth={5.4} />
    <path d="M-39 -290 H39" stroke="#8ea2cb" strokeWidth={2.6} />
    <path d="M-28 -305 C-26 -334 -10 -344 0 -346 C10 -344 26 -334 28 -305 C12 -299 -12 -299 -28 -305 Z" fill={CORAL} />
    <path d="M-9 -301.6 C-10 -324 -5 -338 0 -345 C5 -338 10 -324 9 -301.6" strokeWidth={1.6} strokeOpacity={0.4} />
    <path d="M-19 -314 C-16 -326 -11 -333 -6 -337" stroke="#ffb7a8" strokeWidth={3} />
    <circle cx="0" cy="-349" r="5" fill="#f2c14e" strokeWidth={2.2} />
    <path d="M0 -354 V-364 M-6 -361 H6" strokeWidth={2.2} />
  </>
);

/** 부두에 매어 둔 고깃배. 물에 뜬 자리 가운데가 (0, 0)이다 */
/** 뱃머리에서 돛대를 거쳐 고물까지 늘어진 전구 */
const BOAT_BULBS = [
  [-108, -63, CORAL],
  [-74, -84, YELLOW],
  [-38, -107, "#8fd0b4"],
  [2, -132, "#8fb4e3"],
  [40, -155, "#f7b2c4"],
  [100, -139, YELLOW],
  [122, -104, CORAL],
  [142, -73, "#8fd0b4"],
] as const;

export const FishingBoat = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M78 -172 C116 -130 142 -86 166 -54 M78 -172 C10 -134 -80 -76 -142 -44" strokeWidth={1.8} strokeOpacity={0.6} />
    {outlined("M78 -44 V-178", WOOD_LIGHT, 3.4)}
    {outlined("M80 -140 L122 -118", WOOD_LIGHT, 2.4)}
    <path d="M122 -117 V-98" strokeWidth={1.6} />
    <path d="M113 -98 H131 C130 -84 114 -84 113 -98 Z" fill="#e6cfa0" strokeWidth={1.8} />
    <path d="M80 -178 C92 -184 104 -172 124 -177 L112 -167 L122 -157 C104 -154 92 -164 80 -158 Z" fill={YELLOW} strokeWidth={2.4} />
    <circle cx="78" cy="-181" r="3.6" fill="#f2c14e" strokeWidth={1.8} />
    {BOAT_BULBS.map(([x, y, color]) => (
      <g key={x}>
        <path d={`M${x} ${y - 1} v3`} strokeWidth={2} />
        <circle cx={x} cy={y + 5} r="4" fill={isLit ? "#fff0b8" : color} strokeWidth={1.6} />
      </g>
    ))}
    <path d="M-64 -44 V-98 H36 V-44 Z" fill="#fff4e4" />
    <path d="M-64 -56 H36 V-44 H-64 Z" fill={SKY} strokeWidth={2} />
    {[-40, -8].map(x => (
      <g key={x}>
        <path d={`M${x - 13} -65 V-80 C${x - 13} -93 ${x + 13} -93 ${x + 13} -80 V-65 Z`} fill={isLit ? LIT : GLASS} strokeWidth={5} />
        <path d={`M${x - 13} -65 V-80 C${x - 13} -93 ${x + 13} -93 ${x + 13} -80 V-65 Z`} fill={isLit ? LIT : GLASS} stroke="#ffffff" strokeWidth={2.2} />
        <path d={`M${x - 6} -70 l9 -14`} stroke="#ffffff" strokeWidth={3} strokeOpacity={0.8} />
      </g>
    ))}
    <path d="M12 -44 V-76 C12 -90 30 -90 30 -76 V-44 Z" fill={WOOD} strokeWidth={2.2} />
    <circle cx="16.6" cy="-62" r="1.8" fill={YELLOW} strokeWidth={1.2} />
    <path d="M-74 -96 C-72 -108 -66 -110 -58 -110 H32 C42 -110 48 -106 50 -96 Z" fill={CORAL} />
    <path d="M-64 -103 C-40 -106 10 -106 38 -103" stroke="#ffb7a8" strokeWidth={2.6} />
    <path d="M-46 -110 V-124 C-46 -130 -34 -130 -34 -124 V-110 Z" fill="#fff4e4" strokeWidth={2.2} />
    <path d="M-46 -118 h12" stroke={CORAL} strokeWidth={5} />
    <path d="M-160 -48 C-152 -12 -130 2 -106 2 L114 2 C148 2 170 -22 184 -58 C120 -44 -60 -40 -160 -48 Z" fill="#6f9fd0" />
    <path d="M-150 -20 C-140 -4 -124 2 -106 2 L114 2 C136 2 152 -8 164 -23 C80 -15 -70 -14 -150 -20 Z" fill="#e8695a" strokeWidth={2} />
    <path d="M-154 -30 C-60 -24 90 -26 172 -35" stroke="#ffffff" strokeWidth={4.4} />
    <path d="M-166 -50 C-60 -42 110 -46 188 -61" strokeWidth={9.4} />
    <path d="M-166 -50 C-60 -42 110 -46 188 -61" stroke="#fff4e4" strokeWidth={6} />
    {[-50, 10, 70].map(x => (
      <g key={x}>
        <path d={`M${x} -44 v12`} strokeWidth={2} />
        <circle cx={x} cy="-24" r="9" fill="#5d5a66" strokeWidth={2} />
        <circle cx={x} cy="-24" r="3.6" fill="#8fb4e3" strokeWidth={1.6} />
      </g>
    ))}
    <circle cx="-108" cy="-26" r="13" fill={CORAL} strokeWidth={2.6} />
    <path d="M-108 -39 v7 M-108 -20 v7 M-121 -26 h7 M-102 -26 h7" stroke="#ffffff" strokeWidth={5} />
    <circle cx="-108" cy="-26" r="6" fill="#6f9fd0" strokeWidth={2.2} />
    <g transform="translate(138 -34)" strokeWidth={1.8}>
      <path d="M0 -10 C4 -14 12 -12 12 -5 C12 3 0 10 0 10 C0 10 -12 3 -12 -5 C-12 -12 -4 -14 0 -10 Z" fill="#fff4e4" transform="scale(0.72)" />
    </g>
    <path d="M-158 4 c10 -6 20 -6 30 0 c10 6 20 6 30 0 M54 5 c10 -6 20 -6 30 0 c10 6 20 6 30 0 M-60 6 c8 -5 16 -5 24 0" stroke="#ffffff" strokeWidth={2.8} strokeOpacity={0.9} />
  </>
);

export const Bollard = sized(0.75, () => (
  <>
    {outlined("M8 -6 C28 2 42 -10 62 -3", ROPE, 3.6)}
    <path d="M-15 1 C-15 -7 15 -7 15 1 C10 5 -10 5 -15 1 Z" fill="#7f92ba" strokeWidth={2.4} />
    <path d="M-10 -2 C-8 -10 -8 -18 -9 -26 H9 C8 -18 8 -10 10 -2 C5 1 -5 1 -10 -2 Z" fill={NAVY} />
    <path d="M-18 -31 C-18 -42 18 -42 18 -31 C18 -23 -18 -23 -18 -31 Z" fill={NAVY} />
    <path d="M-11 -34 C-7 -38 3 -38.6 8 -36.6" stroke="#b9c8e6" strokeWidth={3} />
    {["M-10 -16 C-4 -12 4 -12 10 -16", "M-10 -11 C-4 -7 4 -7 10 -11", "M-11 -6 C-4 -2 4 -2 11 -6"].map(d => (
      <g key={d}>{outlined(d, ROPE, 3)}</g>
    ))}
  </>
));

/** 얼음에 재운 생선 상자 */
/** 널을 댄 나무 상자. 왼쪽 아래가 (x, y)다 */
const SlatBox = ({ x, y, w, h, color, slat }: { x: number; y: number; w: number; h: number; color: string; slat: string }) => (
  <g transform={`translate(${x} ${y})`} strokeWidth={2}>
    <path d={`M0 0 V${-h} H${w} V0 Z`} fill={color} />
    {[0, 1].map(row => (
      <path key={row} d={`M4 ${-h + 3 + (row * (h - 3)) / 2} h${w - 8} v${(h - 3) / 2 - 3} h${8 - w} Z`} fill={slat} strokeWidth={1.6} />
    ))}
    <path d={`M0 0 V${-h} h7 V0 Z M${w} 0 V${-h} h-7 V0 Z`} fill={color} />
    <path d={`M3.5 -5 v.1 M3.5 ${5 - h} v.1 M${w - 3.5} -5 v.1 M${w - 3.5} ${5 - h} v.1`} strokeWidth={2.2} />
  </g>
);

/** 옆으로 누운 생선. 머리가 왼쪽이다 */
const Fish = ({ x, y, k = 1, turn = 0, color, belly }: { x: number; y: number; k?: number; turn?: number; color: string; belly: string }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${k})`} strokeWidth={1.8 / k}>
    <path d="M12 0 C18 -9 24 -10 27 -9 C24 -3 24 3 27 9 C22 10 17 7 12 0 Z" fill={color} />
    <path d="M-4 -8 C-2 -14 6 -14 9 -7 Z" fill={color} />
    <path d="M-19 0 C-15 -11 6 -13 16 0 C6 12 -15 11 -19 0 Z" fill={color} />
    <path d="M-18 2 C-10 5 6 5 14 1 C6 11 -14 10 -18 2 Z" fill={belly} stroke="none" />
    <path d="M-6 -6 c3 4 3 8 0 12" strokeWidth={1.5 / k} strokeOpacity={0.55} />
    <path d="M1 -4 c2 1.6 2 3 0 4.4 M6 -3 c1.6 1.4 1.6 2.6 0 3.8" strokeWidth={1.3 / k} strokeOpacity={0.4} />
    <path d="M-13 -5 C-8 -8 0 -9 5 -7" stroke="#ffffff" strokeWidth={1.8} strokeOpacity={0.7} />
    <Eye x={-11.4} y={-1.4} r={2.2} />
  </g>
);

export const FishCrates = sized(0.65, () => (
  <>
    <SlatBox x={-50} y={0} w={49} h={30} color="#6f9fd0" slat={SKY} />
    <SlatBox x={2} y={0} w={49} h={30} color={WOOD} slat={WOOD_LIGHT} />
    <path d="M-20 -58 C-24 -68 -12 -72 -6 -67 C0 -74 10 -73 14 -67 C22 -72 34 -66 28 -58 Z" fill="#ffffff" strokeWidth={2} transform="translate(-3 0)" />
    <Fish x={-8} y={-68} turn={-24} k={0.9} color="#a9bfe2" belly="#eef3fb" />
    <Fish x={14} y={-68} turn={-46} k={0.84} color="#f08a7c" belly="#ffe2d8" />
    <path d="M-20 -58 l5 -7 l7 5 l6 -6 l7 6 l7 -6 l6 6 l5 -4 l3 6 Z" fill="#e6f4fc" strokeWidth={1.6} />
    <SlatBox x={-25} y={-30} w={50} h={29} color="#6f9fd0" slat={SKY} />
    <path d="M-41 -30 l5 -7 l7 4 l4 -4 M31 -30 l4 -5 l6 3 l5 2" fill="#e6f4fc" strokeWidth={1.6} />
  </>
));

const SQUIDS = [-76, -38, 0, 38, 76] as const;

/** 오징어를 말리는 줄. 장대는 가운데에서 110씩 떨어져 있다 */
export const SquidLine = () => (
  <>
    {[-110, 110].map(x => (
      <g key={x}>
        {outlined(`M${x} 0 V-130`, WOOD_LIGHT, 5)}
        <path d={`M${x - 9} 1 C${x - 8} -8 ${x + 8} -8 ${x + 9} 1 Z`} fill={STONE} strokeWidth={2.2} />
        <circle cx={x} cy="-132" r="5" fill={WOOD} strokeWidth={2.2} />
      </g>
    ))}
    {outlined("M-110 -120 C-50 -106 50 -106 110 -120", ROPE, 1.6)}
    {SQUIDS.map((x, index) => {
      const y = -109 - (Math.abs(x) / 76) ** 2 * 6;
      return (
        <g key={x} transform={`translate(${x} ${y}) rotate(${index % 2 ? 3 : -3})`} strokeWidth={1.9}>
          <path d="M-9 28 C-13 34 -8 38 -11 44 M-4.4 30 C-7 36 -2 40 -4.6 47 M0 30 C-2 37 3 41 0 48 M4.4 30 C2 36 7 40 4.6 47 M9 28 C7 34 12 38 9 44" strokeWidth={5} />
          <path d="M-9 28 C-13 34 -8 38 -11 44 M-4.4 30 C-7 36 -2 40 -4.6 47 M0 30 C-2 37 3 41 0 48 M4.4 30 C2 36 7 40 4.6 47 M9 28 C7 34 12 38 9 44" stroke="#f9c3b4" strokeWidth={2.4} />
          <path d="M-5 5 C-13 6 -19 12 -17 18 C-12 17 -8 15 -6 12 Z M5 5 C13 6 19 12 17 18 C12 17 8 15 6 12 Z" fill="#f4ab9c" />
          <path d="M0 0 C-6 5 -12 16 -11 26 C-10 33 10 33 11 26 C12 16 6 5 0 0 Z" fill="#fad2c6" />
          <Eyes x={0} y={22} gap={4.6} r={1.9} />
          <Blush x={0} y={26} gap={7.4} r={1.9} />
          <path d="M-3.4 -4 h6.8 v9 h-6.8 Z" fill={["#8fd0b4", YELLOW, SKY, CORAL, "#b9a4e6"][index]} strokeWidth={1.5} />
        </g>
      );
    })}
  </>
);

const STALL_BANDS = Array.from({ length: 9 }, (_, index) => {
  const [top, low] = [-99 + index * 22, -115 + index * 25.55];
  const wide = 25.55;
  return { roof: `M${top} -200 h22 L${low + wide} -156 h${-wide} Z`, drop: `M${low} -158 h${wide} v9 c0 13 ${-wide} 13 ${-wide} 0 Z` };
});
/** 어묵 꼬치가 꽂힌 자리 */
const SKEWERS = [
  [-60, -108],
  [-48, -113],
  [-36, -108],
  [-24, -112],
  [-12, -107],
] as const;

/** 어묵과 생선을 파는 포장마차 */
export const FishStall = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-86 -66 V-150 H86 V-66 Z" fill={isLit ? "#f3cf9a" : "#d9b58c"} strokeWidth={2} />
    <path d="M-86 -122 H86 M-86 -94 H86" strokeWidth={1.4} strokeOpacity={0.25} />
    {outlined("M-94 0 V-154 M94 0 V-154", WOOD_LIGHT, 6)}
    <g strokeWidth={1.8}>
      <path d="M30 -146 h42 v26 h-42 Z" fill="#6b5a52" />
      <path d="M36 -139 h18 M36 -132 h26 M36 -126 h14" stroke="#fff4e4" strokeWidth={2.2} />
      <circle cx="64" cy="-138" r="2.6" fill={CORAL} stroke="none" />
    </g>
    {SKEWERS.map(([x, y]) => (
      <g key={x}>
        {outlined(`M${x} -88 V${y - 14}`, WOOD_LIGHT, 1.4)}
        <path d={`M${x - 6} ${y + 10} C${x - 9} ${y + 4} ${x + 7} ${y + 5} ${x + 5} ${y} C${x + 3} ${y - 4} ${x - 8} ${y - 3} ${x - 6} ${y - 8} C${x - 5} ${y - 12} ${x + 4} ${y - 11} ${x + 6} ${y - 8}`} strokeWidth={8} />
        <path d={`M${x - 6} ${y + 10} C${x - 9} ${y + 4} ${x + 7} ${y + 5} ${x + 5} ${y} C${x + 3} ${y - 4} ${x - 8} ${y - 3} ${x - 6} ${y - 8} C${x - 5} ${y - 12} ${x + 4} ${y - 11} ${x + 6} ${y - 8}`} stroke="#f4d09a" strokeWidth={4.8} />
      </g>
    ))}
    <path d="M-72 -72 L-74 -96 H-0 L-2 -72 Z" fill="#dfe4ee" />
    <path d="M-76 -98 H2 V-91 H-76 Z" fill="#f3f5fa" strokeWidth={2.2} />
    <path d="M-66 -80 H-34" stroke="#ffffff" strokeWidth={3} />
    <path d="M-56 -122 c-5 -6 5 -9 0 -16 M-20 -124 c-5 -6 5 -9 0 -16" stroke="#ffffff" strokeWidth={3} strokeOpacity={0.75} />
    <path d="M12 -72 L18 -86 H82 L88 -72 Z" fill="#cfe9f8" strokeWidth={2.4} />
    <path d="M18 -80 l7 -8 l8 5 l8 -6 l8 6 l8 -6 l8 6 l8 -5 l7 8 Z" fill="#f4fbff" strokeWidth={1.6} />
    <Fish x={34} y={-88} turn={-8} k={0.72} color={SKY} belly="#eef5fd" />
    <Fish x={64} y={-87} turn={6} k={0.72} color={CORAL} belly="#ffe2d8" />
    <path d="M-98 0 V-62 H98 V0 Z" fill={WOOD_LIGHT} />
    <path d="M-66 -52 V-2 M-33 -52 V-2 M0 -52 V-2 M33 -52 V-2 M66 -52 V-2" strokeWidth={1.8} strokeOpacity={0.35} />
    <path d="M-98 -8 H98 V0 H-98 Z" fill={WOOD} strokeWidth={2} />
    <path d="M-58 -46 H58 V-14 C48 -8 39 -8 29 -14 C19 -8 10 -8 0 -14 C-10 -8 -19 -8 -29 -14 C-39 -8 -48 -8 -58 -14 Z" fill={NAVY} strokeWidth={2.4} />
    <path d="M-50 -40 H50" stroke="#fff4e4" strokeWidth={2} strokeDasharray="4 5" />
    <Fish x={-4} y={-26} k={0.84} color="#fff4e4" belly="#ffffff" />
    <path d="M-40 -22 c4 -4 8 -4 12 0 M30 -22 c4 -4 8 -4 12 0" stroke="#9fc4ec" strokeWidth={2.4} />
    <path d="M-106 -60 H106 V-73 H-106 Z" fill="#fff4e4" />
    <path d="M-100 -69 H100" stroke="#ffffff" strokeWidth={3} />
    {STALL_BANDS.map(({ roof, drop }, index) => (
      <g key={roof} fill={index % 2 ? "#fff4e4" : NAVY} strokeWidth={2}>
        <path d={drop} />
        <path d={roof} />
      </g>
    ))}
    {outlined("M-100 -201 C-50 -205 50 -205 100 -201", "#8ea2cb", 5.4)}
    {[-72, 72].map(x => (
      <g key={x}>
        <path d={`M${x} -146 v8`} strokeWidth={2} />
        <path d={`M${x - 7} -138 h14 M${x - 6} -113 h12`} strokeWidth={5} />
        <path d={`M${x - 7} -136 C${x - 15} -131 ${x - 15} -120 ${x - 7} -115 H${x + 7} C${x + 15} -120 ${x + 15} -131 ${x + 7} -136 Z`} fill={isLit ? "#ffb27a" : CORAL} strokeWidth={2.2} />
        <path d={`M${x - 12} -130 C${x - 4} -128 ${x + 4} -128 ${x + 12} -130 M${x - 12} -121 C${x - 4} -119 ${x + 4} -119 ${x + 12} -121`} strokeWidth={1.4} strokeOpacity={0.4} />
        <path d={`M${x} -112 v7`} stroke="#f2c14e" strokeWidth={3} />
      </g>
    ))}
  </>
);

export const Anchor = sized(0.8, () => (
  <g transform="rotate(-14 0 0)">
    <circle cx="0" cy="-82" r="8" fill="none" strokeWidth={8.4} />
    <circle cx="0" cy="-82" r="8" fill="none" stroke="#8ea2cb" strokeWidth={4.8} />
    <path d="M-5 -72 H5 L7 -14 C20 -16 29 -26 30 -38 L21 -34 C20 -40 32 -54 36 -58 C42 -52 48 -38 46 -32 L39 -37 C38 -12 20 4 0 6 C-20 4 -38 -12 -39 -37 L-46 -32 C-48 -38 -42 -52 -36 -58 C-32 -54 -20 -40 -21 -34 L-30 -38 C-29 -26 -20 -16 -7 -14 Z" fill={NAVY} />
    <path d="M-22 -63 C-22 -68 22 -68 22 -63 C22 -57 -22 -57 -22 -63 Z" fill={NAVY} strokeWidth={2.4} />
    <circle cx="-23" cy="-62" r="4.4" fill="#8ea2cb" strokeWidth={2} />
    <circle cx="23" cy="-62" r="4.4" fill="#8ea2cb" strokeWidth={2} />
    <path d="M-1.6 -54 V-12 M-33 -26 C-27 -10 -14 -2 -2 0" stroke="#b9c8e6" strokeWidth={2.6} strokeOpacity={0.85} />
    {outlined("M-5 -48 L6 -43 M-5.6 -41 L6.4 -36 M-6 -34 L7 -29", ROPE, 3)}
    {outlined("M7 -30 C22 -26 12 -10 24 -6 C34 -3 40 4 54 6", ROPE, 3)}
  </g>
));

export const Buoy = sized(0.7, ({ color = CORAL }: { color?: string }) => (
  <>
    <circle cx="0" cy="-37" r="4.4" fill="none" strokeWidth={5.4} />
    <circle cx="0" cy="-37" r="4.4" fill="none" stroke={ROPE} strokeWidth={2.4} />
    <path d="M-5 -28 C-5 -34 5 -34 5 -28 Z" fill="#8ea2cb" strokeWidth={2} />
    <circle cx="0" cy="-15" r="15" fill={color} />
    <path d="M-14.6 -18 C-6 -12 6 -12 14.6 -18 L14.4 -10 C6 -4 -6 -4 -14.4 -10 Z" fill="#fff8ee" strokeWidth={1.8} />
    <path d="M-8 -24 C-5 -27 -1 -28 2 -27.6" stroke="#ffffff" strokeWidth={3} strokeOpacity={0.8} />
  </>
));

export const NetPile = sized(0.8, () => (
  <>
    <path d="M-48 0 C-50 -12 -40 -18 -34 -20 C-32 -32 -14 -38 -2 -31 C10 -42 32 -34 33 -20 C44 -18 50 -10 47 0 C30 5 -30 5 -48 0 Z" fill="#7fc4ab" />
    <path
      d="M-44 -8 C-34 -14 -28 -4 -18 -10 C-8 -15 -2 -4 8 -10 C18 -15 24 -4 34 -10 C38 -12 42 -10 45 -7 M-36 -20 C-26 -12 -20 -24 -10 -18 C0 -12 6 -24 16 -18 C24 -13 28 -22 33 -19 M-26 -30 C-18 -22 -12 -32 -2 -28 C6 -24 12 -34 22 -29 M-40 -16 L-30 -2 M-28 -26 L-6 1 M-10 -33 L18 1 M8 -35 L38 -2 M36 -16 L24 2 M28 -30 L0 2 M6 -34 L-22 1 M-14 -34 L-40 -4"
      stroke="#d8f3e6"
      strokeWidth={1.7}
      strokeOpacity={0.9}
    />
    {outlined("M-46 -4 C-30 -14 -20 2 -4 -6 C12 -13 24 3 46 -4", ROPE, 3)}
    {([[-34, -9, YELLOW], [-8, -7, "#fff4e4"], [18, -7, CORAL], [38, -5, YELLOW]] as const).map(([x, y, color]) => (
      <g key={x}>
        <ellipse cx={x} cy={y} rx="7" ry="5.4" fill={color} strokeWidth={2} />
        <path d={`M${x - 3} ${y - 2.6} h4`} stroke="#ffffff" strokeWidth={1.8} strokeOpacity={0.8} />
      </g>
    ))}
  </>
));

const ROPE = "#e6cfa0";

/** 갑판에 둥글게 사려 둔 밧줄 */
export const RopeCoil = sized(0.6, () => (
  <>
    {outlined("M36 0 C60 8 74 -4 96 4", ROPE, 6)}
    <path d="M96 -1 c6 0 8 4 6 9 c-4 1 -8 0 -9 -2 Z" fill="#f2c14e" strokeWidth={2} />
    <path d="M52 2 l4 6 M64 2 l4 6 M77 -1 l3 6" strokeWidth={1.5} strokeOpacity={0.45} />
    {([[44, 15, -3], [42, 14, -10], [39, 13, -17], [35, 11.6, -23.6]] as const).map(([rx, ry, y], index) => (
      <g key={y}>
        <path d={`M${-rx} ${y} C${-rx} ${y - ry * 1.3} ${rx} ${y - ry * 1.3} ${rx} ${y} C${rx} ${y + ry * 1.3} ${-rx} ${y + ry * 1.3} ${-rx} ${y} Z`} fill={index % 2 ? "#eed9ae" : ROPE} strokeWidth={2.4} />
        <path
          d={Array.from({ length: 11 }, (_, i) => {
            const t = 0.12 + (i / 10) * 0.76;
            const angle = Math.PI * (1 - t);
            return `M${(Math.cos(angle) * rx * 0.97 - 2.6).toFixed(1)} ${(y + Math.sin(angle) * ry * 0.97 - 5.4).toFixed(1)} l5 5`;
          }).join(" ")}
          strokeWidth={1.4}
          strokeOpacity={0.42}
        />
      </g>
    ))}
    <ellipse cx="0" cy="-25.4" rx="25" ry="7" fill={ROPE} strokeWidth={2} />
    <ellipse cx="0" cy="-24.6" rx="16" ry="4.4" fill="#8a6540" strokeWidth={2} />
  </>
));

/** 테를 두른 나무통 */
export const Barrel = sized(0.8, () => (
  <>
    <path d="M-24 -2 C-34 -22 -34 -46 -24 -66 H24 C34 -46 34 -22 24 -2 C10 5 -10 5 -24 -2 Z" fill={WOOD} />
    <path d="M-17 1 C-23 -20 -23 -44 -17 -64 M-6 3 C-8 -20 -8 -44 -6 -60 M6 3 C8 -20 8 -44 6 -60 M17 1 C23 -20 23 -44 17 -64" strokeWidth={1.7} strokeOpacity={0.45} />
    {[[-30.6, -17], [-30.8, -47]].map(([x, y]) => (
      <g key={y}>
        <path d={`M${x} ${y} C-11 ${y! + 7} 11 ${y! + 7} ${-x!} ${y}`} strokeWidth={9.4} strokeLinecap="butt" />
        <path d={`M${x} ${y} C-11 ${y! + 7} 11 ${y! + 7} ${-x!} ${y}`} stroke="#9aa5c0" strokeWidth={6} strokeLinecap="butt" />
        <path d={`M-22 ${y! + 1} C-12 ${y! + 4} -4 ${y! + 4.6} 2 ${y! + 4.6}`} stroke="#dfe5f2" strokeWidth={1.8} />
        <path d={`M-19 ${y! + 4} v.1 M19 ${y! + 4} v.1`} strokeWidth={2.6} />
      </g>
    ))}
    <ellipse cx="0" cy="-66" rx="25" ry="8" fill={WOOD} strokeWidth={2.6} />
    <ellipse cx="0" cy="-66.6" rx="19.6" ry="5.6" fill={WOOD_LIGHT} strokeWidth={2} />
    <path d="M-10 -71 L-10 -62.4 M0 -72 V-61.4 M10 -71 L10 -62.4" strokeWidth={1.4} strokeOpacity={0.4} />
    <circle cx="4" cy="-32" r="5.4" fill="#8a6a55" strokeWidth={2} />
    <circle cx="4" cy="-32" r="2.2" fill="#d9a878" strokeWidth={1.4} />
  </>
));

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
  <g data-mat="city">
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
  </g>
);

/** 강을 가로지르는 다리. 옆으로 이어 붙는다 */
export const Bridge = ({ isLit }: { isLit: boolean }) => (
  <>
    {Array.from({ length: 8 }, (_, index) => {
      const x = index * 207.5;
      return (
        <g key={index}>
          <path d={`M${x} 510 H${x + 207.5} V518 C${x + 190} 520 ${x + 186} 540 ${x + 184} 548 C${x + 170} 522 ${x + 66} 522 ${x + 32} 548 C${x + 30} 538 ${x + 24} 520 ${x} 518 Z`} fill="#cdd6e8" strokeWidth={2.2} />
          <path d={`M${x - 4} 514 h36 l-3 40 h-30 Z`} fill="#dfe5f0" strokeWidth={2.2} />
          <path d={`M${x - 8} 550 h44 v8 h-44 Z`} fill="#c2cbdf" strokeWidth={2.2} />
          <path d={`M${x + 3} 520 l-1.6 28`} stroke="#ffffff" strokeWidth={3} strokeOpacity={0.8} />
          <path d={`M${x + 104} 498 V480`} strokeWidth={5} />
          <path d={`M${x + 104} 498 V480`} stroke="#aebad4" strokeWidth={2.4} />
          <path d={`M${x + 97} 480 C${x + 97} 470 ${x + 111} 470 ${x + 111} 480 Z`} fill="#8ea2cb" strokeWidth={1.8} />
          <circle cx={x + 104} cy={483} r="5" fill={isLit ? LIT : "#fff8ee"} strokeWidth={1.8} />
        </g>
      );
    })}
    <path d={Array.from({ length: 80 }, (_, index) => `M${index * 20.75 + 6} 494 v8`).join(" ")} stroke="#aebad4" strokeWidth={2.4} />
    <path d="M0 493 H1660" strokeWidth={5} strokeOpacity={0.7} />
    <path d="M0 493 H1660" stroke="#f6f8fc" strokeWidth={2.8} />
    <path d="M0 501 H1660 V513 H0 Z" fill="#f6f8fc" stroke="none" />
    <path d="M0 501 H1660 M0 513 H1660" strokeWidth={2.2} strokeOpacity={0.7} />
    <path d="M0 509 H1660" stroke="#f0a89c" strokeWidth={3.4} />
  </>
);

const RAMEN_BANDS = Array.from({ length: 6 }, (_, index) => {
  const [top, low] = [-70 + index * 16, -80 + index * 18.6];
  return { roof: `M${top} -134 h16 L${low + 18.6} -108 h-18.6 Z`, drop: `M${low} -109 h18.6 v5 c0 10 -18.6 10 -18.6 0 Z` };
});

/** 김이 나는 라면 그릇. 바닥 가운데가 (x, y)다 */
const RamenBowl = ({ x, y, k = 1 }: { x: number; y: number; k?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`} strokeWidth={2 / k}>
    <path d="M8 -20 L30 -44 M13 -19 L36 -40" strokeWidth={5} />
    <path d="M8 -20 L30 -44 M13 -19 L36 -40" stroke={WOOD_LIGHT} strokeWidth={2.4} />
    <path d="M-24 -19 C-22 -29 22 -29 24 -19 Z" fill="#f6cf5f" />
    <path d="M-18 -21 C-12 -27 -6 -19 0 -24 C6 -28 10 -20 17 -23" stroke="#fff0b8" strokeWidth={2.6} />
    <ellipse cx="-9" cy="-24" rx="7" ry="4.6" fill="#ffffff" strokeWidth={1.6 / k} />
    <circle cx="-9" cy="-24" r="2.6" fill="#f6a94a" stroke="none" />
    <path d="M3 -28 l7 1 l-1 7 l-7 -1 Z" fill="#5f9a62" strokeWidth={1.6 / k} />
    <path d="M-27 -20 H27 C26 -8 16 0 10 0 H-10 C-16 0 -26 -8 -27 -20 Z" fill={CORAL} />
    <path d="M-22 -13 l5 -4 l5 4 l5 -4 l5 4 l5 -4 l5 4 l5 -4 l5 4" stroke="#fff4e4" strokeWidth={2} />
  </g>
);

/** 라면을 끓여 먹는 강변 매점 */
export const RamenStand = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-94 0 V-150 H94 V0 Z" fill="#fff0da" />
    <path d="M-94 -140 H94 M-94 -52 H94" strokeWidth={1.6} strokeOpacity={0.25} />
    <path d="M-94 -40 V0 H94 V-40 Z" fill="#f2b45a" strokeWidth={2.4} />
    <path d="M-70 -38 V-2 M-46 -38 V-2 M-22 -38 V-2 M2 -38 V-2 M26 -38 V-2" strokeWidth={1.6} strokeOpacity={0.35} />
    <path d="M-76 -112 H30 V-58 H-76 Z" fill="#fff8ee" strokeWidth={2.4} />
    <path d="M-70 -108 H24 V-60 H-70 Z" fill={isLit ? LIT : "#bfe0f3"} strokeWidth={2} />
    <path d="M-56 -66 l20 -36 M-44 -66 l12 -22 M-6 -66 l20 -36" stroke="#ffffff" strokeWidth={4} strokeOpacity={0.7} />
    <path d="M-23 -108 V-60" stroke="#fff8ee" strokeWidth={5} />
    <path d="M-25.6 -108 V-60 M-20.4 -108 V-60" strokeWidth={1.4} strokeOpacity={0.5} />
    <RamenBowl x={-46} y={-60} k={0.62} />
    <RamenBowl x={2} y={-60} k={0.62} />
    <path d="M-84 -62 H38 V-52 H-84 Z" fill={WOOD_LIGHT} strokeWidth={2.4} />
    <path d="M-74 -52 l8 12 M28 -52 l-8 12" strokeWidth={3} />
    {RAMEN_BANDS.map(({ roof, drop }, index) => (
      <g key={roof} fill={index % 2 ? "#fff8ee" : CORAL} strokeWidth={1.9}>
        <path d={drop} />
        <path d={roof} />
      </g>
    ))}
    <path d="M42 0 V-92 C42 -112 84 -112 84 -92 V0 Z" fill="#fff8ee" strokeWidth={2.4} />
    <path d="M47 0 V-90 C47 -105 79 -105 79 -90 V0 Z" fill={WOOD} strokeWidth={2.4} />
    <path d="M52 -58 V-86 C52 -97 74 -97 74 -86 V-58 Z" fill={isLit ? LIT : GLASS} strokeWidth={2} />
    <path d="M56 -64 l12 -22" stroke="#ffffff" strokeWidth={3} strokeOpacity={0.8} />
    <path d="M53 -48 H73 V-10 H53 Z" strokeWidth={1.6} strokeOpacity={0.4} />
    <circle cx="53.6" cy="-50" r="2.6" fill="#f2c14e" strokeWidth={1.6} />
    <path d="M-110 -146 L-96 -176 H96 L110 -146 Z" fill={CORAL} />
    <path d="M-104 -157 C-94 -150 -84 -150 -74 -157 C-64 -150 -54 -150 -44 -157 C-34 -150 -24 -150 -14 -157 C-4 -150 6 -150 16 -157 C26 -150 36 -150 46 -157 C56 -150 66 -150 76 -157 C86 -150 96 -150 104 -157" strokeWidth={1.7} strokeOpacity={0.45} />
    <path d="M-98 -168 C-90 -162 -80 -162 -72 -168 C-62 -162 -52 -162 -42 -168 M42 -168 C52 -162 62 -162 72 -168 C80 -162 90 -162 98 -168" strokeWidth={1.7} strokeOpacity={0.35} />
    <path d="M-114 -148 H114 V-139 H-114 Z" fill="#fff8ee" strokeWidth={2.4} />
    <path d="M-52 -170 C-56 -218 56 -218 52 -170 Z" fill="#fff8ee" />
    <path d="M-46 -173 C-48 -210 48 -210 46 -173 Z" fill="#8fd0b4" strokeWidth={2} />
    <RamenBowl x={-2} y={-174} k={0.8} />
    <path d="M-14 -199 c-4 -4 4 -6 0 -10 M-2 -201 c-4 -4 4 -6 0 -10" stroke="#ffffff" strokeWidth={2.6} />
    <g strokeWidth={2.2}>
      <path d="M-92 1 L-88 -34 H-62 L-58 1 M-86 -8 H-64" strokeWidth={3} />
      <path d="M-91 -36 H-59 V-6 H-91 Z" fill="#6b5a52" />
      <path d="M-86 -29 h14 M-86 -22 h20 M-86 -15 h12" stroke="#fff4e4" strokeWidth={2.2} />
      <circle cx="-66" cy="-29" r="2.6" fill={CORAL} stroke="none" />
    </g>
  </>
);

const BIKE_FRAME = "M-60 -19 L-24 -48 H42 L60 -19 M-60 -19 H22 L42 -48 M-24 -48 L-8 -19 M22 -19 L24 -52 M-24 -48 V-54 M42 -48 L38 -66 M30 -66 h16";

const SPOKE_LINES = Array.from({ length: 6 }, (_, i) => {
  const [x, y] = [Math.cos((i * Math.PI) / 6) * 15.4, Math.sin((i * Math.PI) / 6) * 15.4];
  return `M${(-x).toFixed(1)} ${(-y).toFixed(1)} L${x.toFixed(1)} ${y.toFixed(1)}`;
}).join(" ");

/** 둘이 타는 자전거. 안장은 가운데에서 24씩 떨어져 있고 오른쪽을 보고 있다 */
export const TandemBike = ({ color = CORAL }: { color?: string }) => (
  <>
    {[-60, 60].map(x => (
      <g key={x} transform={`translate(${x} -19)`}>
        <circle cx="0" cy="0" r="17.4" fill="none" strokeWidth={7} />
        <circle cx="0" cy="0" r="17.4" fill="none" stroke="#6b6673" strokeWidth={3.8} />
        <circle cx="0" cy="0" r="14.4" fill="none" stroke="#fff4e4" strokeWidth={2.4} />
        <path d={SPOKE_LINES} stroke="#aab3c8" strokeWidth={1.2} />
        <circle cx="0" cy="0" r="4" fill="#dfe4ee" strokeWidth={2} />
      </g>
    ))}
    {outlined("M-60 -19 H-8 H22", "#aab3c8", 1.4)}
    {outlined(BIKE_FRAME, color, 5)}
    <path d="M-22 -49.6 H40" stroke="#ffb7a8" strokeWidth={1.8} />
    {outlined("M-79 -24 C-78 -44 -46 -46 -41 -26 M41 -26 C46 -46 78 -44 79 -24", color, 3)}
    {[-8, 22].map(x => (
      <g key={x}>
        <circle cx={x} cy="-19" r="7" fill="#dfe4ee" strokeWidth={2} />
        <path d={`M${x - 7} -11 l14 -16`} strokeWidth={3} />
        <path d={`M${x - 11} -10 h7 M${x + 4} -28 h7`} strokeWidth={4.4} />
      </g>
    ))}
    {[-25, 23].map(x => (
      <g key={x}>
        <path d={`M${x + 1} -54 v6`} strokeWidth={3.4} />
        <path d={`M${x - 14} -58 C${x - 14} -66 ${x - 2} -63 ${x + 4} -62 C${x + 12} -61.4 ${x + 14} -57 ${x + 9} -55.6 C${x + 2} -54.6 ${x - 3} -52 ${x - 9} -52.6 C${x - 13} -53 ${x - 14} -55 ${x - 14} -58 Z`} fill="#8a6a55" strokeWidth={2} />
        <path d={`M${x - 10} -60 C${x - 7} -61.6 ${x - 2} -61 ${x + 3} -60`} stroke="#c9a58c" strokeWidth={1.8} />
      </g>
    ))}
    {outlined("M39 -67 C36 -72 26 -72 22 -68", "#aab3c8", 2)}
    <path d="M27 -72 C22 -73 18 -70 18 -67" strokeWidth={6} />
    <path d="M27 -72 C22 -73 18 -70 18 -67" stroke="#8a6a55" strokeWidth={3} />
    <circle cx="36" cy="-73" r="3.6" fill="#f2c14e" strokeWidth={1.8} />
    <g strokeWidth={1.8}>
      {([[52, -64, "#f7b2c4"], [66, -65, "#fff4e4"], [59, -70, "#b9a4e6"]] as const).map(([x, y, petal]) => (
        <g key={x}>
          {[0, 1, 2, 3, 4].map(i => (
            <circle key={i} cx={x + Math.cos((i * Math.PI * 2) / 5 - 1.57) * 3.4} cy={y + Math.sin((i * Math.PI * 2) / 5 - 1.57) * 3.4} r="2.8" fill={petal} strokeWidth={1.3} />
          ))}
          <circle cx={x} cy={y} r="2" fill={YELLOW} strokeWidth={1.1} />
        </g>
      ))}
      <path d="M44 -58 C44 -63 48 -66 50 -61 C54 -66 57 -65 59 -61 C62 -66 66 -65 68 -61 C71 -66 75 -62 74 -58 Z" fill="#8cc68f" />
      <path d="M45 -60 H75 L70 -40 H50 Z" fill={WOOD_LIGHT} />
      <path d="M50 -58 L54 -41 M57 -58 L58 -41 M63 -58 L62 -41 M70 -58 L66 -41 M47 -53 H73 M49 -47 H71" strokeWidth={1.4} strokeOpacity={0.4} />
      <path d="M43 -61 H77" strokeWidth={6} />
      <path d="M43 -61 H77" stroke={WOOD_LIGHT} strokeWidth={3} />
    </g>
  </>
);

/** 연의 몸. 가운데가 (0, 0)이다 */
export const KITE_PATH = "M0 -34 L24 0 L0 44 L-24 0 Z";

/** 땅에 놓인 얼레의 가운데 */
export const REEL_AT = { x: -24, y: -10.5 } as const;

/** 연줄을 감은 얼레. 가운데가 (0, 0)이다 */
export const KiteReel = sized(0.78, () => (
  <>
    {outlined("M-17 0 H17", WOOD, 3)}
    <path d="M-11 -12 H11 V12 H-11 Z" fill="#fff4e4" strokeWidth={2.2} />
    <path d="M-10 -7 L10 -4 M-10 -2 L10 1 M-10 3 L10 6" stroke={CORAL} strokeWidth={2} />
    <path d="M-14 -13 h7 v26 h-7 Z M7 -13 h7 v26 h-7 Z" fill={WOOD_LIGHT} strokeWidth={2.2} />
  </>
));

/** 땅에 내려놓은 연과 얼레 */
export const KiteStand = () => (
  <>
    <path d="M-7 5 C-20 14 -26 -2 -38 6 C-44 10 -50 6 -54 8" strokeWidth={2} />
    <path d="M-20 4 l-7 -5 l-1 9 Z M-20 4 l7 -4 l0 9 Z M-41 6 l-7 -5 l-1 9 Z M-41 6 l7 -4 l0 9 Z" fill="#8fd0b4" strokeWidth={1.6} />
    <g transform="translate(6 -32) rotate(18)">
      <path d={KITE_PATH} fill={CORAL} />
      <path d="M0 -34 L24 0 H0 Z M0 0 V44 L-24 0 Z" fill={YELLOW} strokeWidth={2} />
      <path d="M0 -34 V44 M-24 0 H24" stroke="#8a6a55" strokeWidth={2.6} />
      <circle cx="0" cy="2" r="12" fill="#fff8ee" strokeWidth={2.2} />
      <Eyes x={0} y={1} gap={4.6} r={2} />
      <Blush x={0} y={5} gap={7.6} r={1.8} />
      <path d="M-2.4 6 C-1 8 1 8 2.4 6" strokeWidth={1.5} />
    </g>
    <g transform={`translate(${REEL_AT.x} ${REEL_AT.y})`}>
      <KiteReel />
    </g>
  </>
);

/** 비눗방울 막대. 쥐는 자리가 (0, 0)이고 고리가 위로 간다 */
export const WAND = { x: 19, y: -38, lean: 0.27, long: 34 } as const;
export const BubbleWand = () => (
  <>
    {outlined(`M0 8 V${-WAND.long + 8}`, YELLOW, 2.4)}
    <circle cx="0" cy={-WAND.long} r="8.4" fill="#dff4ff" fillOpacity={0.6} strokeWidth={6} />
    <circle cx="0" cy={-WAND.long} r="8.4" fill="none" stroke={YELLOW} strokeWidth={2.8} />
  </>
);

/** 비눗방울 놀이. 작은 걸상에 올려 둔 통과 막대다 */
export const BubbleKit = sized(0.62, () => (
  <>
    {outlined("M-15 0 l4 -22 M15 0 l-4 -22 M-13 -9 H13", WOOD, 2.6)}
    <path d="M-24 -30 C-24 -34 24 -34 24 -30 V-25 C24 -21 -24 -21 -24 -25 Z" fill={WOOD_LIGHT} strokeWidth={2.4} />
    <path d="M-19 -31 C-22 -52 -16 -56 -11 -58 V-64 H5 V-58 C10 -56 16 -52 13 -31 C6 -28 -12 -28 -19 -31 Z" fill="#a6dcf2" strokeWidth={2.4} />
    <path d="M-18.6 -46 C-10 -42 4 -42 12.6 -46 L13 -31 C6 -28 -12 -28 -19 -31 Z" fill="#f7b2c4" strokeWidth={1.8} />
    <path d="M-12 -65 H6" strokeWidth={6.4} />
    <path d="M-12 -65 H6" stroke="#fff8ee" strokeWidth={3.4} />
    <Eyes x={-3} y={-38} gap={5} r={2} />
    <path d="M-5 -34 C-4 -32.4 -2 -32.4 -1 -34" strokeWidth={1.5} />
    <path d="M-15 -52 C-14.6 -55 -13 -56 -11 -57" stroke="#ffffff" strokeWidth={2.4} />
    <g data-part="wand" transform={`translate(${WAND.x} ${WAND.y}) rotate(${(WAND.lean * 180) / Math.PI})`}>
      <BubbleWand />
    </g>
    {([[-26, -66, 8], [-12, -82, 5.4], [8, -88, 7], [44, -90, 5]] as const).map(([x, y, r]) => (
      <g key={x}>
        <circle cx={x} cy={y} r={r} fill="#d8f1ff" fillOpacity={0.6} strokeWidth={1.5} strokeOpacity={0.7} />
        <path d={`M${x - r * 0.5} ${y - r * 0.3} C${x - r * 0.4} ${y - r * 0.6} ${x - r * 0.1} ${y - r * 0.66} ${x + r * 0.1} ${y - r * 0.6}`} stroke="#ffffff" strokeWidth={1.8} />
        <path d={`M${x + r * 0.5} ${y + r * 0.3} C${x + r * 0.4} ${y + r * 0.6} ${x + r * 0.1} ${y + r * 0.66} ${x - r * 0.1} ${y + r * 0.6}`} stroke="#f7b2d4" strokeWidth={1.5} />
      </g>
    ))}
  </>
));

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
  <g data-mat="cliff">
    <path d={`${CLIFF_TOPS[0]} L1210 280 ${CLIFF_TOPS[1].slice(10)} V620 H-80 Z`} fill={ROCK} stroke="none" />
    <path d="M960 280 C954 400 940 520 910 620 H1290 C1260 520 1246 400 1240 280 Z" fill={ROCK_DARK} stroke="none" />
    {CLIFF_TOPS.map(d => (
      <path key={d} d={d} stroke={LEAF} strokeWidth={12} />
    ))}
  </g>
);

/** 절벽에 늘어진 덩굴들 */
export const CliffVines = (
  <>
    <Vine x={340} y={334} length={90} />
    <Vine x={812} y={290} length={120} />
    <Vine x={930} y={286} length={70} />
    <Vine x={1262} y={286} length={110} />
    <Vine x={1560} y={300} length={80} />
    <Vine x={1930} y={340} length={100} />
  </>
);

/** 돌탑의 돌. 밑돌부터 가운데의 x와 y, 반폭, 반높이, 기운 각(도), 색이다 */
export const CAIRN_STONES = [
  { x: -2, y: -10, rx: 27, ry: 11, tip: -2, color: STONE_DARK },
  { x: 2, y: -28, rx: 21, ry: 9.4, tip: 3, color: STONE },
  { x: -2, y: -43.6, rx: 15.6, ry: 8, tip: -4, color: STONE_DARK },
  { x: 2, y: -56, rx: 10.6, ry: 6.6, tip: 5, color: STONE },
  { x: -2, y: -66, rx: 6.6, ry: 5, tip: 0, color: "#d9dde6" },
] as const;

/** 돌탑의 돌 하나. 가운데가 (0, 0)이다 */
export const CairnStone = ({ index }: { index: number }) => {
  const { rx, ry, tip, color } = CAIRN_STONES[index]!;
  return (
    <g transform={`rotate(${tip})`}>
      <path d={`M${-rx} ${ry * 0.2} C${-rx * 1.02} ${-ry * 0.9} ${-rx * 0.4} ${-ry * 1.1} ${rx * 0.1} ${-ry} C${rx * 0.7} ${-ry * 0.96} ${rx * 1.06} ${-ry * 0.3} ${rx} ${ry * 0.3} C${rx * 0.9} ${ry * 1.14} ${-rx * 0.86} ${ry * 1.14} ${-rx} ${ry * 0.2} Z`} fill={color} />
      <path d={`M${-rx * 0.62} ${-ry * 0.44} C${-rx * 0.4} ${-ry * 0.7} ${-rx * 0.1} ${-ry * 0.74} ${rx * 0.16} ${-ry * 0.68}`} stroke="#ffffff" strokeWidth={2.2} strokeOpacity={0.75} />
    </g>
  );
};

/** 밑돌과 그 위의 돌 하나는 처음부터 있고, 그 위로 세 개를 쌓는다 */
export const CAIRN_BASE = 2;

/** 쌓기 전의 돌이 돌탑 앞에 놓인 자리. 어느 쪽에서 와도 손이 닿게 가운데로 모아 둔다 */
export const CAIRN_SPARES = [
  { x: 1, front: 18 },
  { x: -13, front: 11 },
  { x: 14, front: 12 },
] as const;

/** 돌탑. stage 0은 밑돌뿐이고 3이면 다 쌓은 것이다 */
export const Cairn = ({ stage }: { stage: number }) => (
  <>
    {CAIRN_STONES.slice(0, stage + CAIRN_BASE).map(({ x, y }, index) => (
      <g key={y} transform={`translate(${x} ${y})`}>
        <CairnStone index={index} />
      </g>
    ))}
      <path d="M-26 -1 C-30 -9 -20 -12 -17 -7 C-14 -12 -6 -8 -8 -1 C-12 2 -22 2 -26 -1 Z" fill={MOSS} strokeWidth={1.8} />
      {stage >= 3 && (
        <>
          <path d="M-3 -71 C-3 -77 -2 -79 0 -81" stroke="#5f9a62" strokeWidth={2.4} />
          <path d="M0 -81 C-8 -88 -13 -82 -11 -78 C-6 -76 -2 -78 0 -81 Z M0 -81 C6 -90 13 -86 12 -81 C8 -78 3 -78 0 -81 Z" fill={LEAF} strokeWidth={1.7} />
        </>
      )}
  </>
);

/** 산딸기 한 알. 꼭지가 위다 */
export const Raspberry = ({ x, y, k = 1, color = CORAL }: { x: number; y: number; k?: number; color?: string }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`}>
    <path d="M-7 -4 C-10 6 -4 12 0 12 C4 12 10 6 7 -4 Z" fill={color} strokeWidth={2.2} />
    {([[-4.4, -1], [0, -0.4], [4.4, -1], [-3.6, 3.6], [1.2, 4], [4.4, 3], [-1.4, 8], [2, 8]] as const).map(([dx, dy]) => (
      <circle key={`${dx}${dy}`} cx={dx} cy={dy} r="2.5" fill={color} strokeWidth={0.9} strokeOpacity={0.5} />
    ))}
    <path d="M-4.6 -1.6 v.1 M-3.8 3 v.1 M0 -1 v.1" stroke="#ffffff" strokeWidth={1.7} strokeOpacity={0.85} />
    <path d="M-8 -4 C-6 -8 -3 -6 0 -9 C3 -6 6 -8 8 -4 C5 -3 3 -4.4 0 -2 C-3 -4.4 -5 -3 -8 -4 Z" fill="#7dbb7f" strokeWidth={1.5} />
  </g>
);

/** 산딸기 */
export const Berries = () => (
  <>
    <path d="M0 0 C-2 -14 -10 -24 -17 -28 M0 0 C2 -14 10 -26 15 -32 M0 0 C0 -12 -1 -18 -2 -24" strokeWidth={5} />
    <path d="M0 0 C-2 -14 -10 -24 -17 -28 M0 0 C2 -14 10 -26 15 -32 M0 0 C0 -12 -1 -18 -2 -24" strokeWidth={2.4} stroke="#6fae72" />
    <path d="M-1 -4 C-10 -14 -24 -12 -28 -4 C-22 3 -9 4 -1 -4 Z M2 -6 C9 -17 23 -17 28 -9 C23 0 10 2 2 -6 Z" fill="#8cc68f" strokeWidth={2} />
    <path d="M-4 -5 C-12 -8 -18 -7 -24 -4 M5 -7 C12 -11 18 -11 24 -9" stroke="#5f9a62" strokeWidth={1.5} />
    <g data-part="fruit">
      <Raspberry x={-18} y={-26} />
      <Raspberry x={16} y={-30} />
      <Raspberry x={-1} y={-22} k={0.86} color="#f08a7c" />
    </g>
  </>
);

/** 앉아 쉬는 너럭바위 */
export const FlatRock = () => (
  <>
    <path d="M-64 0 C-72 -12 -60 -24 -44 -25 C-30 -31 -8 -29 4 -28 C20 -33 44 -30 52 -23 C66 -20 72 -8 64 0 C40 5 -40 5 -64 0 Z" fill={STONE_DARK} />
    <path d="M-58 -17 C-52 -27 -32 -28 -14 -27 C4 -31 36 -30 48 -23 C60 -20 58 -12 46 -11 C20 -8 -36 -8 -52 -11 C-59 -12 -60 -14 -58 -17 Z" fill="#d9dde6" strokeWidth={2} />
    <path d="M-44 -20 C-34 -24 -22 -24 -12 -23 M10 -25 C18 -26 28 -26 36 -23" stroke="#ffffff" strokeWidth={2.6} strokeOpacity={0.8} />
    <path d="M18 -9 L14 -2 L20 2 M-22 -9 L-26 -4" strokeWidth={1.8} strokeOpacity={0.45} />
    <path d="M-66 0 C-70 -10 -58 -15 -53 -8 C-49 -14 -38 -12 -38 -4 L-40 1 C-48 3 -58 3 -66 0 Z M40 1 C38 -8 48 -10 52 -5 C57 -10 66 -6 63 0 C56 3 46 3 40 1 Z" fill={MOSS} strokeWidth={2} />
    <path d="M-58 -5 v.1 M-48 -4 v.1 M52 -2 v.1" stroke="#c4e2b6" strokeWidth={3} />
  </>
);

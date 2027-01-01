import type { ReactNode } from "react";
import type { TPlantId, TPlantStage } from "./garden";

/**
 * 목장의 텃밭 그림. 밭과 식물은 바닥에 닿는 가운데가 (0, 0)이고, 거둔 것(Produce)은 가운데가 (0, 0)이다.
 * 장면뿐 아니라 텃밭 시트와 카드에서도 같은 그림을 쓴다
 */

const LEAF = "#9ccf9a";
const LEAF_DARK = "#7dbb7f";
const VEIN = "#d3ecb8";
const STEM = "#5f9a5c";
const CORAL = "#e8695a";
const YELLOW = "#f6cf5f";
const PINK = "#f7a8c0";
const ORANGE = "#f29a4a";
const PUMPKIN = "#f0913d";
const WHITE = "#ffffff";
const WOOD = "#c9966b";

/** 식물을 심는 이랑의 자리 */
const ROWS = [-46, 0, 46] as const;
/** 이랑 꼭대기의 높이. 여기에 식물의 밑동이 온다 */
export const SOIL_Y = -9;

const DRY = { rim: "#8a5f41", hill: "#b0865f", light: "#cda77f" };
const WET = { rim: "#62422f", hill: "#7d573f", light: "#9a7355" };

/** 밭 한 뙈기. 오늘 물을 줬으면 흙이 젖어 짙고 물방울이 맺힌다 */
export const GardenBed = ({ isWet }: { isWet: boolean }) => {
  const soil = isWet ? WET : DRY;
  return (
    <>
      <path d="M-84 0 C-88 -17 -58 -24 0 -24 C58 -24 88 -17 84 0 C70 15 -70 15 -84 0 Z" fill={soil.rim} />
      {ROWS.map(x => (
        <g key={x}>
          <path d={`M${x - 21} 2 C${x - 20} -14 ${x + 20} -14 ${x + 21} 2 C${x + 10} 9 ${x - 10} 9 ${x - 21} 2 Z`} fill={soil.hill} strokeWidth={2.2} />
          <path d={`M${x - 12} -4.5 C${x - 8} -7.5 ${x - 3} -8.5 ${x + 3} -8`} stroke={soil.light} strokeWidth={2.2} />
          <path d={`M${x - 11} 3 v.1 M${x + 9} 2 v.1`} strokeWidth={2.4} strokeOpacity={0.5} />
        </g>
      ))}
      {isWet &&
        [
          [-71, -3],
          [-23, 6],
          [23, 7],
          [71, -4],
        ].map(([x, y]) => <ellipse key={x} cx={x} cy={y} rx="5.5" ry="2.4" fill="#a9cdea" strokeWidth={1.4} strokeOpacity={0.55} />)}
    </>
  );
};

const Seed = ({ x }: { x: number }) => (
  <g transform={`translate(${x} ${SOIL_Y})`}>
    <path d="M-10 4 C-9 -3 9 -3 10 4 C5 7 -5 7 -10 4 Z" fill="#7a5138" strokeWidth={1.8} />
    <path d="M-5 2 C-6 -5 -2 -9 1 -9 C5 -8 7 -3 5 2 C2 4 -3 4 -5 2 Z" fill="#f3d6a8" strokeWidth={1.9} />
    <path d="M-1.5 -4.5 C-1 -6 0 -6.6 1 -6.8" stroke={WHITE} strokeWidth={1.7} />
  </g>
);

/** 둥근 떡잎 두 장. 토마토와 해바라기의 새싹이다 */
const Seedling = ({ k = 1 }: { k?: number }) => (
  <g transform={`scale(${k})`}>
    <path d="M0 3 C-1 -6 1 -12 0 -20" strokeWidth={6.4} />
    <path d="M0 3 C-1 -6 1 -12 0 -20" stroke={LEAF_DARK} strokeWidth={3.2} />
    <path d="M0 -19 C-17 -18 -24 -28 -21 -37 C-8 -37 -1 -30 0 -19 Z M0 -19 C17 -18 24 -28 21 -37 C8 -37 1 -30 0 -19 Z" fill={LEAF} strokeWidth={2.3} />
    <path d="M-4 -23 L-14 -32 M4 -23 L14 -32" stroke={VEIN} strokeWidth={2} />
  </g>
);

/** 튤립의 길쭉한 잎 두 장 */
const TulipLeaves = ({ h }: { h: number }) => (
  <>
    <path d={`M-1 3 C-16 -2 -24 ${-h * 0.55} -19 ${-h} C-7 ${-h * 0.75} 0 ${-h * 0.35} -1 3 Z`} fill={LEAF_DARK} strokeWidth={2.3} />
    <path d={`M1 3 C15 0 23 ${-h * 0.45} 19 ${-h * 0.86} C7 ${-h * 0.66} 0 ${-h * 0.3} 1 3 Z`} fill={LEAF} strokeWidth={2.3} />
    <path d={`M-5 -4 C-12 ${-h * 0.35} -15 ${-h * 0.55} -16 ${-h * 0.76} M5 -4 C12 ${-h * 0.3} 15 ${-h * 0.5} 16 ${-h * 0.66}`} stroke={VEIN} strokeWidth={1.8} />
  </>
);

const TulipFlower = ({ color, dark }: { color: string; dark: string }) => (
  <>
    <path d="M-15 -14 C-18 -28 -15 -35 -11 -40 L-4 -31 L0 -43 L4 -31 L11 -40 C15 -35 18 -28 15 -14 C11 -2 -11 -2 -15 -14 Z" fill={color} strokeWidth={2.4} />
    <path d="M0 -41 C-9 -30 -9 -12 0 -4 C9 -12 9 -30 0 -41 Z" fill={dark} strokeWidth={2} />
    <path d="M-10.5 -17 C-12 -23 -11 -28 -9.5 -31" stroke={WHITE} strokeWidth={2.4} strokeOpacity={0.8} />
  </>
);

const TULIP_COLORS = [
  [PINK, "#f283a5"],
  [CORAL, "#d3503f"],
  [YELLOW, "#edb93a"],
] as const;

const Tulip = ({ stage, at }: { stage: TPlantStage; at: number }) => {
  const [color, dark] = TULIP_COLORS[at]!;
  if (stage === 1) return <TulipLeaves h={30} />;
  const h = [50, 58, 47][at]!;
  return (
    <>
      <path d={`M0 3 C-2 ${-h * 0.4} 2 ${-h * 0.7} 0 ${-h}`} strokeWidth={6.4} />
      <path d={`M0 3 C-2 ${-h * 0.4} 2 ${-h * 0.7} 0 ${-h}`} stroke={STEM} strokeWidth={3.4} />
      <TulipLeaves h={h * 0.86} />
      <g transform={`translate(0 ${-h + 4})`}>
        {stage === 3 ? (
          <TulipFlower color={color} dark={dark} />
        ) : (
          <>
            <path d="M0 2 C-11 -2 -10 -16 0 -25 C10 -16 11 -2 0 2 Z" fill="#b9dba2" strokeWidth={2.2} />
            <path d="M-4 -19 C-2 -22 -1 -23.5 0 -25 C1 -23.5 2 -22 4 -19 C2 -15 -2 -15 -4 -19 Z" fill={color} strokeWidth={1.7} />
          </>
        )}
      </g>
    </>
  );
};

const TomatoFruit = ({ x, y, r = 11 }: { x: number; y: number; r?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${r / 11})`}>
    <path d="M0 -9 C8 -12 13 -6 12.5 1 C12 9 6 11.5 0 11 C-6 11.5 -12 9 -12.5 1 C-13 -6 -8 -12 0 -9 Z" fill={CORAL} strokeWidth={2.2} />
    <path d="M-7.5 -1.5 C-7.5 -4.5 -6 -6 -4 -6.5" stroke={WHITE} strokeWidth={2.4} strokeOpacity={0.85} />
    <path d="M0 -9 L-7 -11 M0 -9 L7 -11 M0 -9 L-3 -4.5 M0 -9 L3.5 -4.5 M0 -9 V-15" stroke={STEM} strokeWidth={2.6} />
  </g>
);

const Tomato = ({ stage }: { stage: TPlantStage }) => {
  if (stage === 1) return <Seedling />;
  return (
    <>
      <path d="M0 4 V-76" stroke="#8a5f41" strokeWidth={6} />
      <path d="M0 4 V-76" stroke={WOOD} strokeWidth={3} />
      <path d="M0 -58 C-15 -70 -28 -60 -24 -49 C-35 -44 -33 -30 -22 -29 C-30 -18 -22 -7 -10 -10 C-5 -3 6 -3 10 -10 C23 -6 31 -18 23 -29 C34 -32 35 -46 24 -50 C27 -62 14 -70 0 -58 Z" fill={LEAF_DARK} strokeWidth={2.4} />
      <path d="M-16 -50 C-11 -53 -7 -52 -4 -48 M6 -34 C10 -38 15 -38 18 -35 M-18 -22 C-14 -25 -10 -25 -7 -21" stroke={VEIN} strokeWidth={2.2} />
      {stage === 2 ? (
        <>
          {[
            [-13, -38],
            [12, -50],
            [7, -19],
          ].map(([x, y]) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              <path d="M0 -7 L2.2 -2.4 L7 -2 L3.4 1.4 L4.6 6.4 L0 3.8 L-4.6 6.4 L-3.4 1.4 L-7 -2 L-2.2 -2.4 Z" fill={YELLOW} strokeWidth={1.7} />
            </g>
          ))}
        </>
      ) : (
        <>
          <TomatoFruit x={-14} y={-42} />
          <TomatoFruit x={14} y={-51} r={10} />
          <TomatoFruit x={4} y={-20} r={12} />
        </>
      )}
    </>
  );
};

/** 딸기의 잎 세 장이 붙은 줄기. turn만큼 기울여 둘러 세운다 */
const Trefoil = ({ turn, h, k = 1 }: { turn: number; h: number; k?: number }) => (
  <g transform={`rotate(${turn})`}>
    <path d={`M0 2 V${-h}`} stroke={STEM} strokeWidth={3} />
    <g transform={`translate(0 ${-h}) scale(${k})`}>
      <path d="M0 1 C-9 4 -18 0 -19 -8 C-12 -13 -4 -10 0 1 Z M0 1 C9 4 18 0 19 -8 C12 -13 4 -10 0 1 Z" fill={LEAF_DARK} strokeWidth={2.2} />
      <path d="M0 1 C-10 -5 -10 -17 0 -22 C10 -17 10 -5 0 1 Z" fill={LEAF} strokeWidth={2.2} />
      <path d="M0 -4 V-15" stroke={VEIN} strokeWidth={1.9} />
    </g>
  </g>
);

const BERRY = "M0 14 C-10 7 -14 -2 -10 -8 C-6 -12 6 -12 10 -8 C14 -2 10 7 0 14 Z";

const Berry = ({ x, y, k = 1, turn = 0 }: { x: number; y: number; k?: number; turn?: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${k})`}>
    <path d={BERRY} fill={CORAL} strokeWidth={2.2} />
    <path d="M-5 -2 v.1 M5 -2 v.1 M0 2 v.1 M-4.5 5 v.1 M4.5 5 v.1" stroke="#ffe7a8" strokeWidth={2.4} />
    <path d="M0 -9 C-4 -14 -10 -13 -12 -9 C-8 -7 -4 -6 0 -9 C4 -6 8 -7 12 -9 C10 -13 4 -14 0 -9 Z" fill={LEAF_DARK} strokeWidth={1.8} />
  </g>
);

const Strawberry = ({ stage }: { stage: TPlantStage }) => {
  if (stage === 1)
    return (
      <>
        <Trefoil turn={-34} h={12} k={0.62} />
        <Trefoil turn={34} h={12} k={0.62} />
        <Trefoil turn={0} h={16} k={0.7} />
      </>
    );
  return (
    <>
      <Trefoil turn={-56} h={19} k={0.8} />
      <Trefoil turn={56} h={19} k={0.8} />
      <Trefoil turn={-20} h={30} k={0.95} />
      <Trefoil turn={22} h={28} k={0.95} />
      {stage === 2 ? (
        [
          [-15, -14],
          [14, -17],
          [0, -34],
        ].map(([x, y]) => (
          <g key={x} transform={`translate(${x} ${y})`}>
            {[0, 72, 144, 216, 288].map(angle => (
              <circle key={angle} cx="0" cy="-5.2" r="3.8" fill={WHITE} strokeWidth={1.5} transform={`rotate(${angle})`} />
            ))}
            <circle cx="0" cy="0" r="3.2" fill={YELLOW} strokeWidth={1.4} />
          </g>
        ))
      ) : (
        <>
          <Berry x={-12} y={-7} turn={10} />
          <Berry x={13} y={-15} turn={-12} />
        </>
      )}
    </>
  );
};

/** 당근의 깃털 같은 잎. lean만큼 기울고 h만큼 높다 */
const Frond = ({ lean, h, color }: { lean: number; h: number; color: string }) => {
  const leaves = Array.from({ length: 4 }, (_, index) => {
    const t = 0.34 + index * 0.2;
    const reach = (1.1 - t) * h * 0.34 + 3;
    return `M0 ${-h * t} l${-reach} ${-reach * 0.7} M0 ${-h * t} l${reach} ${-reach * 0.7}`;
  }).join(" ");
  const d = `M0 2 V${-h} ${leaves}`;
  return (
    <g transform={`rotate(${lean})`}>
      <path d={d} strokeWidth={6.6} />
      <path d={d} stroke={color} strokeWidth={3.6} />
    </g>
  );
};

const Carrot = ({ stage }: { stage: TPlantStage }) => {
  if (stage === 1)
    return (
      <>
        <Frond lean={-26} h={21} color={LEAF_DARK} />
        <Frond lean={26} h={21} color={LEAF_DARK} />
        <Frond lean={0} h={27} color={LEAF} />
      </>
    );
  const top = stage === 3 ? -25 : 0;
  return (
    <>
      <g transform={`translate(0 ${top})`}>
        <Frond lean={-36} h={34} color={LEAF_DARK} />
        <Frond lean={36} h={34} color={LEAF_DARK} />
        <Frond lean={-13} h={45} color={LEAF} />
        <Frond lean={15} h={43} color={LEAF} />
      </g>
      {stage === 3 && (
        <>
          <path d="M-13 4 C-17 -8 -18 -22 -11 -27 C-5 -31 5 -31 11 -27 C18 -22 17 -8 13 4 C7 8 -7 8 -13 4 Z" fill={ORANGE} strokeWidth={2.4} />
          <path d="M-14 -14 h10 M4 -19 h10 M3 -6 h9" strokeWidth={2} strokeOpacity={0.45} />
          <path d="M-8 -21 C-6 -24 -4 -25 -1 -25" stroke={WHITE} strokeWidth={2.4} strokeOpacity={0.8} />
          <path d="M-20 5 C-14 -1 -8 3 0 2 C8 3 14 -1 20 5 C10 10 -10 10 -20 5 Z" fill="#8a5f41" strokeWidth={1.8} />
        </>
      )}
    </>
  );
};

/** 해바라기 꽃송이. 가운데가 (0, 0)이다 */
const SunflowerHead = () => (
  <>
    {Array.from({ length: 12 }, (_, index) => (
      <path key={index} d="M-5.5 -12 C-9 -21 -5 -28 0 -32 C5 -28 9 -21 5.5 -12 Z" fill={index % 2 ? "#f2bd45" : YELLOW} strokeWidth={1.9} transform={`rotate(${index * 30})`} />
    ))}
    <circle cx="0" cy="0" r="15" fill="#8a5a3c" strokeWidth={2.3} />
    <path d="M-6 -6 v.1 M0 -8 v.1 M6 -6 v.1 M-8.5 0 v.1 M-3 -1 v.1 M3 -1 v.1 M8.5 0 v.1 M-5.5 6 v.1 M0 5 v.1 M5.5 6 v.1" stroke="#c98f5e" strokeWidth={2.6} />
  </>
);

const Sunflower = ({ stage, at }: { stage: TPlantStage; at: number }) => {
  if (stage === 1) return <Seedling k={1.12} />;
  const h = (stage === 2 ? [58, 70, 54] : [72, 100, 66])[at]!;
  return (
    <>
      <path d={`M0 3 C-3 ${-h * 0.35} 3 ${-h * 0.7} 0 ${-h}`} strokeWidth={7.6} />
      <path d={`M0 3 C-3 ${-h * 0.35} 3 ${-h * 0.7} 0 ${-h}`} stroke={STEM} strokeWidth={4.4} />
      <path d={`M0 ${-h * 0.24} C-20 ${-h * 0.24 - 2} -28 ${-h * 0.24 - 15} -25 ${-h * 0.24 - 26} C-9 ${-h * 0.24 - 24} -1 ${-h * 0.24 - 13} 0 ${-h * 0.24} Z`} fill={LEAF_DARK} strokeWidth={2.3} />
      <path d={`M0 ${-h * 0.42} C18 ${-h * 0.42 - 1} 27 ${-h * 0.42 - 13} 24 ${-h * 0.42 - 24} C9 ${-h * 0.42 - 22} 1 ${-h * 0.42 - 12} 0 ${-h * 0.42} Z`} fill={LEAF} strokeWidth={2.3} />
      <g transform={`translate(0 ${-h}) scale(${stage === 3 ? [0.82, 1, 0.78][at] : 1})`}>
        {stage === 3 ? (
          <SunflowerHead />
        ) : (
          <>
            <path d="M-13 1 C-16 -9 -8 -19 0 -22 C8 -19 16 -9 13 1 C8 8 -8 8 -13 1 Z" fill={LEAF_DARK} strokeWidth={2.3} />
            <path d="M-6 -15 C-4 -20 -2 -23 0 -26 C2 -23 4 -20 6 -15 C3 -11 -3 -11 -6 -15 Z" fill={YELLOW} strokeWidth={1.9} />
            <path d="M-7 0 C-8 -5 -6 -9 -4 -11 M7 0 C8 -5 6 -9 4 -11" stroke={VEIN} strokeWidth={1.9} />
          </>
        )}
      </g>
    </>
  );
};

/** 호박의 넓적한 잎. 잎자루가 붙는 아래쪽이 (0, 0)이다 */
const PumpkinLeaf = ({ x, y, turn = 0, k = 1, color = LEAF_DARK }: { x: number; y: number; turn?: number; k?: number; color?: string }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${k})`}>
    <path d="M0 2 C-8 6 -20 4 -21 -7 C-26 -16 -18 -25 -10 -23 C-7 -31 7 -31 10 -23 C18 -25 26 -16 21 -7 C20 4 8 6 0 2 Z" fill={color} strokeWidth={2.3} />
    <path d="M0 -1 V-20 M0 -4 L-12 -13 M0 -4 L12 -13" stroke={VEIN} strokeWidth={2} />
  </g>
);

const VINE = "M-74 2 C-62 -12 -44 2 -30 -6 C-16 -14 8 2 26 -6 C44 -14 60 2 74 -4";

const PumpkinFruit = ({ x, y, k = 1, isGreen = false }: { x: number; y: number; k?: number; isGreen?: boolean }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`} strokeWidth={2.4 / Math.max(0.6, k)}>
    <path d="M0 -42 C-3 -48 -9 -52 -14 -51 L-12 -58 C-3 -59 4 -53 5 -42 Z" fill={STEM} />
    <path d="M-16 1 C-38 1 -42 -38 -18 -41 C-10 -46 10 -46 18 -41 C42 -38 38 1 16 1 C8 5 -8 5 -16 1 Z" fill={isGreen ? "#a9cf7e" : PUMPKIN} />
    <path d="M-10 2 C-20 -6 -21 -34 -10 -43 M10 2 C20 -6 21 -34 10 -43" strokeOpacity={0.5} />
    <path d="M-26 -18 C-27 -26 -25 -31 -21 -34" stroke={WHITE} strokeWidth={3.4} strokeOpacity={0.75} />
  </g>
);

/** 호박은 줄기가 밭을 가로질러서 이랑마다 그리지 않고 한꺼번에 그린다 */
const PumpkinPatch = ({ stage }: { stage: TPlantStage }) => {
  if (stage === 1)
    return (
      <>
        {ROWS.map(x => (
          <g key={x} transform={`translate(${x} 0)`}>
            <path d="M0 3 C-1 -5 1 -9 0 -14" strokeWidth={6.4} />
            <path d="M0 3 C-1 -5 1 -9 0 -14" stroke={LEAF_DARK} strokeWidth={3.2} />
            <path d="M0 -10 C-14 -4 -25 -10 -25 -19 C-14 -25 -4 -21 0 -10 Z M0 -10 C14 -4 25 -10 25 -19 C14 -25 4 -21 0 -10 Z" fill={LEAF} strokeWidth={2.3} />
            <PumpkinLeaf x={0} y={-15} k={0.56} />
          </g>
        ))}
      </>
    );
  return (
    <>
      <PumpkinLeaf x={-34} y={-12} turn={-12} k={1.05} />
      <PumpkinLeaf x={36} y={-12} turn={14} k={1.05} />
      {stage === 2 && <PumpkinLeaf x={2} y={-14} k={1.15} color={LEAF} />}
      <path d={VINE} strokeWidth={7} />
      <path d={VINE} stroke={STEM} strokeWidth={3.8} />
      <path d="M74 -4 C84 -8 86 -18 78 -19 C72 -19 72 -11 78 -11 M-74 2 C-84 0 -87 -10 -79 -12" stroke={STEM} strokeWidth={2.6} />
      {stage === 2 ? (
        <>
          <PumpkinLeaf x={-66} y={-3} turn={-26} k={0.72} color={LEAF} />
          <PumpkinLeaf x={66} y={-4} turn={24} k={0.72} color={LEAF} />
          <PumpkinFruit x={-14} y={3} k={0.42} isGreen />
          {[
            [-46, -3],
            [32, -5],
          ].map(([x, y]) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              <path d="M0 4 L-12 -4 L-9 -15 L-3 -10 L0 -18 L3 -10 L9 -15 L12 -4 Z" fill={YELLOW} strokeWidth={2} />
              <path d="M0 0 V-7" stroke="#e39a2c" strokeWidth={2.6} />
            </g>
          ))}
        </>
      ) : (
        <>
          <PumpkinFruit x={-58} y={4} k={0.64} />
          <PumpkinFruit x={57} y={4} k={0.6} />
          <PumpkinFruit x={0} y={7} k={1.22} />
          <PumpkinLeaf x={-31} y={6} turn={-34} k={0.56} color={LEAF} />
          <PumpkinLeaf x={33} y={6} turn={30} k={0.52} color={LEAF} />
        </>
      )}
    </>
  );
};

const PLANTS: Record<Exclude<TPlantId, "pumpkin">, (stage: TPlantStage, at: number) => ReactNode> = {
  tulip: (stage, at) => <Tulip stage={stage} at={at} />,
  tomato: stage => (
    <g transform={stage === 1 ? undefined : "scale(0.8 0.9)"}>
      <Tomato stage={stage} />
    </g>
  ),
  strawberry: stage => (
    <g transform="scale(0.9 1)">
      <Strawberry stage={stage} />
    </g>
  ),
  carrot: stage => <Carrot stage={stage} />,
  sunflower: (stage, at) => <Sunflower stage={stage} at={at} />,
};

/** 밭에 심긴 식물. 씨앗일 때는 무엇이든 같은 모습이라, 무엇을 심었는지는 밭 옆의 팻말(SeedSign)로 안다 */
export const GardenPlants = ({ plant, stage }: { plant: TPlantId; stage: TPlantStage }) => {
  if (stage === 0) return ROWS.map(x => <Seed key={x} x={x} />);
  if (plant === "pumpkin")
    return (
      <g transform={`translate(0 ${SOIL_Y})${stage === 1 ? "" : " scale(0.9)"}`}>
        <PumpkinPatch stage={stage} />
      </g>
    );
  return ROWS.map((x, at) => (
    <g key={x} transform={`translate(${x} ${SOIL_Y})`}>
      {PLANTS[plant](stage, at)}
    </g>
  ));
};

const PRODUCE: Record<TPlantId, () => ReactNode> = {
  tulip: () => (
    <>
      <path d="M0 -2 C-1 8 1 12 0 17" strokeWidth={5.4} />
      <path d="M0 -2 C-1 8 1 12 0 17" stroke={STEM} strokeWidth={2.8} />
      <path d="M0 20 C-12 18 -16 8 -13 0 C-5 4 0 11 0 20 Z M0 20 C12 18 16 10 13 3 C5 6 0 12 0 20 Z" fill={LEAF} strokeWidth={2} />
      <g transform="translate(0 2) scale(0.6)" strokeWidth={3.4}>
        <TulipFlower color={PINK} dark="#f283a5" />
      </g>
    </>
  ),
  tomato: () => (
    <g transform="translate(0 2) scale(1.55)">
      <TomatoFruit x={0} y={0} />
    </g>
  ),
  strawberry: () => <Berry x={0} y={-1} k={1.42} />,
  carrot: () => (
    <g transform="rotate(24)">
      <g transform="translate(0 -6) scale(0.56)">
        <Frond lean={-30} h={28} color={LEAF_DARK} />
        <Frond lean={30} h={28} color={LEAF_DARK} />
        <Frond lean={0} h={33} color={LEAF} />
      </g>
      <path d="M0 23 C-5 15 -12 3 -11 -4 C-9 -9 9 -9 11 -4 C12 3 5 15 0 23 Z" fill={ORANGE} strokeWidth={2.3} />
      <path d="M-9.5 1 h6 M4 5 h5 M-5.5 10 h5" strokeWidth={1.8} strokeOpacity={0.45} />
      <path d="M-5.5 -3.5 C-4 -5 -2 -5.4 0 -5.4" stroke={WHITE} strokeWidth={2} strokeOpacity={0.85} />
    </g>
  ),
  sunflower: () => (
    <g transform="scale(0.66)" strokeWidth={2.8}>
      <SunflowerHead />
    </g>
  ),
  pumpkin: () => <PumpkinFruit x={0} y={18} k={0.62} />,
};

/** 거둔 것 하나. 가운데가 (0, 0)이고 폭과 높이가 44쯤이다 */
export const Produce = ({ plant }: { plant: TPlantId }) => PRODUCE[plant]();

/** 무엇을 심었는지 알려 주는 팻말 */
export const SeedSign = ({ plant }: { plant: TPlantId }) => (
  <>
    <path d="M-3.5 2 L-3 -34 H3 L3.5 2 Z" fill={WOOD} strokeWidth={2.2} />
    <path d="M-23 -72 C-8 -74 8 -73 23 -72 C24 -58 24 -46 23 -32 C8 -30 -8 -31 -23 -32 C-24 -46 -24 -58 -23 -72 Z" fill="#fff6ec" strokeWidth={2.5} />
    <g transform="translate(0 -52) scale(0.72)">
      <Produce plant={plant} />
    </g>
  </>
);

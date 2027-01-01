import { HEAD_CENTER, M } from "@/features/pet/body.js";
import { INK } from "@/features/pet/parts.js";
import type { TPokeStyle } from "@/shared/lib/settings";

// 콕 찌르기 그림의 모양. PokeArt가 다 굽기 전에 선으로 그려 보여 주고, pokePictures가 입체로 굽는다. 굽는 쪽이 훅과 클래스를 읽지 못해서 색을 직접 적는다.

const FACE_INK = "#2d2b28";
const SKIN = "#ffd9bf";
const SKIN_SHADE = "#f4bf9c";
const SLEEVE = "#cfdcea";
const NAIL = "#fff1e8";
const NAIL_EDGE = "#e8a986";
const CREAM = "#fff6ec";
const BLUSH = "#ffb3b8";
const LINE = { strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round" } as const;

// 손 그림은 오른쪽을 가리키고 손끝이 (0, 0)에 오게 그린다.
// 손등 선과 검지 윗선을 한 줄로 이어서 검지 바깥쪽에는 접은 손가락을 두지 않는다. 양옆에 손가락이 붙으면 가운뎃손가락을 세운 것처럼 보인다.
const Cuff = ({ x }: { x: number }) => (
  <>
    <path d={`M${x} -27 L${x + 32} -23 L${x + 32} 43 L${x} 49 Z`} fill={SLEEVE} />
    <path d={`M${x + 3} -11 h27 M${x + 3} 3 h27 M${x + 3} 17 h27 M${x + 3} 31 h27`} stroke={FACE_INK} strokeWidth={1.6} opacity={0.3} />
  </>
);

/** 손등 쪽에서 본 손. 접은 손가락은 아래쪽 마디로만 보이고 엄지가 위로 살짝 나온다 */
const BackHand = () => (
  <>
    <path d="M-111.3 -23.3 L-89.3 -39.3 A9 9 0 0 1 -78.7 -24.7 L-100.7 -8.7 A9 9 0 0 1 -111.3 -23.3 Z" fill={SKIN} />
    <path
      d="M-150 -17 C-128 -21 -100 -22 -80 -18 C-74 -16.5 -70 -13 -64 -11.5 L-11 -9.5 C-3 -9.5 0 -5 0 0 C0 5 -3 9.5 -11 9.5 L-62 10.5 L-62 11 Q-52 12 -53 20 Q-54 27 -62 28 Q-56 30 -57 37 Q-59 43 -67 43 Q-63 46 -66 51 Q-70 56 -80 54 C-104 54 -130 46 -150 38 Z"
      fill={SKIN}
    />
    <path d="M-62 28 h-9 M-67 43 h-8" fill="none" strokeWidth={2} />
    {/* 손톱 테두리가 검으면 작게 그렸을 때 검지 끝에 점처럼 찍혀서 살구색으로 옅게 둔다. */}
    <path d="M-17.5 -6.2 C-20.5 -6 -20.5 6 -17.5 6.2 L-8.5 6 C-2.5 5.6 -2.5 -5.6 -8.5 -6 Z" fill={NAIL} stroke={NAIL_EDGE} strokeWidth={1.6} />
    <path d="M-15.5 -2.8 L-9.5 -2.8" stroke="#ffffff" strokeWidth={1.8} opacity={0.9} />
    <path d="M-40 -4 q2 4 0 8" fill="none" stroke={SKIN_SHADE} strokeWidth={1.6} />
    <path d="M-76 14 q4 4 1 9 M-80 31 q3 3 1 7" fill="none" stroke={SKIN_SHADE} strokeWidth={2} />
    <Cuff x={-178} />
  </>
);

/** 손바닥 쪽에서 본 손. 접은 세 손가락 위를 엄지가 비스듬히 덮는다. BackHand보다 검지가 짧고 전체가 굵다 */
const WrapHand = () => (
  <g transform="scale(1.07)" strokeWidth={2.45}>
    <path
      d="M-140 -17 C-118 -21 -90 -22 -70 -18 C-64 -16.5 -60 -13 -54 -11.5 L-11 -9.5 C-3 -9.5 0 -5 0 0 C0 5 -3 9.5 -11 9.5 L-52 10.5 L-50 14 L-54 30 L-60 44 L-68 54 C-94 54 -120 46 -140 38 Z"
      fill={SKIN}
    />
    <path d="M-82 40 L-65 40 A7.5 7.5 0 0 1 -65 55 L-82 55 A7.5 7.5 0 0 1 -82 40 Z" fill={SKIN} />
    <path d="M-83 25 L-60 25 A8.5 8.5 0 0 1 -60 42 L-83 42 A8.5 8.5 0 0 1 -83 25 Z" fill={SKIN} />
    <path d="M-83 9.5 L-55 9.5 A9 9 0 0 1 -55 27.5 L-83 27.5 A9 9 0 0 1 -83 9.5 Z" fill={SKIN} />
    <path d="M-104.5 -18.6 L-63 6.3 A10 10 0 0 1 -73 23.7 L-115.5 0.6" fill={SKIN} />
    <path d="M-104 24 Q-96 32 -98 44" fill="none" stroke={SKIN_SHADE} strokeWidth={2} />
    <Cuff x={-168} />
  </g>
);

// 지금은 back만 쓴다. wrap은 다음에 바꿔 쓸 수 있게 남겨 둔 시안이다.
const HAND_SHAPES = { back: BackHand, wrap: WrapHand };
const HAND_SHAPE: keyof typeof HAND_SHAPES = "back";

export const HandShape = HAND_SHAPES[HAND_SHAPE];

export const heartPath = (x: number, y: number, size: number) => {
  const k = size / 10;
  return `M${x} ${y + 8 * k}C${x - 9 * k} ${y + 2 * k} ${x - 6 * k} ${y - 6 * k} ${x} ${y - 2 * k}C${x + 6 * k} ${y - 6 * k} ${x + 9 * k} ${y + 2 * k} ${x} ${y + 8 * k}Z`;
};

/** 눈을 질끈 감은 > < */
const Squint = ({ left, right, y, color = FACE_INK }: { left: number; right: number; y: number; color?: string }) => (
  <path d={`M${left - 4.5} ${y - 5}L${left + 4.5} ${y}L${left - 4.5} ${y + 5}M${right + 4.5} ${y - 5}L${right - 4.5} ${y}L${right + 4.5} ${y + 5}`} fill="none" stroke={color} {...LINE} />
);

const Eyes = ({ left, right, y }: { left: number; right: number; y: number }) => (
  <>
    {[left, right].map(x => (
      <g key={x} stroke="none">
        <ellipse cx={x} cy={y} rx={5.4} ry={6.4} fill={FACE_INK} />
        <circle cx={x - 1.8} cy={y - 2.4} r={1.9} fill="#ffffff" />
      </g>
    ))}
  </>
);

const Cheeks = ({ left, right, y, size = 8 }: { left: number; right: number; y: number; size?: number }) => (
  <>
    <ellipse cx={left} cy={y} rx={size} ry={size * 0.6} fill={BLUSH} stroke="none" opacity={0.62} />
    <ellipse cx={right} cy={y} rx={size} ry={size * 0.6} fill={BLUSH} stroke="none" opacity={0.62} />
  </>
);

const CheekShape = ({ isPressed }: { isPressed: boolean }) => (
  <>
    <path
      d={
        isPressed
          ? "M84 56C118 56 140 82 140 110C140 115 136 119 130 124C136 129 140 134 139 140C134 160 112 172 84 172C52 172 28 146 28 114C28 82 52 56 84 56Z"
          : "M84 56C118 56 140 82 140 114C140 146 116 172 84 172C52 172 28 146 28 114C28 82 52 56 84 56Z"
      }
      fill={CREAM}
      {...LINE}
    />
    {isPressed ? (
      <>
        <Squint left={64} right={102} y={106} />
        <path d="M76 140Q80 136 84 140Q88 144 92 140" fill="none" stroke={FACE_INK} {...LINE} />
      </>
    ) : (
      <>
        <Eyes left={64} right={102} y={106} />
        <path d="M76 136Q84 143 92 136" fill="none" stroke={FACE_INK} {...LINE} />
      </>
    )}
    <Cheeks left={56} right={112} y={126} />
  </>
);

const MochiShape = ({ isPressed }: { isPressed: boolean }) => (
  <>
    <path d={isPressed ? "M24 158C20 126 56 110 84 114Q100 126 116 114C144 110 180 126 176 158Q175 171 160 171H40Q25 171 24 158Z" : "M32 156C30 112 64 92 100 92C136 92 170 112 168 156Q167 170 152 170H48Q33 170 32 156Z"} fill="#fffaf5" {...LINE} />
    {isPressed ? (
      <>
        <Squint left={82} right={118} y={142} />
        <path d="M94 151Q100 156 106 151" fill="none" stroke={FACE_INK} {...LINE} />
        <Cheeks left={72} right={128} y={153} />
      </>
    ) : (
      <>
        <path d="M78 130Q83 124 88 130M112 130Q117 124 122 130" fill="none" stroke={FACE_INK} {...LINE} />
        <path d="M94 142Q100 147 106 142" fill="none" stroke={FACE_INK} {...LINE} />
        <Cheeks left={72} right={128} y={142} />
      </>
    )}
  </>
);

const HeartShape = ({ isPressed, color }: { isPressed: boolean; color: string }) => (
  <>
    <path
      d={
        isPressed
          ? "M100 182C38 144 24 114 38 90C50 68 82 72 92 94Q100 106 108 94C118 72 150 68 162 90C176 114 162 144 100 182Z"
          : "M100 180C42 140 28 112 40 86C52 62 84 64 100 88C116 64 148 62 160 86C172 112 158 140 100 180Z"
      }
      fill={color}
      {...LINE}
    />
    <path d={isPressed ? "M46 100C49 91 57 86 66 85" : "M49 96C53 87 60 82 69 81"} fill="none" stroke="#ffffff" strokeWidth={6} opacity={0.5} />
    {isPressed ? (
      <Squint left={78} right={122} y={126} color="#ffffff" />
    ) : (
      <>
        <circle cx={78} cy={122} r={4.5} fill="#ffffff" stroke="none" />
        <circle cx={122} cy={122} r={4.5} fill="#ffffff" stroke="none" />
        <path d="M93 136Q100 142 107 136" fill="none" stroke="#ffffff" {...LINE} />
      </>
    )}
    <path d={heartPath(28, 70, 8)} fill={color} strokeWidth={2} strokeLinejoin="round" />
    <path d={heartPath(176, 66, 10)} fill={color} strokeWidth={2} strokeLinejoin="round" />
  </>
);

/** 찔리는 쪽. color는 하트에 칠할 실 색이다 */
export const PokedShape = ({ style, isPressed, color }: { style: TPokeStyle; isPressed: boolean; color: string }) => (
  <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
    {style === "cheek" ? <CheekShape isPressed={isPressed} /> : style === "mochi" ? <MochiShape isPressed={isPressed} /> : <HeartShape isPressed={isPressed} color={color} />}
  </g>
);

/** 캐릭터 머리를 그림판(0 0 200 200)에 놓는 자리. 머리 가운데가 (x, y)에 온다 */
export const HEAD_PLACE = { x: 84, y: 122, scale: 2.5 } as const;
/** 머리만 떠 있어서, 긴 머리카락이 뚝 끊겨 보이지 않게 턱 아래를 둥글게 자르는 모양(캐릭터 그림판 좌표) */
export const HEAD_CLIP = `M-60 -60H260V${HEAD_CENTER[1]}H${HEAD_CENTER[0] + M.h}A${M.h} ${M.h * 0.6} 0 0 1 ${HEAD_CENTER[0] - M.h} ${HEAD_CENTER[1]}H-60Z`;

/** 손끝이 닿는 자리와 물러나는 거리(dx, dy). angle은 SVG rotate 값이고, 0이면 위에서 아래로 찌른다 */
export const HAND_PLACES = {
  cheek: { x: 131, y: 124, angle: 78, scale: 0.44, dx: 14, dy: 0 },
  // 캐릭터는 볼(HEAD_PLACE로 옮기면 (115, 154))의 바깥쪽을 찌른다.
  face: { x: 127, y: 152, angle: 78, scale: 0.44, dx: 14, dy: 0 },
  mochi: { x: 100, y: 120, angle: 0, scale: 0.5, dx: 0, dy: -26 },
  // 하트는 찌르는 자리가 높아서 0.5로 그리면 물러난 손의 소매가 그림 위로 잘린다.
  heart: { x: 100, y: 102, angle: 0, scale: 0.45, dx: 0, dy: -24 },
} as const;

/** 찔린 자리에서 튀는 선. 하트는 대신 작은 하트가 튀어 오른다 */
export const HIT_MARKS = { cheek: "M128 112l-6 -8M126 136l-6 8M118 124h-6", face: "M133 140l-6 -8M131 164l-6 8M123 152h-6", mochi: "M12 134q-6 6 0 12M188 134q6 6 0 12", heart: "" } as const;
export const HIT_COLOR = "#f28c28";

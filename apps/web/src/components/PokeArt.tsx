import { useEffect, useRef, useState } from "react";
import type { TPokeStyle } from "../settings";
import { cx } from "./ui";

// 그림 안의 얼굴과 손은 어두운 화면에서도 같은 색이어야 해서 테마 색 대신 고정색을 쓴다. 테두리만 stroke-ink로 테마를 따른다.
const FACE_INK = "#2d2b28";
const SKIN = "#ffd9bf";
const SKIN_SHADE = "#f4bf9c";
const SLEEVE = "#cfdcea";
const CREAM = "#fff6ec";
const BLUSH = "#ffb3b8";
const LINE = { strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round" } as const;
// 누르면 목표보다 살짝 더 깊이 찔렀다가 되돌아오고, 떼면 스프링처럼 튀며 물러난다. 끝을 넘었다 오는 베지어로 낸다.
const JAB_IN = "transform 220ms cubic-bezier(0.3, 1.7, 0.55, 1)";
const JAB_OUT = "transform 320ms cubic-bezier(0.34, 1.56, 0.64, 1)";
// 하트나 음표가 떠오르는 효과. 하트 자신의 가운데를 기준으로 커졌다 줄어든다.
const POP = "origin-center [transform-box:fill-box] motion-safe:animate-[poke-heart_600ms_ease-out_both] motion-reduce:hidden";

/** hit은 손가락이 닿을 때마다 오르고, bump는 실제로 찌르기가 하나 쌓일 때마다 오른다 */
type TArtProps = { isPressed: boolean; isRepeating: boolean; hit: number; bump: number };

/**
 * 끝이 (x, y)에 오는 사람 손. 손바닥 쪽에서 본 모양이라 손톱은 없다. 검지만 펴서 아래로 찌르고 나머지는 접었다.
 * angle은 SVG rotate 값이고, 0이면 위에서 아래로 찌른다
 */
const Hand = ({ x, y, angle = 0, scale = 1 }: { x: number; y: number; angle?: number; scale?: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale})`} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
    <g transform="translate(0 16)">
      <path d="M-20 -176 L42 -176 L40 -146 L-18 -146 Z" fill={SLEEVE} className="stroke-ink" />
      <path d="M-10 -174 v26 M2 -174 v26 M14 -174 v26 M26 -174 v26" stroke={FACE_INK} strokeWidth={1.6} opacity={0.3} />
      <path d="M-16 -147 C-18 -128 -20 -108 -16 -88 C-14 -80 -10 -76 -4 -76 L34 -78 C42 -90 44 -120 38 -147 Z" fill={SKIN} className="stroke-ink" />
      <rect x="30" y="-96" width="12" height="20" rx="6" fill={SKIN} className="stroke-ink" />
      <rect x="19" y="-98" width="13" height="25" rx="6.5" fill={SKIN} className="stroke-ink" />
      <rect x="7" y="-99" width="14" height="28" rx="7" fill={SKIN} className="stroke-ink" />
      <path d="M-17 -122 C-28 -110 -24 -92 -12 -88 C-4 -86 2 -90 0 -97 C-2 -103 -8 -106 -10 -118" fill={SKIN} className="stroke-ink" />
      <path d="M-12 -94 C-9 -92 -6 -93 -5 -95 M10 -130 Q20 -126 30 -130" fill="none" stroke={SKIN_SHADE} strokeWidth={2} />
    </g>
    <path d="M-10 -68 L-9.5 -13 C-9.5 4 9.5 4 9.5 -13 L10 -68" fill={SKIN} className="stroke-ink" />
    <path d="M-3.5 -36 Q0 -34.5 3.5 -36 M-4 -54 Q0 -52.5 4 -54" fill="none" stroke={SKIN_SHADE} strokeWidth={1.4} opacity={0.7} />
  </g>
);

// 찌를 때마다 손을 물러나 있던 거리의 이만큼만 살짝 뺐다가 다시 넣는다. 더 크면 연타할 때 눈이 아프다.
const PULL_RATIO = 0.35;
const PULL_MS = 90;
// 매번 처음부터 도는 키프레임 대신 transition으로 지금 자리에서 이어 움직여서, 빠르게 눌러도 손이 튀지 않는다.
const PULL_OUT = "transform 90ms ease-out";
const PULL_IN = "transform 160ms ease-in-out";

/**
 * 누르지 않을 때 손을 (dx, dy)만큼 물려 두었다가, 누르면 제자리로 찔러 넣는다.
 * 연타하든 꾹 눌러 연달아 찌르든 찌를 때마다 손을 살짝 뺐다가 다시 찌른다. 연타하는 동안에는 눌린 채라 이게 없으면 손이 멈춰 보인다
 */
const Jab = ({ isPressed, bump, dx, dy, children }: { isPressed: boolean; bump: number; dx: number; dy: number; children: React.ReactNode }) => {
  const [isPulled, setIsPulled] = useState(false);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    if (bump === 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setIsPulled(true);
    // 다음 찌르기가 와도 앞 타이머를 지우지 않는다. 지우면 꾹 누르는 동안 손이 빠진 채 멈춘다.
    timersRef.current.push(setTimeout(() => setIsPulled(false), PULL_MS));
  }, [bump]);
  useEffect(() => () => timersRef.current.forEach(clearTimeout), []);
  return (
    <g style={{ transform: isPressed ? "none" : `translate(${dx}px, ${dy}px)`, transition: isPressed ? JAB_IN : JAB_OUT }}>
      <g style={{ transform: isPulled ? `translate(${dx * PULL_RATIO}px, ${dy * PULL_RATIO}px)` : "none", transition: isPulled ? PULL_OUT : PULL_IN }}>
        {children}
      </g>
    </g>
  );
};

/**
 * 찔린 쪽. 손가락이 닿을 때마다 젤리처럼 찌그러졌다 늘어났다 하며 가라앉는다.
 * 옆에서 찌르면 가로로(x), 위에서 누르면 세로로(y) 출렁이고, 손가락 반대쪽 끝을 붙잡고 흔들린다
 */
const Squish = ({ hit, axis, children }: { hit: number; axis: "x" | "y"; children: React.ReactNode }) => (
  <g
    key={hit}
    className={cx(
      "[transform-box:fill-box]",
      axis === "x" ? "origin-left" : "origin-bottom",
      hit > 0 && (axis === "x" ? "motion-safe:animate-[poke-jelly-x_480ms_ease-out]" : "motion-safe:animate-[poke-jelly-y_480ms_ease-out]"),
    )}
  >
    {children}
  </g>
);

const heartPath = (x: number, y: number, size: number) => {
  const k = size / 10;
  return `M${x} ${y + 8 * k}C${x - 9 * k} ${y + 2 * k} ${x - 6 * k} ${y - 6 * k} ${x} ${y - 2 * k}C${x + 6 * k} ${y - 6 * k} ${x + 9 * k} ${y + 2 * k} ${x} ${y + 8 * k}Z`;
};

/** 눈을 질끈 감은 > < */
const Squint = ({ left, right, y, color = FACE_INK }: { left: number; right: number; y: number; color?: string }) => (
  <path d={`M${left - 4.5} ${y - 5}L${left + 4.5} ${y}L${left - 4.5} ${y + 5}M${right + 4.5} ${y - 5}L${right - 4.5} ${y}L${right + 4.5} ${y + 5}`} fill="none" stroke={color} {...LINE} />
);

const Cheeks = ({ left, right, y, size = 8 }: { left: number; right: number; y: number; size?: number }) => (
  <>
    <ellipse cx={left} cy={y} rx={size} ry={size * 0.6} fill={BLUSH} />
    <ellipse cx={right} cy={y} rx={size} ry={size * 0.6} fill={BLUSH} />
  </>
);

/** 동그란 얼굴의 볼을 옆에서 찌른다. 누르면 볼이 쏙 들어가고 눈을 감는다 */
const CheekArt = ({ isPressed, hit, bump }: TArtProps) => (
  <>
    <Squish hit={hit} axis="x">
    <path
      d={
        isPressed
          ? "M84 56C118 56 140 82 140 110C140 115 136 119 130 124C136 129 140 134 139 140C134 160 112 172 84 172C52 172 28 146 28 114C28 82 52 56 84 56Z"
          : "M84 56C118 56 140 82 140 114C140 146 116 172 84 172C52 172 28 146 28 114C28 82 52 56 84 56Z"
      }
      fill={CREAM}
      className="stroke-ink"
      {...LINE}
    />
    {isPressed ? (
      <>
        <Squint left={64} right={102} y={106} />
        <path d="M76 140Q80 136 84 140Q88 144 92 140" fill="none" stroke={FACE_INK} {...LINE} />
        <path d="M128 112l-6 -8M126 136l-6 8M118 124h-6" stroke={FACE_INK} strokeWidth={2.4} strokeLinecap="round" />
      </>
    ) : (
      <>
        <circle cx={64} cy={106} r={4.5} fill={FACE_INK} />
        <circle cx={102} cy={106} r={4.5} fill={FACE_INK} />
        <path d="M76 136Q84 143 92 136" fill="none" stroke={FACE_INK} {...LINE} />
      </>
    )}
    <Cheeks left={56} right={112} y={126} />
    </Squish>
    <Jab isPressed={isPressed} bump={bump} dx={14} dy={0}>
      <Hand x={131} y={124} angle={78} scale={0.44} />
    </Jab>
  </>
);

/** 위에서 모찌를 누른다. 누르면 납작하게 퍼지고 양옆이 흔들린다 */
const MochiArt = ({ isPressed, hit, bump }: TArtProps) => (
  <>
    <Squish hit={hit} axis="y">
    <ellipse cx={100} cy={170} rx={74} ry={9} className="fill-line" />
    <path
      d={isPressed ? "M24 166C18 126 56 110 84 114Q100 126 116 114C144 110 182 126 176 166Z" : "M32 166C28 112 64 92 100 92C136 92 172 112 168 166Z"}
      fill="white"
      className="stroke-ink"
      {...LINE}
    />
    <path d={isPressed ? "M32 159C60 163 140 163 168 159" : "M40 159C64 163 136 163 160 159"} fill="none" stroke={BLUSH} strokeWidth={3} strokeLinecap="round" />
    {isPressed ? (
      <>
        <Squint left={82} right={118} y={142} />
        <path d="M94 151Q100 156 106 151" fill="none" stroke={FACE_INK} {...LINE} />
        <Cheeks left={72} right={128} y={153} />
        <path d="M12 134q-6 6 0 12M188 134q6 6 0 12" fill="none" className="stroke-ink" strokeWidth={2.4} strokeLinecap="round" />
      </>
    ) : (
      <>
        <path d="M78 130Q83 124 88 130M112 130Q117 124 122 130" fill="none" stroke={FACE_INK} {...LINE} />
        <path d="M94 142Q100 147 106 142" fill="none" stroke={FACE_INK} {...LINE} />
        <Cheeks left={72} right={128} y={142} />
      </>
    )}
    </Squish>
    <Jab isPressed={isPressed} bump={bump} dx={0} dy={-26}>
      <Hand x={100} y={120} scale={0.5} />
    </Jab>
  </>
);

/** 위에서 큰 하트 가운데를 누른다. 누를 때마다 작은 하트가 하나씩 튀어 오른다 */
const HeartArt = ({ isPressed, hit, bump }: TArtProps) => (
  <>
    <Squish hit={hit} axis="y">
    <path
      d={
        isPressed
          ? "M100 182C38 144 24 114 38 90C50 68 82 72 92 94Q100 106 108 94C118 72 150 68 162 90C176 114 162 144 100 182Z"
          : "M100 180C42 140 28 112 40 86C52 62 84 64 100 88C116 64 148 62 160 86C172 112 158 140 100 180Z"
      }
      className="fill-thread stroke-ink"
      {...LINE}
    />
    {isPressed ? (
      <Squint left={78} right={122} y={126} color="white" />
    ) : (
      <>
        <circle cx={78} cy={122} r={4.5} fill="white" />
        <circle cx={122} cy={122} r={4.5} fill="white" />
        <path d="M93 136Q100 142 107 136" fill="none" stroke="white" {...LINE} />
      </>
    )}
    <path d={heartPath(28, 70, 8)} className="fill-thread stroke-ink" strokeWidth={2} strokeLinejoin="round" />
    <path d={heartPath(176, 66, 10)} className="fill-thread stroke-ink" strokeWidth={2} strokeLinejoin="round" />
    {bump > 0 && (
      <>
        <path key={`l${bump}`} d={heartPath(22, 112, 9)} className={`fill-thread stroke-ink ${POP}`} strokeWidth={2} strokeLinejoin="round" />
        <path key={`r${bump}`} d={heartPath(180, 112, 9)} className={`fill-thread stroke-ink ${POP}`} strokeWidth={2} strokeLinejoin="round" />
      </>
    )}
    </Squish>
    <Jab isPressed={isPressed} bump={bump} dx={0} dy={-24}>
      <Hand x={100} y={102} scale={0.5} />
    </Jab>
  </>
);

/** 초인종을 누른다. 누를 때마다 음표가 떠오르고 띵동 글자가 보인다 */
const BellArt = ({ isPressed, hit, bump }: TArtProps) => (
  <>
    <Squish hit={hit} axis="y">
    <rect x={54} y={70} width={92} height={118} rx={22} className="fill-card stroke-ink" {...LINE} />
    <rect x={78} y={88} width={44} height={16} rx={5} fill="#ffe27a" className="stroke-ink" strokeWidth={2} />
    <circle cx={100} cy={146} r={27} className="fill-line stroke-ink" {...LINE} />
    <circle cx={100} cy={isPressed ? 148 : 144} r={isPressed ? 15 : 18} className="fill-thread stroke-ink" {...LINE} />
    {isPressed && (
      <text x={168} y={150} fontSize={15} fontWeight={700} className="fill-thread" textAnchor="middle">
        띵동
      </text>
    )}
    {bump > 0 && (
      <>
        <text key={`l${bump}`} x={30} y={118} fontSize={24} className={`fill-ink ${POP}`}>
          ♪
        </text>
        <text key={`r${bump}`} x={160} y={104} fontSize={26} className={`fill-ink ${POP}`}>
          ♫
        </text>
      </>
    )}
    </Squish>
    <Jab isPressed={isPressed} bump={bump} dx={6} dy={-22}>
      <Hand x={104} y={144} angle={-14} scale={0.46} />
    </Jab>
  </>
);

const ARTS: Record<TPokeStyle, (props: TArtProps) => React.ReactNode> = {
  cheek: CheekArt,
  mochi: MochiArt,
  heart: HeartArt,
  bell: BellArt,
};

/** 콕 찌르기 팝업의 큰 버튼 그림 */
export const PokeArt = ({ style, ...props }: TArtProps & { style: TPokeStyle }) => {
  const Art = ARTS[style];
  return (
    <svg
      viewBox="0 0 200 200"
      className={cx("size-full overflow-visible", props.isRepeating && "origin-center motion-safe:animate-[poke-shake_160ms_ease-in-out_infinite]")}
      aria-hidden
    >
      <Art {...props} />
    </svg>
  );
};

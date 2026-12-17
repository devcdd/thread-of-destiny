import { useEffect, useId, useRef, useState } from "react";
import { character, INK, type ICharacterSpec } from "@/features/pet/parts.js";
import type { TPokeStyle } from "@/shared/lib/settings";
import { cx } from "@/shared/ui/ui";

// 그림 안의 얼굴과 손은 어두운 화면에서도 같은 색이어야 해서 테마 색 대신 고정색을 쓴다. 테두리만 stroke-ink로 테마를 따른다.
const FACE_INK = "#2d2b28";
const SKIN = "#ffd9bf";
const SKIN_SHADE = "#f4bf9c";
const SLEEVE = "#cfdcea";
const NAIL = "#fff1e8";
const NAIL_EDGE = "#e8a986";
const CREAM = "#fff6ec";
const BLUSH = "#ffb3b8";
const LINE = { strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round" } as const;
// 누르면 목표보다 살짝 더 깊이 찔렀다가 되돌아오고, 떼면 스프링처럼 튀며 물러난다. 끝을 넘었다 오는 베지어로 낸다.
const JAB_IN = "transform 220ms cubic-bezier(0.3, 1.7, 0.55, 1)";
const JAB_OUT = "transform 320ms cubic-bezier(0.34, 1.56, 0.64, 1)";
// 하트나 음표가 떠오르는 효과. 하트 자신의 가운데를 기준으로 커졌다 줄어든다.
const POP = "origin-center [transform-box:fill-box] motion-safe:animate-[poke-heart_600ms_ease-out_both] motion-reduce:hidden";

/** hit은 손가락이 닿을 때마다 오르고, bump는 실제로 찌르기가 하나 쌓일 때마다 오른다 */
type TArtProps = {
  isPressed: boolean;
  isRepeating: boolean;
  hit: number;
  bump: number;
  /** 상대 캐릭터. 있으면 볼 콕의 동그란 얼굴 대신 이 캐릭터의 머리를 찌른다 */
  face?: ICharacterSpec;
};

// 손 그림은 오른쪽을 가리키고 손끝이 (0, 0)에 오게 그린다.
// 손등 선과 검지 윗선을 한 줄로 이어서 검지 바깥쪽에는 접은 손가락을 두지 않는다. 양옆에 손가락이 붙으면 가운뎃손가락을 세운 것처럼 보인다.
const Cuff = ({ x }: { x: number }) => (
  <>
    <path d={`M${x} -27 L${x + 32} -23 L${x + 32} 43 L${x} 49 Z`} fill={SLEEVE} className="stroke-ink" />
    <path d={`M${x + 3} -11 h27 M${x + 3} 3 h27 M${x + 3} 17 h27 M${x + 3} 31 h27`} stroke={FACE_INK} strokeWidth={1.6} opacity={0.3} />
  </>
);

/** 손등 쪽에서 본 손. 접은 손가락은 아래쪽 마디로만 보이고 엄지가 위로 살짝 나온다 */
const BackHand = () => (
  <>
    <path d="M-111.3 -23.3 L-89.3 -39.3 A9 9 0 0 1 -78.7 -24.7 L-100.7 -8.7 A9 9 0 0 1 -111.3 -23.3 Z" fill={SKIN} className="stroke-ink" />
    <path
      d="M-150 -17 C-128 -21 -100 -22 -80 -18 C-74 -16.5 -70 -13 -64 -11.5 L-11 -9.5 C-3 -9.5 0 -5 0 0 C0 5 -3 9.5 -11 9.5 L-62 10.5 L-62 11 Q-52 12 -53 20 Q-54 27 -62 28 Q-56 30 -57 37 Q-59 43 -67 43 Q-63 46 -66 51 Q-70 56 -80 54 C-104 54 -130 46 -150 38 Z"
      fill={SKIN}
      className="stroke-ink"
    />
    <path d="M-62 28 h-9 M-67 43 h-8" fill="none" className="stroke-ink" strokeWidth={2} />
    {/* 손톱 테두리가 검으면 작게 그렸을 때 검지 끝에 점처럼 찍혀서 살구색으로 옅게 둔다. */}
    <path d="M-17.5 -6.2 C-20.5 -6 -20.5 6 -17.5 6.2 L-8.5 6 C-2.5 5.6 -2.5 -5.6 -8.5 -6 Z" fill={NAIL} stroke={NAIL_EDGE} strokeWidth={1.6} />
    <path d="M-15.5 -2.8 L-9.5 -2.8" stroke="white" strokeWidth={1.8} opacity={0.9} />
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
      className="stroke-ink"
    />
    <path d="M-82 40 L-65 40 A7.5 7.5 0 0 1 -65 55 L-82 55 A7.5 7.5 0 0 1 -82 40 Z" fill={SKIN} className="stroke-ink" />
    <path d="M-83 25 L-60 25 A8.5 8.5 0 0 1 -60 42 L-83 42 A8.5 8.5 0 0 1 -83 25 Z" fill={SKIN} className="stroke-ink" />
    <path d="M-83 9.5 L-55 9.5 A9 9 0 0 1 -55 27.5 L-83 27.5 A9 9 0 0 1 -83 9.5 Z" fill={SKIN} className="stroke-ink" />
    <path d="M-104.5 -18.6 L-63 6.3 A10 10 0 0 1 -73 23.7 L-115.5 0.6" fill={SKIN} className="stroke-ink" />
    <path d="M-104 24 Q-96 32 -98 44" fill="none" stroke={SKIN_SHADE} strokeWidth={2} />
    <Cuff x={-168} />
  </g>
);

// 지금은 back만 쓴다. wrap은 다음에 바꿔 쓸 수 있게 남겨 둔 시안이다.
const HAND_SHAPES = { back: BackHand, wrap: WrapHand };
const HAND_SHAPE: keyof typeof HAND_SHAPES = "back";

/** 끝이 (x, y)에 오는 사람 손. angle은 SVG rotate 값이고, 0이면 위에서 아래로 찌른다 */
const Hand = ({ x, y, angle = 0, scale = 1 }: { x: number; y: number; angle?: number; scale?: number }) => {
  const Shape = HAND_SHAPES[HAND_SHAPE];
  return (
    // matrix로 x와 y를 맞바꿔서, 오른쪽을 가리키게 그린 손을 아래로 향하게 한다.
    <g transform={`translate(${x} ${y}) rotate(${angle}) matrix(0 1 1 0 0 0) scale(${scale})`} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
      <Shape />
    </g>
  );
};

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

/** 캐릭터 머리를 볼 콕 얼굴 자리에 맞춰 그린다. 몸은 잘라 내고, 찔리면 눈을 질끈 감고 입을 벌린다 */
const PetHead = ({ face, isPressed }: { face: ICharacterSpec; isPressed: boolean }) => {
  const clipId = `pokehead${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const spec = { ...face, left: undefined, right: undefined, both: undefined, ...(isPressed ? { eyes: "squeeze", mouth: "open" } : {}) };
  return (
    <>
      <defs>
        <clipPath id={clipId}>
          {/* 어깨가 시작하는 높이까지는 머리카락을 그대로 두고, 그 아래는 얼굴 모양대로 잘라 어깨가 보이지 않게 한다. */}
          <rect x="-20" y="-40" width="240" height="164" />
          <ellipse cx="100" cy="86" rx="70" ry="55" />
        </clipPath>
      </defs>
      {/* 캐릭터 그림판의 머리 가운데 (100, 84)를 (84, 122)에 둔다. 머리카락이 위로 솟아서 볼 콕 얼굴보다 조금 내린다. */}
      <g transform="translate(84 122) scale(0.93) translate(-100 -84)" clipPath={`url(#${clipId})`}>
        <g stroke={INK} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: character(spec) }} />
      </g>
      {isPressed && <path d="M146 130l-6 -8M144 154l-6 8M136 142h-6" stroke={FACE_INK} strokeWidth={2.4} strokeLinecap="round" />}
    </>
  );
};

/** 동그란 얼굴의 볼을 옆에서 찌른다. 누르면 볼이 쏙 들어가고 눈을 감는다. 상대 캐릭터가 있으면 그 머리를 찌른다 */
const CheekArt = ({ isPressed, hit, bump, face }: TArtProps) =>
  face ? (
    <>
      <Squish hit={hit} axis="x">
        <PetHead face={face} isPressed={isPressed} />
      </Squish>
      <Jab isPressed={isPressed} bump={bump} dx={14} dy={0}>
        {/* 볼 자리(그림판 볼 (134, 106))의 바깥쪽을 찌른다. */}
        <Hand x={140} y={142} angle={78} scale={0.44} />
      </Jab>
    </>
  ) : (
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
      {/* 하트는 찌르는 자리가 높아서 0.5로 그리면 물러난 손의 소매가 그림 위로 잘린다. */}
      <Hand x={100} y={102} scale={0.45} />
    </Jab>
  </>
);

const ARTS: Record<TPokeStyle, (props: TArtProps) => React.ReactNode> = {
  cheek: CheekArt,
  mochi: MochiArt,
  heart: HeartArt,
};

/** 콕 찌르기 팝업의 큰 버튼 그림 */
export const PokeArt = ({ style, ...props }: TArtProps & { style: TPokeStyle }) => {
  const Art = ARTS[style];
  return (
    <svg
      viewBox="0 0 200 200"
      // 찔린 그림은 닿을 때마다 새로 그려진다. 그 조각이 포인터 이벤트의 대상이 되면 누르는 중에 대상이 사라져 꾹 누르기가 끊기므로 버튼이 직접 받게 한다.
      className={cx("pointer-events-none size-full overflow-visible", props.isRepeating && "origin-center motion-safe:animate-[poke-shake_160ms_ease-in-out_infinite]")}
      aria-hidden
    >
      <Art {...props} />
    </svg>
  );
};

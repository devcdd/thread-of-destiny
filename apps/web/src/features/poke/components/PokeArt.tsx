import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { character, INK, type ICharacterSpec } from "@/features/pet/parts.js";
import type { TPokeStyle } from "@/shared/lib/settings";
import { cx } from "@/shared/ui/ui";
import { HAND_PLACES, HandShape, heartPath, HIT_COLOR, HIT_MARKS, PokedShape } from "./PokeShapes";

// 누르면 목표보다 살짝 더 깊이 찔렀다가 되돌아오고, 떼면 스프링처럼 튀며 물러난다. 끝을 넘었다 오는 베지어로 낸다.
const JAB_IN = "transform 220ms cubic-bezier(0.3, 1.7, 0.55, 1)";
const JAB_OUT = "transform 320ms cubic-bezier(0.34, 1.56, 0.64, 1)";
// 하트가 떠오르는 효과. 하트 자신의 가운데를 기준으로 커졌다 줄어든다.
const POP = "origin-center [transform-box:fill-box] motion-safe:animate-[poke-heart_600ms_ease-out_both] motion-reduce:hidden";

/** 구운 그림의 주소. 자리(view)는 pokePictures가 정한다 */
export interface IPokeImages {
  hand: string;
  idle: string;
  pressed: string;
  handView: readonly number[];
  pokedView: readonly number[];
}

// 굽는 코드는 커서 찌르기 팝업을 열 때 따로 받는다. 스타일을 바꿔 가며 보거나 다시 열 때는 구워 둔 것을 쓴다.
const imageCache = new Map<string, Promise<IPokeImages>>();
const CACHE_LIMIT = 6;
/** 그림판 한 칸이 화면에서 차지하는 폭(px). 찌르기 버튼은 224px이고 그림판은 200칸이다 */
const UNIT = 1.12;

const imagesOf = (key: string, options: { style: TPokeStyle; face?: ICharacterSpec; color: string; ratio: number }) => {
  const cached = imageCache.get(key);
  if (cached) return cached;
  const images = Promise.all([import("@/features/poke/pokePictures"), import("@/features/pet/portraitMount")]).then(async ([{ bakePoke, HAND_VIEW, POKED_VIEW }, { toImage }]) => {
    const { hand, idle, pressed } = await bakePoke(options);
    return { hand: toImage(hand), idle: toImage(idle), pressed: toImage(pressed), handView: HAND_VIEW, pokedView: POKED_VIEW };
  });
  images.catch(() => imageCache.delete(key));
  imageCache.set(key, images);
  for (const old of imageCache.keys()) {
    if (imageCache.size <= CACHE_LIMIT) break;
    imageCache.delete(old);
  }
  return images;
};

/** 찌르기 그림을 구운 주소. 다 굽기 전에는 undefined라서 PokeArt가 선으로 그린다 */
export const usePokeImages = (style: TPokeStyle, face: ICharacterSpec | undefined) => {
  const color = getComputedStyle(document.documentElement).getPropertyValue("--color-thread").trim();
  const look = style === "cheek" && face ? JSON.stringify(face) : "";
  const key = [style, style === "heart" ? color : "", look].join("|");
  const [baked, setBaked] = useState<{ key: string; images: IPokeImages }>();
  useEffect(() => {
    let isGone = false;
    const ratio = Math.min(2.6, UNIT * window.devicePixelRatio);
    void imagesOf(key, { style, face: look ? (JSON.parse(look) as ICharacterSpec) : undefined, color, ratio })
      .then(images => {
        if (!isGone) setBaked({ key, images });
      })
      .catch(() => undefined);
    return () => {
      isGone = true;
    };
  }, [key, style, look, color]);
  return baked?.key === key ? baked.images : undefined;
};

// 찌를 때마다 손을 물러나 있던 거리의 이만큼만 살짝 뺐다가 다시 넣는다. 더 크면 연타할 때 눈이 아프다.
const PULL_RATIO = 0.35;
const PULL_MS = 90;
// 매번 처음부터 도는 키프레임 대신 transition으로 지금 자리에서 이어 움직여서, 빠르게 눌러도 손이 튀지 않는다.
const PULL_OUT = "transform 90ms ease-out";
const PULL_IN = "transform 160ms ease-in-out";

const isMotionReduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * 누르지 않을 때 손을 (dx, dy)만큼 물려 두었다가, 누르면 제자리로 찔러 넣는다.
 * 연타하든 꾹 눌러 연달아 찌르든 찌를 때마다 손을 살짝 뺐다가 다시 찌른다. 연타하는 동안에는 눌린 채라 이게 없으면 손이 멈춰 보인다
 */
const Jab = ({ isPressed, bump, dx, dy, children }: { isPressed: boolean; bump: number; dx: number; dy: number; children: ReactNode }) => {
  const [isPulled, setIsPulled] = useState(false);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    if (bump === 0 || isMotionReduced()) return;
    setIsPulled(true);
    // 다음 찌르기가 와도 앞 타이머를 지우지 않는다. 지우면 꾹 누르는 동안 손이 빠진 채 멈춘다.
    timersRef.current.push(setTimeout(() => setIsPulled(false), PULL_MS));
  }, [bump]);
  useEffect(() => () => timersRef.current.forEach(clearTimeout), []);
  return (
    <g style={{ transform: isPressed ? "none" : `translate(${dx}px, ${dy}px)`, transition: isPressed ? JAB_IN : JAB_OUT }}>
      <g style={{ transform: isPulled ? `translate(${dx * PULL_RATIO}px, ${dy * PULL_RATIO}px)` : "none", transition: isPulled ? PULL_OUT : PULL_IN }}>{children}</g>
    </g>
  );
};

/** 옆에서 찌르면 가로로, 위에서 누르면 세로로 눌린 뒤 출렁이며 가라앉는 크기(눌린 쪽, 늘어난 쪽) */
const JELLY = [
  [1, 1, 0],
  [0.86, 1.1, 0.18],
  [1.06, 0.95, 0.36],
  [0.97, 1.04, 0.54],
  [1.015, 0.99, 0.72],
  [1, 1, 1],
] as const;

/** 찔린 쪽. 손가락이 닿을 때마다 젤리처럼 찌그러졌다 늘어났다 하며 가라앉고, 손가락 반대쪽 끝을 붙잡고 흔들린다 */
const Squish = ({ hit, isSide, children }: { hit: number; isSide: boolean; children: ReactNode }) => {
  const ref = useRef<SVGGElement>(null);
  useEffect(() => {
    if (hit === 0 || isMotionReduced()) return;
    // 구운 그림을 닿을 때마다 새로 걸면 그림이 풀리는 동안 깜빡여서, 걸어 둔 채로 움직임만 다시 튼다.
    const motion = ref.current?.animate(
      JELLY.map(([pressed, stretched, offset]) => ({ transform: isSide ? `scale(${pressed}, ${stretched})` : `scale(${stretched}, ${pressed})`, offset })),
      { duration: 480, easing: "ease-out" },
    );
    return () => motion?.cancel();
  }, [hit, isSide]);
  return (
    <g ref={ref} style={{ transformBox: "view-box", transformOrigin: isSide ? "24px 122px" : "100px 172px" }}>
      {children}
    </g>
  );
};

/** 다 굽기 전에 보일 캐릭터 머리. 볼 콕 얼굴 자리에 맞추고 몸은 잘라 낸다 */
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
    </>
  );
};

const Picture = ({ href, view: [x, y, width, height], isHidden = false }: { href: string; view: readonly number[]; isHidden?: boolean }) => (
  <image href={href} x={x} y={y} width={width} height={height} visibility={isHidden ? "hidden" : undefined} />
);

/**
 * 콕 찌르기 팝업의 큰 버튼 그림. 볼 콕은 볼을 옆에서 찌르고 모찌와 하트는 위에서 누른다.
 * hit은 손가락이 닿을 때마다 오르고, bump는 실제로 찌르기가 하나 쌓일 때마다 오른다
 */
export const PokeArt = ({
  style,
  isPressed,
  isRepeating,
  hit,
  bump,
  face,
}: {
  style: TPokeStyle;
  isPressed: boolean;
  isRepeating: boolean;
  hit: number;
  bump: number;
  /** 상대 캐릭터. 있으면 볼 콕의 동그란 얼굴 대신 이 캐릭터의 머리를 찌른다 */
  face?: ICharacterSpec;
}) => {
  const images = usePokeImages(style, face);
  const kind = style === "cheek" && face ? "face" : style;
  const { x, y, angle, scale, dx, dy } = HAND_PLACES[kind];
  const isSide = style === "cheek";
  return (
    <svg
      viewBox="0 0 200 200"
      // 하트는 찌를 때마다 새로 그려진다. 그 조각이 포인터 이벤트의 대상이 되면 누르는 중에 대상이 사라져 꾹 누르기가 끊기므로 버튼이 직접 받게 한다.
      className={cx("pointer-events-none size-full overflow-visible", isRepeating && "origin-center motion-safe:animate-[poke-shake_160ms_ease-in-out_infinite]")}
      aria-hidden
    >
      <defs>
        <radialGradient id="poke-floor">
          <stop offset="0" stopColor="#3d2b1f" stopOpacity="0.32" />
          <stop offset="1" stopColor="#3d2b1f" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx={isSide ? 84 : 100} cy={isSide ? 184 : 173} rx={isSide ? 62 : 80} ry={9} fill="url(#poke-floor)" />
      <Squish hit={hit} isSide={isSide}>
        {images ? (
          <>
            <Picture href={images.idle} view={images.pokedView} isHidden={isPressed} />
            <Picture href={images.pressed} view={images.pokedView} isHidden={!isPressed} />
          </>
        ) : kind === "face" && face ? (
          <PetHead face={face} isPressed={isPressed} />
        ) : (
          <PokedShape style={style} isPressed={isPressed} color="var(--color-thread)" />
        )}
      </Squish>
      {isPressed && HIT_MARKS[kind] && <path d={HIT_MARKS[kind]} fill="none" stroke={HIT_COLOR} strokeWidth={4} strokeLinecap="round" />}
      {style === "heart" &&
        bump > 0 &&
        [22, 180].map(left => (
          <path key={`${left}-${bump}`} d={heartPath(left, 112, 11)} className={cx("fill-thread", POP)} stroke="#ffffff" strokeWidth={2.4} strokeLinejoin="round" paintOrder="stroke" />
        ))}
      <Jab isPressed={isPressed} bump={bump} dx={dx} dy={dy}>
        {/* matrix로 x와 y를 맞바꿔서, 오른쪽을 가리키게 그린 손을 아래로 향하게 한다. */}
        <g transform={`translate(${x} ${y}) rotate(${angle}) matrix(0 1 1 0 0 0) scale(${scale})`} stroke={INK} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
          {images ? <Picture href={images.hand} view={images.handView} /> : <HandShape />}
        </g>
      </Jab>
    </svg>
  );
};

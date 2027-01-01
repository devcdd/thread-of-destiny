import { useEffect, useId, useMemo, useRef, type CSSProperties } from "react";
import { cx } from "@/shared/ui/ui";
import type { TPetGender } from "@/features/pet/api";
import { CROWN, CX, GROUND, HEAD_CENTER, M } from "@/features/pet/body.js";
import { cropOf, FACE_VIEW, WHOLE_VIEW } from "@/features/pet/crops";
import { CLOTH_COLOR_HEX } from "@/features/pet/options";
import { BOTTOM, character, EFFECT, FACE, FOOD, FRONT, GLASSES, HAIR_BACK, HAIR_FRONT, HAT, HELD, TOP, type ICharacterSpec, type TPart } from "@/features/pet/parts.js";
import { DEFAULT_HEIGHTS, sanitizeHeight } from "@/features/pet/stature";

/** 아직 캐릭터를 고르지 않은 사람에게 보여 주는 기본 차림 */
export const DEFAULT_CHARACTER: ICharacterSpec = {
  hair: ["bowl", "#3a312b"],
  top: ["tee", "#ffffff"],
  bottom: ["shorts", "#7f9ccb"],
};

const BLACK = CLOTH_COLOR_HEX.black!;

const isColor = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
const isKeyOf = (table: Record<string, unknown>, v: unknown): v is string => typeof v === "string" && Object.hasOwn(table, v);

// 파츠는 SVG 문자열에 그대로 끼워 넣어 innerHTML로 그린다. 서버 값이 표에 없는 이름이거나 색이 아니면 그 파츠를 버린다.
const partOf = (table: Record<string, unknown>, v: unknown): TPart | undefined => {
  if (!Array.isArray(v) || !isKeyOf(table, v[0])) return undefined;
  const [name, color, accent] = v as unknown[];
  return [name as string, isColor(color) ? color : undefined, isColor(accent) ? accent : null];
};

export const sanitizeCharacter = (raw: unknown): ICharacterSpec => {
  if (typeof raw !== "object" || raw === null) return DEFAULT_CHARACTER;
  const r = raw as Record<string, unknown>;
  const hair = partOf(HAIR_FRONT, r.hair);
  const top = partOf(TOP, r.top);
  const bottom = partOf(BOTTOM, r.bottom) ?? ["none"];
  if (!hair?.[1] || !top?.[1]) return DEFAULT_CHARACTER;
  return {
    height: sanitizeHeight(r.height),
    hair,
    top,
    bottom,
    back: partOf(HAIR_BACK, r.back),
    hat: partOf(HAT, r.hat),
    left: partOf(HELD, r.left),
    right: partOf(HELD, r.right) ?? partOf(FOOD, r.right),
    both: partOf(FRONT, r.both),
    skin: isColor(r.skin) ? r.skin : undefined,
    shoes: isColor(r.shoes) ? r.shoes : undefined,
    eyes: isKeyOf(FACE.eyes, r.eyes) ? r.eyes : undefined,
    mouth: isKeyOf(FACE.mouth, r.mouth) ? r.mouth : undefined,
    lashes: r.lashes === true,
    lash: r.lash === "short" ? "short" : undefined,
    // 안경을 쓰고 벗기만 하던 때 저장한 true는 동글 안경이다.
    glasses: r.glasses === true ? ["round", BLACK] : partOf(GLASSES, r.glasses),
    effect: isKeyOf(EFFECT, r.effect) ? r.effect : undefined,
  };
};

const WHOLE = cropOf(WHOLE_VIEW);

// 위젯과 네이티브 지도처럼 그림 문자열이 필요한 자리에 쓴다. 손그림 흔들림 필터가 모바일에서 무거워서 뺀다.
export const plainSvgOf = (spec: ICharacterSpec, size: number, crop = WHOLE) => {
  const [, , w = 1, h = 1] = crop.split(" ").map(Number);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${crop}" width="${size}" height="${Math.round((size * h) / w)}" aria-hidden="true">${character(spec)}</svg>`;
};

// 캐릭터마다 다른 id로 깜빡임 시작을 0~4.5초 사이로 흩어 둔다.
const blinkOffsetOf = (id: string) => ([...id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 46) / 10;

/** 구운 캐릭터. 굽는 코드는 커서 그릴 때 따로 받는다 */
const Portrait = ({ spec, size, crop, isFill, blinkDelay }: { spec: ICharacterSpec; size: number; crop: string; isFill: boolean; blinkDelay?: number }) => {
  const openRef = useRef<HTMLCanvasElement>(null);
  const shutRef = useRef<HTMLCanvasElement>(null);
  const look = JSON.stringify(spec);
  useEffect(() => {
    let stop: (() => void) | undefined;
    let isGone = false;
    void import("@/features/pet/portraitMount").then(({ mountPortrait }) => {
      if (!isGone && openRef.current) stop = mountPortrait(openRef.current, shutRef.current, JSON.parse(look) as ICharacterSpec, crop.split(" ").map(Number), size);
    });
    return () => {
      isGone = true;
      stop?.();
    };
  }, [look, size, crop]);
  const [, , width = 1, height = 1] = crop.split(" ").map(Number);
  const box = isFill ? undefined : { width: size, height: Math.round((size * height) / width) };
  return (
    <span className={cx("relative block", isFill && "size-full")} style={box}>
      <canvas ref={openRef} className="size-full object-contain" />
      {blinkDelay !== undefined && <canvas ref={shutRef} className="character-lids absolute inset-0 size-full object-contain" style={{ animationDelay: `-${blinkDelay}s` }} />}
    </span>
  );
};

/** 연인 키우기 캐릭터 한 명. spec은 서버에서 받은 그대로 넘기면 여기서 걸러 그린다 */
export const Character = ({
  spec,
  label,
  size = 140,
  plain = false,
  crop = WHOLE,
  isFill = false,
  isVector = false,
  className,
  style,
  collapsed = false,
}: {
  spec: unknown;
  label: string;
  size?: number;
  /** 눈을 깜빡이지 않는다 */
  plain?: boolean;
  /** 그림판에서 잘라 보일 영역(SVG viewBox). 꾸미기 아이콘이 머리나 몸만 크게 보여 줄 때 쓴다 */
  crop?: string;
  /** size 대신 바깥 요소의 크기에 맞춘다 */
  isFill?: boolean;
  /** 앱의 네이티브 지도처럼 HTML 문자열로 떠서 쓰는 자리는 canvas를 그릴 수 없어서 SVG로 둔다 */
  isVector?: boolean;
  className?: string;
  style?: CSSProperties;
  /** 엎어진 모습으로 그린다. 저장된 캐릭터 값이 아니라서 sanitizeCharacter를 거치지 않고 따로 받는다 */
  collapsed?: boolean;
}) => {
  const id = useId();
  // 그림판 기본 이름(name)은 SVG aria-label에 들어가서, 사용자 닉네임 대신 빈 값을 넣고 바깥 요소에 라벨을 단다.
  const safe = useMemo(() => ({ ...sanitizeCharacter(spec), name: "", collapsed }), [spec, collapsed]);
  if (isVector) return <div role="img" aria-label={label} className={className} style={style} dangerouslySetInnerHTML={{ __html: plainSvgOf(safe, size, crop) }} />;
  return (
    <div role="img" aria-label={label} className={className} style={style}>
      <Portrait spec={safe} size={size} crop={crop} isFill={isFill} blinkDelay={plain ? undefined : blinkOffsetOf(id)} />
    </div>
  );
};

/** 여자는 늘 속눈썹을 달고, 남자는 뒷머리 없이 그린다. 고른 키가 없으면 성별의 평균 키로 세운다 */
export const withGender = (spec: ICharacterSpec, gender: TPetGender | null | undefined): ICharacterSpec => {
  if (!gender) return spec;
  const height = spec.height ?? DEFAULT_HEIGHTS[gender];
  return gender === "female" ? { ...spec, height, lashes: true } : { ...spec, height, lashes: false, back: undefined };
};

/** 아직 성별을 고르지 않아 캐릭터가 없을 때 그 자리에 두는 그림자 캐릭터. 크기는 Character와 같게 잡힌다 */
export const CharacterPlaceholder = ({ label, size = 140, className }: { label: string; size?: number; className?: string }) => {
  const id = useId().replaceAll(":", "");
  return (
    <svg viewBox={WHOLE} width={size} height={Math.round((size * WHOLE_VIEW[3]) / WHOLE_VIEW[2])} role="img" aria-label={label} className={className} fill="none">
      <defs>
        <radialGradient id={`${id}-floor`}>
          <stop offset="0" stopColor="#4a3560" stopOpacity="0.4" />
          <stop offset="1" stopColor="#4a3560" stopOpacity="0" />
        </radialGradient>
        {/* 기본 차림의 윤곽만 한 가지 색으로 칠하고 테두리를 두른다. 몸을 고치면 그림자도 같이 바뀐다. */}
        <filter id={`${id}-shade`} x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
          <feMorphology in="SourceAlpha" operator="dilate" radius="1" result="wide" />
          <feFlood floodColor="#6b5789" />
          <feComposite in2="wide" operator="in" result="edge" />
          <feFlood floodColor="#ab95c6" />
          <feComposite in2="SourceAlpha" operator="in" result="body" />
          <feMerge>
            <feMergeNode in="edge" />
            <feMergeNode in="body" />
          </feMerge>
        </filter>
      </defs>
      <ellipse cx={CX} cy={GROUND + 2} rx="34" ry="6" fill={`url(#${id}-floor)`} />
      <g filter={`url(#${id}-shade)`} dangerouslySetInnerHTML={{ __html: character({ ...DEFAULT_CHARACTER, name: "" }) }} />
      <g transform={`translate(${CX} ${HEAD_CENTER[1]}) scale(${M.h / 106}) translate(-101 -92)`}>
        <path d="M83 76c0-11 7.6-18 17.6-18 10.4 0 17.8 6.6 17.8 16 0 13-17.4 14-17.4 28" stroke="#ffffff" strokeWidth={10} strokeLinecap="round" />
        <circle cx="101" cy="119" r="6.4" fill="#ffffff" />
      </g>
      <g fill="#ffe08a" transform={`translate(${CX} ${CROWN})`}>
        <path d="M44 4c1.2 5.4 2.6 6.8 8 8-5.4 1.2-6.8 2.6-8 8-1.2-5.4-2.6-6.8-8-8 5.4-1.2 6.8-2.6 8-8Z" />
        <path d="M-38-14c.8 3.8 1.9 4.9 5.7 5.7-3.8.8-4.9 1.9-5.7 5.7-.8-3.8-1.9-4.9-5.7-5.7 3.8-.8 4.9-1.9 5.7-5.7Z" />
      </g>
    </svg>
  );
};

/** 캐릭터 얼굴만 동그랗게 잘라 그린다. character가 없으면 아직 만들기 전이라 색 없는 점선 동그라미에 물음표를 둔다 */
export const CharacterFace = ({ character, label, color, size = 28 }: { character?: ICharacterSpec; label: string; color: string; size?: number }) =>
  character ? (
    <span
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 bg-card"
      style={{ width: size, height: size, borderColor: color }}
    >
      <Character spec={character} label={label} size={size} plain crop={cropOf(FACE_VIEW)} />
    </span>
  ) : (
    <span
      role="img"
      aria-label={label}
      className="inline-flex shrink-0 items-center justify-center rounded-full border-2 border-dashed border-ink/35 font-bold text-ink/45"
      style={{ width: size, height: size, fontSize: size * 0.45 }}
    >
      ?
    </span>
  );

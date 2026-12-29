import type { ICalendarDeco, IDecoPreset, IFillPaint, TDecoKind, TFillPattern } from "./api";

export interface IDecoStyle {
  id: string;
  name: string;
  /** CSS background. 어두운 화면에서도 날짜와 일정이 읽히게 카드색에 섞은 색만 쓴다 */
  background: string;
  /** 테이프 롤 윗면에 비치는 종이 색. 테이프에만 있다 */
  color?: string;
  /** 배경을 이루는 값. 배경에만 있다 */
  paint?: IFillPaint;
}

const mix = (color: string, percent: number) => `color-mix(in srgb, ${color} ${percent}%, var(--color-card))`;

const PINK = "#c4697c";
const YELLOW = "#e6b93e";
const BLUE = "#5b7fa6";
const GREEN = "#6f9a74";
const VIOLET = "#8a6fb0";
const TEAL = "#4f9c9c";
const APRICOT = "#e0944f";
const THREAD = "var(--color-thread)";

const check = (color: string) => {
  const line = `color-mix(in srgb, ${color} 40%, transparent)`;
  return `linear-gradient(90deg, ${line} 50%, transparent 50%) 0 0/10px 10px, linear-gradient(${line} 50%, transparent 50%) 0 0/10px 10px, ${mix(color, 16)}`;
};

const TAPES: IDecoStyle[] = [
  { id: "pink-check", name: "분홍 체크", color: PINK, background: check(PINK) },
  { id: "yellow-check", name: "노랑 체크", color: YELLOW, background: check(YELLOW) },
  { id: "blue-stripe", name: "파랑 줄무늬", color: BLUE, background: `repeating-linear-gradient(115deg, ${mix(BLUE, 45)} 0 5px, ${mix(BLUE, 16)} 5px 10px)` },
  { id: "green-dot", name: "초록 물방울", color: GREEN, background: `radial-gradient(circle, var(--color-card) 1.8px, transparent 2.2px) 0 0/8px 8px, ${mix(GREEN, 50)}` },
  { id: "violet-stripe", name: "보라 줄무늬", color: VIOLET, background: `repeating-linear-gradient(90deg, ${mix(VIOLET, 45)} 0 3px, ${mix(VIOLET, 16)} 3px 8px)` },
  {
    id: "teal-grid",
    name: "청록 모눈",
    color: TEAL,
    background: `linear-gradient(90deg, ${mix(TEAL, 65)} 1px, transparent 1px) 0 0/6px 6px, linear-gradient(${mix(TEAL, 65)} 1px, transparent 1px) 0 0/6px 6px, ${mix(TEAL, 16)}`,
  },
  { id: "apricot", name: "살구 단색", color: APRICOT, background: mix(APRICOT, 50) },
  { id: "thread", name: "붉은 실", color: THREAD, background: `repeating-linear-gradient(90deg, ${THREAD} 0 7px, transparent 7px 11px) 0 50%/100% 2px no-repeat, ${mix(THREAD, 16)}` },
];

/** 배경 한 칸의 CSS background. 색을 투명하게 깔아서 어두운 화면에서도 같은 값을 쓴다 */
export const fillBackground = ({ style, color, opacity }: IFillPaint) => {
  // 선과 점은 면보다 좁아서 같은 투명도로는 보이지 않는다.
  const ink = (scale: number) => `color-mix(in srgb, ${color} ${Math.min(100, Math.round(opacity * scale))}%, transparent)`;
  if (style === "grid") return `linear-gradient(90deg, ${ink(2)} 1px, transparent 1px) 0 0/9px 9px, linear-gradient(${ink(2)} 1px, transparent 1px) 0 0/9px 9px`;
  if (style === "dot") return `radial-gradient(circle, ${ink(2.5)} 1.6px, transparent 2px) 0 0/11px 11px, ${ink(0.4)}`;
  if (style === "hatch") return `repeating-linear-gradient(135deg, ${ink(1.8)} 0 2px, ${ink(0.5)} 2px 9px)`;
  return ink(1);
};

export const FILL_PATTERNS: { id: TFillPattern; label: string }[] = [
  { id: "solid", label: "단색" },
  { id: "grid", label: "모눈" },
  { id: "dot", label: "물방울" },
  { id: "hatch", label: "빗금" },
];

/** 배경 색으로 바로 고를 수 있는 색. 넓게 깔려서 테이프 색보다 맑은 색을 쓴다 */
export const FILL_COLORS = ["#f0899d", "#f5a65b", "#f5cf4f", "#8fce8a", "#5fb3b3", "#7fb2e5", "#b394e0", "#8a8378"];

/** 슬라이더로 고를 수 있는 불투명도(%). 서버의 decoMinOpacity, decoMaxOpacity와 같다 */
export const FILL_OPACITY = { min: 5, max: 100 };

const fill = (id: string, name: string, paint: IFillPaint) => ({ id, name, paint, background: fillBackground(paint) });

const FILLS = [
  fill("pink", "분홍", { style: "solid", color: "#f0899d", opacity: 14 }),
  fill("yellow", "노랑", { style: "solid", color: "#f5cf4f", opacity: 17 }),
  fill("sky", "하늘", { style: "solid", color: "#7fb2e5", opacity: 14 }),
  fill("green", "연두", { style: "solid", color: "#8fce8a", opacity: 16 }),
  fill("violet", "보라", { style: "solid", color: "#b394e0", opacity: 14 }),
  fill("grid", "모눈", { style: "grid", color: "#8a8378", opacity: 12 }),
  fill("dot", "물방울", { style: "dot", color: "#f0899d", opacity: 18 }),
  fill("hatch", "빗금", { style: "hatch", color: "#5fb3b3", opacity: 12 }),
];

/** 저장한 배경을 기본 배경과 같은 꼴로 바꾼다. 이름은 무늬와 투명도로 짓는다 */
export const presetStyle = ({ id, style, color, opacity }: IDecoPreset): IDecoStyle => {
  const paint = { style, color, opacity };
  return { id, name: `${FILL_PATTERNS.find(each => each.id === style)?.label ?? "배경"} ${100 - opacity}%`, paint, background: fillBackground(paint) };
};

/** 컬러값 칸에 적은 글을 #rrggbb로 바꾼다. #을 빼거나 세 자리로 줄여 써도 받고, 색이 아니면 undefined다 */
export const parseHex = (text: string) => {
  const hex = text.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{6}$/.test(hex)) return `#${hex}`;
  if (/^[0-9a-f]{3}$/.test(hex)) return `#${[...hex].map(each => each + each).join("")}`;
  return undefined;
};

export const DECO_STYLES: Record<TDecoKind, IDecoStyle[]> = { tape: TAPES, fill: FILLS };

const isFillPattern = (style: string): style is TFillPattern => FILL_PATTERNS.some(each => each.id === style);

/** 새 화면에서 붙인 무늬를 아직 모르는 예전 화면이면 undefined다 */
export const findDecoStyle = ({ kind, style, color, opacity }: Pick<ICalendarDeco, "kind" | "style" | "color" | "opacity">): IDecoStyle | undefined => {
  if (!color || !opacity) return DECO_STYLES[kind]?.find(each => each.id === style);
  return isFillPattern(style) ? presetStyle({ id: style, style, color, opacity, ownerId: null }) : undefined;
};

/** 꾸미기 하나가 한 주에서 차지하는 칸. from과 to는 요일 번호고 둘 다 포함한다 */
export interface IDecoPiece {
  deco: ICalendarDeco;
  from: number;
  to: number;
  /** 이 주에서 시작하고 끝나는지. 앞뒤 주로 이어지는 쪽은 찢긴 모양을 넣지 않는다 */
  isStart: boolean;
  isEnd: boolean;
}

/** 배경이 테이프를 덮지 않게 앞에 두고, 같은 종류는 나중에 붙인 것이 위에 오게 받은 순서를 지킨다 */
export const decoPiecesOf = (week: (string | null)[], decos: ICalendarDeco[]): IDecoPiece[] =>
  [...decos.filter(deco => deco.kind === "fill"), ...decos.filter(deco => deco.kind === "tape")].flatMap(deco => {
    const covered = week.flatMap((day, index) => (day && deco.startsOn <= day && day <= deco.endsOn ? [index] : []));
    const from = covered[0];
    const to = covered.at(-1);
    if (from === undefined || to === undefined) return [];
    return [{ deco, from, to, isStart: week[from] === deco.startsOn, isEnd: week[to] === deco.endsOn }];
  });

/** 거꾸로 그어도 앞선 날이 시작이다 */
export const strokeRange = (from: string, to: string) => (from <= to ? { startsOn: from, endsOn: to } : { startsOn: to, endsOn: from });

/** 그은 날에 걸친 같은 종류의 꾸미기. 하루만 걸쳐도 그 꾸미기를 통째로 지운다 */
export const decosTouching = (decos: ICalendarDeco[], kind: TDecoKind, { startsOn, endsOn }: { startsOn: string; endsOn: string }) =>
  decos.filter(deco => deco.kind === kind && deco.startsOn <= endsOn && deco.endsOn >= startsOn);

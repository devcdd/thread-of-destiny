import { PALETTE_NAMES } from "@/shared/lib/colors";
import { addDays } from "@/shared/lib/dates";
import type { ICalendarDeco, IDecoCut, IDecoPreset, IFillPaint, TDecoKind, TFillPattern } from "./api";

export interface IDecoStyle {
  id: string;
  name: string;
  /** 고르는 자리에 쓰는 짧은 이름. 색이 보이는 테이프는 무늬만 쓴다 */
  label?: string;
  /** CSS background. 어두운 화면에서도 날짜와 일정이 읽히게 카드색에 섞은 색만 쓴다 */
  background: string;
  /** 테이프의 색. 테이프에만 있다 */
  color?: string;
  /** 배경을 이루는 값. 배경에만 있다 */
  paint?: IFillPaint;
}

const mix = (color: string, percent: number) => `color-mix(in srgb, ${color} ${percent}%, var(--color-card))`;

/** 무늬 한 칸의 길이. 롤보다 얇은 달력의 테이프에서도 무늬가 잘리지 않게, 달력에서는 --tape-scale로 줄인다 */
const px = (length: number) => `calc(${length}px * var(--tape-scale, 1))`;

const check = (color: string) => {
  const line = `color-mix(in srgb, ${color} 40%, transparent)`;
  const size = `0 0/${px(10)} ${px(10)}`;
  return `linear-gradient(90deg, ${line} 50%, transparent 50%) ${size}, linear-gradient(${line} 50%, transparent 50%) ${size}, ${mix(color, 16)}`;
};

interface ITapePattern {
  id: string;
  label: string;
  /** 색을 고른 적이 없을 때 쓰는 색 */
  color: string;
  draw: (color: string) => string;
}

export interface INamedColor {
  color: string;
  name: string;
}

/** 테이프 색으로 바로 고를 수 있는 색 */
export const TAPE_COLORS: INamedColor[] = [
  { color: "#d9544d", name: "빨강" },
  { color: "#e8914a", name: "주황" },
  { color: "#e9bf3c", name: "노랑" },
  { color: "#62a56a", name: "초록" },
  { color: "#62b5e5", name: "하늘" },
  { color: "#3f78c9", name: "파랑" },
  { color: "#3a4a8c", name: "남색" },
  { color: "#8f68c4", name: "보라" },
  { color: "#e57aa5", name: "핑크" },
];

export const TAPE_PATTERNS: ITapePattern[] = [
  { id: "check", label: "체크", color: "#e57aa5", draw: check },
  { id: "slash", label: "사선", color: "#3f78c9", draw: color => `repeating-linear-gradient(115deg, ${mix(color, 45)} 0 ${px(5)}, ${mix(color, 16)} ${px(5)} ${px(10)})` },
  { id: "dot", label: "물방울", color: "#62a56a", draw: color => `radial-gradient(circle, var(--color-card) ${px(1.8)}, transparent ${px(2.2)}) 0 0/${px(8)} ${px(8)}, ${mix(color, 50)}` },
  { id: "stripe", label: "줄무늬", color: "#8f68c4", draw: color => `repeating-linear-gradient(90deg, ${mix(color, 45)} 0 ${px(3)}, ${mix(color, 16)} ${px(3)} ${px(8)})` },
  {
    id: "grid",
    label: "모눈",
    color: "#62b5e5",
    draw: color => {
      const size = `0 0/${px(6)} ${px(6)}`;
      return `linear-gradient(90deg, ${mix(color, 65)} 1px, transparent 1px) ${size}, linear-gradient(${mix(color, 65)} 1px, transparent 1px) ${size}, ${mix(color, 16)}`;
    },
  },
  { id: "solid", label: "단색", color: "#e8914a", draw: color => mix(color, 50) },
  { id: "thread", label: "실", color: "#d9544d", draw: color => `repeating-linear-gradient(90deg, ${color} 0 7px, transparent 7px 11px) 0 50%/100% 2px no-repeat, ${mix(color, 16)}` },
];

/** 색을 고를 수 없던 때 붙인 테이프. 이름 하나가 무늬와 색을 같이 가리킨다. 서버 widget/calendar.go의 namedDecos와 맞춘다 */
const OLD_TAPES: Record<string, { pattern: string; color: string }> = {
  "pink-check": { pattern: "check", color: "#c4697c" },
  "yellow-check": { pattern: "check", color: "#e6b93e" },
  "blue-stripe": { pattern: "slash", color: "#5b7fa6" },
  "green-dot": { pattern: "dot", color: "#6f9a74" },
  "violet-stripe": { pattern: "stripe", color: "#8a6fb0" },
  "teal-grid": { pattern: "grid", color: "#4f9c9c" },
  apricot: { pattern: "solid", color: "#e0944f" },
  thread: { pattern: "thread", color: "var(--color-thread)" },
};

/** 무늬를 아직 모르는 예전 화면이면 undefined다 */
export const tapeStyle = (id: string, color: string): IDecoStyle | undefined => {
  const pattern = TAPE_PATTERNS.find(each => each.id === id);
  if (!pattern) return undefined;
  const colorName = TAPE_COLORS.find(each => each.color === color)?.name ?? PALETTE_NAMES[color] ?? "";
  return { id, name: `${colorName} ${pattern.label}`.trim(), label: pattern.label, color, background: pattern.draw(color) };
};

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
export const FILL_COLORS: INamedColor[] = [
  { color: "#f0899d", name: "분홍" },
  { color: "#f5a65b", name: "주황" },
  { color: "#f5cf4f", name: "노랑" },
  { color: "#8fce8a", name: "연두" },
  { color: "#5fb3b3", name: "청록" },
  { color: "#7fb2e5", name: "하늘" },
  { color: "#b394e0", name: "보라" },
  { color: "#8a8378", name: "회색" },
];

/** 슬라이더로 고를 수 있는 불투명도(%). 서버의 decoMinOpacity, decoMaxOpacity와 같다 */
export const FILL_OPACITY = { min: 5, max: 100 };

const fill = (id: string, name: string, paint: IFillPaint) => ({ id, name, paint, background: fillBackground(paint) });

/** 고치거나 더하면 서버 widget/calendar.go의 namedDecos도 같이 고친다 */
export const FILL_STYLES: IDecoStyle[] = [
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

const RECENT_COLOR_MAX = 10;

/** 방금 쓴 색을 맨 앞에 둔다. 이미 있던 색이면 앞으로 옮긴다 */
export const withRecentColor = (colors: string[], color: string) => [color, ...colors.filter(each => each !== color)].slice(0, RECENT_COLOR_MAX);

/** 화면 읽기 프로그램이 읽을 색 이름. 직접 고른 색은 컬러값으로 읽는다 */
export const colorNameOf = (color: string) => [...TAPE_COLORS, ...FILL_COLORS].find(each => each.color === color)?.name ?? PALETTE_NAMES[color] ?? color;

const isFillPattern = (style: string): style is TFillPattern => FILL_PATTERNS.some(each => each.id === style);

/** 새 화면에서 붙인 무늬를 아직 모르는 예전 화면이면 undefined다 */
export const findDecoStyle = ({ kind, style, color, opacity }: Pick<ICalendarDeco, "kind" | "style" | "color" | "opacity">): IDecoStyle | undefined => {
  if (kind === "tape") {
    const old = OLD_TAPES[style];
    return color ? tapeStyle(style, color) : old && tapeStyle(old.pattern, old.color);
  }
  if (!color || !opacity) return FILL_STYLES.find(each => each.id === style);
  return isFillPattern(style) ? presetStyle({ id: style, style, color, opacity, ownerId: null }) : undefined;
};

/** 꾸미기 하나가 한 주에서 차지하는 칸. from과 to는 요일 번호고 둘 다 포함한다 */
export interface IDecoPiece {
  deco: ICalendarDeco;
  from: number;
  to: number;
  /** 여기서 시작하고 끝나는지. 앞뒤 주나 같은 무늬로 이어지는 쪽은 찢긴 모양을 넣지 않는다 */
  isStart: boolean;
  isEnd: boolean;
}

const covers = (deco: ICalendarDeco, day: string) => deco.startsOn <= day && day <= deco.endsOn;

/** 같으면 붙여 뒀을 때 하나로 이어 보일 것. 기본 배경과 똑같이 만든 배경도 이어지게 이름이 아니라 그린 결과로 가른다 */
const lookOf = (deco: ICalendarDeco) => `${deco.kind}:${findDecoStyle(deco)?.background ?? deco.style}`;

/**
 * 배경이 테이프를 덮지 않게 앞에 두고, 같은 종류는 나중에 붙인 것이 위에 오게 받은 순서를 지킨다.
 * 같은 무늬끼리 겹친 날은 맨 위 것만 그린다. 배경은 투명해서 두 번 그리면 그날만 진해진다
 */
export const decoPiecesOf = (week: (string | null)[], decos: ICalendarDeco[]): IDecoPiece[] => {
  const sorted = [...decos.filter(deco => deco.kind === "fill"), ...decos.filter(deco => deco.kind === "tape")];
  const looks = sorted.map(lookOf);
  return sorted.flatMap((deco, order) => {
    const same = sorted.filter((_, index) => index !== order && looks[index] === looks[order]);
    const above = sorted.filter((_, index) => index > order && looks[index] === looks[order]);
    const joins = (day: string) => same.some(other => covers(other, day));
    const pieces: IDecoPiece[] = [];
    week.forEach((day, index) => {
      if (!day || !covers(deco, day) || above.some(other => covers(other, day))) return;
      const last = pieces.at(-1);
      const isEnd = day === deco.endsOn && !joins(addDays(day, 1));
      if (last?.to === index - 1) Object.assign(last, { to: index, isEnd });
      else pieces.push({ deco, from: index, to: index, isStart: day === deco.startsOn && !joins(addDays(day, -1)), isEnd });
    });
    return pieces;
  });
};

/** 가운데에 같은 무늬가 겹치면 꾸미기 하나가 한 주에서 여러 조각이 된다. key가 겹치면 달을 넘겨도 조각이 지워지지 않아서 시작 칸까지 넣는다 */
export const decoPieceKey = ({ deco, from }: IDecoPiece, weekIndex: number) => `${deco.id}:${weekIndex}:${from}`;

/** 거꾸로 그어도 앞선 날이 시작이다 */
export const strokeRange = (from: string, to: string) => (from <= to ? { startsOn: from, endsOn: to } : { startsOn: to, endsOn: from });

/**
 * 그은 날만 잘라 낸다. 날마다 맨 위에 보이는 같은 종류만 자르고, 밑에 가려진 다른 무늬는 남긴다.
 * 같은 무늬끼리 겹친 것은 하나로 보여서 같이 자른다. idOf는 조각의 id를 만든다
 */
export const cutDecos = (
  decos: ICalendarDeco[],
  kind: TDecoKind,
  { startsOn, endsOn }: { startsOn: string; endsOn: string },
  idOf: (from: ICalendarDeco, index: number) => string,
): IDecoCut[] => {
  const erased = new Map<ICalendarDeco, Set<string>>();
  for (let day = startsOn; day <= endsOn; day = addDays(day, 1)) {
    const stacked = decos.filter(deco => deco.kind === kind && covers(deco, day));
    const top = stacked.at(-1);
    for (const deco of stacked) if (top && lookOf(deco) === lookOf(top)) erased.set(deco, (erased.get(deco) ?? new Set()).add(day));
  }
  return [...erased].map(([from, days]) => {
    const pieces: ICalendarDeco[] = [];
    for (let day = from.startsOn; day <= from.endsOn; day = addDays(day, 1)) {
      if (days.has(day)) continue;
      const last = pieces.at(-1);
      if (last && addDays(last.endsOn, 1) === day) last.endsOn = day;
      else pieces.push({ ...from, id: idOf(from, pieces.length), startsOn: day, endsOn: day });
    }
    return { from, pieces };
  });
};

/** 꾸미기 화면에서 아직 저장하지 않은 한 번의 동작 */
export type TDecoStep = { kind: "add"; deco: ICalendarDeco } | { kind: "cut"; cuts: IDecoCut[] };

/** 저장된 꾸미기에 아직 저장하지 않은 동작을 얹는다. 저장한 목록을 새로 받고 화면을 닫기 전에 같은 것이 두 번 보이지 않게 id로 거른다 */
export const applySteps = (saved: ICalendarDeco[], steps: TDecoStep[]) =>
  steps
    .reduce(
      (list, step) => (step.kind === "add" ? [...list, step.deco] : list.flatMap(deco => step.cuts.find(cut => cut.from.id === deco.id)?.pieces ?? [deco])),
      saved,
    )
    .filter((deco, index, list) => list.findIndex(each => each.id === deco.id) === index);

/** 동작을 모두 거친 뒤 서버에 보낼 것. 저장된 것을 여러 번 잘랐으면 마지막에 남은 조각만 보내고, 붙였다가 도로 지운 것은 보내지 않는다 */
export const changesOf = (steps: TDecoStep[]) => {
  const allCuts = steps.flatMap(step => (step.kind === "cut" ? step.cuts : []));
  const parentOf = new Map(allCuts.flatMap(({ from, pieces }) => pieces.map(piece => [piece.id, from.id] as const)));
  const rootOf = (id: string): string => {
    const parent = parentOf.get(id);
    return parent === undefined ? id : rootOf(parent);
  };
  const drawn = new Set(steps.flatMap(step => (step.kind === "add" ? [step.deco.id] : [])));
  const cutSaved = allCuts.map(({ from }) => from).filter(({ id }) => !parentOf.has(id) && !drawn.has(id));
  const left = applySteps(cutSaved, steps);
  return {
    added: left.filter(({ id }) => drawn.has(rootOf(id))),
    cuts: cutSaved.map((from): IDecoCut => ({ from, pieces: left.filter(({ id }) => rootOf(id) === from.id) })),
  };
};

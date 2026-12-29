import type { ICalendarDeco, TDecoKind } from "./api";

export interface IDecoStyle {
  id: string;
  name: string;
  /** CSS background. 어두운 화면에서도 날짜와 일정이 읽히게 카드색에 섞은 색만 쓴다 */
  background: string;
  /** 테이프 롤 윗면에 비치는 종이 색. 테이프에만 있다 */
  color?: string;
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

// 넓게 깔려서 테이프 색을 그대로 쓰면 탁해 보인다.
const FILLS: IDecoStyle[] = [
  { id: "pink", name: "분홍", background: mix("#f0899d", 27) },
  { id: "yellow", name: "노랑", background: mix("#f5cf4f", 30) },
  { id: "sky", name: "하늘", background: mix("#7fb2e5", 27) },
  { id: "green", name: "연두", background: mix("#8fce8a", 30) },
  { id: "violet", name: "보라", background: mix("#b394e0", 27) },
  {
    id: "grid",
    name: "모눈",
    background: "linear-gradient(90deg, var(--color-line) 1px, transparent 1px) 0 0/9px 9px, linear-gradient(var(--color-line) 1px, transparent 1px) 0 0/9px 9px",
  },
  { id: "dot", name: "물방울", background: `radial-gradient(circle, ${mix(PINK, 45)} 1.6px, transparent 2px) 0 0/11px 11px, ${mix(PINK, 7)}` },
  { id: "hatch", name: "빗금", background: `repeating-linear-gradient(135deg, ${mix(TEAL, 28)} 0 2px, ${mix(TEAL, 8)} 2px 9px)` },
];

export const DECO_STYLES: Record<TDecoKind, IDecoStyle[]> = { tape: TAPES, fill: FILLS };

/** 새 화면에서 붙인 무늬를 아직 모르는 예전 화면이면 undefined다 */
export const findDecoStyle = ({ kind, style }: Pick<ICalendarDeco, "kind" | "style">) => DECO_STYLES[kind]?.find(each => each.id === style);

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

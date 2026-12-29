import type { IAnniversary, ISchedule } from "./api";
import type { IPhoneEvent } from "./phoneEvents";

/** 여러 날 막대가 한 칸에서 차지하는 자리 */
export interface ISpanPiece {
  /** 이 주에서 몇 번째 칸인지. 일정 이름은 첫 칸(0)에만 쓴다 */
  index: number;
  /** 이 주에서 이어지는 칸 수 */
  length: number;
  joinsPrev: boolean;
  joinsNext: boolean;
}

export interface ISpanSlot extends ISpanPiece {
  schedule: ISchedule;
}

/** 여러 날 폰 일정의 자리. 한 주 안에서도 막대가 나뉘면 index와 length는 나뉜 막대마다 따로 센다 */
export interface IPhoneSlot extends ISpanPiece {
  event: IPhoneEvent;
}

type TWeek = readonly (string | null)[];

/** 이 주에 걸친 여러 날 일정과 그 칸. 일찍 시작하고 긴 것이 앞에 온다 */
const spansIn = <T extends Pick<ISchedule, "startsOn" | "endsOn">>(week: TWeek, items: readonly T[]) =>
  items
    .filter(isMultiDay)
    .map(item => {
      const covered = week.flatMap((day, index) => (day && coversDay(item, day) ? [index] : []));
      return { item, from: covered[0] ?? -1, to: covered.at(-1) ?? -1 };
    })
    .filter(span => span.from >= 0)
    .sort((a, b) => a.from - b.from || b.to - b.from - (a.to - a.from) || a.item.startsOn.localeCompare(b.item.startsOn));

const pieceOf = (index: number, from: number, to: number): ISpanPiece => ({ index: index - from, length: to - from + 1, joinsPrev: index > from, joinsNext: index < to });

export const isMultiDay = (s: Pick<ISchedule, "startsOn" | "endsOn">) => s.startsOn < s.endsOn;

export const coversDay = (s: Pick<ISchedule, "startsOn" | "endsOn">, day: string) => s.startsOn <= day && day <= s.endsOn;

/** 좁은 칸에 먼저 넣을 일정 순서. 매주 반복에 밀려 둘의 약속이 +n에 숨지 않게, 한 번뿐인 일정을 앞에 두고 그 안에서 함께하는 일정을 앞에 둔다 */
export const byCellPriority = (a: ISchedule, b: ISchedule) =>
  Number(Boolean(a.repeat)) - Number(Boolean(b.repeat)) || Number(b.together) - Number(a.together);

/** 그날의 기념일과 일정 이름. 앞에 있을수록 중요해서, 한 줄에 다 못 쓰면 뒤를 줄인다 */
export const dayTitlesOf = ({ schedules, anniversaries }: { schedules: ISchedule[]; anniversaries: IAnniversary[] }, day: string) => [
  ...anniversaries.filter(each => each.day === day).map(each => each.title),
  ...schedules.filter(each => coversDay(each, day)).sort(byCellPriority).map(each => each.title),
];

/** 달력 한 주에서 여러 날 일정이 날짜마다 어느 줄에 놓일지 정한다. 일찍 시작하고 긴 일정이 위 줄을 먼저 갖고, 비어 있는 줄은 undefined다 */
export const layoutWeek = (week: TWeek, schedules: readonly ISchedule[]) => {
  const taken: boolean[][] = [];
  const lanes = new Map<string, (ISpanSlot | undefined)[]>();
  for (const span of spansIn(week, schedules)) {
    let lane = 0;
    while (taken[lane]?.slice(span.from, span.to + 1).some(Boolean)) lane += 1;
    const row = (taken[lane] ??= []);
    for (let index = span.from; index <= span.to; index += 1) {
      row[index] = true;
      const day = week[index] as string;
      const slots = lanes.get(day) ?? [];
      slots[lane] = { schedule: span.item, ...pieceOf(index, span.from, span.to) };
      lanes.set(day, slots);
    }
  }
  return lanes;
};

/**
 * layoutWeek의 자리에 여러 날 폰 일정을 더한다. 우리 일정이 밀리지 않게 우리 막대와 그날 이름표 labelCountOf개가 채우고 남은 줄에만 놓는다.
 * limit줄 안에서 이어 놓을 수 없으면 이을 수 있는 날까지 끊어 놓고, 자리가 없는 날은 limit 아래 줄에 둬서 +n으로 세게 한다
 */
export const addPhoneSpans = (
  week: TWeek,
  lanes: ReadonlyMap<string, readonly (ISpanSlot | undefined)[]>,
  events: readonly IPhoneEvent[],
  labelCountOf: (day: string) => number,
  limit: number,
) => {
  const slots = week.map((day): (ISpanSlot | IPhoneSlot | undefined)[] => [...((day && lanes.get(day)) || [])]);
  const taken = week.map((day, index) => {
    const rows = Array.from(slots[index] ?? [], Boolean);
    for (let left = day ? labelCountOf(day) : 0; left > 0; left -= 1) rows[firstFree(rows)] = true;
    return rows;
  });
  for (const { item, from, to } of spansIn(week, events)) {
    let start = from;
    while (start <= to) {
      let end = start;
      let lane = firstFree(taken[start] ?? []);
      for (let row = lane; row < limit; row += 1) {
        let last = start - 1;
        while (last < to && !taken[last + 1]?.[row]) last += 1;
        if (last > end) [end, lane] = [last, row];
      }
      for (let index = start; index <= end; index += 1) {
        (taken[index] ??= [])[lane] = true;
        (slots[index] ??= [])[lane] = { event: item, ...pieceOf(index, start, end) };
      }
      start = end + 1;
    }
  }
  return new Map(week.flatMap((day, index) => (day ? [[day, slots[index] ?? []] as const] : [])));
};

const firstFree = (rows: readonly (boolean | undefined)[]) => {
  let row = 0;
  while (rows[row]) row += 1;
  return row;
};

/**
 * 달력 칸에 그릴 줄을 limit줄까지 고른다. 여러 날 막대는 이웃 칸과 이어지게 제 줄에 두고, 막대가 없는 줄과 그 아래를 labels 순서대로 채운다.
 * optional인 이름표는 자리가 남을 때만 보이고, 넘쳐도 hiddenCount에 세지 않는다. visible의 null은 이웃 칸 막대와 줄을 맞추려고 비워 둔 줄이다
 */
export const fillCell = <S extends ISpanPiece, T extends { optional?: boolean }>(lanes: readonly (S | undefined)[], labels: readonly T[], limit: number) => {
  const queue = [...labels];
  const rows: (S | T | null)[] = Array.from(lanes, slot => slot ?? queue.shift() ?? null);
  rows.push(...queue);
  const optional = new Set<unknown>(labels.filter(label => label.optional));
  return {
    visible: rows.slice(0, limit),
    hiddenCount: rows.slice(limit).filter(row => row !== null && !optional.has(row)).length,
  };
};

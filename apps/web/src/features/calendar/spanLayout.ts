import type { ISchedule } from "./api";

/** 여러 날에 걸친 일정이 한 칸에서 차지하는 자리 */
export interface ISpanSlot {
  schedule: ISchedule;
  /** 이 주에서 처음 그리는 칸이면 true. 일정 이름은 여기에만 쓴다 */
  isHead: boolean;
  /** 이 주에서 이어지는 칸 수 */
  length: number;
  joinsPrev: boolean;
  joinsNext: boolean;
}

export interface IWeekSpans {
  /** 날짜마다 줄 순서대로 놓을 자리. 비어 있는 줄은 undefined다 */
  lanes: Map<string, (ISpanSlot | undefined)[]>;
  /** 선물 줄 자리를 둘 날. 선물이 없는 날도 같은 일정이 지나가면 들어가서, 막대가 칸마다 같은 높이에 놓인다 */
  giftRowDays: Set<string>;
}

export const isMultiDay = (s: ISchedule) => s.startsOn < s.endsOn;

/** 좁은 칸에 먼저 넣을 일정 순서. 매주 반복에 밀려 둘의 약속이 +n에 숨지 않게, 한 번뿐인 일정을 앞에 두고 그 안에서 함께하는 일정을 앞에 둔다 */
export const byCellPriority = (a: ISchedule, b: ISchedule) =>
  Number(Boolean(a.repeat)) - Number(Boolean(b.repeat)) || Number(b.together) - Number(a.together);

/** 달력 한 주에서 여러 날 일정이 어느 줄에 놓일지 정한다. 일찍 시작하고 긴 일정이 위 줄을 먼저 갖는다 */
export const layoutWeek = (week: (string | null)[], schedules: ISchedule[], giftDays: Set<string>): IWeekSpans => {
  const spans = schedules
    .filter(isMultiDay)
    .map(schedule => {
      const covered = week.flatMap((day, index) => (day && schedule.startsOn <= day && day <= schedule.endsOn ? [index] : []));
      return { schedule, from: covered[0] ?? -1, to: covered.at(-1) ?? -1 };
    })
    .filter(span => span.from >= 0)
    .sort((a, b) => a.from - b.from || b.to - b.from - (a.to - a.from) || a.schedule.startsOn.localeCompare(b.schedule.startsOn));

  const taken: boolean[][] = [];
  const lanes = new Map<string, (ISpanSlot | undefined)[]>();
  for (const span of spans) {
    let lane = 0;
    while (taken[lane]?.slice(span.from, span.to + 1).some(Boolean)) lane += 1;
    const row = (taken[lane] ??= []);
    for (let index = span.from; index <= span.to; index += 1) {
      row[index] = true;
      const day = week[index] as string;
      const slots = lanes.get(day) ?? [];
      slots[lane] = { schedule: span.schedule, isHead: index === span.from, length: span.to - span.from + 1, joinsPrev: index > span.from, joinsNext: index < span.to };
      lanes.set(day, slots);
    }
  }

  // 한 막대가 지나는 칸은 선물 줄 자리를 함께 두거나 함께 빼야 높이가 맞는다. 막대끼리 칸을 나눠 쓰면 번져 가서 더 늘지 않을 때까지 되풀이한다.
  const giftRowDays = new Set(week.filter((day): day is string => !!day && giftDays.has(day)));
  let isChanged = true;
  while (isChanged) {
    isChanged = false;
    for (const span of spans) {
      const days = week.slice(span.from, span.to + 1) as string[];
      if (!days.some(day => giftRowDays.has(day)) || days.every(day => giftRowDays.has(day))) continue;
      days.forEach(day => giftRowDays.add(day));
      isChanged = true;
    }
  }

  return { lanes, giftRowDays };
};

/**
 * 달력 칸에 그릴 줄을 limit줄까지 고른다. 여러 날 막대는 이웃 칸과 이어지게 제 줄에 두고, 막대가 없는 줄과 그 아래를 labels 순서대로 채운다.
 * optional인 이름표는 자리가 남을 때만 보이고, 넘쳐도 hiddenCount에 세지 않는다. visible의 null은 이웃 칸 막대와 줄을 맞추려고 비워 둔 줄이다
 */
export const fillCell = <T extends { optional?: boolean }>(lanes: readonly (ISpanSlot | undefined)[], labels: readonly T[], limit: number) => {
  const queue = [...labels];
  const rows: (ISpanSlot | T | null)[] = Array.from(lanes, slot => slot ?? queue.shift() ?? null);
  rows.push(...queue);
  const optional = new Set<unknown>(labels.filter(label => label.optional));
  return {
    visible: rows.slice(0, limit),
    hiddenCount: rows.slice(limit).filter(row => row !== null && !optional.has(row)).length,
  };
};

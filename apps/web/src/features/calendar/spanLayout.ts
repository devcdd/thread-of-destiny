import type { IAnniversary, ISchedule } from "./api";
import type { IPhoneEvent } from "./phoneEvents";

/** 여러 날 막대가 한 칸에서 차지하는 자리. index와 length는 이 주에서 이어 그린 조각마다 센다 */
export interface ISpanPiece {
  /** 조각의 몇 번째 칸인지. 일정 이름은 첫 칸(0)에만 쓴다 */
  index: number;
  /** 조각이 이어지는 칸 수 */
  length: number;
  joinsPrev: boolean;
  joinsNext: boolean;
  /** 앞뒤 주나 앞뒤 달로 이어지는지. 이 주 안에서 끊긴 쪽은 옆 칸에 이어진 조각이 없어서 false다 */
  continuesBefore: boolean;
  continuesAfter: boolean;
  /** 줄이 모자라 limit 아래로 내려간 막대를 빈 줄이 있는 날에만 꺼내 보인 조각인지. 원래 막대도 limit 아래에 통째로 있다 */
  isExcerpt: boolean;
}

export interface ISpanSlot extends ISpanPiece {
  schedule: ISchedule;
}

export interface IPhoneSlot extends ISpanPiece {
  event: IPhoneEvent;
}

type TWeek = readonly (string | null)[];

/** 여러 날 일정이 한 주에서 차지하는 칸 */
interface ISpan {
  item: Pick<ISchedule, "startsOn" | "endsOn">;
  from: number;
  to: number;
  isOurs: boolean;
  isPriority: boolean;
  slotOf: (piece: ISpanPiece) => ISpanSlot | IPhoneSlot;
}

/** 우선순위로 올린 하루짜리 일정의 이름표와 그 칸. 막대와 같이 줄을 받는다 */
interface IPin<T> extends Pick<ISpan, "from" | "to" | "isOurs"> {
  label: T;
}

/** 이 주에 걸친 여러 날 일정과 그 칸. 일찍 시작하고 긴 것이 앞에 온다 */
const spansIn = <T extends ISpan["item"]>(week: TWeek, items: readonly T[], rest: (item: T) => Pick<ISpan, "isOurs" | "isPriority" | "slotOf">): ISpan[] =>
  items
    .filter(isMultiDay)
    .map(item => {
      const covered = week.flatMap((day, index) => (day && coversDay(item, day) ? [index] : []));
      return { item, from: covered[0] ?? -1, to: covered.at(-1) ?? -1, ...rest(item) };
    })
    .filter(span => span.from >= 0)
    .sort((a, b) => a.from - b.from || b.to - b.from - (a.to - a.from) || a.item.startsOn.localeCompare(b.item.startsOn));

const daysOf = ({ from, to }: Pick<ISpan, "from" | "to">) => Array.from({ length: to - from + 1 }, (_, offset) => from + offset);

/** 막대마다 처음부터 끝까지 비어 있는 가장 윗줄을 준다. limit줄을 넘기는 막대가 있으면 undefined다 */
const lanesFor = <S extends Pick<ISpan, "from" | "to">>(spans: readonly S[], limit: number) => {
  const taken: boolean[][] = [];
  const lanes = new Map<S, number>();
  for (const span of spans) {
    let lane = 0;
    while (daysOf(span).some(index => taken[lane]?.[index])) lane += 1;
    if (lane >= limit) return undefined;
    const row = (taken[lane] ??= []);
    for (const index of daysOf(span)) row[index] = true;
    lanes.set(span, lane);
  }
  return lanes;
};

export const isMultiDay = (s: Pick<ISchedule, "startsOn" | "endsOn">) => s.startsOn < s.endsOn;

export const coversDay = (s: Pick<ISchedule, "startsOn" | "endsOn">, day: string) => s.startsOn <= day && day <= s.endsOn;

/**
 * 좁은 칸에 남길 일정의 순위. 작을수록 먼저 남긴다. 우선순위로 올린 일정이 맨 앞이다.
 * 그 안에서는 매주 반복에 밀려 둘의 약속이 +n에 숨지 않게, 한 번뿐인 일정을 앞에 두고 함께하는 일정을 앞에 둔다
 */
export const cellRank = (s: Pick<ISchedule, "repeat" | "together" | "priority">) => (s.priority ? 0 : 4) + (s.repeat ? 2 : 0) + (s.together ? 0 : 1);

/** 그날의 기념일과 일정 이름. 앞에 있을수록 중요해서, 한 줄에 다 못 쓰면 뒤를 줄인다 */
export const dayTitlesOf = ({ schedules, anniversaries }: { schedules: ISchedule[]; anniversaries: IAnniversary[] }, day: string) => [
  ...anniversaries.filter(each => each.day === day).map(each => each.title),
  ...schedules.filter(each => coversDay(each, day)).sort((a, b) => cellRank(a) - cellRank(b)).map(each => each.title),
];

/**
 * 달력 한 주의 칸마다 그릴 줄을 정한다. rows는 다 펼쳤을 때의 줄이고 접었을 때는 앞의 limit줄만 보인다. null은 이웃 칸 막대와 줄을 맞추려고 비워 둔 줄이다.
 * 여러 날 막대는 이 주의 첫날부터 끝날까지 한 줄로 이을 수 있을 때만 limit줄 안에 놓고 하루짜리 이름표보다 먼저 줄을 준다. 폰 일정의 막대는 그날 우리 일정이 한 줄은 보이게 남긴다.
 * labelsOf는 이름표를 칸에 보일 순서대로 준다. 줄이 모자라면 ours의 rank가 작은 것부터 남기고 others는 그다음에 남긴다. 남긴 것은 받은 순서대로 놓는다.
 * isPriority인 이름표는 막대보다 먼저 그날의 윗줄을 받고, 막대도 우선순위로 올린 일정부터 줄을 받는다. 올린 것끼리는 우리 일정이 폰 일정보다 위다.
 * 우선순위로 올린 폰 일정은 우리 일정의 줄을 남겨 두지 않는다.
 * 이을 수 없는 막대는 limit 아래에 두고, 이름표까지 넣고도 줄이 남는 날에만 조각으로 꺼내 보인다.
 * optional인 이름표는 그러고도 자리가 남을 때만 보이고, 넘쳐도 hiddenCount에 세지 않는다
 */
export const layoutWeek = <T extends { optional?: boolean; rank?: number; isPriority?: boolean }>(
  week: TWeek,
  { schedules, phoneEvents, labelsOf }: { schedules: readonly ISchedule[]; phoneEvents: readonly IPhoneEvent[]; labelsOf: (day: string) => { ours: readonly T[]; others: readonly T[] } },
  limit: number,
) => {
  const labels = week.map(day => (day ? labelsOf(day) : { ours: [], others: [] }));
  const rows = week.map((): (ISpanSlot | IPhoneSlot | T | undefined)[] => []);
  const shown = week.map(() => new Set<ISpan>());

  const place = (span: ISpan, lane: number, from: number, to: number, isExcerpt: boolean) => {
    for (const index of daysOf({ from, to })) {
      (rows[index] ??= [])[lane] = span.slotOf({
        index: index - from,
        length: to - from + 1,
        joinsPrev: index > from,
        joinsNext: index < to,
        continuesBefore: from === span.from && span.item.startsOn < (week[from] ?? ""),
        continuesAfter: to === span.to && span.item.endsOn > (week[to] ?? ""),
        isExcerpt,
      });
      if (lane < limit) shown[index]?.add(span);
    }
  };

  // limit줄을 넘는 우선순위 이름표는 다른 이름표처럼 순위대로 남긴다.
  const pins = labels.flatMap(({ ours, others }, index) =>
    [ours, others]
      .flatMap((group, order) => group.filter(label => label.isPriority).map((label): IPin<T> => ({ label, from: index, to: index, isOurs: order === 0 })))
      .slice(0, limit),
  );
  const pinned = new Set(pins.map(pin => pin.label));
  const whole: (ISpan | IPin<T>)[] = [...pins];
  const folded: ISpan[] = [];
  const spans = [
    ...spansIn(week, schedules, schedule => ({ isOurs: true, isPriority: Boolean(schedule.priority), slotOf: piece => ({ schedule, ...piece }) })),
    ...spansIn(week, phoneEvents, event => ({ isOurs: false, isPriority: Boolean(event.isPriority), slotOf: piece => ({ event, ...piece }) })),
  ].sort((a, b) => Number(b.isPriority) - Number(a.isPriority));
  for (const span of spans) {
    const fits = daysOf(span).every(index => {
      const above = whole.filter(each => each.from <= index && index <= each.to);
      const reserved = !span.isOurs && !span.isPriority && labels[index]?.ours.length && !above.some(each => each.isOurs) ? 1 : 0;
      return above.length + reserved < limit;
    });
    (fits ? whole : folded).push(span);
  }
  // 우선순위 이름표와 우리 막대를 윗줄에 두되, 그러다 줄이 어긋나 끊기는 막대가 생기면 시작하는 순서로 놓는다. 하루에 겹친 것이 limit개 이하라 이 순서로는 늘 들어간다.
  const lanes = lanesFor(whole, limit) ?? lanesFor([...whole].sort((a, b) => a.from - b.from), limit);
  for (const [span, lane] of lanes ?? []) {
    if ("label" in span) (rows[span.from] ??= [])[lane] = span.label;
    else place(span, lane, span.from, span.to, false);
  }
  for (const [span, lane] of lanesFor(folded, Infinity) ?? []) place(span, limit + lane, span.from, span.to, false);

  const queues = labels.map(({ ours, others }) => [...ours, ...others].filter(label => !pinned.has(label)).sort((a, b) => Number(Boolean(a.optional)) - Number(Boolean(b.optional))));
  const freeRow = (index: number, from = 0) => {
    let row = from;
    while (rows[index]?.[row]) row += 1;
    return row;
  };
  labels.forEach(({ ours, others }, index) => {
    const free = Array.from({ length: limit }, (_, row) => row).filter(row => !rows[index]?.[row]);
    const byRank = [...[...ours].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0)), ...others].filter(label => !label.optional && !pinned.has(label));
    const kept = new Set(byRank.slice(0, free.length));
    const queue = queues[index] ?? [];
    queue.filter(label => kept.has(label)).forEach((label, order) => ((rows[index] ??= [])[free[order]!] = label));
    queues[index] = queue.filter(label => !kept.has(label));
  });

  for (const span of folded) {
    let start = span.from;
    while (start <= span.to) {
      let end = start - 1;
      let lane = limit;
      for (let row = freeRow(start); row < limit; row = freeRow(start, row + 1)) {
        let last = start;
        while (last < span.to && !rows[last + 1]?.[row]) last += 1;
        if (last > end) [end, lane] = [last, row];
      }
      if (lane < limit) place(span, lane, start, end, true);
      start = Math.max(end, start) + 1;
    }
  }

  queues.forEach((queue, index) => {
    for (const label of queue) (rows[index] ??= [])[freeRow(index)] = label;
  });

  return new Map(
    week.flatMap((day, index) => {
      if (!day) return [];
      const hiddenBars = folded.filter(span => span.from <= index && index <= span.to && !shown[index]?.has(span)).length;
      const hiddenLabels = (rows[index] ?? []).slice(limit).filter(row => row && !("length" in row) && !row.optional).length;
      return [[day, { rows: Array.from(rows[index] ?? [], row => row ?? null), hiddenCount: hiddenBars + hiddenLabels }] as const];
    }),
  );
};

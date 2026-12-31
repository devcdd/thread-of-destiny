import { describe, expect, it } from "vitest";
import type { IAnniversary, ISchedule } from "./api";
import type { IPhoneEvent } from "./phoneEvents";
import { addDays } from "@/shared/lib/dates";
import { cellRank, coversDay, dayTitlesOf, isMultiDay, lateTimeLanes, layoutWeek, TIME_ROW } from "./spanLayout";

const schedule = (id: string, startsOn: string, endsOn: string, startTime: string | null = null): ISchedule => ({
  id,
  authorId: "me",
  title: id,
  startsOn,
  endsOn,
  startTime,
  endTime: startTime ? "01:00" : null,
  location: "",
  places: [],
  memo: "",
  together: false,
  remindMinutes: null,
  createdAt: "",
  updatedAt: "",
});

// 2026년 12월 첫 주. 11월 29일과 30일은 앞 달이라 비어 있다.
const week = [null, null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"];

interface ILabel {
  key: string;
  rank?: number;
  optional?: boolean;
  isPriority?: boolean;
  time?: string;
}

const raised = (s: ISchedule): ISchedule => ({ ...s, priority: true });

const phone = (id: string, startsOn: string, endsOn: string) => ({ id, title: id, startsOn, endsOn }) as IPhoneEvent;

const raisedPhone = (event: IPhoneEvent): IPhoneEvent => ({ ...event, isPriority: true });

/** 하루짜리 일정은 이름표로, 여러 날 일정은 막대로 놓는다. holidays는 자리가 남을 때만 보이는 이름표다 */
const layout = (ours: ISchedule[], events: IPhoneEvent[] = [], { limit = 2, holidays = {} }: { limit?: number; holidays?: Record<string, string> } = {}) => {
  const singles = (items: readonly { id: string; startsOn: string; endsOn: string }[], day: string): ILabel[] =>
    items
      .filter(each => !isMultiDay(each) && each.startsOn === day)
      .map(each => ({ key: each.id, time: ("startTime" in each && (each.startTime as string | null)) || undefined, ...("together" in each ? { rank: cellRank(each as ISchedule), isPriority: (each as ISchedule).priority } : { isPriority: (each as IPhoneEvent).isPriority }) }));
  const labelsOf = (day: string) => ({ ours: singles(ours, day), others: [...singles(events, day), ...(holidays[day] ? [{ key: holidays[day], optional: true }] : [])] });
  return layoutWeek(week, { schedules: ours, phoneEvents: events, labelsOf }, limit);
};

type TLayout = ReturnType<typeof layout>;
type TRow = NonNullable<ReturnType<TLayout["get"]>>["rows"][number];

/** 줄마다 "이름 조각의 몇 번째 칸/조각 길이"로 적는다. 열어 그리는 쪽에는 <와 >를 붙인다 */
const rowsOf = (cells: TLayout, day: string) =>
  (cells.get(day)?.rows ?? []).map(row => {
    if (!row || row === TIME_ROW) return row;
    if (!("length" in row)) return row.key;
    const name = "event" in row ? row.event.id : row.schedule.id;
    return `${row.continuesBefore || row.joinsPrev ? "<" : ""}${name} ${row.index + 1}/${row.length}${row.continuesAfter || row.joinsNext ? ">" : ""}`;
  });
const shownOf = (cells: TLayout, day: string, limit = 2) => rowsOf(cells, day).slice(0, limit);

describe("layoutWeek", () => {
  it("밤 11시에 시작해 다음 날 새벽에 끝나는 일정을 두 칸에 이어 놓는다", () => {
    const cells = layout([schedule("night", "2026-12-02", "2026-12-03", "23:00")]);
    expect(cells.get("2026-12-02")?.rows[0]).toMatchObject({ index: 0, length: 2, joinsPrev: false, joinsNext: true });
    expect(cells.get("2026-12-03")?.rows[0]).toMatchObject({ index: 1, joinsPrev: true, joinsNext: false });
  });

  it("앞 달에서 이어지는 일정은 이 주의 첫 날짜부터 왼쪽을 열어 그린다", () => {
    const cells = layout([schedule("trip", "2026-11-28", "2026-12-02")]);
    expect(rowsOf(cells, "2026-12-01")).toEqual(["<trip 1/2>"]);
    expect(rowsOf(cells, "2026-12-02")).toEqual(["<trip 2/2"]);
  });

  it("겹치는 일정은 다른 줄에 놓고, 겹치지 않으면 위 줄을 다시 쓴다", () => {
    const cells = layout([schedule("overlap", "2026-12-03", "2026-12-05"), schedule("after", "2026-12-05", "2026-12-06"), schedule("long", "2026-12-01", "2026-12-04")]);
    expect(rowsOf(cells, "2026-12-03")).toEqual(["<long 3/4>", "overlap 1/3>"]);
    expect(rowsOf(cells, "2026-12-05")).toEqual(["after 1/1>", "<overlap 3/3"]);
  });

  it.each(["우리 일정", "폰 일정"])("하루짜리 일정이 양쪽 날에 많아도 여러 날 %s을 한 줄로 잇는다", kind => {
    const day = (id: string, on: string) => schedule(id, on, on);
    const singles = [day("a", "2026-12-01"), day("c", "2026-12-01"), day("d", "2026-12-01"), day("e", "2026-12-02"), day("f", "2026-12-02"), day("g", "2026-12-02")];
    const cells = kind === "우리 일정" ? layout([...singles, schedule("b", "2026-12-01", "2026-12-02")]) : layout(singles, [phone("b", "2026-12-01", "2026-12-02")]);
    expect(shownOf(cells, "2026-12-01")).toEqual(["b 1/2>", "a"]);
    expect(shownOf(cells, "2026-12-02")).toEqual(["<b 2/2", "e"]);
    expect([cells.get("2026-12-01")?.hiddenCount, cells.get("2026-12-02")?.hiddenCount]).toEqual([2, 2]);
  });

  it.each(["우리 일정", "폰 일정"])("이름이 같아도 따로 등록한 %s은 잇지 않고 끝을 닫는다", kind => {
    const spans = [["2026-12-01", "2026-12-02"], ["2026-12-03", "2026-12-03"], ["2026-12-04", "2026-12-05"]] as const;
    const cells =
      kind === "우리 일정" ? layout(spans.map(([from, to]) => schedule("class", from, to))) : layout([], spans.map(([from, to]) => phone("class", from, to)));
    expect(week.flatMap(day => (day ? rowsOf(cells, day) : []))).toEqual(["class 1/2>", "<class 2/2", "class", "class 1/2>", "<class 2/2"]);
  });

  it("먼저 시작한 폰 일정이 있어도 우리 막대가 윗줄을 지킨다", () => {
    const cells = layout([schedule("ours", "2026-12-03", "2026-12-04")], [phone("trip", "2026-12-01", "2026-12-04")]);
    expect(rowsOf(cells, "2026-12-01")).toEqual([null, "trip 1/4>"]);
    expect(rowsOf(cells, "2026-12-03")).toEqual(["ours 1/2>", "<trip 3/4>"]);
  });

  it("우리 막대를 윗줄에 두면 폰 일정이 끊길 때는 시작하는 순서로 놓아 잇는다", () => {
    const wide = ["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"];
    const ours = [schedule("a", "2026-12-06", "2026-12-07"), schedule("b", "2026-12-07", "2026-12-08"), schedule("c", "2026-12-10", "2026-12-11")];
    const cells = layoutWeek(wide, { schedules: ours, phoneEvents: [phone("p", "2026-12-08", "2026-12-10")], labelsOf: () => ({ ours: [], others: [] as ILabel[] }) }, 2);
    expect(rowsOf(cells, "2026-12-08")).toEqual(["p 1/3>", "<b 2/2"]);
    expect(rowsOf(cells, "2026-12-10")).toEqual(["<p 3/3", "c 1/2>"]);
  });

  it("폰 일정의 막대는 우리 일정이 한 줄은 보이게 남긴다", () => {
    const dinner = schedule("dinner", "2026-12-02", "2026-12-02");
    const events = [phone("trip", "2026-12-01", "2026-12-03"), phone("fair", "2026-12-01", "2026-12-03")];
    const cells = layout([dinner], events);
    expect(shownOf(cells, "2026-12-02")).toEqual(["<trip 2/3>", "dinner"]);
    // 꾸미기 화면처럼 한 줄만 보이면 우리 일정이 있는 날에는 우리 일정만 보인다.
    const single = layout([dinner], events.slice(0, 1), { limit: 1 });
    expect(["2026-12-01", "2026-12-02", "2026-12-03"].map(day => shownOf(single, day, 1))).toEqual([["trip 1/1"], ["dinner"], ["trip 1/1"]]);
  });

  it("줄이 모자란 막대는 빈 줄이 있는 날에만 끝을 닫은 조각으로 보이고, 펼치면 아래에 통째로 이어진다", () => {
    const cells = layout([schedule("a", "2026-12-01", "2026-12-03"), schedule("c", "2026-12-02", "2026-12-03"), schedule("b", "2026-12-03", "2026-12-05")]);
    expect(rowsOf(cells, "2026-12-03")).toEqual(["<a 3/3", "<c 2/2", "b 1/3>"]);
    expect(cells.get("2026-12-03")?.hiddenCount).toBe(1);
    expect(rowsOf(cells, "2026-12-04")).toEqual(["b 1/2>", null, "<b 2/3>"]);
    expect(cells.get("2026-12-04")?.rows[0]).toMatchObject({ isExcerpt: true, joinsPrev: false, continuesBefore: false });
    expect(cells.get("2026-12-04")?.hiddenCount).toBe(0);
  });

  it("줄이 모자란 막대의 조각은 하루짜리 일정을 밀어내지 않고, 공휴일보다는 먼저 놓는다", () => {
    const bars = [schedule("a", "2026-12-01", "2026-12-02"), schedule("c", "2026-12-01", "2026-12-02"), schedule("b", "2026-12-02", "2026-12-04")];
    const cells = layout([...bars, schedule("lunch", "2026-12-03", "2026-12-03"), schedule("dinner", "2026-12-03", "2026-12-03"), schedule("walk", "2026-12-04", "2026-12-04")], [], {
      holidays: { "2026-12-04": "holiday" },
    });
    expect(shownOf(cells, "2026-12-03")).toEqual(["lunch", "dinner"]);
    expect(cells.get("2026-12-03")?.hiddenCount).toBe(1);
    expect(shownOf(cells, "2026-12-04")).toEqual(["walk", "b 1/1"]);
    expect(cells.get("2026-12-04")?.hiddenCount).toBe(0);
  });

  it("크리스마스에 여행 막대가 걸쳐도 저녁 약속을 공휴일보다 먼저 넣고, 밀려난 공휴일은 +n에 세지 않는다", () => {
    const cells = layout([schedule("trip", "2026-12-01", "2026-12-03"), schedule("dinner", "2026-12-02", "2026-12-02")], [], { holidays: { "2026-12-02": "christmas" } });
    expect(rowsOf(cells, "2026-12-02")).toEqual(["<trip 2/3>", "dinner", "christmas"]);
    expect(cells.get("2026-12-02")?.hiddenCount).toBe(0);
  });

  it("우선순위로 올린 하루짜리 일정은 여러 날 막대보다 윗줄에 놓고, 막대는 그 주 내내 아랫줄로 내린다", () => {
    const cells = layout([schedule("trip", "2026-12-01", "2026-12-03"), schedule("lunch", "2026-12-02", "2026-12-02"), raised(schedule("clinic", "2026-12-02", "2026-12-02"))]);
    expect(rowsOf(cells, "2026-12-01")).toEqual([null, "trip 1/3>"]);
    expect(rowsOf(cells, "2026-12-02")).toEqual(["clinic", "<trip 2/3>", "lunch"]);
    expect(cells.get("2026-12-02")?.hiddenCount).toBe(1);
  });

  it("우선순위로 올린 막대는 먼저 시작한 막대와 폰 일정보다 윗줄에 놓는다", () => {
    const cells = layout([schedule("early", "2026-12-01", "2026-12-04"), raised(schedule("late", "2026-12-03", "2026-12-05"))], [phone("fair", "2026-12-01", "2026-12-03")], { limit: 3 });
    expect(rowsOf(cells, "2026-12-01")).toEqual([null, "early 1/4>", "fair 1/3>"]);
    expect(rowsOf(cells, "2026-12-03")).toEqual(["late 1/3>", "<early 3/4>", "<fair 3/3"]);
  });

  it("우선순위로 올린 폰 일정은 우리 일정의 이름표와 막대보다 윗줄에 놓고, 우선순위로 올린 우리 일정보다는 아래에 놓는다", () => {
    const day = "2026-12-02";
    const ours = [schedule("trip", "2026-12-01", "2026-12-03"), schedule("lunch", day, day)];
    const meeting = raisedPhone(phone("meeting", day, day));
    expect(rowsOf(layout(ours, [meeting], { limit: 3 }), day)).toEqual(["meeting", "<trip 2/3>", "lunch"]);
    expect(rowsOf(layout([...ours, raised(schedule("clinic", day, day))], [meeting], { limit: 4 }), day)).toEqual(["clinic", "meeting", "<trip 2/3>", "lunch"]);
  });

  it("우선순위로 올린 폰 일정의 막대는 우리 막대보다 먼저 줄을 받고, 줄이 하나뿐이어도 접히지 않는다", () => {
    const ours = [schedule("trip", "2026-12-01", "2026-12-04"), schedule("lunch", "2026-12-02", "2026-12-02")];
    const fair = phone("fair", "2026-12-02", "2026-12-03");
    expect(rowsOf(layout(ours, [raisedPhone(fair)], { limit: 3 }), "2026-12-02")).toEqual(["fair 1/2>", "<trip 2/4>", "lunch"]);
    expect(shownOf(layout([ours[1]!], [fair], { limit: 1 }), "2026-12-02", 1)).toEqual(["lunch"]);
    expect(shownOf(layout([ours[1]!], [raisedPhone(fair)], { limit: 1 }), "2026-12-02", 1)).toEqual(["fair 1/2>"]);
  });

  it("우선순위 이름표가 줄보다 많으면 넘치는 것은 +n에 세고, 그날에 걸친 막대는 접는다", () => {
    const day = "2026-12-02";
    const cells = layout([schedule("trip", "2026-12-01", "2026-12-03"), ...["a", "b", "c"].map(id => raised(schedule(id, day, day)))]);
    expect(shownOf(cells, day)).toEqual(["a", "b"]);
    expect(cells.get(day)?.hiddenCount).toBe(2);
    expect(shownOf(cells, "2026-12-01")).toEqual(["trip 1/1", null]);
  });

  it("우선순위 이름표를 윗줄에 두면 막대가 끊길 때는 시작하는 순서로 놓아 잇는다", () => {
    const cells = layout([
      raised(schedule("first", "2026-12-01", "2026-12-01")),
      raised(schedule("last", "2026-12-03", "2026-12-03")),
      schedule("a", "2026-12-01", "2026-12-02"),
      schedule("b", "2026-12-02", "2026-12-03"),
    ]);
    expect(rowsOf(cells, "2026-12-01")).toEqual(["first", "a 1/2>"]);
    expect(rowsOf(cells, "2026-12-02")).toEqual(["b 1/2>", "<a 2/2"]);
    expect(rowsOf(cells, "2026-12-03")).toEqual(["<b 2/2", "last"]);
  });
});

/** 되풀이해도 같은 값이 나오는 난수. 실패한 배치를 다시 만들 수 있게 한다 */
const randomOf = (seed: number) => () => {
  seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
  return seed / 2_147_483_648;
};

it("일정을 아무렇게나 놓아도 열린 쪽에는 이어진 조각이 있고, 일정은 빠짐없이 보이거나 +n에 센다", () => {
  const days = week.filter(day => day !== null);
  const span = (random: () => number) => {
    const start = Math.floor(random() * 9) - 2;
    const end = start + Math.floor(random() * 4);
    return [addDays("2026-12-01", start), addDays("2026-12-01", end)] as const;
  };
  for (let seed = 1; seed <= 2000; seed += 1) {
    const random = randomOf(seed);
    const limit = (seed % 5) + 1;
    const ours = Array.from({ length: Math.floor(random() * 7) }, (_, index) => ({ ...schedule(`s${index}`, ...span(random), random() < 0.5 ? "10:00" : null), priority: random() < 0.3 }));
    const events = Array.from({ length: Math.floor(random() * 5) }, (_, index) => ({ ...phone(`p${index}`, ...span(random)), isPriority: random() < 0.3 }));
    const cells = layout(ours, events, { limit });
    const idOf = (row: TRow | undefined) => row && row !== TIME_ROW && ("schedule" in row ? row.schedule.id : "event" in row ? row.event.id : row.key);
    days.forEach((day, index) => {
      const { rows = [], hiddenCount } = cells.get(day) ?? {};
      const shown = rows.slice(0, limit);
      const expected = [...ours, ...events].filter(each => coversDay(each, day)).map(each => each.id);
      const ids = shown.flatMap(row => (row && row !== TIME_ROW ? [idOf(row)] : []));
      expect(new Set(ids).size, `seed ${seed} ${day}`).toBe(ids.length);
      expect(ids.length + (hiddenCount ?? 0), `seed ${seed} ${day}`).toBe(expected.length);
      if (hiddenCount) expect(shown.filter(Boolean).length, `seed ${seed} ${day}`).toBe(limit);
      rows.forEach((row, lane) => {
        if (row === TIME_ROW) {
          const above = rows[lane - 1];
          expect(lane !== limit && above && above !== TIME_ROW && !("length" in above) && above.time, `seed ${seed} ${day}`).toBeTruthy();
          return;
        }
        if (!row || !("length" in row)) return;
        const isLinked = (step: number) => idOf(cells.get(days[index + step] ?? "")?.rows[lane]) === idOf(row);
        if (row.joinsPrev || row.continuesBefore) expect(row.joinsPrev ? isLinked(-1) : index === 0, `seed ${seed} ${day}`).toBe(true);
        if (row.joinsNext || row.continuesAfter) expect(row.joinsNext ? isLinked(1) : index === days.length - 1, `seed ${seed} ${day}`).toBe(true);
      });
    });
  }
});

describe("이름표의 시각", () => {
  const day = "2026-12-02";
  const at = (id: string, time: string) => schedule(id, day, day, time);

  it("이름을 모두 놓고 남는 줄만큼 이른 일정부터 두 줄로 놓는다", () => {
    const list = [at("lunch", "12:00"), at("dinner", "19:00")];
    expect(rowsOf(layout(list, [], { limit: 4 }), day)).toEqual(["lunch", TIME_ROW, "dinner", TIME_ROW]);
    expect(rowsOf(layout(list, [], { limit: 3 }), day)).toEqual(["lunch", TIME_ROW, "dinner"]);
    expect(rowsOf(layout(list, [], { limit: 2 }), day)).toEqual(["lunch", "dinner"]);
  });

  it("시각이 없는 일정은 한 줄로 두고, 시각 때문에 공휴일을 밀어내지 않는다", () => {
    expect(rowsOf(layout([schedule("trip", day, day), at("dinner", "19:00")], [], { limit: 3 }), day)).toEqual(["trip", "dinner", TIME_ROW]);
    expect(shownOf(layout([at("dinner", "19:00")], [], { holidays: { [day]: "holiday" } }), day)).toEqual(["dinner", "holiday"]);
  });

  it("막대의 줄은 옮기지 않고 그 아래에서 두 줄로 놓는다", () => {
    const cells = layout([schedule("bar", "2026-12-01", "2026-12-03"), at("dinner", "19:00")], [], { limit: 3 });
    expect(rowsOf(cells, day)).toEqual(["<bar 2/3>", "dinner", TIME_ROW]);
  });

  it("우선순위로 올린 일정은 자리가 있으면 막대 위에서 두 줄로 놓는다", () => {
    const list = [schedule("bar", "2026-12-01", "2026-12-03"), raised(at("clinic", "10:00"))];
    expect(rowsOf(layout(list, [], { limit: 3 }), day)).toEqual(["clinic", TIME_ROW, "<bar 2/3>"]);
    expect(rowsOf(layout(list, [], { limit: 2 }), day)).toEqual(["clinic", "<bar 2/3>"]);
  });

  it("접힌 줄 아래의 일정은 시각까지 놓고, 접힌 줄 안에서 빠진 시각은 펼칠 때 나타나게 알려 준다", () => {
    const { rows = [], hiddenCount } = layout([at("a", "09:00"), at("b", "10:00"), at("c", "11:00")]).get(day) ?? {};
    expect(rows.map(row => (row && row !== TIME_ROW && "key" in row ? row.key : row))).toEqual(["a", "b", "c", TIME_ROW]);
    expect(hiddenCount).toBe(1);
    expect(lateTimeLanes(rows)).toEqual([0, 1]);
  });
});

describe("cellRank", () => {
  const day = "2026-12-02";
  const repeat = { unit: "week" as const, weekdays: [3], until: null, startsOn: day, endsOn: day };

  it("한 번뿐인 일정을 반복하는 일정보다, 함께하는 일정을 혼자 일정보다 앞에 둔다", () => {
    const list = [
      { ...schedule("pilates", day, day, "07:00"), repeat },
      { ...schedule("date-night", day, day, "09:00"), repeat, together: true },
      schedule("dentist", day, day, "10:00"),
      { ...schedule("dinner", day, day, "19:00"), together: true },
    ];
    expect(list.sort((a, b) => cellRank(a) - cellRank(b)).map(s => s.id)).toEqual(["dinner", "dentist", "date-night", "pilates"]);
  });

  it("우선순위로 올린 일정은 반복하는 혼자 일정이어도 맨 앞에 둔다", () => {
    const list = [{ ...schedule("dinner", day, day, "19:00"), together: true }, raised({ ...schedule("pilates", day, day, "07:00"), repeat }), raised(schedule("clinic", day, day, "10:00"))];
    expect(list.sort((a, b) => cellRank(a) - cellRank(b)).map(s => s.id)).toEqual(["clinic", "pilates", "dinner"]);
  });

  it("줄이 모자라면 순위가 앞선 일정을 남기고, 남긴 일정은 받은 시각순으로 놓는다", () => {
    const list = [
      { ...schedule("pilates", day, day, "07:00"), repeat },
      schedule("dentist", day, day, "10:00"),
      { ...schedule("dinner", day, day, "19:00"), together: true },
    ];
    const cells = layout(list, [phone("meeting", day, day)]);
    expect(rowsOf(cells, day)).toEqual(["dentist", "dinner", "pilates", TIME_ROW, "meeting"]);
    expect(cells.get(day)?.hiddenCount).toBe(2);
    expect(shownOf(layout(list, [], { limit: 1 }), day, 1)).toEqual(["dinner"]);
    expect(rowsOf(layout(list, [], { limit: 3 }), day)).toEqual(["pilates", "dentist", "dinner"]);
  });
});

describe("dayTitlesOf", () => {
  it("기념일, 함께하는 일정, 혼자 일정, 반복하는 일정 순서로 그날 걸친 것만 준다", () => {
    const schedules = [
      { ...schedule("pilates", "2026-12-02", "2026-12-02"), repeat: { unit: "week" as const, weekdays: [3], until: null, startsOn: "2026-11-04", endsOn: "2026-11-04" } },
      schedule("business-trip", "2026-12-01", "2026-12-03"),
      { ...schedule("dinner", "2026-12-02", "2026-12-02"), together: true },
      schedule("dentist", "2026-12-04", "2026-12-04"),
    ];
    const anniversaries = [
      { key: "days-100", day: "2026-12-02", title: "100일" },
      { key: "year-1", day: "2026-12-05", title: "1주년" },
    ] as IAnniversary[];
    expect(dayTitlesOf({ schedules, anniversaries }, "2026-12-02")).toEqual(["100일", "dinner", "business-trip", "pilates"]);
    expect(dayTitlesOf({ schedules, anniversaries }, "2026-12-06")).toEqual([]);
  });
});

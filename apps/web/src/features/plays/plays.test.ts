import { describe, expect, it, vi } from "vitest";
import { ALL_DAY_REMIND_DEFAULT } from "@/features/calendar/scheduleForm";
import type { TDexSort } from "@/shared/lib/dexSort";
import type { IPlayItem, IPlaySchedule, TPlayCategory } from "./api";
import {
  arrangePlays,
  cleanPlayTitle,
  countPlays,
  countPlayStatuses,
  countSeen,
  countThisYear,
  defaultSeenOf,
  editableWatchOf,
  editorSchedulesOf,
  filterPlays,
  isEditedInPlay,
  filterPlaysBySeen,
  lastNewPlaySeen,
  movedWatchOf,
  nextScheduleOf,
  rememberNewPlaySeen,
  numberPlays,
  playFilterLabel,
  playsCaption,
  searchPlays,
  shownSchedulesOf,
  sortPlays,
  watchScheduleOf,
  type TPlayProgress,
  type TPlayStatus,
} from "./plays";

const play = (title: string, category: TPlayCategory, seenOn: string | null, memo = ""): IPlayItem => ({
  id: title,
  authorId: "a",
  title,
  category,
  memo,
  seenOn,
  createdAt: "2026-12-18T00:00:00Z",
  poster: null,
});

const items = numberPlays([
  play("호프", "movie", "2026-07-20"),
  play("레미제라블", "show", "2025-11-02", "샤롯데씨어터"),
  play("어벤져스: 둠스데이", "movie", "2026-12-18"),
  play("모네 전", "exhibition", "2026-07-20"),
  play("위키드", "show", null),
]);

const schedule = (id: string, startsOn: string, extra: Partial<IPlaySchedule> = {}): IPlaySchedule => ({ id, title: id, startsOn, endsOn: startsOn, startTime: null, repeats: false, ...extra });

describe("놀도감에 이은 일정", () => {
  const today = "2026-12-23";
  const past = schedule("지난 관람", "2026-12-20");
  const soon = schedule("이브 관람", "2026-12-24");
  const later = schedule("앙코르", "2027-01-10");
  const weekly = schedule("영화의 날", "2026-12-02", { repeats: true, endsOn: null });

  it("날이 정해진 다가오는 일정이 반복 일정보다 먼저다", () => {
    expect(nextScheduleOf({ schedules: [weekly, past, soon, later] }, today)?.id).toBe("이브 관람");
    expect(nextScheduleOf({ schedules: [weekly, past] }, today)?.id).toBe("영화의 날");
    expect(nextScheduleOf({ schedules: [past, { ...weekly, endsOn: "2026-12-16" }] }, today)).toBeUndefined();
    expect(nextScheduleOf({}, today)).toBeUndefined();
  });

  it("보러 갈 날을 정하면 제목과 장소를 채운 함께하는 일정을 만들어 잇는다", () => {
    const place = { label: "샤롯데씨어터", address: "서울 송파구", lat: 37.5, lng: 127.1 };
    expect(watchScheduleOf({ id: "p", title: "위키드", place }, "2026-12-31", "19:30")).toMatchObject({
      title: "위키드",
      startsOn: "2026-12-31",
      endsOn: "2026-12-31",
      startTime: "19:30",
      endTime: "",
      places: [place],
      together: true,
      playId: "p",
    });
    expect(watchScheduleOf({ id: "p", title: "위키드", place: null }, "2026-12-31", "")).toMatchObject({ startTime: "", places: [] });
  });

  it("다가오는 일정이 없으면 마지막으로 지난 일정 하나만 보인다", () => {
    expect(shownSchedulesOf({ schedules: [past, soon, later] }, today).map(each => each.id)).toEqual(["이브 관람", "앙코르"]);
    expect(shownSchedulesOf({ schedules: [schedule("첫 관람", "2026-12-01"), past] }, today).map(each => each.id)).toEqual(["지난 관람"]);
  });

  it("다가오는 하루짜리 일정이 하나뿐일 때만 보러 갈 날 칸에서 바로 고친다", () => {
    const editable = (...schedules: IPlaySchedule[]) => editableWatchOf({ schedules }, today)?.id;
    expect(editable(past, soon)).toBe("이브 관람");
    expect(editable(soon, later)).toBeUndefined();
    expect(editable(weekly)).toBeUndefined();
    expect(editable(schedule("영화제", "2026-12-24", { endsOn: "2026-12-26" }))).toBeUndefined();
    expect(editable(schedule("오늘 본 것", today, { fromSeen: true }))).toBeUndefined();
  });

  it("본 것은 본 날의 일정을, 볼 것은 보러 갈 일정을 날짜 칸에 보이고 나머지를 따로 보인다", () => {
    const seen = schedule("본 날", "2026-12-20", { fromSeen: true });
    const shown = (isSeen: boolean, schedules: IPlaySchedule[]) => {
      const { main, others } = editorSchedulesOf({ seenOn: "2026-12-20", schedules }, isSeen, today);
      return [main?.id, others.map(each => each.id)];
    };
    expect(shown(true, [seen, soon])).toEqual(["본 날", ["이브 관람"]]);
    expect(shown(false, [seen, soon])).toEqual(["이브 관람", []]);
    expect(shown(false, [seen])).toEqual([undefined, []]);
  });

  it("본 날의 일정과 수정 창에 보이는 일정만 놀도감에서 고친다", () => {
    const seen = { ...schedule("본 날", "2026-12-01"), fromSeen: true };
    const play = { schedules: [seen, past, soon] };
    expect([seen, past, soon].map(each => isEditedInPlay(play, each.id, today))).toEqual([true, false, true]);
  });

  it("본 날과 시각은 가장 최근에 지난 일정으로 채우고, 없으면 오늘로 채운다", () => {
    expect(defaultSeenOf({ schedules: [{ ...past, startTime: "19:30" }, soon] }, today)).toEqual({ day: "2026-12-20", time: "19:30" });
    expect(defaultSeenOf({ schedules: [weekly, soon] }, today)).toEqual({ day: today, time: "" });
  });
});

describe("movedWatchOf", () => {
  const cinema = { label: "씨네큐브 광화문", address: "서울 종로구", lat: 37.57, lng: 126.97 };
  const theater = { label: "샤롯데씨어터", address: "서울 송파구", lat: 37.51, lng: 127.09 };
  // 알림 기본값이 지금 시각에 따라 달라지지 않게 먼 날을 쓴다.
  const before = { title: "호프", place: cinema, day: "2099-12-25", time: "19:00" };
  const linked = { ...watchScheduleOf({ id: "p", title: "호프", place: cinema }, before.day, before.time), endTime: "21:00", remindMinutes: 60 };

  it("날과 시각을 옮겨도 일정의 길이는 그대로다", () => {
    expect(movedWatchOf(linked, before, { ...before, day: "2099-12-26", time: "20:30" })).toEqual({ ...linked, startsOn: "2099-12-26", endsOn: "2099-12-26", startTime: "20:30", endTime: "22:30" });
  });

  it("제목과 장소는 작품과 같던 일정만 따라가고, 캘린더에서 따로 고친 것은 그대로 둔다", () => {
    const after = { ...before, title: "호프 재개봉", place: theater };
    expect(movedWatchOf(linked, before, after)).toEqual({ ...linked, title: "호프 재개봉", places: [theater] });
    expect(movedWatchOf({ ...linked, title: "영화 보고 저녁", places: [cinema, theater] }, before, after)).toBeUndefined();
  });

  it("종일과 시간 일정을 오가면 끝나는 시각을 비우고, 켜 둔 알림만 새 기본값으로 바꾼다", () => {
    const allDay = { ...linked, startTime: "", endTime: "", remindMinutes: ALL_DAY_REMIND_DEFAULT };
    expect(movedWatchOf(linked, before, { ...before, time: "" })).toEqual(allDay);
    expect(movedWatchOf(allDay, { ...before, time: "" }, before)).toEqual({ ...linked, endTime: "" });
    expect(movedWatchOf({ ...allDay, remindMinutes: null }, { ...before, time: "" }, before)?.remindMinutes).toBeNull();
  });

  it("창에서 바꾼 것이 없으면 일정이 작품과 달라도 고치지 않는다", () => {
    expect(movedWatchOf({ ...linked, title: "영화 보고 저녁" }, before, before)).toBeUndefined();
  });
});

describe("놀도감", () => {
  it("켠 거르기를 붙여서 읽는다", () => {
    expect(playFilterLabel(["planned", "unplanned"], [])).toBe("볼 것");
    expect(playFilterLabel(["planned"], ["movie"])).toBe("날 잡은 영화");
    expect(playFilterLabel(["unplanned"], [])).toBe("날 안 잡은 것");
    expect(playFilterLabel(["seen"], ["movie", "show"])).toBe("본 영화, 공연");
    expect(playFilterLabel(["planned", "seen"], [])).toBe("날 잡았거나 본 것");
    expect(playFilterLabel(["unplanned", "seen"], [])).toBe("날 안 잡았거나 본 것");
    expect(playFilterLabel([], ["exhibition"])).toBe("전시회");
  });

  it("거르기 전 순서로 번호를 붙여서 태그로 걸러도 번호가 그대로다", () => {
    expect(filterPlays(items, ["movie"]).map(item => [item.title, item.no])).toEqual([
      ["호프", 1],
      ["어벤져스: 둠스데이", 3],
    ]);
    expect(filterPlays(items, [])).toHaveLength(5);
    expect(filterPlays(items, ["movie", "exhibition"]).map(item => item.title)).toEqual(["호프", "어벤져스: 둠스데이", "모네 전"]);
  });

  it("서버가 준 번호가 있으면 지운 번호를 비워 두고 그대로 쓴다", () => {
    expect(numberPlays([{ ...play("호프", "movie", null), no: 2 }, { ...play("위키드", "show", null), no: 5 }]).map(item => item.no)).toEqual([2, 5]);
  });

  it("안 본 것을 앞에 두고, 본 것은 최근에 본 것부터 두며 같은 날이면 나중에 남긴 것이 앞이다", () => {
    expect(sortPlays(items).map(item => item.title)).toEqual(["위키드", "어벤져스: 둠스데이", "모네 전", "호프", "레미제라블"]);
  });

  describe("정렬과 상태 거르기", () => {
    const today = "2026-12-23";
    const plays = numberPlays([
      play("날 안 잡음 1", "movie", null),
      { ...play("반복 일정", "movie", null), schedules: [schedule("매주", "2026-12-02", { repeats: true, endsOn: null })] },
      { ...play("새해 공연", "show", null), schedules: [schedule("새해", "2027-01-10")] },
      { ...play("이브 저녁", "movie", null), schedules: [schedule("저녁", "2026-12-24", { startTime: "19:00" })] },
      { ...play("저녁에 봄", "movie", "2026-12-20"), seenTime: "20:00" },
      { ...play("이브 낮", "movie", null), schedules: [schedule("낮", "2026-12-24", { startTime: "13:00" })] },
      { ...play("낮에 봄", "movie", "2026-12-20"), seenTime: "13:00" },
      { ...play("지난 일정만 있음", "show", null), schedules: [schedule("지난", "2026-12-20")] },
      { ...play("열리는 중", "exhibition", null), schedules: [schedule("전시", "2026-12-01", { endsOn: "2026-12-31" })] },
      { ...play("또 볼 것", "show", "2026-12-21"), schedules: [schedule("앙코르", "2027-01-02")] },
    ]);
    const titles = (statuses: TPlayStatus[], sort: TDexSort = "default") => arrangePlays(plays, { statuses, sort, held: new Map(), today }).map(each => each.play.title);
    const planned = ["열리는 중", "이브 낮", "이브 저녁", "새해 공연", "반복 일정"];
    const unplanned = ["지난 일정만 있음", "날 안 잡음 1"];
    const seen = ["또 볼 것", "저녁에 봄", "낮에 봄"];

    it("기본순은 날 잡은 것, 날 안 잡은 것, 본 것 순서다", () => {
      expect(titles([])).toEqual([...planned, ...unplanned, ...seen]);
    });

    it("추가한 순서로 볼 때는 상태를 가리지 않는다", () => {
      const added = plays.map(item => item.title);
      expect(titles([], "oldest")).toEqual(added);
      expect(titles([], "newest")).toEqual(added.toReversed());
    });

    it("고른 상태 중 하나에 맞는 것만 남기고, 개수도 같은 기준으로 센다", () => {
      expect(titles(["planned"])).toEqual(planned);
      expect(titles(["unplanned"])).toEqual(unplanned);
      expect(titles(["planned", "seen"])).toEqual([...planned, ...seen]);
      expect(countPlayStatuses(plays, today)).toEqual({ planned: 5, unplanned: 2, seen: 3 });
    });

    it("날 잡은 것을 체크해도 바꾸기 전 일정으로 자리를 지킨다", () => {
      const before = plays.find(item => item.title === "이브 저녁")!;
      const checked = plays.map(item => (item === before ? { ...item, seenOn: today, schedules: [] } : item));
      const arranged = arrangePlays(checked, { statuses: ["planned"], sort: "default", held: new Map([[before.id, before]]), today });
      expect(arranged.map(each => each.play.title)).toEqual(planned);
      expect(arranged.filter(each => each.isStale).map(each => each.play.title)).toEqual(["이브 저녁"]);
    });
  });

  it("체크를 바꾼 카드는 바꾸기 전 본 날로 자리를 지키고, 거르기에 안 맞게 돼도 흐리게 남는다", () => {
    const checked = items.map(item => (item.title === "위키드" ? { ...item, seenOn: "2026-12-18" } : item));
    const held = new Map([["위키드", { seenOn: null }]]);
    const arranged = (statuses: TPlayStatus[], hold: ReadonlyMap<string, TPlayProgress>) =>
      arrangePlays(checked, { statuses, sort: "default", held: hold, today: "2026-12-18" }).map(each => [each.play.title, each.isStale]);
    expect(arranged([], held)[0]).toEqual(["위키드", false]);
    expect(arranged(["unplanned"], held)).toEqual([["위키드", true]]);
    expect(arranged(["unplanned"], new Map())).toEqual([]);
    expect(arranged([], new Map()).map(([title]) => title)).toEqual(["위키드", "어벤져스: 둠스데이", "모네 전", "호프", "레미제라블"]);
    const unchecked = items.map(item => (item.title === "호프" ? { ...item, seenOn: null } : item));
    expect(arrangePlays(unchecked, { statuses: ["seen"], sort: "default", held: new Map([["호프", { seenOn: "2026-07-20" }]]), today: "2026-12-18" }).map(each => [each.play.title, each.isStale])).toEqual([
      ["어벤져스: 둠스데이", false],
      ["모네 전", false],
      ["호프", true],
      ["레미제라블", false],
    ]);
  });

  it("태그마다 개수를 센다", () => {
    expect(countPlays(items)).toEqual({ all: 5, movie: 2, series: 0, show: 2, exhibition: 1 });
  });

  it("본 것, 안 본 것으로 거르고, 아무것도 안 골랐거나 둘 다 골랐으면 모두 둔다", () => {
    expect(filterPlaysBySeen(items, ["unseen"]).map(item => item.title)).toEqual(["위키드"]);
    expect(filterPlaysBySeen(items, ["seen"])).toHaveLength(4);
    expect(filterPlaysBySeen(items, [])).toHaveLength(5);
    expect(filterPlaysBySeen(items, ["seen", "unseen"])).toHaveLength(5);
  });

  it("올해 본 것과 본 것 전체를 센다", () => {
    expect(countThisYear(items, "2026-12-18")).toBe(3);
    expect(countSeen(items)).toBe(4);
  });

  it("위쪽 카드의 한 줄은 올해 본 것이 없으면 0개라고 적지 않는다", () => {
    expect(playsCaption(items, "2026-12-18")).toBe("올해는 3개를 같이 봤고, 볼 것이 1개 남았어요.");
    expect(playsCaption(items, "2027-01-01")).toBe("볼 것이 1개 남았어요.");
    const seen = items.filter(item => item.seenOn !== null);
    expect(playsCaption(seen, "2026-12-18")).toBe("올해는 3개를 같이 봤어요.");
    expect(playsCaption(seen, "2027-01-01")).toBe("볼 것을 모두 봤어요. 새로 추가해 볼까요?");
  });

  it("제목과 메모에서 공백과 대소문자를 가리지 않고 찾는다", () => {
    expect(searchPlays(items, "둠스 데이").map(item => item.title)).toEqual(["어벤져스: 둠스데이"]);
    expect(searchPlays(items, "샤롯데").map(item => item.title)).toEqual(["레미제라블"]);
    expect(searchPlays(items, " ")).toHaveLength(5);
  });

  it("새 항목은 처음에 본 것으로 열고, 그 뒤로는 마지막으로 추가한 값을 따른다", () => {
    const saved = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value), removeItem: (key: string) => saved.delete(key) });
    try {
      expect(lastNewPlaySeen("u1")).toBe(true);
      rememberNewPlaySeen("u1", false);
      expect(lastNewPlaySeen("u1")).toBe(false);
      rememberNewPlaySeen("u2", true);
      expect(lastNewPlaySeen("u1")).toBe(false);
      rememberNewPlaySeen("u1", true);
      expect(lastNewPlaySeen("u1")).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("제목의 공백을 서버처럼 한 칸으로 줄인다", () => {
    expect(cleanPlayTitle("  어벤져스:   둠스데이 ")).toBe("어벤져스: 둠스데이");
  });
});

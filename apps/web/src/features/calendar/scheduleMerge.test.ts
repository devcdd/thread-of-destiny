import { describe, expect, it } from "vitest";
import type { IScheduleInput } from "./api";
import { mergeSchedule, type TMergePicks } from "./scheduleMerge";

const base: IScheduleInput = {
  title: "크리스마스 저녁",
  startsOn: "2026-12-24",
  endsOn: "2026-12-24",
  startTime: "19:00",
  endTime: "21:00",
  places: [{ id: "a", label: "성수 레스토랑", address: "", lat: 37.5, lng: 127, mapHidden: false }],
  memo: "",
  together: true,
  remindMinutes: 60,
  repeat: null,
};

const merge = (mine: Partial<IScheduleInput>, latest: Partial<IScheduleInput>, { from = {}, picks }: { from?: Partial<IScheduleInput>; picks?: TMergePicks } = {}) => {
  const start = { ...base, ...from };
  const form = { ...start, ...mine };
  return mergeSchedule({ base: start, mine: { form, isAllDay: !form.startTime }, latest: { ...start, ...latest }, picks });
};

describe("mergeSchedule", () => {
  it("서로 다른 칸을 고쳤으면 둘 다 남기고 묻지 않는다", () => {
    const merged = merge({ memo: "예약 번호 1234" }, { title: "이브 저녁", startTime: "18:00", endTime: "20:00" });
    expect(merged.form).toMatchObject({ memo: "예약 번호 1234", title: "이브 저녁", startTime: "18:00", endTime: "20:00" });
    expect(merged.conflicts).toEqual([]);
    expect(merged.taken).toEqual(["title", "when"]);
  });

  it("같은 칸을 같은 값으로 고쳤으면 묻지 않는다", () => {
    const merged = merge({ title: "이브 저녁 " }, { title: "이브 저녁" });
    expect(merged.conflicts).toEqual([]);
    expect(merged.taken).toEqual([]);
  });

  it("같은 칸을 서로 다르게 고쳤으면 알려 주고 고른 쪽을 쓴다", () => {
    const mine = { memo: "예약 번호 1234", title: "이브 저녁" };
    const latest = { memo: "7시 예약" };
    expect(merge(mine, latest).conflicts).toEqual(["memo"]);
    expect(merge(mine, latest).form.memo).toBe("예약 번호 1234");
    const picked = merge(mine, latest, { picks: { memo: "latest" } });
    expect(picked.form).toMatchObject({ memo: "7시 예약", title: "이브 저녁" });
    expect(picked.taken).toEqual(["memo"]);
  });

  it("누구의 일정인지는 주인까지 견주고, 함께하는 일정끼리는 주인을 보지 않는다", () => {
    const mine = { together: false, ownerId: "me" };
    const partners = { together: false, ownerId: "partner" };
    expect(merge(mine, partners).conflicts).toEqual(["owner"]);
    expect(merge(mine, partners, { picks: { owner: "latest" } }).form).toMatchObject(partners);
    expect(merge({ memo: "창가 자리" }, partners)).toMatchObject({ conflicts: [], taken: ["owner"], form: { ...partners, memo: "창가 자리" } });
    expect(merge({ ownerId: "me" }, { ownerId: "partner" })).toMatchObject({ conflicts: [], taken: [] });
  });

  it("이은 놀도감 작품도 따로 견준다", () => {
    expect(merge({ memo: "예매 완료" }, { playId: "호프" })).toMatchObject({ conflicts: [], taken: ["play"], form: { playId: "호프", memo: "예매 완료" } });
    expect(merge({ playId: "위키드" }, { playId: "호프" })).toMatchObject({ conflicts: ["play"], form: { playId: "위키드" } });
    expect(merge({ playId: "" }, {})).toMatchObject({ conflicts: [], taken: [] });
  });

  it("날짜와 시각은 한 묶음이라 섞지 않고 어느 쪽을 쓸지 묻는다", () => {
    const merged = merge({ endTime: "22:00" }, { startsOn: "2026-12-25", endsOn: "2026-12-25" });
    expect(merged.conflicts).toEqual(["when"]);
    expect(merged.form).toMatchObject({ startsOn: "2026-12-24", endTime: "22:00" });
    expect(merge({ endTime: "22:00" }, { startsOn: "2026-12-25", endsOn: "2026-12-25" }, { picks: { when: "latest" } }).form).toMatchObject({
      startsOn: "2026-12-25",
      endTime: "21:00",
    });
  });

  it("내가 시작하는 날을 옮기고 상대가 반복을 고쳤으면 매주 반복의 요일과 끝나는 날을 새 시작에 맞춘다", () => {
    // 2026-12-24는 목요일, 2026-12-26은 토요일이다.
    const from = { repeat: { unit: "week" as const, weekdays: [4], until: null } };
    const mine = { startsOn: "2026-12-26", endsOn: "2026-12-26", repeat: { unit: "week" as const, weekdays: [6], until: null } };
    const latest = { repeat: { unit: "week" as const, weekdays: [1, 4], until: "2027-06-30" } };
    const merged = merge(mine, latest, { from });
    expect(merged.conflicts).toEqual([]);
    expect(merged.form.repeat).toEqual({ unit: "week", weekdays: [1, 6], until: "2027-06-30" });
    expect(merged.taken).toEqual(["repeat"]);
  });

  it("반복이 서로 다르면 묻고, 한쪽이 반복을 뺐어도 묻는다", () => {
    const from = { repeat: { unit: "week" as const, weekdays: [4], until: null } };
    const mine = { repeat: { unit: "week" as const, weekdays: [4], until: "2027-01-31" } };
    expect(merge(mine, { repeat: null }, { from }).conflicts).toEqual(["repeat"]);
    expect(merge(mine, { repeat: null }, { from, picks: { repeat: "latest" } }).form.repeat).toBeNull();
  });

  it("상대가 하루 종일로 바꿨으면 내가 고른 알림을 종일 일정의 알림으로 바꾼다", () => {
    const allDay = { startTime: "", endTime: "" };
    // 30분 전은 종일 일정에서 전날 밤 11시 30분이 된다.
    const added = merge({ remindMinutes: 30 }, { ...allDay, remindMinutes: null }, { from: { remindMinutes: null } });
    expect(added).toMatchObject({ isAllDay: true, conflicts: [], form: { startTime: "", remindMinutes: -540 } });
    const changed = merge({ remindMinutes: 30 }, { ...allDay, remindMinutes: -600 });
    expect(changed.conflicts).toEqual([]);
    expect(changed.form.remindMinutes).toBe(-600);
  });

  it("장소는 지도에서 뽑았는지를 빼고 견주고, 저장된 쪽의 상태를 가져온다", () => {
    const hidden = [{ ...base.places[0]!, mapHidden: true }];
    const merged = merge({ memo: "창가 자리" }, { places: hidden });
    expect(merged.taken).toEqual([]);
    expect(merged.form.places).toEqual(hidden);
  });
});

import { describe, expect, it } from "vitest";
import { dayTimeLabel } from "./scheduleTime";

describe("dayTimeLabel", () => {
  it("하루 일정은 시각만 쓴다", () => {
    expect(dayTimeLabel({ startsOn: "2026-12-24", endsOn: "2026-12-24", startTime: null, endTime: null }, "2026-12-24")).toBe("하루 종일");
    expect(dayTimeLabel({ startsOn: "2026-12-24", endsOn: "2026-12-24", startTime: "19:00", endTime: "21:30" }, "2026-12-24")).toBe("오후 7:00 ~ 오후 9:30");
    expect(dayTimeLabel({ startsOn: "2026-12-24", endsOn: "2026-12-24", startTime: "19:00", endTime: null }, "2026-12-24")).toBe("오후 7:00");
  });

  it("며칠에 걸친 시간 일정은 첫날과 끝날의 시각과 며칠째인지 쓴다", () => {
    const trip = { startsOn: "2026-12-24", endsOn: "2026-12-26", startTime: "19:00", endTime: "11:00" };
    expect(dayTimeLabel(trip, "2026-12-24")).toBe("오후 7:00부터 · 3일 중 1일째");
    expect(dayTimeLabel(trip, "2026-12-25")).toBe("하루 종일 · 3일 중 2일째");
    expect(dayTimeLabel(trip, "2026-12-26")).toBe("오전 11:00까지 · 3일 중 3일째");
    expect(dayTimeLabel({ ...trip, endTime: null }, "2026-12-26")).toBe("3일 중 3일째");
  });

  it("며칠에 걸친 종일 일정은 달을 넘겨도 며칠째인지 센다", () => {
    expect(dayTimeLabel({ startsOn: "2026-12-30", endsOn: "2027-01-02", startTime: null, endTime: null }, "2027-01-01")).toBe("하루 종일 · 4일 중 3일째");
  });
});

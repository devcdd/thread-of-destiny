import { describe, expect, it } from "vitest";
import { canAskPush, isTimeToAskPush } from "./pushTiming";

describe("isTimeToAskPush", () => {
  const today = "2026-12-23";
  const couple = { startedOn: "2026-10-20", linkedOn: today, hasWritten: false };

  it("이어진 날에는 첫 글을 남긴 다음에 묻는다", () => {
    expect(isTimeToAskPush({ couple, today })).toBe(false);
    expect(isTimeToAskPush({ couple: { ...couple, hasWritten: true }, today })).toBe(true);
  });

  it("글을 쓰지 않아도 다음 날부터는 묻는다", () => {
    expect(isTimeToAskPush({ couple, today: "2026-12-24" })).toBe(true);
  });

  it("이어진 날을 모르는 커플은 지금까지처럼 바로 묻고, 상대가 없으면 묻지 않는다", () => {
    expect(isTimeToAskPush({ couple: { startedOn: "2026-10-20" }, today })).toBe(true);
    expect(isTimeToAskPush({ couple: null, today })).toBe(false);
  });
});

describe("canAskPush", () => {
  it("권한을 정하지 않았고 물을 수 있는 앱에서만 묻는다", () => {
    expect(canAskPush({ pushPermission: "notDetermined", capabilities: ["pushRegister"] })).toBe(true);
    expect(canAskPush({ pushPermission: "notDetermined", capabilities: [] })).toBe(false);
    expect(canAskPush({ pushPermission: "denied", capabilities: ["pushRegister"] })).toBe(false);
    expect(canAskPush(undefined)).toBe(false);
  });
});

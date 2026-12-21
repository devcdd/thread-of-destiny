import { describe, expect, it } from "vitest";
import { focusStepOf } from "./focusItem";

const SINCE = 1_000;
const step = (overrides: Partial<Parameters<typeof focusStepOf>[0]>) =>
  focusStepOf({ state: "shown", isFetching: false, updatedAt: SINCE + 1, since: SINCE, isBlocked: false, ...overrides });

describe("focusStepOf", () => {
  it("목록을 받기 전에는 기다린다", () => {
    expect(step({ state: "loading" })).toBe("wait");
  });

  it("알림 전에 받아 둔 목록에 항목이 없으면 다시 받는다", () => {
    expect(step({ state: "missing", updatedAt: SINCE - 1 })).toBe("refetch");
  });

  it("다시 받는 동안에는 기다린다", () => {
    expect(step({ state: "missing", updatedAt: SINCE - 1, isFetching: true })).toBe("wait");
  });

  it("알림 뒤에 받은 목록에도 없으면 지워진 항목으로 보고 그만둔다", () => {
    expect(step({ state: "missing" })).toBe("drop");
    expect(step({ state: "missing", updatedAt: SINCE })).toBe("drop");
  });

  it("거르기에 가려 있으면 팝업이 떠 있어도 먼저 보이게 한다", () => {
    expect(step({ state: "hidden" })).toBe("reveal");
    expect(step({ state: "hidden", isBlocked: true })).toBe("reveal");
  });

  it("그려져 있으면 내려가고, 팝업이 화면을 붙잡은 동안에는 기다린다", () => {
    expect(step({ state: "shown" })).toBe("scroll");
    expect(step({ state: "shown", isBlocked: true })).toBe("wait");
  });

  it("그려져 있으면 목록을 다시 받는 중이어도 내려간다", () => {
    expect(step({ state: "shown", isFetching: true, updatedAt: SINCE - 1 })).toBe("scroll");
  });
});

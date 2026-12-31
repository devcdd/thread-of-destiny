import { describe, expect, it } from "vitest";
import { sheetPhaseOf } from "./sheetPhase";

describe("sheetPhaseOf", () => {
  it("열면 올라오는 단계를, 닫으면 내려가는 단계를 거친다", () => {
    expect(sheetPhaseOf("closed", true, false)).toBe("opening");
    expect(sheetPhaseOf("open", false, false)).toBe("closing");
  });

  it("바뀐 것이 없으면 하던 단계를 잇는다", () => {
    expect(sheetPhaseOf("opening", true, false)).toBe("opening");
    expect(sheetPhaseOf("open", true, false)).toBe("open");
    expect(sheetPhaseOf("closing", false, false)).toBe("closing");
    expect(sheetPhaseOf("closed", false, false)).toBe("closed");
  });

  it("드나드는 도중에 되돌리면 반대 단계로 넘어간다", () => {
    expect(sheetPhaseOf("opening", false, false)).toBe("closing");
    expect(sheetPhaseOf("closing", true, false)).toBe("opening");
  });

  it("움직임을 줄였으면 바로 바꾼다", () => {
    expect(sheetPhaseOf("closed", true, true)).toBe("open");
    expect(sheetPhaseOf("open", false, true)).toBe("closed");
    expect(sheetPhaseOf("opening", false, true)).toBe("closed");
  });
});

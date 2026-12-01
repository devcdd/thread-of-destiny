import { describe, expect, it } from "vitest";
import { hasUnseenPatch } from "./patchNotes";

const notes = [
  { day: "2026-12-01", items: ["a"] },
  { day: "2026-11-30", items: ["b"] },
];

describe("hasUnseenPatch", () => {
  it("본 적이 없으면 새 소식으로 본다", () => expect(hasUnseenPatch(null, notes)).toBe(true));
  it("최신 날짜보다 앞서 봤으면 새 소식이다", () => expect(hasUnseenPatch("2026-11-30", notes)).toBe(true));
  it("최신 날짜를 봤으면 새 소식이 아니다", () => expect(hasUnseenPatch("2026-12-01", notes)).toBe(false));
  it("패치노트가 없으면 새 소식이 아니다", () => expect(hasUnseenPatch(null, [])).toBe(false));
});

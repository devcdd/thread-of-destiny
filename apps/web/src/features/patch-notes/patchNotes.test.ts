import { describe, expect, it } from "vitest";
import { hasUnseenPatch, markPatchNotesSeen, subscribePatchNotesSeen } from "./patchNotes";

const notes = [
  { day: "2026-12-01", items: ["a"] },
  { day: "2026-11-30", items: ["b"] },
];

describe("hasUnseenPatch", () => {
  it("본 기록이 없으면 지금까지 나온 것은 새 소식이 아니다", () => expect(hasUnseenPatch(null, notes)).toBe(false));
  it("최신 날짜보다 앞서 봤으면 새 소식이다", () => expect(hasUnseenPatch("2026-11-30", notes)).toBe(true));
  it("최신 날짜를 봤으면 새 소식이 아니다", () => expect(hasUnseenPatch("2026-12-01", notes)).toBe(false));
  it("패치노트가 없으면 새 소식이 아니다", () => expect(hasUnseenPatch("2026-11-30", [])).toBe(false));
});

describe("markPatchNotesSeen", () => {
  it("본 것으로 두면 점을 띄운 화면들에 알린다", () => {
    let told = 0;
    const unsubscribe = subscribePatchNotesSeen(() => (told += 1));
    markPatchNotesSeen([]);
    expect(told).toBe(0);
    markPatchNotesSeen(notes);
    expect(told).toBe(1);
    unsubscribe();
    markPatchNotesSeen(notes);
    expect(told).toBe(1);
  });
});

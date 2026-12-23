import { describe, expect, it } from "vitest";
import { isNewEntry, startSeenEntries, withSeenEntry } from "./seenEntries";

const seen = startSeenEntries(new Date("2026-12-20T00:00:00Z"));
const entry = { id: "e1", day: "2026-12-22", createdAt: "2026-12-22T14:00:00Z" };

describe("isNewEntry", () => {
  it("아직 열지 않은 오늘과 어제 글만 새 글이다", () => {
    expect(isNewEntry(seen, entry, "2026-12-22")).toBe(true);
    expect(isNewEntry(seen, entry, "2026-12-23")).toBe(true);
    expect(isNewEntry(seen, entry, "2026-12-24")).toBe(false);
  });

  it("연 글은 새 글이 아니다", () => {
    expect(isNewEntry(withSeenEntry(seen, "e1"), entry, "2026-12-22")).toBe(false);
  });

  it("이 기록을 시작하기 전에 쓴 글은 본 것으로 친다", () => {
    expect(isNewEntry(startSeenEntries(new Date("2026-12-22T15:00:00Z")), entry, "2026-12-22")).toBe(false);
  });
});

describe("withSeenEntry", () => {
  it("같은 글은 한 번만 적고 오래된 것부터 버린다", () => {
    const many = Array.from({ length: 12 }, (_, index) => `e${index}`).reduce(withSeenEntry, seen);
    expect(many.ids).toHaveLength(10);
    expect(many.ids[0]).toBe("e11");
    expect(withSeenEntry(many, "e11").ids).toEqual(many.ids);
  });
});

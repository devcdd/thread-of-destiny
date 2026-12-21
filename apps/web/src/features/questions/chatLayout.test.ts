import { describe, expect, it } from "vitest";
import { formatTime } from "@/shared/lib/dates";
import { chatLayoutOf, koreanDayOf, messageMetaOf } from "./chatLayout";

describe("koreanDayOf", () => {
  it("UTC 저녁도 한국 날짜로 센다", () => {
    expect(koreanDayOf("2026-12-18T16:30:00Z")).toBe("2026-12-19");
  });
});

describe("chatLayoutOf", () => {
  it("날이 바뀌는 자리에만 날짜를 둔다", () => {
    const layout = chatLayoutOf([
      { authorId: "a", createdAt: "2026-12-18T05:00:00Z" },
      { authorId: "b", createdAt: "2026-12-18T06:00:00Z" },
      { authorId: "a", createdAt: "2026-12-19T05:00:00Z" },
    ]);
    expect(layout.map(each => each.day)).toEqual(["2026-12-18", undefined, "2026-12-19"]);
  });

  it("같은 사람이 같은 분에 이어 보낸 것은 마지막에만 시각을 붙인다", () => {
    const layout = chatLayoutOf([
      { authorId: "a", createdAt: "2026-12-18T05:00:10Z" },
      { authorId: "a", createdAt: "2026-12-18T05:00:40Z" },
      { authorId: "b", createdAt: "2026-12-18T05:00:50Z" },
    ]);
    expect(layout.map(each => each.showTime)).toEqual([false, true, true]);
  });

  it("다른 날 같은 분에 보낸 것은 묶지 않는다", () => {
    const layout = chatLayoutOf([
      { authorId: "a", createdAt: "2026-12-18T05:00:10Z" },
      { authorId: "a", createdAt: "2026-12-19T05:00:20Z" },
    ]);
    expect(layout.map(each => each.showTime)).toEqual([true, true]);
  });
});

describe("messageMetaOf", () => {
  const createdAt = "2026-12-18T05:00:10Z";

  it("수정하지 않은 메시지는 시각을 붙이는 자리에만 시각을 준다", () => {
    expect(messageMetaOf({ createdAt, editedAt: null }, true)).toBe(formatTime(createdAt));
    expect(messageMetaOf({ createdAt }, false)).toBeUndefined();
  });

  it("수정한 메시지는 시각을 붙이지 않는 자리에서도 수정했다고 알린다", () => {
    const edited = { createdAt, editedAt: "2026-12-18T05:03:00Z" };
    expect(messageMetaOf(edited, false)).toBe("수정됨");
    expect(messageMetaOf(edited, true)).toBe(`수정됨 · ${formatTime(createdAt)}`);
  });
});

import { describe, expect, it } from "vitest";
import type { IMeetTalk } from "@/features/pet/api";
import { MEET_LINE_MAX } from "./meetSync";
import { bubbleTextOf, talksOf, unreadOf, withTalk } from "./talk";

const talk = (seq: number, authorId = "me"): IMeetTalk => ({ id: `t${seq}`, authorId, seq, body: String(seq), createdAt: "2026-12-30T12:00:00Z" });
const pagesOf = (...pages: number[][]) => ({ pages: pages.map(seqs => ({ talks: seqs.map(seq => talk(seq)), hasMore: false })), pageParams: pages.map(() => undefined) });

describe("bubbleTextOf", () => {
  it("짧은 말은 그대로 띄운다", () => {
    expect(bubbleTextOf("보고 싶었어")).toBe("보고 싶었어");
  });

  it("긴 말은 말풍선 길이에 맞춰 줄이고 이모지를 반으로 자르지 않는다", () => {
    const short = bubbleTextOf("💕".repeat(60));
    expect([...short]).toHaveLength(MEET_LINE_MAX);
    expect(short).toBe(`${"💕".repeat(MEET_LINE_MAX - 1)}…`);
  });
});

describe("talksOf", () => {
  it("나중에 받은 오래된 쪽을 앞에 놓는다", () => {
    expect(talksOf(pagesOf([5, 6], [3, 4], [1, 2])).map(({ seq }) => seq)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(talksOf(undefined)).toEqual([]);
  });
});

describe("withTalk", () => {
  it("가장 최근 쪽에 보낸 차례대로 넣고 같은 말은 한 번만 둔다", () => {
    const data = withTalk(pagesOf([5, 7], [3]), talk(6));
    expect(data.pages.map(({ talks }) => talks.map(({ seq }) => seq))).toEqual([[5, 6, 7], [3]]);
    expect(withTalk(data, talk(6))).toEqual(data);
  });
});

describe("unreadOf", () => {
  it("마지막으로 본 뒤에 온 상대의 말만 센다", () => {
    const talks = [talk(1, "you"), talk(2, "you"), talk(3), talk(4, "you")];
    expect(unreadOf(talks, "me", 1)).toBe(2);
    expect(unreadOf(talks, "me", 4)).toBe(0);
  });
});

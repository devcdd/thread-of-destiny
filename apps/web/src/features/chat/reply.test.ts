import { describe, expect, it } from "vitest";
import { REPLY_PULL_PX, replyPullOf, replyTextOf } from "./reply";

describe("replyPullOf", () => {
  it("내 메시지는 왼쪽, 상대 메시지는 오른쪽으로 밀 때만 당겨진다", () => {
    expect(replyPullOf(-30, true)).toBe(30);
    expect(replyPullOf(30, true)).toBe(0);
    expect(replyPullOf(30, false)).toBe(30);
    expect(replyPullOf(-30, false)).toBe(0);
  });
  it("답장할 만큼 당긴 뒤로는 덜 따라오고 끝이 있다", () => {
    expect(replyPullOf(REPLY_PULL_PX + 20, false)).toBeLessThan(REPLY_PULL_PX + 20);
    expect(replyPullOf(1000, false)).toBe(replyPullOf(2000, false));
  });
});

describe("replyTextOf", () => {
  const original = { id: "m1", authorId: "me", kind: "text", body: "안녕", isDeleted: false, thumbUrl: null } as const;
  it("글은 그대로, 나머지는 종류를 보여 준다", () => {
    expect(replyTextOf(original)).toBe("안녕");
    expect(replyTextOf({ ...original, kind: "photo", body: "" })).toBe("사진");
    expect(replyTextOf({ ...original, isDeleted: true })).toBe("삭제된 메시지입니다");
  });
});

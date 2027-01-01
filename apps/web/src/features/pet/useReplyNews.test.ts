import { describe, expect, it } from "vitest";
import { freshRepliesOf } from "./useReplyNews";

const at = "2027-01-02T01:00:00Z";

describe("freshRepliesOf", () => {
  it("확인한 적이 없으면 온 답을 모두 알린다", () => {
    expect(freshRepliesOf({ mood: "sad", at, replies: ["hug", "ask"] }, undefined)).toEqual(["hug", "ask"]);
  });

  it("확인한 뒤에 더 온 답만 알린다", () => {
    expect(freshRepliesOf({ mood: "sad", at, replies: ["hug", "ask"] }, { at, replies: ["hug"] })).toEqual(["ask"]);
  });

  it("상태를 새로 고른 뒤에 온 답은 같은 답이어도 알린다", () => {
    expect(freshRepliesOf({ mood: "sad", at, replies: ["hug"] }, { at: "2027-01-01T01:00:00Z", replies: ["hug"] })).toEqual(["hug"]);
  });

  it("상태가 없거나 답을 모르는 예전 서버면 알릴 것이 없다", () => {
    expect(freshRepliesOf(null, undefined)).toEqual([]);
    expect(freshRepliesOf({ mood: "sad", at }, undefined)).toEqual([]);
  });
});

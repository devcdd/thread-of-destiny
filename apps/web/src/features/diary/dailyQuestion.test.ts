import { describe, expect, it } from "vitest";
import type { IDailyAnswer } from "./api";
import { answerFieldOf, fillQuestion } from "./dailyQuestion";

describe("fillQuestion", () => {
  it("이름만 넣는 자리와 받침에 맞춰 조사를 고르는 자리를 채운다", () => {
    expect(fillQuestion("{상대}한테 고마웠던 일은?", "도윤")).toBe("도윤한테 고마웠던 일은?");
    expect(fillQuestion("{상대:이/가} 좋아하는 노래는?", "도윤")).toBe("도윤이 좋아하는 노래는?");
    expect(fillQuestion("{상대:이/가} 좋아하는 노래는?", "서아")).toBe("서아가 좋아하는 노래는?");
    expect(fillQuestion("{상대:이랑/랑} 가고 싶은 곳은?", "서아")).toBe("서아랑 가고 싶은 곳은?");
    expect(fillQuestion("{상대:은/는} 알까, {상대:을/를} 생각하면?", "도윤")).toBe("도윤은 알까, 도윤을 생각하면?");
  });

  it("한글이 아닌 이름은 받침이 없는 것으로 본다", () => {
    expect(fillQuestion("{상대:과/와} 하고 싶은 일은?", "Leo")).toBe("Leo와 하고 싶은 일은?");
  });

  it("자리가 없는 질문은 그대로 둔다", () => {
    expect(fillQuestion("요즘 제일 웃긴 순간은?", "도윤")).toBe("요즘 제일 웃긴 순간은?");
  });
});

describe("answerFieldOf", () => {
  const answer = (body: string): IDailyAnswer => ({ id: body, authorId: "me", day: "2026-12-01", body, createdAt: "", updatedAt: "", editable: true });

  it("아직 답하지 않았을 때만 답할 수 있다", () => {
    expect(answerFieldOf([], "")).toBe("open");
    expect(answerFieldOf([], "쓰는 중")).toBe("open");
    expect(answerFieldOf([answer("남긴 답")], "")).toBeUndefined();
  });

  it("다른 기기에서 먼저 답했으면 쓰던 글을 남겨 둔다", () => {
    expect(answerFieldOf([answer("남긴 답")], "쓰던 글")).toBe("leftover");
    expect(answerFieldOf([answer("남긴 답")], "  \n")).toBeUndefined();
  });

  it("방금 남긴 답과 같은 글은 남은 글이 아니다", () => {
    expect(answerFieldOf([answer("예전 답"), answer("남긴 답")], " 남긴 답\n")).toBeUndefined();
  });
});

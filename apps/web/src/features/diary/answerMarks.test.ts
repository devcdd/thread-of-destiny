import { describe, expect, it } from "vitest";
import type { IDailyAnswer } from "./api";
import { answeredOnlyNote, calendarMarksOf, dayMarkOf, dayMarksLabel, hasAnswered } from "./answerMarks";

const answer = (authorId: string): IDailyAnswer => ({ id: authorId, authorId, day: "2026-12-01", body: "답", createdAt: "", updatedAt: "", editable: false });

describe("answerMarks", () => {
  it("글을 썼으면 답했어도 쓴 것으로 표시한다", () => {
    expect(dayMarkOf(true, true)).toBe("wrote");
    expect(dayMarkOf(true, false)).toBe("wrote");
    expect(dayMarkOf(false, true)).toBe("answered");
    expect(dayMarkOf(false, false)).toBeUndefined();
  });

  it("달력은 답만 남긴 날을 글 쓴 날과 구별한다", () => {
    expect(calendarMarksOf({ day: "2026-12-01", mine: false, partner: true, mineAnswered: true, partnerAnswered: true })).toEqual({
      mine: "answered",
      partner: "wrote",
    });
    expect(calendarMarksOf(undefined)).toEqual({ mine: undefined, partner: undefined });
  });

  it("예전 서버가 답 표시를 안 보내면 글만 표시한다", () => {
    expect(calendarMarksOf({ day: "2026-12-01", mine: true, partner: false })).toEqual({ mine: "wrote", partner: undefined });
  });

  it("스크린 리더가 읽을 말에 쓴 사람과 답한 사람을 나눠 적는다", () => {
    expect(dayMarksLabel({ mine: "wrote", partner: "wrote" })).toBe(", 둘 다 썼어요");
    expect(dayMarksLabel({ mine: "wrote" })).toBe(", 내가 썼어요");
    expect(dayMarksLabel({ partner: "wrote" })).toBe(", 상대가 썼어요");
    expect(dayMarksLabel({ mine: "wrote", partner: "answered" })).toBe(", 내가 썼어요, 상대가 질문에 답했어요");
    expect(dayMarksLabel({ mine: "answered", partner: "answered" })).toBe(", 둘 다 질문에 답했어요");
    expect(dayMarksLabel({})).toBe("");
  });

  it("한 사람이 답했는지 안다", () => {
    expect(hasAnswered([answer("me")], "me")).toBe(true);
    expect(hasAnswered([answer("me")], "you")).toBe(false);
    expect(hasAnswered(undefined, "you")).toBe(false);
  });

  it("상대가 답만 남긴 날의 문구는 오늘과 지난 날이 다르다", () => {
    expect(answeredOnlyNote(true)).toBe("오늘의 질문에 답했어요");
    expect(answeredOnlyNote(false)).toBe("이 날 질문에 답했어요");
  });
});

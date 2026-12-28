import { expect, it } from "vitest";
import type { IChatMessage } from "./api";
import { attachedQuestionOf, outgoingQuestionOf } from "./attachedQuestion";

const messageOf = (part: Partial<IChatMessage>) => ({ kind: "text", questionId: "q1", deletedAt: null, ...part }) as IChatMessage;

it("질문을 붙인 메시지와 질문 카드를 나눈다", () => {
  expect(attachedQuestionOf(messageOf({}))).toBe("q1");
  expect(attachedQuestionOf(messageOf({ kind: "photo" }))).toBe("q1");
  expect(attachedQuestionOf(messageOf({ kind: "question" }))).toBeUndefined();
  expect(attachedQuestionOf(messageOf({ questionId: null }))).toBeUndefined();
});

it("보내는 중에도 글을 같이 보내면 카드가 아니다", () => {
  expect(outgoingQuestionOf({ id: "m1", questionId: "q1", body: "강릉 어때?" })).toBe("q1");
  expect(outgoingQuestionOf({ id: "m1", questionId: "q1" })).toBeUndefined();
});

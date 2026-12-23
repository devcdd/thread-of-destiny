import { describe, expect, it } from "vitest";
import { QUESTION_EXAMPLES } from "./questionExamples";
import { EMPTY_QUESTION_FORM, formOf, parseQuestionForm } from "./questionForm";

const parse = (value: unknown) => parseQuestionForm(typeof value === "string" ? value : JSON.stringify(value), EMPTY_QUESTION_FORM);

describe("formOf", () => {
  it("예시는 그대로 초안에 남겼다 읽을 수 있고, 글로 답하는 예시에도 빈 선택지가 있다", () => {
    for (const example of QUESTION_EXAMPLES) {
      const form = formOf(example);
      expect(form.type).toBe(example.type);
      expect(form.options.length).toBeGreaterThanOrEqual(2);
      expect(parseQuestionForm(JSON.stringify(form), EMPTY_QUESTION_FORM)).toEqual(form);
    }
  });
});

describe("parseQuestionForm", () => {
  it("남긴 폼을 그대로 읽는다", () => {
    const form = { type: "match" as const, options: ["바다", "산"], answer: 1, authorAnswers: true };
    expect(parse(form)).toEqual(form);
  });

  it("예전 버전이 kind와 mode로 남긴 초안도 쓰던 선택지까지 읽는다", () => {
    expect(parse({ kind: "choice", mode: "each", options: ["바다", "산"], answer: null })).toEqual({ type: "match", options: ["바다", "산"], answer: null, authorAnswers: true });
    expect(parse({ kind: "text", mode: "together", options: ["", ""], answer: null }).type).toBe("write");
  });

  it("깨졌거나 모르는 초안은 처음 상태로 시작한다", () => {
    expect(parse("{")).toBe(EMPTY_QUESTION_FORM);
    expect(parse({ type: "poll", options: ["바다", "산"] })).toBe(EMPTY_QUESTION_FORM);
    expect(parse({ type: "match", options: ["바다"] })).toBe(EMPTY_QUESTION_FORM);
  });

  it("없는 선택지를 가리키는 답은 고르지 않은 것으로 본다", () => {
    expect(parse({ type: "together", options: ["바다", "산"], answer: 5 }).answer).toBeNull();
  });
});

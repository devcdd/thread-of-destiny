import { describe, expect, it } from "vitest";
import { isOpenText, QUESTION_TYPES, questionTypeOf } from "./questionTypes";

describe("questionTypeOf", () => {
  it("세 종류는 저장했다 불러와도 같은 종류다", () => {
    for (const [type, { kind, mode }] of Object.entries(QUESTION_TYPES)) expect(questionTypeOf({ kind, mode })).toBe(type);
  });

  it("예전에 직접 쓰기와 같이 정하기로 만든 질문은 글로 답하기로 보고, 답이 바로 보인다고 따로 알린다", () => {
    expect(questionTypeOf({ kind: "text", mode: "together" })).toBe("write");
    expect(isOpenText({ kind: "text", mode: "together" })).toBe(true);
    expect(isOpenText({ kind: "text", mode: "each" })).toBe(false);
    expect(isOpenText({ kind: "choice", mode: "together" })).toBe(false);
  });
});

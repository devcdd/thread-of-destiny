import { describe, expect, it } from "vitest";
import { markMatches, snippetOf } from "./searchText";

describe("markMatches", () => {
  it("대소문자를 가리지 않고 찾은 곳을 모두 나눈다", () => {
    expect(markMatches("Hi, hi 안녕", "hi")).toEqual([
      { text: "Hi", isMatch: true },
      { text: ", ", isMatch: false },
      { text: "hi", isMatch: true },
      { text: " 안녕", isMatch: false },
    ]);
  });
  it("정규식 글자도 그대로 찾는다", () => {
    expect(markMatches("50%(할인)", "(")).toContainEqual({ text: "(", isMatch: true });
  });
});

describe("snippetOf", () => {
  it("긴 글은 찾은 곳 조금 앞부터 보여 준다", () => {
    expect(snippetOf(`${"가".repeat(100)}토요일`, "토요일")).toBe(`…${"가".repeat(20)}토요일`);
  });
  it("앞쪽에 있으면 처음부터 보여 준다", () => {
    expect(snippetOf("이번 주 토요일", "토요일")).toBe("이번 주 토요일");
  });
});

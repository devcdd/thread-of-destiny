import { describe, expect, it } from "vitest";
import { splitByQuery } from "./highlight";

const marked = (text: string, query: string) =>
  splitByQuery(text, query)
    .map(part => (part.isMatch ? `[${part.text}]` : part.text))
    .join("");

describe("splitByQuery", () => {
  it("찾는 낱말이 나올 때마다 나눈다", () => {
    expect(marked("눈이 와서 눈사람을 만들었다", "눈")).toBe("[눈]이 와서 [눈]사람을 만들었다");
    expect(marked("눈", "눈")).toBe("[눈]");
  });

  it("대소문자를 가리지 않고 원래 글자를 지킨다", () => {
    expect(marked("Netflix를 봤다", "netflix")).toBe("[Netflix]를 봤다");
  });

  it("찾는 낱말이 없거나 비었으면 나누지 않는다", () => {
    expect(splitByQuery("눈이 왔다", "비")).toEqual([{ text: "눈이 왔다", isMatch: false }]);
    expect(splitByQuery("눈이 왔다", "")).toEqual([{ text: "눈이 왔다", isMatch: false }]);
  });

  it("소문자로 바꾸면 길이가 달라지는 글자가 있으면 칠하지 않는다", () => {
    expect(splitByQuery("İstanbul 여행", "여행")).toEqual([{ text: "İstanbul 여행", isMatch: false }]);
  });
});

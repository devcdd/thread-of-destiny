import { describe, expect, it } from "vitest";
import { josa, josaRo, quotedJosa } from "./josa";

describe("josa", () => {
  it("받침에 맞는 조사를 붙인다", () => {
    expect(josa("서연", "이", "가")).toBe("서연이");
    expect(josa("지수", "이", "가")).toBe("지수가");
    expect(josa("도윤", "을", "를")).toBe("도윤을");
    expect(josa("Kim", "이", "가")).toBe("Kim가");
    expect(josa("", "이", "가")).toBe("가");
  });

  it("이모지로 끝나면 그 앞 글자를, 숫자로 끝나면 읽는 소리를 본다", () => {
    expect(josa("서연🌸", "이", "가")).toBe("서연🌸이");
    expect(josa("🍕", "이", "가")).toBe("🍕가");
    expect(josa("방탈출 1", "을", "를")).toBe("방탈출 1을");
    expect(josa("듄 2", "을", "를")).toBe("듄 2를");
  });
});

describe("quotedJosa", () => {
  it("따옴표 뒤에 이름의 받침에 맞는 조사를 붙인다", () => {
    expect(quotedJosa("마라탕", "을", "를")).toBe("“마라탕”을");
    expect(quotedJosa("두쫀쿠", "을", "를")).toBe("“두쫀쿠”를");
    expect(quotedJosa("집밥!", "을", "를")).toBe("“집밥!”을");
  });
});

describe("josaRo", () => {
  it("받침이 없거나 ㄹ이면 로, 다른 받침이면 으로를 붙인다", () => {
    expect(josaRo("홍대")).toBe("홍대로");
    expect(josaRo("대전")).toBe("대전으로");
    expect(josaRo("서울")).toBe("서울로");
    expect(josaRo("CGV")).toBe("CGV로");
  });

  it("숫자는 읽는 소리를 따른다", () => {
    expect(josaRo("10")).toBe("10으로");
    expect(josaRo("영화 8")).toBe("영화 8로");
  });

  it("이모지나 문장 부호로 끝나면 그 앞 글자를 본다", () => {
    expect(josaRo("집밥!")).toBe("집밥!으로");
    expect(josaRo("강릉 🌊")).toBe("강릉 🌊으로");
    expect(josaRo("🍕")).toBe("🍕로");
  });
});

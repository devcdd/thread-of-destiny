import { describe, expect, it } from "vitest";
import { josa, quotedJosa } from "./josa";

describe("josa", () => {
  it("받침에 맞는 조사를 붙인다", () => {
    expect(josa("서연", "이", "가")).toBe("서연이");
    expect(josa("지수", "이", "가")).toBe("지수가");
    expect(josa("도윤", "을", "를")).toBe("도윤을");
    expect(josa("Kim", "이", "가")).toBe("Kim가");
  });
});

describe("quotedJosa", () => {
  it("따옴표 뒤에 이름의 받침에 맞는 조사를 붙인다", () => {
    expect(quotedJosa("마라탕", "을", "를")).toBe("“마라탕”을");
    expect(quotedJosa("두쫀쿠", "을", "를")).toBe("“두쫀쿠”를");
  });
});

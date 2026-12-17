import { describe, expect, it } from "vitest";
import { josa } from "./josa";

describe("josa", () => {
  it("받침에 맞는 조사를 붙인다", () => {
    expect(josa("서연", "이", "가")).toBe("서연이");
    expect(josa("지수", "이", "가")).toBe("지수가");
    expect(josa("도윤", "을", "를")).toBe("도윤을");
    expect(josa("Kim", "이", "가")).toBe("Kim가");
  });
});

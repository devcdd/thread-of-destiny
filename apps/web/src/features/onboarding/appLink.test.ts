import { describe, expect, it } from "vitest";
import { appUrlOf, isAppleMobile } from "./appLink";

describe("appUrlOf", () => {
  it("경로와 쿼리스트링을 path 하나에 담는다", () => {
    expect(appUrlOf("/invite?code=AB12")).toBe("threadofdestiny://open?path=%2Finvite%3Fcode%3DAB12");
  });
});

describe("isAppleMobile", () => {
  it("iPhone과 터치가 되는 iPadOS를 찾는다", () => {
    expect(isAppleMobile("Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)", 5)).toBe(true);
    expect(isAppleMobile("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5)).toBe(true);
    expect(isAppleMobile("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0)).toBe(false);
    expect(isAppleMobile("Mozilla/5.0 (Linux; Android 16)", 5)).toBe(false);
  });
});

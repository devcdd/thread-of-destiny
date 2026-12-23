import { describe, expect, it } from "vitest";
import { inviteTimeLeft } from "./inviteTime";

describe("inviteTimeLeft", () => {
  const now = Date.parse("2026-12-23T12:00:00+09:00");
  const left = (seconds: number) => inviteTimeLeft(new Date(now + seconds * 1000).toISOString(), now);

  it("시간과 분으로 적고 1시간이 안 남으면 분만 적는다", () => {
    expect(left(24 * 3600)).toBe("24시간");
    expect(left(24 * 3600 - 61)).toBe("23시간 59분");
    expect(left(3600)).toBe("1시간");
    expect(left(59 * 60)).toBe("59분");
  });

  it("닫히기 직전이나 지난 뒤에도 0분이라고 하지 않는다", () => {
    expect(left(5)).toBe("1분");
    expect(left(-30)).toBe("1분");
  });
});

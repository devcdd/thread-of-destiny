import { describe, expect, it } from "vitest";
import { formatTravelTime, TRAVELERS, travelSeconds, tripDurationMs } from "./travel";

const speed = (id: string) => TRAVELERS.find(t => t.id === id)!.kmh;

describe("formatTravelTime", () => {
  it("큰 단위 두 개까지만 쓰고 0인 단위는 뺀다", () => {
    expect(formatTravelTime(0.0010894)).toBe("0.0011초");
    expect(formatTravelTime(12.46)).toBe("12.5초");
    expect(formatTravelTime(1306)).toBe("21분 46초");
    expect(formatTravelTime(120)).toBe("2분");
    expect(formatTravelTime(11_760)).toBe("3시간 16분");
    expect(formatTravelTime(3 * 3600)).toBe("3시간");
    expect(formatTravelTime(3_920_400)).toBe("45일 9시간");
  });
});

describe("travelSeconds", () => {
  it("서울에서 부산 326.6km", () => {
    expect(formatTravelTime(travelSeconds(326.6, speed("train")))).toBe("3시간 16분");
    expect(formatTravelTime(travelSeconds(326.6, speed("turtle")))).toBe("45일 9시간");
    expect(formatTravelTime(travelSeconds(326.6, speed("light")))).toBe("0.0011초");
  });
});

describe("tripDurationMs", () => {
  it("느릴수록 오래 움직이되 너무 길지 않게 한다", () => {
    const ms = ["light", "plane", "train", "rabbit", "bolt", "turtle"].map(id => tripDurationMs(travelSeconds(326.6, speed(id))));
    expect(ms[0]).toBe(300);
    for (let i = 1; i < ms.length; i++) expect(ms[i]).toBeGreaterThan(ms[i - 1]!);
    expect(ms.at(-1)).toBeLessThanOrEqual(9000);
  });
});

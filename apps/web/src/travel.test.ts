import { describe, expect, it } from "vitest";
import { formatSpeed, formatTravelTime, isPartnerTripUnseen, TRAVELERS, travelSeconds } from "./travel";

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
    expect(formatTravelTime(travelSeconds(326.6, speed("rocket")))).toBe("42.1초");
    expect(formatTravelTime(travelSeconds(326.6, speed("light")))).toBe("0.0011초");
  });
});

describe("isPartnerTripUnseen", () => {
  const now = Date.parse("2026-12-07T12:00:00Z");
  const moving = { id: "p1", fromMe: false, arrivesAt: "2026-12-07T13:00:00Z" };
  it("상대가 보낸 것이 가는 중이고 아직 보지 않았으면 켠다", () => {
    expect(isPartnerTripUnseen([moving], now, null)).toBe(true);
    expect(isPartnerTripUnseen([moving], now, "old")).toBe(true);
  });
  it("이미 봤거나, 닿았거나, 내가 보낸 것이면 끈다", () => {
    expect(isPartnerTripUnseen([moving], now, "p1")).toBe(false);
    expect(isPartnerTripUnseen([{ ...moving, arrivesAt: "2026-12-07T11:00:00Z" }], now, null)).toBe(false);
    expect(isPartnerTripUnseen([{ ...moving, fromMe: true }], now, null)).toBe(false);
  });
});

describe("formatSpeed", () => {
  it("빠르기를 짧게 쓴다", () => {
    expect(TRAVELERS.map(traveler => formatSpeed(traveler.kmh))).toEqual([
      "시속 0.3km",
      "시속 56km",
      "시속 37.6km",
      "시속 100km",
      "시속 900km",
      "시속 27,900km",
      "초속 30만km",
    ]);
  });
});

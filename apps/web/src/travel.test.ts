import { describe, expect, it } from "vitest";
import { formatSpeed, formatTravelTime, isPartnerTripUnseen, isTripPaused, TRAVELERS, travelSeconds, meetsAt, ratioBetween, tripMovingMs, tripProgress, tripRatio } from "./travel";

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

describe("tripProgress", () => {
  const at = (minutes: number) => Date.parse("2026-12-08T12:00:00Z") + minutes * 60_000;
  const iso = (minutes: number) => new Date(at(minutes)).toISOString();
  const pause = 5 * 60_000;

  it("멈추지 않으면 출발부터 도착까지 고르게 간다", () => {
    const trip = { startedAt: iso(0), arrivesAt: iso(60), pauses: [] };
    expect(tripProgress(trip, pause, at(-1))).toBe(0);
    expect(tripProgress(trip, pause, at(30))).toBe(0.5);
    expect(tripProgress(trip, pause, at(90))).toBe(1);
  });

  it("만나면 5분 동안 그 자리에 머물고 그만큼 늦게 닿는다", () => {
    // 60분 길을 20분째에 만나 5분 쉬어서 65분째에 닿는다.
    const trip = { startedAt: iso(0), arrivesAt: iso(65), pauses: [iso(20)] };
    expect(tripProgress(trip, pause, at(20))).toBeCloseTo(1 / 3);
    expect(tripProgress(trip, pause, at(24))).toBeCloseTo(1 / 3);
    expect(tripProgress(trip, pause, at(25))).toBeCloseTo(1 / 3);
    expect(tripProgress(trip, pause, at(45))).toBeCloseTo(2 / 3);
    expect(tripProgress(trip, pause, at(65))).toBe(1);
    expect(isTripPaused(trip, pause, at(19))).toBe(false);
    expect(isTripPaused(trip, pause, at(22))).toBe(true);
    expect(isTripPaused(trip, pause, at(25))).toBe(false);
  });

  it("여러 번 만나면 만날 때마다 머문다", () => {
    // 60분 길을 20분째와 40분째에 만나 5분씩 쉬어서 70분째에 닿는다.
    const trip = { startedAt: iso(0), arrivesAt: iso(70), pauses: [iso(40), iso(20)] };
    expect(tripMovingMs(trip, pause)).toBe(60 * 60_000);
    expect(tripProgress(trip, pause, at(25))).toBeCloseTo(1 / 3);
    expect(tripProgress(trip, pause, at(40))).toBeCloseTo(35 / 60);
    expect(tripProgress(trip, pause, at(45))).toBeCloseTo(35 / 60);
    expect(tripProgress(trip, pause, at(70))).toBe(1);
    expect(isTripPaused(trip, pause, at(42))).toBe(true);
    expect(isTripPaused(trip, pause, at(30))).toBe(false);
  });

  it("멈춘 동안 또 만나 겹친 시간은 한 번만 센다", () => {
    // 20분째에 멈춘 채로 22분째에 또 만나면 27분째에 다시 가서 67분째에 닿는다.
    const trip = { startedAt: iso(0), arrivesAt: iso(67), pauses: [iso(20), iso(22)] };
    expect(tripMovingMs(trip, pause)).toBe(60 * 60_000);
    expect(tripProgress(trip, pause, at(26))).toBeCloseTo(1 / 3);
    expect(tripProgress(trip, pause, at(47))).toBeCloseTo(2 / 3);
  });
});

describe("ratioBetween", () => {
  it("두 곳을 이은 선에서 놓인 몫을 되짚는다", () => {
    const from = { lat: 37, lng: 127 };
    const to = { lat: 35, lng: 129 };
    expect(ratioBetween(from, to, from)).toBe(0);
    expect(ratioBetween(from, to, { lat: 36.5, lng: 127.5 })).toBe(0.25);
    expect(ratioBetween(to, from, { lat: 36.5, lng: 127.5 })).toBe(0.75);
    expect(ratioBetween(from, from, from)).toBe(0);
  });
});

describe("tripRatio", () => {
  const pause = 5 * 60_000;
  const from = { lat: 37, lng: 127 };
  const to = { lat: 35, lng: 129 };

  it("가는 동안은 지난 시간만큼 간다", () => {
    const trip = { from, to, startedAt: "2026-12-08T12:00:00Z", arrivesAt: "2026-12-08T13:00:00Z", pauses: [] };
    expect(tripRatio(trip, pause, Date.parse("2026-12-08T12:30:00Z"))).toBe(0.5);
  });

  // 300km를 1ms에 가는 빛이 0.4ms 만에 만나면, ms까지만 아는 화면에서는 출발한 때와 만난 때가 같다.
  const light = { from, to, startedAt: "2026-12-08T12:00:00.000100Z", arrivesAt: "2026-12-08T12:05:00.001100Z", pauses: ["2026-12-08T12:00:00.000500Z"] };
  const meeting = { metAt: "2026-12-08T12:00:00.000500Z", at: { lat: 36.2, lng: 127.8 } };

  it("만나서 멈춘 동안은 서버가 적어 둔 만난 자리까지 간 것으로 본다", () => {
    const now = Date.parse("2026-12-08T12:02:00Z");
    expect(tripRatio(light, pause, now)).toBe(0);
    expect(tripRatio(light, pause, now, meeting)).toBeCloseTo(0.4);
    expect(meetsAt(light, meeting)).toBe(true);
  });

  it("다시 출발한 뒤나 다른 만남의 자리는 쓰지 않는다", () => {
    expect(tripRatio(light, pause, Date.parse("2026-12-08T12:05:01Z"), meeting)).toBe(1);
    const other = { ...meeting, metAt: "2026-12-08T12:01:00Z" };
    expect(meetsAt(light, other)).toBe(false);
    expect(tripRatio(light, pause, Date.parse("2026-12-08T12:02:00Z"), other)).toBe(0);
  });
});

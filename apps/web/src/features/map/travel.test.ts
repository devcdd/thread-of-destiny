import { describe, expect, it } from "vitest";
import { departureText, formatSpeed, formatTravelTime, hiddenTravelOf, isPartnerTripUnseen, isTripPaused, labelAway, regionAt, rewardRuleText, TRAVELERS, travelSeconds, meetsAt, ratioBetween, tripMovingMs, tripPaceAt, tripProgress, tripRatio } from "./travel";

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
    expect(formatTravelTime(travelSeconds(326.6, speed("pigeon")))).toBe("4시간 5분");
    expect(formatTravelTime(travelSeconds(326.6, speed("eagle")))).toBe("2시간 2분");
    expect(formatTravelTime(travelSeconds(326.6, speed("rocket")))).toBe("42.1초");
    expect(formatTravelTime(travelSeconds(326.6, speed("light")))).toBe("0.0011초");
  });
});

describe("departureText", () => {
  const trip = (seconds: number) => ({ startedAt: "2026-12-07T12:00:00Z", arrivesAt: new Date(Date.parse("2026-12-07T12:00:00Z") + seconds * 1000).toISOString() });
  it("언제 도착하는지와 도착하면 알려 준다는 것을 말한다", () => {
    expect(departureText(trip(3_920_400))).toBe("45일 9시간 뒤에 도착해요. 도착하면 알려 줄게요");
    expect(departureText(trip(42))).toBe("42초 뒤에 도착해요. 도착하면 알려 줄게요");
  });
  it("서버가 도착을 알리지 않을 만큼 바로 닿으면 말하지 않는다", () => {
    expect(departureText(trip(0.001))).toBeUndefined();
    expect(departureText(trip(9))).toBeUndefined();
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

describe("hiddenTravelOf", () => {
  const now = Date.parse("2026-12-07T12:00:00Z");
  const mine = { fromMe: true, arrivesAt: "2026-12-07T13:00:00Z" };
  const theirs = { fromMe: false, arrivesAt: "2026-12-07T13:00:00Z" };

  it("상대 것이 가는 중이면 오는 중으로, 내 것이 도착했으면 도착으로 알린다", () => {
    expect(hiddenTravelOf([theirs], now)).toBe("coming");
    expect(hiddenTravelOf([{ ...mine, arrivesAt: "2026-12-07T12:00:00Z" }], now)).toBe("arrived");
    expect(hiddenTravelOf([theirs, { ...mine, arrivesAt: "2026-12-07T11:00:00Z" }], now)).toBe("arrived");
  });

  it("내 것이 가는 중이거나 상대 것이 이미 도착했으면 알릴 것이 없다", () => {
    expect(hiddenTravelOf([mine], now)).toBeUndefined();
    expect(hiddenTravelOf([{ ...theirs, arrivesAt: "2026-12-07T11:00:00Z" }], now)).toBeUndefined();
    expect(hiddenTravelOf([], now)).toBeUndefined();
  });
});

describe("TRAVELERS", () => {
  it("느린 수단부터 늘어놓는다", () => {
    const speeds = TRAVELERS.map(traveler => traveler.kmh);
    expect(speeds).toEqual([...speeds].sort((a, b) => a - b));
  });
});

describe("formatSpeed", () => {
  it("빠르기를 짧게 쓴다", () => {
    expect(TRAVELERS.map(traveler => formatSpeed(traveler.kmh))).toEqual([
      "시속 0.3km",
      "시속 37.6km",
      "시속 56km",
      "시속 80km",
      "시속 100km",
      "시속 160km",
      "시속 900km",
      "시속 27,900km",
      "초속 30만km",
    ]);
  });
});

describe("tripProgress", () => {
  const at = (minutes: number) => Date.parse("2026-12-08T12:00:00Z") + minutes * 60_000;
  const iso = (minutes: number) => new Date(at(minutes)).toISOString();
  const pace = { pauseMs: 5 * 60_000, boostMs: 5000 };
  const sec = 1 / 60;

  it("멈추지 않으면 출발부터 도착까지 고르게 간다", () => {
    const trip = { startedAt: iso(0), arrivesAt: iso(60), pauses: [] };
    expect(tripProgress(trip, pace, at(-1))).toBe(0);
    expect(tripProgress(trip, pace, at(30))).toBe(0.5);
    expect(tripProgress(trip, pace, at(90))).toBe(1);
    expect(tripPaceAt(trip, pace, at(30))).toEqual({ rate: 1, until: Infinity });
  });

  it("만나면 5분 동안 머물고, 다시 갈 때 5초 동안 부스터로 5분어치를 따라잡는다", () => {
    // 60분 길을 20분째에 만나 5분 쉬고 부스터를 5초 써서 60분 5초째에 닿는다.
    const trip = { startedAt: iso(0), arrivesAt: iso(60 + 5 * sec), pauses: [iso(20)] };
    expect(tripMovingMs(trip, pace)).toBeCloseTo(60 * 60_000);
    expect(tripProgress(trip, pace, at(20))).toBeCloseTo(1 / 3);
    expect(tripProgress(trip, pace, at(25))).toBeCloseTo(1 / 3);
    expect(tripProgress(trip, pace, at(25 + 2.5 * sec))).toBeCloseTo(22.5 / 60);
    expect(tripProgress(trip, pace, at(25 + 5 * sec))).toBeCloseTo(25 / 60);
    expect(tripProgress(trip, pace, at(45 + 5 * sec))).toBeCloseTo(45 / 60);
    expect(tripProgress(trip, pace, at(60 + 5 * sec))).toBe(1);
    expect(isTripPaused(trip, pace, at(19))).toBe(false);
    expect(isTripPaused(trip, pace, at(22))).toBe(true);
    expect(isTripPaused(trip, pace, at(25))).toBe(false);
    expect(tripPaceAt(trip, pace, at(22))).toEqual({ rate: 0, until: at(25) });
    expect(tripPaceAt(trip, pace, at(25 + 2 * sec))).toEqual({ rate: 60, until: at(25 + 5 * sec) });
    expect(tripPaceAt(trip, pace, at(30)).rate).toBe(1);
  });

  it("멈춘 동안 또 만나면 마지막에 만난 때부터 5분 뒤에 다시 가고, 머문 만큼 부스터를 오래 쓴다", () => {
    // 20분째에 멈춘 채로 22분째에 또 만나면 27분째까지 7분을 머물고 부스터를 7초 쓴다.
    const trip = { startedAt: iso(0), arrivesAt: iso(60 + 7 * sec), pauses: [iso(22), iso(20)] };
    expect(tripMovingMs(trip, pace)).toBeCloseTo(60 * 60_000);
    expect(tripProgress(trip, pace, at(26))).toBeCloseTo(1 / 3);
    expect(tripProgress(trip, pace, at(27 + 7 * sec))).toBeCloseTo(27 / 60);
  });

  it("부스터를 쓰다가 또 만나면 못 따라잡은 길을 다음 부스터로 넘긴다", () => {
    // 25분째부터 부스터를 2초 쓰고 또 만나면, 남은 3분어치에 새로 머문 5분어치를 더해 8초 동안 쓴다.
    const again = 25 + 2 * sec;
    const trip = { startedAt: iso(0), arrivesAt: iso(60 + 10 * sec), pauses: [iso(20), iso(again)] };
    expect(tripMovingMs(trip, pace)).toBeCloseTo(60 * 60_000);
    expect(tripProgress(trip, pace, at(again + 1))).toBeCloseTo(22 / 60);
    expect(tripPaceAt(trip, pace, at(again + 5 + 4 * sec))).toEqual({ rate: 60, until: at(again + 5 + 8 * sec) });
    expect(tripProgress(trip, pace, at(again + 5 + 8 * sec))).toBeCloseTo((30 + 10 * sec) / 60);
  });

  it("부스터 시간을 보내지 않는 예전 서버와는 머문 만큼 늦게 닿는다", () => {
    const old = { pauseMs: 5 * 60_000, boostMs: 0 };
    const trip = { startedAt: iso(0), arrivesAt: iso(65), pauses: [iso(20)] };
    expect(tripMovingMs(trip, old)).toBe(60 * 60_000);
    expect(tripProgress(trip, old, at(25))).toBeCloseTo(1 / 3);
    expect(tripProgress(trip, old, at(45))).toBeCloseTo(2 / 3);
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
  const pause = { pauseMs: 5 * 60_000, boostMs: 5000 };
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

describe("regionAt", () => {
  const regions = [
    { from: 0, name: "서울 강남구" },
    { from: 0.4, name: "" },
    { from: 0.6, name: "부산 해운대구" },
  ];
  it("간 몫이 들어 있는 구간의 이름을 준다", () => {
    expect(regionAt(regions, 0)).toBe("서울 강남구");
    expect(regionAt(regions, 0.39)).toBe("서울 강남구");
    expect(regionAt(regions, 0.6)).toBe("부산 해운대구");
    expect(regionAt(regions, 1)).toBe("부산 해운대구");
  });
  it("바다 위나 구간이 없으면 undefined다", () => {
    expect(regionAt(regions, 0.5)).toBeUndefined();
    expect(regionAt([], 0.5)).toBeUndefined();
    expect(regionAt(undefined, 0.5)).toBeUndefined();
  });
});

describe("labelAway", () => {
  const seoul = { lat: 37.5, lng: 127 };
  const busan = { lat: 35.1, lng: 129 };
  it("상대가 앞에 있으면 온 쪽(북서)으로 띄운다", () => {
    const away = labelAway(seoul, busan, 0.4, 0.6);
    expect(away.x).toBeLessThan(0);
    expect(away.y).toBeLessThan(0);
    expect(Math.hypot(away.x, away.y)).toBeCloseTo(1);
  });
  it("상대를 지나쳤으면 가는 쪽(남동)으로 띄운다", () => {
    const away = labelAway(seoul, busan, 0.6, 0.4);
    expect(away.x).toBeGreaterThan(0);
    expect(away.y).toBeGreaterThan(0);
  });
  it("출발지와 도착지가 같으면 위로 띄운다", () => {
    expect(labelAway(seoul, seoul, 0, 0)).toEqual({ x: 0, y: -1 });
  });
});

describe("rewardRuleText", () => {
  it("보상이 0인 수단을 과/와로 이어 알린다", () => {
    const rewards = TRAVELERS.map(traveler => ({ traveler: traveler.id, points: traveler.id === "rocket" || traveler.id === "light" ? 0 : 10 }));
    expect(rewardRuleText(rewards)).toBe("완주 보상은 수단마다 하루에 한 번 받아요. 로켓과 빛은 완주 보상이 없어요.");
  });

  it("보상을 모르면 하루 한 번 규칙만 쓴다", () => {
    expect(rewardRuleText(undefined)).toBe("완주 보상은 수단마다 하루에 한 번 받아요.");
    expect(rewardRuleText([{ traveler: "light", points: 0 }])).toBe("완주 보상은 수단마다 하루에 한 번 받아요. 빛은 완주 보상이 없어요.");
  });
});

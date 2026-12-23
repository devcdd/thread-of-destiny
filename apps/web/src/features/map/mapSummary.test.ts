import { describe, expect, it } from "vitest";
import type { IFoodItem } from "@/features/foods/api";
import type { IMapFlag } from "./api";
import { comingTripOf, comingTripText, mapSummaryOf } from "./mapSummary";

const flag = (id: string, extra: Partial<IMapFlag> = {}): IMapFlag => ({ id, name: id, address: "", lat: 37.5665, lng: 126.978, mine: true, ...extra });

const food = (name: string, lat: number | null, extra: Partial<IFoodItem> = {}): IFoodItem => ({
  id: name,
  authorId: "me",
  name,
  memo: "",
  createdAt: "2026-12-01T00:00:00Z",
  eatenOn: "2026-12-01",
  photo: null,
  categories: [],
  place: lat === null ? null : { label: name, address: "", lat, lng: 126.978 },
  ...extra,
});

describe("mapSummaryOf", () => {
  it("깃발과 먹은 곳을 센다", () => {
    expect(mapSummaryOf([flag("a"), flag("b")], [food("스시", 37.5)])).toBe("깃발 2개, 먹은 곳 1곳");
  });

  it("있는 것만 적고 둘 다 없으면 깃발을 꽂아 보라고 권한다", () => {
    expect(mapSummaryOf([flag("a")], [])).toBe("깃발 1개");
    expect(mapSummaryOf([], [food("스시", 37.5)])).toBe("먹은 곳 1곳");
    expect(mapSummaryOf(undefined, [])).toBe("가고 싶은 곳에 깃발을 꽂아요");
  });

  it("뽑은 깃발과 지도에서 뽑은 음식은 세지 않는다", () => {
    expect(mapSummaryOf([flag("a"), flag("b", { hidden: true })], [food("스시", 37.5, { mapHidden: true })])).toBe("깃발 1개");
  });

  it("아직 안 먹었거나 장소가 없는 음식은 세지 않는다", () => {
    expect(mapSummaryOf([], [food("우동", 37.5, { eatenOn: null }), food("김밥", null)])).toBe("가고 싶은 곳에 깃발을 꽂아요");
  });

  it("한 가게에서 먹은 음식이 여럿이면 한 곳으로 센다", () => {
    expect(mapSummaryOf([], [food("스시", 37.5), food("우동", 37.50001), food("밀면", 35.1)])).toBe("먹은 곳 2곳");
  });
});

describe("comingTripOf", () => {
  const now = Date.parse("2026-12-23T12:00:00Z");
  const trip = (fromMe: boolean, arrivesAt: string) => ({ fromMe, arrivesAt });

  it("상대가 보냈고 아직 닿지 않은 것만 찾는다", () => {
    const coming = trip(false, "2026-12-23T12:00:01Z");
    expect(comingTripOf([trip(true, "2026-12-23T13:00:00Z"), coming], now)).toBe(coming);
    expect(comingTripOf([trip(true, "2026-12-23T13:00:00Z"), trip(false, "2026-12-23T12:00:00Z")], now)).toBeUndefined();
  });

  it("수단 이름에 조사를 맞춘다", () => {
    expect(comingTripText({ traveler: "rabbit" }, "도윤")).toBe("도윤님의 토끼가 오는 중이에요");
    expect(comingTripText({ traveler: "light" }, "도윤")).toBe("도윤님의 빛이 오는 중이에요");
  });
});

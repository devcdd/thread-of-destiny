import { describe, expect, it } from "vitest";
import type { ISchedule } from "@/features/calendar/api";
import type { IFoodItem } from "@/features/foods/api";
import type { IMapFlag } from "./api";
import { hasPlaceMarks, placeMarksOf } from "./placeMarks";

const flag = (id: string, lat: number, lng: number, extra: Partial<IMapFlag> = {}): IMapFlag => ({ id, name: id, address: "", lat, lng, mine: true, ...extra });

const food = (id: string, place: IFoodItem["place"], bucket?: IFoodItem["bucket"], extra: Partial<IFoodItem> = {}): IFoodItem => ({
  id,
  authorId: "me",
  name: id,
  memo: "",
  createdAt: "2026-12-01T00:00:00Z",
  eatenOn: null,
  photo: null,
  categories: [],
  place,
  bucket,
  ...extra,
});

const schedule = (id: string, place: { label: string; address: string; lat: number; lng: number } | null, extra: { mapHidden?: boolean } = {}): ISchedule => ({
  id,
  authorId: "me",
  title: id,
  startsOn: "2026-12-24",
  endsOn: "2026-12-24",
  startTime: null,
  endTime: null,
  location: place?.label ?? "",
  places: place ? [{ id: `${id}-p`, ...place, ...extra }] : [],
  memo: "",
  together: true,
  remindMinutes: null,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
});

const spot = (lat: number, lng: number) => ({ label: "가게", address: "", lat, lng });
const here = { lat: 37.5665, lng: 126.978 };

describe("placeMarksOf", () => {
  it("같은 자리의 깃발, 일정, 먹도감 음식을 종류별로 센다", () => {
    const marks = placeMarksOf(here, {
      flags: [flag("깃발", 37.5665, 126.978), flag("옆 깃발", 37.56651, 126.978)],
      foods: [food("스시", spot(37.5665, 126.978)), food("라멘", null)],
      schedules: [schedule("데이트", spot(37.5665, 126.978)), schedule("장소 없는 일정", null)],
    });
    expect(marks).toEqual({ flags: 2, schedules: 1, foods: 1, plays: 0, buckets: 0, isPulled: false });
    expect(hasPlaceMarks(marks)).toBe(true);
  });

  it("장소가 여럿인 일정은 이 자리에 있는 장소가 몇이든 한 번 센다", () => {
    const trip: ISchedule = {
      ...schedule("여행", spot(37.5665, 126.978)),
      places: [
        { id: "a", ...spot(37.5665, 126.978) },
        { id: "b", ...spot(37.56651, 126.978) },
        { id: "c", ...spot(35.16, 129.16) },
      ],
    };
    expect(placeMarksOf(here, { flags: [], foods: [], schedules: [trip] }).schedules).toBe(1);
    expect(placeMarksOf({ lat: 35.16, lng: 129.16 }, { flags: [], foods: [], schedules: [trip] }).schedules).toBe(1);
  });

  it("지도에서 뽑아 숨긴 깃발과 일정도 센다", () => {
    const marks = placeMarksOf(here, {
      flags: [flag("숨긴 깃발", 37.5665, 126.978, { hidden: true })],
      foods: [],
      schedules: [schedule("뽑은 일정", spot(37.5665, 126.978), { mapHidden: true })],
    });
    expect(marks).toEqual({ flags: 1, schedules: 1, foods: 0, plays: 0, buckets: 0, isPulled: true });
  });

  it("뽑아 둔 것만 있는 자리만 뽑아 둔 곳으로 알린다", () => {
    const pulledFood = food("뽑은 음식", spot(37.5665, 126.978), null, { mapHidden: true });
    expect(placeMarksOf(here, { flags: [], foods: [pulledFood], schedules: [] }).isPulled).toBe(true);
    // 보이는 것이 하나라도 같이 있으면 지도에 그 자리가 떠 있어서 등록한 곳으로 둔다.
    expect(placeMarksOf(here, { flags: [flag("깃발", 37.5665, 126.978)], foods: [pulledFood], schedules: [] }).isPulled).toBe(false);
    expect(placeMarksOf(here, { flags: [], foods: [pulledFood], schedules: [schedule("데이트", spot(37.5665, 126.978))] }).isPulled).toBe(false);
    expect(placeMarksOf(here, { flags: [], foods: [], schedules: [] }).isPulled).toBe(false);
  });

  it("옆 가게만큼 떨어진 것은 뺀다", () => {
    // 위도 0.0003도는 33m쯤이다.
    const marks = placeMarksOf(here, {
      flags: [flag("깃발", 37.5668, 126.978)],
      foods: [food("스시", spot(37.5668, 126.978))],
      schedules: [schedule("데이트", spot(37.5668, 126.978))],
    });
    expect(hasPlaceMarks(marks)).toBe(false);
  });

  it("깃발과 음식에 이은 버킷리스트를 한 번씩만 센다", () => {
    const sushi = { id: "b1", title: "일본에서 스시 먹기" };
    const tokyo = { id: "b2", title: "도쿄 가기" };
    const marks = placeMarksOf(here, {
      flags: [flag("시부야", 37.5665, 126.978, { buckets: [tokyo, sushi] })],
      foods: [food("스시", spot(37.5665, 126.978), sushi), food("초밥", spot(37.5665, 126.978), sushi), food("우동", spot(37.5665, 126.978), null)],
      schedules: [],
    });
    expect(marks.buckets).toBe(2);
  });
});

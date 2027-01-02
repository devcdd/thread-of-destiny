import { describe, expect, it } from "vitest";
import type { IMapFlag, TFlagMark } from "./api";
import type { ISchedule } from "@/features/calendar/api";
import { autoVisitedBy, groupMapPlaces, groupPulledPlaces, isPlaceDone, isPlaceRevisited, placeAt, placedSchedulesOf, placeIdsOf, placeName, placeOf, placeRatingOf, plantedFlagOf, pulledSchedulesOf, recentFirst, shownMarksOf, toggledMarks, type TPlacedFood, type TPlacedPlay, type TPlacedSchedule } from "./mapPlaces";

const flag = (id: string, lat: number, lng: number, extra: Partial<IMapFlag> = {}): IMapFlag => ({ id, name: id, address: "", lat, lng, mine: true, ...extra });

const food = (id: string, lat: number, lng: number, extra: Partial<TPlacedFood> = {}): TPlacedFood => ({
  id,
  authorId: "me",
  name: id,
  memo: "",
  createdAt: "2026-12-01T00:00:00Z",
  eatenOn: null,
  photo: null,
  categories: [],
  place: { label: `${id} 가게`, address: "어딘가", lat, lng },
  ...extra,
});

const schedule = (id: string, lat: number, lng: number): TPlacedSchedule => ({
  id,
  authorId: "me",
  title: id,
  startsOn: "2026-12-24",
  endsOn: "2026-12-24",
  startTime: null,
  endTime: null,
  location: `${id} 장소`,
  places: [{ id: `${id}-p`, label: `${id} 장소`, address: "어딘가", lat, lng }],
  placeId: `${id}-p`,
  place: { label: `${id} 장소`, address: "어딘가", lat, lng },
  memo: "",
  together: true,
  remindMinutes: null,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
});

const play = (id: string, lat: number, lng: number, extra: Partial<TPlacedPlay> = {}): TPlacedPlay => ({
  id,
  authorId: "me",
  title: id,
  category: "movie",
  memo: "",
  seenOn: null,
  createdAt: "2026-12-01T00:00:00Z",
  poster: null,
  place: { label: `${id} 극장`, address: "어딘가", lat, lng },
  ...extra,
});

describe("placeRatingOf", () => {
  const at = [37.5665, 126.978] as const;
  const ratingAt = (...foods: TPlacedFood[]) => placeRatingOf(groupMapPlaces([], foods, [], [])[0]!);

  it("그 자리에서 먹은 음식들의 별점을 평균 낸다", () => {
    expect(ratingAt(food("a", ...at, { eatenOn: "2026-12-01", rating: 4.5 }), food("b", ...at, { eatenOn: "2026-12-02", rating: 3.5 }), food("c", ...at, { eatenOn: "2026-12-03", rating: null }))).toBe(4);
  });

  it("안 매겼거나 먹을 음식으로 되돌린 것뿐이면 없다", () => {
    expect(ratingAt(food("a", ...at, { eatenOn: "2026-12-01" }), food("b", ...at, { rating: 5 }))).toBeUndefined();
  });

  it("상대만 매긴 별점은 평균에서 빼고, 그런 것뿐이면 가린 것으로 본다", () => {
    const locked = food("a", ...at, { eatenOn: "2026-12-01", rating: null, ratingLocked: true });
    expect(ratingAt(locked)).toBe("locked");
    expect(ratingAt(locked, food("b", ...at, { eatenOn: "2026-12-02", rating: 3.2 }))).toBe(3.2);
    expect(ratingAt({ ...locked, eatenOn: null })).toBeUndefined();
  });
});

describe("놀도감 작품", () => {
  const at = [37.5665, 126.978] as const;

  it("같은 자리의 깃발이나 음식에 붙고, 붙일 자리가 없으면 새 자리가 된다", () => {
    const places = groupMapPlaces([flag("f1", ...at)], [], [schedule("관람", ...at)], [play("호프", ...at), play("부산행", 35.1689, 129.1295)]);
    expect(places.map(place => [place.key, place.plays.map(each => each.id), place.schedules.length])).toEqual([
      ["flag-f1", ["호프"], 1],
      ["play-부산행", ["부산행"], 0],
    ]);
    expect(placeName(places[1]!)).toBe("부산행 극장");
    expect(placeIdsOf(places[0]!)).toEqual({ flagId: "f1", foodIds: [], playIds: ["호프"], schedulePlaceIds: ["관람-p"] });
  });

  it("본 작품이 있는 자리는 갔던 곳이고, 다른 날 두 번 봤으면 여러 번 간 곳이다", () => {
    const [wished] = groupMapPlaces([], [], [], [play("호프", ...at)]);
    const [seen] = groupMapPlaces([], [], [], [play("호프", ...at, { seenOn: "2026-12-01" }), play("어벤져스", ...at, { seenOn: "2026-12-08" })]);
    expect(autoVisitedBy(wished!)).toBeUndefined();
    expect(autoVisitedBy(seen!)).toBe("play");
    expect(isPlaceRevisited(seen!, "2026-12-23")).toBe(true);
  });

  it("뽑은 작품은 뽑아 둔 자리로 묶는다", () => {
    const [pulled] = groupPulledPlaces([], [], [], [], [play("호프", ...at, { mapHidden: true })]);
    expect(pulled).toMatchObject({ key: "play-호프", isPulled: true });
  });
});

describe("placedSchedulesOf", () => {
  it("장소가 여럿인 일정은 좌표 있는 장소마다 펼치고, 글로만 적은 장소와 뽑은 장소는 뺀다", () => {
    const trip: ISchedule = {
      ...schedule("여행", 0, 0),
      places: [
        { id: "a", label: "공항", address: "", lat: 37.46, lng: 126.44 },
        { id: "b", label: "친구 집", address: "", lat: null, lng: null },
        { id: "c", label: "해변", address: "", lat: 35.16, lng: 129.16 },
        { id: "d", label: "뽑은 곳", address: "", lat: 35.1, lng: 129.1, mapHidden: true },
      ],
    };
    expect(placedSchedulesOf([trip]).map(each => [each.placeId, each.place.label])).toEqual([
      ["a", "공항"],
      ["c", "해변"],
    ]);
    expect(placedSchedulesOf([trip], { withHidden: true }).map(each => each.placeId)).toEqual(["a", "c", "d"]);
    expect(pulledSchedulesOf([trip]).map(each => each.placeId)).toEqual(["d"]);
  });

  it("놀도감에 본 날을 적어 생긴 일정은 작품이 이미 떠서 펼치지 않는다", () => {
    expect(placedSchedulesOf([{ ...schedule("모네 전", 37.48, 127.01), fromSeen: true }], { withHidden: true })).toEqual([]);
  });
});

describe("groupPulledPlaces", () => {
  const seoul = [37.5665, 126.978] as const;
  const busan = [35.1689, 129.1295] as const;

  it("뽑아 둔 깃발과 음식, 일정 장소를 한자리로 묶고 뽑아 둔 자리로 표시한다", () => {
    const link = { id: "b1", title: "남산 가기" };
    const pulled = groupPulledPlaces([], [flag("f1", ...seoul, { hidden: true, buckets: [link] })], [food("스시", ...seoul, { mapHidden: true })], [schedule("저녁", ...busan)]);
    expect(pulled.map(place => [place.key, place.isPulled])).toEqual([
      ["flag-f1", true],
      ["schedule-저녁-p", true],
    ]);
    expect(pulled[0]?.foods.map(each => each.id)).toEqual(["스시"]);
    expect(pulled[0]?.buckets).toEqual([link]);
  });

  it("지도에 보이는 자리와 한자리인 것은 뺀다", () => {
    const shown = groupMapPlaces([flag("보이는 깃발", ...seoul)], []);
    const pulled = groupPulledPlaces(shown, [], [food("스시", ...seoul, { mapHidden: true }), food("밀면", ...busan, { mapHidden: true })], []);
    expect(pulled.map(place => place.key)).toEqual(["food-밀면"]);
  });

  it("음식만 다시 꽂은 자리여도 뽑아 둔 깃발은 남겨서 다시 꽂을 수 있게 한다", () => {
    const shown = groupMapPlaces([], [food("스시", ...seoul)]);
    const pulled = groupPulledPlaces(shown, [flag("첫 데이트", ...seoul, { hidden: true, memo: "창가 자리" })], [food("우동", ...seoul, { mapHidden: true })], []);
    expect(pulled.map(place => place.key)).toEqual(["flag-첫 데이트"]);
    expect(pulled[0]?.flag?.memo).toBe("창가 자리");
  });

  it("고른 곳에서는 보이는 자리를 먼저 찾고, 없을 때만 뽑아 둔 자리를 준다", () => {
    const shown = groupMapPlaces([flag("보이는 깃발", ...seoul)], []);
    const pulled = groupPulledPlaces(shown, [flag("뽑은 깃발", ...busan, { hidden: true })], [], []);
    expect(placeAt({ lat: seoul[0], lng: seoul[1] }, shown, pulled)?.key).toBe("flag-보이는 깃발");
    expect(placeAt({ lat: busan[0], lng: busan[1] }, shown, pulled)).toMatchObject({ key: "flag-뽑은 깃발", isPulled: true });
    expect(placeAt({ lat: 33.5, lng: 126.5 }, shown, pulled)).toBeUndefined();
  });
});

describe("groupMapPlaces", () => {
  it("일정은 같은 자리의 깃발에 붙고, 붙을 자리가 없으면 일정만의 자리가 된다", () => {
    const places = groupMapPlaces([flag("f1", 37.5665, 126.978)], [], [schedule("저녁", 37.5665, 126.978), schedule("여행", 35.1689, 129.1295)]);
    expect(places.map(place => place.key)).toEqual(["flag-f1", "schedule-여행-p"]);
    expect(places[0]?.schedules.map(each => each.id)).toEqual(["저녁"]);
    expect(placeName(places[1]!)).toBe("여행 장소");
  });

  it("같은 자리의 깃발과 음식들을 한 자리로 묶는다", () => {
    const places = groupMapPlaces([flag("f1", 37.5665, 126.978)], [food("스시", 37.5665, 126.978), food("우동", 37.56651, 126.978)]);
    expect(places).toHaveLength(1);
    expect(places[0]?.key).toBe("flag-f1");
    expect(places[0]?.foods.map(each => each.id)).toEqual(["스시", "우동"]);
  });

  it("옆 가게만큼 떨어지면 따로 둔다", () => {
    // 위도 0.0003도는 33m쯤이다.
    const places = groupMapPlaces([flag("f1", 37.5665, 126.978)], [food("스시", 37.5668, 126.978)]);
    expect(places.map(place => place.key)).toEqual(["flag-f1", "food-스시"]);
  });

  it("깃발이 여럿이면 음식을 가장 가까운 깃발에 붙인다", () => {
    const places = groupMapPlaces([flag("far", 37.5666, 126.978), flag("near", 37.5665, 126.978)], [food("스시", 37.5665, 126.978)]);
    expect(places.find(place => place.key === "flag-near")?.foods).toHaveLength(1);
    expect(places.find(place => place.key === "flag-far")?.foods).toHaveLength(0);
  });

  it("깃발 없이 같은 가게에 담은 음식들은 첫 음식의 자리에 모인다", () => {
    const places = groupMapPlaces([], [food("스시", 37.5665, 126.978), food("우동", 37.5665, 126.978)]);
    expect(places).toHaveLength(1);
    expect(places[0]?.key).toBe("food-스시");
    expect(placeName(places[0]!)).toBe("스시 가게");
    expect(placeOf(places[0]!)).toEqual({ label: "스시 가게", address: "어딘가", lat: 37.5665, lng: 126.978 });
  });

  it("깃발과 음식에 이은 버킷리스트를 겹치지 않게 모은다", () => {
    const link = { id: "b1", title: "소금빵 먹기" };
    const [place] = groupMapPlaces([flag("f1", 37.5665, 126.978, { buckets: [link, { id: "b3", title: "커피 마시기" }] })], [food("소금빵", 37.5665, 126.978, { bucket: link }), food("라떼", 37.5665, 126.978, { bucket: { id: "b2", title: "라떼 마시기" } })]);
    expect(place?.buckets.map(bucket => bucket.id)).toEqual(["b1", "b3", "b2"]);
  });
});

describe("recentFirst", () => {
  it("깃발, 음식, 일정 가운데 가장 나중에 더한 것으로 최근 자리부터 놓는다", () => {
    const flags = [
      flag("오래된 깃발", 37.1, 127, { createdAt: "2026-12-02T00:00:00Z" }),
      flag("음식을 새로 추가한 깃발", 37.2, 127, { createdAt: "2026-12-01T00:00:00Z" }),
      flag("방금 꽂은 깃발", 37.3, 127, { createdAt: "2026-12-05T09:30:00+09:00" }),
    ];
    const foods = [food("새 음식", 37.2, 127, { createdAt: "2026-12-05T00:00:00Z" }), food("옛 음식", 37.4, 127, { createdAt: "2026-11-30T00:00:00Z" })];
    const places = groupMapPlaces(flags, foods, [schedule("일정", 37.5, 127)]);
    expect(recentFirst(places).map(placeName)).toEqual(["방금 꽂은 깃발", "음식을 새로 추가한 깃발", "오래된 깃발", "일정 장소", "옛 음식 가게"]);
    expect(places[0]?.flag?.name).toBe("오래된 깃발");
  });

  it("꽂은 시각을 보내지 않는 예전 서버의 깃발은 온 순서대로 둔다", () => {
    expect(recentFirst(groupMapPlaces([flag("가", 37.1, 127), flag("나", 37.2, 127)], [])).map(placeName)).toEqual(["가", "나"]);
  });
});

describe("isPlaceDone", () => {
  it("갔던 곳 깃발이거나 같이 먹은 음식이 있으면 다녀온 자리다", () => {
    const [visited] = groupMapPlaces([flag("f1", 37.5665, 126.978, { marks: ["visited"] })], []);
    const [eaten] = groupMapPlaces([], [food("스시", 37.5665, 126.978, { eatenOn: "2026-12-01" })]);
    const [wished] = groupMapPlaces([flag("f2", 37.5665, 126.978, { marks: ["star"] })], [food("우동", 37.5665, 126.978)]);
    expect(isPlaceDone(visited!)).toBe(true);
    expect(isPlaceDone(eaten!)).toBe(true);
    expect(isPlaceDone(wished!)).toBe(false);
  });

  it("이은 버킷리스트를 체크한 자리도 다녀온 자리고, 체크를 풀면 돌아온다", () => {
    const at = [37.5665, 126.978] as const;
    const [checked] = groupMapPlaces([flag("f1", ...at, { marks: ["star"], buckets: [{ id: "b0", title: "남산 걷기", done: false }, { id: "b1", title: "남산 가기", done: true }] })], []);
    const [open] = groupMapPlaces([flag("f2", ...at, { buckets: [{ id: "b2", title: "한강 가기", done: false }, { id: "b4", title: "한강 라면", done: false }] })], []);
    const [viaFood] = groupMapPlaces([], [food("스시", ...at, { bucket: { id: "b3", title: "스시 먹기", done: true } })]);
    expect(isPlaceDone(checked!)).toBe(true);
    expect(autoVisitedBy(checked!)).toBe("bucket");
    expect(shownMarksOf(checked!)).toEqual(["visited", "star"]);
    expect(isPlaceDone(open!)).toBe(false);
    expect(isPlaceDone(viaFood!)).toBe(true);
  });
});

describe("isPlaceRevisited", () => {
  const today = "2026-12-22";
  const at = [37.5665, 126.978] as const;
  const past = (id: string, startsOn: string, endsOn = startsOn, extra: Partial<TPlacedSchedule> = {}) => ({ ...schedule(id, ...at), startsOn, endsOn, ...extra });
  const isRevisited = (marks: TFlagMark[], foods: TPlacedFood[], schedules: TPlacedSchedule[]) =>
    isPlaceRevisited(groupMapPlaces([flag("f1", ...at, { marks })], foods, schedules)[0]!, today);

  it("서로 다른 날에 같이 먹었거나 함께하는 일정이 지났으면 여러 번 간 자리다", () => {
    expect(isRevisited([], [food("스시", ...at, { eatenOn: "2026-12-01" }), food("우동", ...at, { eatenOn: "2026-12-08" })], [])).toBe(true);
    expect(isRevisited([], [food("스시", ...at, { eatenOn: "2026-12-01" })], [past("저녁", "2026-12-08")])).toBe(true);
    expect(isRevisited(["visited"], [], [past("전시", "2026-12-01"), past("공연", "2026-12-08")])).toBe(true);
  });

  it("같은 날이거나 한 여행 안의 기록은 한 번 간 것으로 친다", () => {
    expect(isRevisited([], [food("스시", ...at, { eatenOn: "2026-12-01" }), food("우동", ...at, { eatenOn: "2026-12-01" })], [past("저녁", "2026-12-01")])).toBe(false);
    expect(isRevisited([], [food("스시", ...at, { eatenOn: "2026-12-03" }), food("우동", ...at, { eatenOn: "2026-12-04" })], [past("여행", "2026-12-02", "2026-12-05")])).toBe(false);
  });

  it("다녀온 자리가 아니거나, 남은 일정과 한 사람의 일정뿐이면 세지 않는다", () => {
    expect(isRevisited([], [], [past("전시", "2026-12-01"), past("공연", "2026-12-08")])).toBe(false);
    expect(isRevisited(["visited"], [], [past("전시", "2026-12-01"), past("공연", "2026-12-24")])).toBe(false);
    expect(isRevisited(["visited"], [], [past("전시", "2026-12-01"), past("운동", "2026-12-08", "2026-12-08", { together: false })])).toBe(false);
  });
});

describe("shownMarksOf", () => {
  it("다녀온 자리에는 깃발에 달지 않은 갔던 곳 표시를 순서에 맞게 더한다", () => {
    const [eaten] = groupMapPlaces([flag("f1", 37.5665, 126.978, { marks: ["star", "heart"] })], [food("스시", 37.5665, 126.978, { eatenOn: "2026-12-01" })]);
    const [plain] = groupMapPlaces([flag("f2", 37.5665, 126.978, { marks: ["heart"] })], []);
    const [foodOnly] = groupMapPlaces([], [food("우동", 37.5665, 126.978, { eatenOn: "2026-12-01" })]);
    expect(shownMarksOf(eaten!)).toEqual(["visited", "star", "heart"]);
    expect(autoVisitedBy(eaten!)).toBe("food");
    expect(shownMarksOf(plain!)).toEqual(["heart"]);
    expect(autoVisitedBy(plain!)).toBeUndefined();
    expect(shownMarksOf(foodOnly!)).toEqual(["visited"]);
  });
});

describe("plantedFlagOf", () => {
  const flags = [flag("다시 띄운 깃발", 37.5512, 126.9882), flag("상대 깃발", 37.52, 126.93, { mine: false }), flag("나중에 꽂은 내 깃발", 35.1689, 129.1295)];

  it("다시 띄운 깃발이 꽂은 순서의 마지막이 아니어도 서버가 알려 준 깃발을 고른다", () => {
    expect(plantedFlagOf({ flagId: "다시 띄운 깃발", flags })?.id).toBe("다시 띄운 깃발");
    expect(plantedFlagOf({ flagId: "없는 깃발", flags })).toBeUndefined();
  });

  it("flagId를 보내지 않는 예전 서버의 답에서는 마지막 내 깃발을 고른다", () => {
    expect(plantedFlagOf({ flags })?.id).toBe("나중에 꽂은 내 깃발");
  });
});

describe("toggledMarks", () => {
  it("단 표시는 떼고 안 단 표시는 순서에 맞게 단다", () => {
    expect(toggledMarks(["heart"], "visited")).toEqual(["visited", "heart"]);
    expect(toggledMarks(["visited", "heart"], "visited")).toEqual(["heart"]);
  });
});

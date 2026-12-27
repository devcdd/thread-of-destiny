import { describe, expect, it } from "vitest";
import type { IFoodItem } from "./api";
import {
  arrangeFoods,
  bucketToCheckWith,
  checkedLabel,
  cleanFoodName,
  countFoodCategories,
  countFoods,
  eatenDaysOf,
  filterFoodsByCategories,
  findFoodNamed,
  foodCategoryOptions,
  foodFilterLabel,
  foodsCaption,
  formatCardDay,
  formatDayInSentence,
  formatEatenDay,
  formatFoodNo,
  hasFoodCategoryNamed,
  linkedBucketLabel,
  matchesFoodFilter,
  numberFoods,
  buildReel,
  REEL_LENGTH,
  REEL_START_INDEX,
  REEL_WINNER_INDEX,
  reelOffset,
  searchFoods,
  suggestFoods,
  toggleFoodCategory,
  withDaysChanged,
} from "./foods";

const food = (name: string, eatenOn: string | null): IFoodItem => ({
  id: name,
  authorId: "a",
  name,
  memo: "",
  createdAt: "2026-12-08T00:00:00Z",
  eatenOn,
  photo: null,
  categories: [],
  place: null,
});

const foods = [food("마라탕", "2026-12-01"), food("훠궈", null), food("소금빵", "2026-12-05")];

describe("numberFoods", () => {
  it("담은 순서대로 1부터 번호를 붙인다", () => {
    expect(numberFoods(foods).map(item => [item.no, item.name])).toEqual([
      [1, "마라탕"],
      [2, "훠궈"],
      [3, "소금빵"],
    ]);
  });

  it("서버가 준 번호가 있으면 지운 번호를 비워 두고 그대로 쓴다", () => {
    const kept = [{ ...food("마라탕", null), no: 1 }, { ...food("소금빵", null), no: 3 }];
    expect(numberFoods(kept).map(item => item.no)).toEqual([1, 3]);
  });
});

describe("foodFilterLabel", () => {
  it("켠 거르기를 붙여서 읽는다", () => {
    expect(foodFilterLabel(["uneaten"], [])).toBe("먹을 음식");
    expect(foodFilterLabel(["eaten"], ["한식", "중식"])).toBe("먹은 한식, 중식");
    expect(foodFilterLabel([], ["한식"])).toBe("한식");
  });
});

describe("countFoods", () => {
  it("먹은 음식과 먹을 음식을 센다", () => {
    expect(countFoods(foods)).toEqual({ total: 3, eaten: 2, wish: 1 });
    expect(countFoods([])).toEqual({ total: 0, eaten: 0, wish: 0 });
  });
});

describe("foodsCaption", () => {
  it("올해 같이 먹은 수와 먹을 음식 수를 적는다", () => {
    expect(foodsCaption(foods, "2026-12-08")).toBe("올해는 2개를 같이 먹었고, 먹을 음식이 1개 남았어요.");
  });

  it("해가 바뀌어 올해 먹은 것이 없으면 0개라고 적지 않는다", () => {
    expect(foodsCaption(foods, "2027-01-01")).toBe("먹을 음식이 1개 남았어요.");
  });

  it("지난해에도 먹고 올해 또 먹은 음식은 올해 것으로도 센다", () => {
    const again = { ...food("마라탕", "2027-01-02"), eatenDays: ["2027-01-02", "2026-12-01"].map(day => ({ day, by: null, at: null })) };
    expect(foodsCaption([again, food("훠궈", null)], "2027-02-01")).toBe("올해는 1개를 같이 먹었고, 먹을 음식이 1개 남았어요.");
    expect(foodsCaption([again, food("훠궈", null)], "2026-12-31")).toBe("올해는 1개를 같이 먹었고, 먹을 음식이 1개 남았어요.");
  });

  it("먹을 음식이 없으면 새로 추가하자고 한다", () => {
    expect(foodsCaption([food("마라탕", "2026-12-01")], "2026-12-08")).toBe("먹을 음식을 모두 먹었어요. 새로 추가해 볼까요?");
  });
});

describe("formatFoodNo", () => {
  it("세 자리로 맞춘다", () => {
    expect(formatFoodNo(7)).toBe("No.007");
    expect(formatFoodNo(1234)).toBe("No.1234");
  });
});

describe("formatEatenDay", () => {
  it("올해가 아니면 연도를 두 자리로 붙인다", () => {
    expect(formatEatenDay("2026-12-03", "2026-12-08")).toBe("12월 3일");
    expect(formatEatenDay("2025-11-30", "2026-12-08")).toBe("25년 11월 30일");
  });
});

describe("formatCardDay", () => {
  it("지난해 날짜는 카드에 다 들어가게 점으로 줄여 쓴다", () => {
    expect(formatCardDay("2026-12-23", "2026-12-23")).toBe("12월 23일");
    const shown = (day: string) => formatCardDay(day, "2027-01-01").replace("\u200b", "");
    expect(shown("2026-12-23")).toBe("26.12.23");
    expect(shown("2009-04-03")).toBe("09.4.3");
  });
});

describe("formatDayInSentence", () => {
  it("오늘은 오늘이라고 부른다", () => {
    expect(formatDayInSentence("2026-12-23", "2026-12-23")).toBe("오늘");
    expect(formatDayInSentence("2026-12-07", "2026-12-23")).toBe("12월 7일에");
  });
});

describe("withDaysChanged", () => {
  const by = (day: string) => ({ day, by: "me", at: `${day}T12:00:00Z` });
  const eaten = { ...food("마라탕", "2026-12-03"), eatenDays: [by("2026-12-03"), by("2026-10-29")] };
  const daysOf = (item: IFoodItem) => [item.eatenOn, ...(item.eatenDays ?? []).map(each => each.day)];

  it("더한 날을 최근 것부터 끼워 넣고 eatenOn을 가장 최근 날로 맞춘다", () => {
    expect(daysOf(withDaysChanged(eaten, { kind: "add", day: "2026-11-02" }))).toEqual(["2026-12-03", "2026-12-03", "2026-11-02", "2026-10-29"]);
    expect(daysOf(withDaysChanged(eaten, { kind: "add", day: "2026-12-23" }))[0]).toBe("2026-12-23");
  });

  it("이미 있는 날을 더하면 적은 사람까지 그대로 둔다", () => {
    expect(withDaysChanged(eaten, { kind: "add", day: "2026-10-29" }).eatenDays).toEqual(eaten.eatenDays);
  });

  it("빼거나 모두 지우면 남은 날로 맞추고, 되돌리면 지우기 전과 같다", () => {
    expect(daysOf(withDaysChanged(eaten, { kind: "remove", day: "2026-12-03" }))).toEqual(["2026-10-29", "2026-10-29"]);
    const cleared = withDaysChanged(eaten, { kind: "clear", days: ["2026-12-03", "2026-10-29"] });
    expect(daysOf(cleared)).toEqual([null]);
    expect(withDaysChanged(cleared, { kind: "restore", days: eaten.eatenDays })).toEqual(eaten);
  });

  it("먹은 날을 하나만 보내는 예전 서버면 그 하나로 본다", () => {
    expect(eatenDaysOf(food("마라탕", "2026-12-03"))).toEqual([{ day: "2026-12-03", by: null, at: null }]);
    expect(eatenDaysOf(food("마라탕", null))).toEqual([]);
  });
});

describe("checkedLabel", () => {
  const me = { user: { id: "me" }, partner: { nickname: "서연" }, today: "2026-12-23" };

  it("누가 언제 적었는지 한국 시간으로 말한다", () => {
    expect(checkedLabel({ by: "me", at: "2026-12-22T15:30:00Z" }, me)).toBe("내가 12월 23일에 체크");
    expect(checkedLabel({ by: "partner", at: "2025-12-22T03:00:00Z" }, me)).toBe("서연이 25년 12월 22일에 체크");
  });

  it("바로 옆에 보이는 날 적었으면 날짜를 되풀이하지 않는다", () => {
    expect(checkedLabel({ by: "me", at: "2026-12-22T15:30:00Z" }, me, "2026-12-23")).toBe("내가 체크");
    expect(checkedLabel({ by: "me", at: "2026-12-22T15:30:00Z" }, me, "2026-12-20")).toBe("내가 12월 23일에 체크");
  });

  it("누가 적었는지 남기기 전의 날에는 붙이지 않는다", () => {
    expect(checkedLabel({ by: null, at: null }, me)).toBeUndefined();
    expect(checkedLabel(undefined, me)).toBeUndefined();
  });
});

describe("findFoodNamed", () => {
  const withEnglish = [...foods, food("Egg Tart", null)];

  it("띄어쓰기와 영문 대소문자가 달라도 같은 이름으로 본다", () => {
    expect(findFoodNamed(withEnglish, "  마라탕 ")?.id).toBe("마라탕");
    expect(findFoodNamed(withEnglish, "마 라 탕")?.id).toBe("마라탕");
    expect(findFoodNamed(withEnglish, "egg   tart")?.id).toBe("Egg Tart");
    expect(findFoodNamed(withEnglish, "EGGTART")?.id).toBe("Egg Tart");
    expect(findFoodNamed([food("한강 라면", null)], "한강라면")?.id).toBe("한강 라면");
    expect(findFoodNamed(withEnglish, "마라")).toBeUndefined();
    expect(findFoodNamed(withEnglish, "   ")).toBeUndefined();
  });

  it("고치는 중인 음식은 빼고 본다", () => {
    expect(findFoodNamed(withEnglish, "마라탕", "마라탕")).toBeUndefined();
    expect(findFoodNamed(withEnglish, "훠궈", "마라탕")?.id).toBe("훠궈");
  });
});

describe("suggestFoods", () => {
  const items = ["마라샹궈", "닭갈비", "마라탕", "양념 마라탕", "과자", "Egg Tart", "소금빵", "닭"].map(name => food(name, null));
  const names = (name: string, except?: string, limit?: number) => suggestFoods(items, name, except, limit).map(item => item.name);

  it("같은 이름, 그 글자로 시작하는 이름, 글자가 들어 있는 이름 순으로 준다", () => {
    expect(names("마라탕")).toEqual(["마라탕", "양념 마라탕"]);
    expect(names("마라")).toEqual(["마라샹궈", "마라탕", "양념 마라탕"]);
    expect(names("eggt")).toEqual(["Egg Tart"]);
  });

  it("띄어쓰기가 달라도 찾는다", () => {
    expect(names("양념마라 탕")).toEqual(["양념 마라탕", "마라탕"]);
    expect(names("eggtart")).toEqual(["Egg Tart"]);
  });

  it("한글을 조합하는 중에도 찾는다", () => {
    expect(names("ㅁ")).toEqual(["마라샹궈", "마라탕", "양념 마라탕"]);
    expect(names("말")).toEqual(["마라샹궈", "마라탕", "양념 마라탕"]);
    expect(names("마랕")).toEqual(["마라탕", "양념 마라탕"]);
    expect(names("달")).toEqual(["닭갈비", "닭"]);
    expect(names("닭ㄱ")).toEqual(["닭갈비"]);
    expect(names("닭가")).toEqual(["닭갈비"]);
    expect(names("고")).toEqual(["과자"]);
    expect(names("소그")).toEqual(["소금빵"]);
  });

  it("치는 이름 안에 통째로 들어 있는 음식도 준다", () => {
    expect(names("매운 마라탕면")).toEqual(["마라탕"]);
    expect(names("닭")).toEqual(["닭", "닭갈비"]);
  });

  it("고치는 중인 음식은 빼고, 개수를 넘기지 않는다", () => {
    expect(names("마라탕", "마라탕")).toEqual(["양념 마라탕"]);
    expect(names("마", undefined, 2)).toEqual(["마라샹궈", "마라탕"]);
  });

  it("빈 이름이나 맞는 음식이 없으면 비어 있다", () => {
    expect(names("  ")).toEqual([]);
    expect(names("(")).toEqual([]);
    expect(names("떡볶이")).toEqual([]);
  });
});

describe("cleanFoodName", () => {
  it("앞뒤와 사이의 공백을 한 칸으로 줄인다", () => {
    expect(cleanFoodName("  한강   라면\n")).toBe("한강 라면");
  });
});

describe("arrangeFoods", () => {
  const eatenAt = (name: string, day: string, time: string | null) => ({ ...food(name, day), eatenDays: [{ day, time, by: null, at: null }] });
  const items = numberFoods([
    food("소금빵", null),
    eatenAt("저녁 마라탕", "2026-12-20", "19:00"),
    eatenAt("점심 훠궈", "2026-12-20", "12:00"),
    food("떡볶이", null),
    eatenAt("초밥", "2026-12-22", null),
  ]);
  const byDefault = ["떡볶이", "소금빵", "초밥", "저녁 마라탕", "점심 훠궈"];
  const names = (options: Partial<Parameters<typeof arrangeFoods>[1]> = {}, from = items) =>
    arrangeFoods(from, { statuses: [], sort: "default", held: new Map(), ...options }).map(each => each.food.name);

  it("기본순은 먹을 음식을 앞에 두고, 먹은 음식은 최근에 먹은 날과 시각부터 둔다", () => {
    expect(names()).toEqual(byDefault);
  });

  it("추가한 순서로 볼 때는 먹었는지를 가리지 않는다", () => {
    const added = items.map(item => item.name);
    expect(names({ sort: "oldest" })).toEqual(added);
    expect(names({ sort: "newest" })).toEqual(added.toReversed());
  });

  it("고른 기준에 맞는 음식만 남기고 번호는 그대로 둔다", () => {
    expect(names({ statuses: ["eaten"] })).toEqual(["초밥", "저녁 마라탕", "점심 훠궈"]);
    expect(arrangeFoods(items, { statuses: ["uneaten"], sort: "default", held: new Map() }).map(each => each.food.no)).toEqual([4, 1]);
  });

  it("체크를 바꾼 카드는 바꾸기 전 자리를 지키고, 거르기에 안 맞게 돼도 흐리게 남는다", () => {
    const before = items[0]!;
    const checked = items.map(item => (item === before ? { ...item, ...eatenAt("소금빵", "2026-12-23", null) } : item));
    const held = new Map([[before.id, before]]);
    expect(names({ held }, checked)).toEqual(byDefault);
    expect(arrangeFoods(checked, { statuses: ["uneaten"], sort: "default", held }).map(each => [each.food.name, each.isStale])).toEqual([
      ["떡볶이", false],
      ["소금빵", true],
    ]);
    expect(names({ statuses: ["uneaten"] }, checked)).toEqual(["떡볶이"]);
  });
});

describe("searchFoods", () => {
  const items = [food("성수 소금빵", null), { ...food("Pho", null), memo: "을지로 맛집" }];

  it("공백과 대소문자를 가리지 않고 이름과 메모에서 찾는다", () => {
    expect(searchFoods(items, "수소금").map(item => item.name)).toEqual(["성수 소금빵"]);
    expect(searchFoods(items, "pho").map(item => item.name)).toEqual(["Pho"]);
    expect(searchFoods(items, "을지로").map(item => item.name)).toEqual(["Pho"]);
  });

  it("빈 검색어면 그대로 둔다", () => {
    expect(searchFoods(items, "  ")).toHaveLength(2);
  });

  it("뽑기 띠는 뽑힌 음식을 정해진 자리에 두고, 다시 돌릴 때는 앞 결과에서 출발한다", () => {
    const candidates = Array.from({ length: 30 }, (_, i) => i);
    const reel = buildReel(candidates, 17, 3);
    expect(reel).toHaveLength(REEL_LENGTH);
    expect(reel[REEL_WINNER_INDEX]).toBe(17);
    expect(reel[REEL_START_INDEX]).toBe(3);
    expect(reel.every(item => candidates.includes(item))).toBe(true);
    expect(buildReel(["떡볶이"], "떡볶이").every(item => item === "떡볶이")).toBe(true);
  });

  it("뽑기 띠는 오른쪽으로 흘러 뽑힌 카드의 가운데를 보이는 칸 가운데에 맞춘다", () => {
    const [viewport, card, gap] = [300, 88, 8];
    const start = reelOffset(REEL_START_INDEX, viewport, card, gap);
    const end = reelOffset(REEL_WINNER_INDEX, viewport, card, gap);
    expect(end).toBeGreaterThan(start);
    expect(end + REEL_WINNER_INDEX * (card + gap) + card / 2).toBe(viewport / 2);
  });

  const options = foodCategoryOptions([
    { id: "c1", name: "주류" },
    { id: "c2", name: "Snack bar" },
  ]);

  it("직접 추가한 카테고리는 늘 있는 카테고리 뒤에 추가한 순서대로 둔다", () => {
    expect(options.map(each => each.label)).toEqual(["한식", "양식", "중식", "일식", "아시안", "디저트", "주류", "Snack bar"]);
    expect(foodCategoryOptions(undefined)).toHaveLength(6);
  });

  it("카테고리를 켜고 끄면 고른 순서와 상관없이 편집 화면 순서로 두고, 지워진 것은 뺀다", () => {
    expect(toggleFoodCategory(options, ["c1", "dessert"], "korean")).toEqual(["korean", "dessert", "c1"]);
    expect(toggleFoodCategory(options, ["korean", "dessert"], "korean")).toEqual(["dessert"]);
    expect(toggleFoodCategory(options, ["지워진 id"], "c2")).toEqual(["c2"]);
  });

  it("띄어쓰기와 영문 대소문자만 다른 카테고리는 같은 이름으로 보고, 고치는 중인 것은 뺀다", () => {
    expect(hasFoodCategoryNamed(options, "디 저트")).toBe(true);
    expect(hasFoodCategoryNamed(options, "snackBAR")).toBe(true);
    expect(hasFoodCategoryNamed(options, "snackBAR", "c2")).toBe(false);
    expect(hasFoodCategoryNamed(options, "분식")).toBe(false);
  });

  it("카테고리로 거르면 고른 것 중 하나라도 해당하는 음식만 남고, 안 고르면 모두 남으며, 태그마다 단 음식을 센다", () => {
    const items = [
      { ...food("와플", null), categories: ["western", "dessert"] },
      { ...food("짜장면", null), categories: ["chinese"] },
      { ...food("하이볼", null), categories: ["c1", "지워진 id"] },
      food("쌀국수", null),
    ];
    expect(filterFoodsByCategories(items, []).map(item => item.name)).toEqual(["와플", "짜장면", "하이볼", "쌀국수"]);
    expect(filterFoodsByCategories(items, ["dessert", "chinese"]).map(item => item.name)).toEqual(["와플", "짜장면"]);
    expect(filterFoodsByCategories(items, ["c1"]).map(item => item.name)).toEqual(["하이볼"]);
    expect(filterFoodsByCategories(items, ["korean"])).toEqual([]);
    expect(countFoodCategories(options, items)).toEqual({ korean: 0, western: 1, chinese: 1, japanese: 0, asian: 0, dessert: 1, c1: 1, c2: 0 });
  });
});

describe("matchesFoodFilter", () => {
  const eaten = { eatenOn: "2026-12-01" };
  const uneaten = { eatenOn: null };

  it("아무것도 안 골랐으면 모두 남긴다", () => {
    expect([eaten, uneaten].filter(food => matchesFoodFilter(food, []))).toEqual([eaten, uneaten]);
  });

  it("고른 기준에 맞는 음식만 남긴다", () => {
    expect([eaten, uneaten].filter(food => matchesFoodFilter(food, ["eaten"]))).toEqual([eaten]);
    expect([eaten, uneaten].filter(food => matchesFoodFilter(food, ["uneaten"]))).toEqual([uneaten]);
    expect([eaten, uneaten].filter(food => matchesFoodFilter(food, ["eaten", "uneaten"]))).toEqual([eaten, uneaten]);
  });
});

describe("linkedBucketLabel", () => {
  it("이은 버킷리스트를 체크했는지까지 읽어 준다", () => {
    expect(linkedBucketLabel({ id: "b", title: "소금빵 먹기", done: true })).toBe("버킷리스트 소금빵 먹기, 체크함");
    expect(linkedBucketLabel({ id: "b", title: "소금빵 먹기", done: false })).toBe("버킷리스트 소금빵 먹기, 체크 전");
  });

  it("체크했는지를 보내지 않는 예전 서버면 제목만 읽는다", () => {
    expect(linkedBucketLabel({ id: "b", title: "소금빵 먹기" })).toBe("버킷리스트 소금빵 먹기");
  });
});

describe("bucketToCheckWith", () => {
  const open = { id: "b", title: "소금빵 먹기", done: false };

  it("먹을 음식을 먹은 음식으로 바꾸면 체크 전인 이은 버킷리스트를 묻는다", () => {
    expect(bucketToCheckWith(false, { eatenOn: "2026-12-21", bucket: open })).toBe(open);
  });

  it("이미 먹은 음식이었거나 먹을 음식으로 남으면 묻지 않는다", () => {
    expect(bucketToCheckWith(true, { eatenOn: "2026-12-21", bucket: open })).toBeUndefined();
    expect(bucketToCheckWith(false, { eatenOn: null, bucket: open })).toBeUndefined();
  });

  it("이은 버킷리스트가 없거나 이미 체크했으면 묻지 않는다", () => {
    expect(bucketToCheckWith(false, { eatenOn: "2026-12-21", bucket: null })).toBeUndefined();
    expect(bucketToCheckWith(false, { eatenOn: "2026-12-21" })).toBeUndefined();
    expect(bucketToCheckWith(false, { eatenOn: "2026-12-21", bucket: { ...open, done: true } })).toBeUndefined();
  });

  it("체크했는지를 보내지 않는 예전 서버면 묻지 않는다", () => {
    expect(bucketToCheckWith(false, { eatenOn: "2026-12-21", bucket: { id: "b", title: "소금빵 먹기" } })).toBeUndefined();
  });
});

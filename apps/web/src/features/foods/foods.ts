import type { IBucketLink } from "@/features/bucket/api";
import type { IUser } from "@/shared/api/types";
import { formatClock, koreanDayOf } from "@/shared/lib/dates";
import { compareBySort, compareText, type TDexSort } from "@/shared/lib/dexSort";
import { josa, quotedJosa } from "@/shared/lib/josa";
import { removalText } from "@/shared/lib/removalText";
import type { IEatenDay, IFoodCategory, IFoodInput, IFoodItem, TFoodCategory, TFoodDaysChange } from "./api";

export interface INumberedFood extends IFoodItem {
  no: number;
}

/** 먹은 음식의 게시글 주소 */
export const foodPostPath = (id: string) => `/gifts/foods/${id}`;

/** 한 항목만 고쳐서 저장할 때 나머지 항목을 지금 값 그대로 채운다 */
export const foodInputOf = (food: IFoodItem): IFoodInput => {
  const days = eatenDaysOf(food);
  return {
    name: food.name,
    memo: food.memo,
    eatenOn: food.eatenOn,
    eatenDays: days.map(each => each.day),
    eatenTimes: Object.fromEntries(days.flatMap(({ day, time }) => (time ? [[day, time] as const] : []))),
    categories: food.categories,
    place: food.place,
  };
};

/** 게시글에 적는 먹은 날. "12월 31일 오후 7:30 외 2번"처럼 가장 최근 날만 적는다 */
export const eatenDaysCaption = (food: Pick<IFoodItem, "eatenOn" | "eatenDays">, today: string) => {
  const [latest, ...earlier] = eatenDaysOf(food);
  if (!latest) return "";
  return [formatEatenDay(latest.day, today), latest.time && formatClock(latest.time), earlier.length > 0 && `외 ${earlier.length}번`].filter(Boolean).join(" ");
};

/** 지워질 먹은 날. 뒤에 "지워져요"가 온다 */
export const eatenDaysText = (food: Pick<IFoodItem, "eatenOn" | "eatenDays">, today: string) => {
  const days = eatenDaysOf(food);
  return days.length > 3 ? `${days.length}개가 모두` : `${days.map(each => formatEatenDay(each.day, today)).join(", ")}이`;
};

/** 음식을 지우기 전에 묻는 말 */
export const foodRemovalText = (food: IFoodItem) =>
  [
    removalText([food.eatenOn !== null && "먹은 날", food.photo !== null && "사진", food.memo !== "" && "메모", food.place !== null && "장소", Boolean(food.commentCount) && "댓글"]),
    food.bucket && `이은 버킷리스트 ${quotedJosa(food.bucket.title, "은", "는")} 남아요.`,
  ]
    .filter(Boolean)
    .join(" ");

/** 서버가 번호를 보내지 않으면 추가한 순서로 붙인다. 걸러 보는 중에도 바뀌지 않게, 거르기 전의 전체 목록을 넘긴다 */
export const numberFoods = (items: IFoodItem[]): INumberedFood[] => items.map((item, index) => ({ ...item, no: item.no ?? index + 1 }));

/** 같이 먹은 날 모두를 최근 것부터 준다. 예전 서버는 eatenOn 하나만 보낸다 */
export const eatenDaysOf = (food: Pick<IFoodItem, "eatenOn" | "eatenDays">): IEatenDay[] =>
  food.eatenDays ?? (food.eatenOn === null ? [] : [{ day: food.eatenOn, by: null, at: null }]);

/** 서버의 답을 기다리는 동안 카드에 먼저 보일 음식. 새로 더한 날을 적은 사람과 때는 서버가 채운다 */
export const withDaysChanged = (food: IFoodItem, change: TFoodDaysChange): IFoodItem => {
  const kept = change.kind === "clear" ? [] : eatenDaysOf(food).filter(each => change.kind !== "remove" || each.day !== change.day);
  const added = change.kind === "add" ? [{ day: change.day, time: change.time || null, by: null, at: null }] : change.kind === "restore" ? change.days : [];
  const eatenDays = [...kept, ...added.filter(({ day }) => kept.every(each => each.day !== day))].sort((a, b) => (a.day < b.day ? 1 : -1));
  return { ...food, eatenDays, eatenOn: eatenDays[0]?.day ?? null };
};

export interface IFoodCategoryOption {
  id: TFoodCategory;
  label: string;
}

/** 늘 있는 카테고리. 편집 화면에 보이는 순서이고, server/internal/food의 FoodCategories, fixedCategoryNames와 같다 */
export const FOOD_CATEGORIES: IFoodCategoryOption[] = [
  { id: "korean", label: "한식" },
  { id: "western", label: "양식" },
  { id: "chinese", label: "중식" },
  { id: "japanese", label: "일식" },
  { id: "asian", label: "아시안" },
  { id: "dessert", label: "디저트" },
];

/** 고를 수 있는 카테고리. 두 사람이 직접 추가한 것은 늘 있는 카테고리 뒤에 둔다 */
export const foodCategoryOptions = (custom: IFoodCategory[] = []): IFoodCategoryOption[] => [
  ...FOOD_CATEGORIES,
  ...custom.map(({ id, name }) => ({ id, label: name })),
];

/** 고른 카테고리를 켜고 끈다. 순서는 options를 따르고, 그 사이 지워져 options에 없는 것은 뺀다 */
export const toggleFoodCategory = (options: IFoodCategoryOption[], selected: TFoodCategory[], id: TFoodCategory) =>
  options.map(each => each.id).filter(each => (each === id ? !selected.includes(id) : selected.includes(each)));

/** 같은 이름의 카테고리가 이미 있는지. 띄어쓰기와 영문 대소문자만 다르면 같은 이름으로 본다. except는 고치는 중인 카테고리의 id다 */
export const hasFoodCategoryNamed = (options: IFoodCategoryOption[], name: string, except?: TFoodCategory) =>
  options.some(each => each.id !== except && foodNameKey(each.label) === foodNameKey(name));

/** 카테고리를 고르지 않았으면 모두 남기고, 골랐으면 그중 하나라도 해당하는 음식만 남긴다 */
export const filterFoodsByCategories = <T extends IFoodItem>(items: T[], selected: TFoodCategory[]) =>
  selected.length === 0 ? items : items.filter(item => item.categories.some(category => selected.includes(category)));

/** 걸러 보는 칸의 이름. categories는 켠 카테고리의 이름이고, "먹을 음식", "먹은 한식, 중식", "한식"처럼 읽힌다 */
export const foodFilterLabel = (statuses: readonly TFoodEatenFilter[], categories: string[]) => {
  const label = categories.join(", ") || "음식";
  return statuses.length === 1 ? `${statuses[0] === "eaten" ? "먹은" : "먹을"} ${label}` : label;
};

/** 카테고리 태그마다 붙일 개수. 카테고리를 여러 개 단 음식은 그 태그마다 센다 */
export const countFoodCategories = (options: IFoodCategoryOption[], items: IFoodItem[]): Record<TFoodCategory, number> =>
  Object.fromEntries(options.map(({ id }) => [id, items.filter(item => item.categories.includes(id)).length]));

/** 지도와 먹도감에서 거르는 기준. eaten은 같이 먹은 음식, uneaten은 아직 안 먹은 음식이다 */
export const FOOD_EATEN_FILTERS = ["eaten", "uneaten"] as const;

export type TFoodEatenFilter = (typeof FOOD_EATEN_FILTERS)[number];

/** 고른 기준 중 하나에 맞는 음식만 남긴다. 아무것도 안 골랐으면 모두 둔다 */
export const matchesFoodFilter = (food: Pick<IFoodItem, "eatenOn">, filter: readonly TFoodEatenFilter[]) =>
  filter.length === 0 || filter.includes(food.eatenOn ? "eaten" : "uneaten");

/** 체크를 바꾸면 달라지는 값. 거르기와 기본순의 자리가 이 값으로 정해진다 */
export type TFoodProgress = Pick<IFoodItem, "eatenOn" | "eatenDays">;

type TFoodOrder = TFoodProgress & Pick<INumberedFood, "no">;

/** 기본순. 먹을 음식을 나중에 추가한 것부터 앞에 두고, 먹은 음식은 최근에 먹은 것부터 둔다 */
const compareDefault = (a: TFoodOrder, b: TFoodOrder) => {
  if (a.eatenOn === null || b.eatenOn === null) return Number(a.eatenOn !== null) - Number(b.eatenOn !== null) || b.no - a.no;
  const lastTimeOf = (food: TFoodOrder) => eatenDaysOf(food)[0]?.time ?? "";
  return compareText(b.eatenOn, a.eatenOn) || compareText(lastTimeOf(b), lastTimeOf(a)) || b.no - a.no;
};

export interface IArrangedFood<T> {
  food: T;
  /** 거르기에 더는 맞지 않는데, 이 화면에서 방금 체크를 바꿔서 흐리게 남겨 둔 카드 */
  isStale: boolean;
}

/**
 * 거르기와 정렬을 함께 한다. held는 이 화면에서 체크를 바꾼 카드의 id와 바꾸기 전 값이다.
 * 그 카드는 바꾸기 전 값으로 자리를 잡아서 누르자마자 손가락 밑에서 다른 자리로 가지 않고, 거르기에 안 맞게 돼도 빠지지 않는다
 */
export const arrangeFoods = <T extends INumberedFood>(
  items: T[],
  { statuses, sort, held }: { statuses: readonly TFoodEatenFilter[]; sort: TDexSort; held: ReadonlyMap<string, TFoodProgress> },
): IArrangedFood<T>[] => {
  const compare = compareBySort<TFoodOrder>(sort, compareDefault);
  return items
    .map(food => {
      const before = held.get(food.id);
      return { food, order: before ? { eatenOn: before.eatenOn, eatenDays: before.eatenDays, no: food.no } : food };
    })
    .filter(each => matchesFoodFilter(each.food, statuses) || matchesFoodFilter(each.order, statuses))
    .sort((a, b) => compare(a.order, b.order))
    .map(each => ({ food: each.food, isStale: !matchesFoodFilter(each.food, statuses) }));
};

/** 이름과 메모, 장소에서 찾는다. 공백과 영문 대소문자는 가리지 않는다 */
export const searchFoods = <T extends IFoodItem>(items: T[], query: string) => {
  const key = query.replace(/\s+/g, "").toLowerCase();
  if (key === "") return items;
  return items.filter(item => `${item.name}${item.memo}${item.place?.label ?? ""}`.replace(/\s+/g, "").toLowerCase().includes(key));
};

export const countFoods = (items: IFoodItem[]) => {
  const eaten = items.filter(item => item.eatenOn !== null).length;
  return { total: items.length, eaten, wish: items.length - eaten };
};

/** 위쪽 카드에 적는 한 줄. 새해 첫날처럼 올해 먹은 것이 아직 없으면 0개라고 적지 않고 뺀다 */
export const foodsCaption = (items: IFoodItem[], today: string) => {
  const { wish } = countFoods(items);
  if (wish === 0) return "먹을 음식을 모두 먹었어요. 새로 추가해 볼까요?";
  const thisYear = items.filter(item => eatenDaysOf(item).some(({ day }) => day.slice(0, 4) === today.slice(0, 4))).length;
  return `${thisYear === 0 ? "" : `올해는 ${thisYear}개를 같이 먹었고, `}먹을 음식이 ${wish}개 남았어요.`;
};

/** 카드의 버킷리스트 표시를 읽어 줄 말. 예전 서버는 체크했는지를 보내지 않아서 그때는 제목만 읽는다 */
export const linkedBucketLabel = (bucket: IBucketLink) =>
  `버킷리스트 ${bucket.title}${bucket.done === undefined ? "" : bucket.done ? ", 체크함" : ", 체크 전"}`;

/**
 * 음식을 먹은 음식으로 바꿨을 때 같이 체크할지 물어볼 버킷리스트. wasEaten은 바꾸기 전에 이미 먹은 음식이었는지다.
 * 먹을 음식이 먹은 음식이 됐고 이은 버킷리스트가 아직 체크 전일 때만 있다. 예전 서버는 체크했는지를 보내지 않아서 그때는 묻지 않는다
 */
export const bucketToCheckWith = (wasEaten: boolean, saved: Pick<IFoodItem, "eatenOn" | "bucket">) =>
  !wasEaten && saved.eatenOn !== null && saved.bucket?.done === false ? saved.bucket : undefined;

export const formatFoodNo = (no: number) => `No.${String(no).padStart(3, "0")}`;

/** 먹은 날. 올해면 12월 3일, 지난해면 25년 12월 3일처럼 줄여 쓴다 */
export const formatEatenDay = (day: string, today: string) => {
  const [year = "", month = "", date = ""] = day.split("-");
  const label = `${Number(month)}월 ${Number(date)}일`;
  return year === today.slice(0, 4) ? label : `${year.slice(2)}년 ${label}`;
};

/** 문장 안에서 부르는 날. "오늘"이나 "12월 7일에"처럼 읽힌다 */
export const formatDayInSentence = (day: string, today: string) => (day === today ? "오늘" : `${formatEatenDay(day, today)}에`);

// 글자를 키워 한 줄에 안 들어가면 날짜 한가운데가 아니라 연도 뒤에서 줄이 바뀌게 한다.
const WRAP_POINT = "\u200b";

/** 도감 카드에 적는 날. 체크 옆자리가 좁아서 지난해 날짜는 25.12.3처럼 더 줄인다 */
export const formatCardDay = (day: string, today: string) => {
  const [year = "", month = "", date = ""] = day.split("-");
  return year === today.slice(0, 4) ? formatEatenDay(day, today) : `${year.slice(2)}.${WRAP_POINT}${Number(month)}.${Number(date)}`;
};

/**
 * 먹은 날이나 본 날을 누가 언제 적었는지. "서연이 12월 23일에 체크"처럼 읽힌다. 누가 적었는지 모르면 undefined다.
 * shownDay는 바로 옆에 보이는 날이다. 그날 적었으면 날짜를 되풀이하지 않고 "서연이 체크"라고만 한다
 */
export const checkedLabel = (
  mark: { by?: string | null; at?: string | null } | undefined,
  me: { user: Pick<IUser, "id">; partner: Pick<IUser, "nickname"> | null; today: string },
  shownDay?: string,
) => {
  if (!mark?.by || !mark.at) return undefined;
  const who = mark.by === me.user.id ? "내가" : josa(me.partner?.nickname ?? "상대", "이", "가");
  const day = koreanDayOf(mark.at);
  return day === shownDay ? `${who} 체크` : `${who} ${formatEatenDay(day, me.today)}에 체크`;
};

/** 서버의 cleanFoodName처럼 앞뒤와 사이의 공백을 한 칸으로 줄인다 */
export const cleanFoodName = (name: string) => name.trim().split(/\s+/).join(" ");

/** 같은 음식인지 가리는 열쇠. 서버의 food_items_couple_name_key처럼 띄어쓰기와 영문 대소문자를 뺀다 */
export const foodNameKey = (name: string) => name.replace(/\s+/g, "").toLowerCase();

/** 먹도감에 이미 있는 같은 이름의 음식. 띄어쓰기와 영문 대소문자만 다르면 같은 이름으로 본다. except는 고치는 중인 음식의 id다 */
export const findFoodNamed = <T extends IFoodItem>(items: T[], name: string, except?: string) => {
  const key = foodNameKey(name);
  return key === "" ? undefined : items.find(item => item.id !== except && foodNameKey(item.name) === key);
};

const SYLLABLE_START = 0xac00;
const SYLLABLE_END = 0xd7a3;
const VOWEL_COUNT = 21;
const SYLLABLES_PER_VOWEL = 28;
const SYLLABLES_PER_CHOSEONG = VOWEL_COUNT * SYLLABLES_PER_VOWEL;
const CHOSEONG = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
// 유니코드의 받침 순서다. 겹받침은 풀어서 두 글자로 적는다.
const JONGSEONG = "|ㄱ|ㄲ|ㄱㅅ|ㄴ|ㄴㅈ|ㄴㅎ|ㄷ|ㄹ|ㄹㄱ|ㄹㅁ|ㄹㅂ|ㄹㅅ|ㄹㅌ|ㄹㅍ|ㄹㅎ|ㅁ|ㅂ|ㅂㅅ|ㅅ|ㅆ|ㅇ|ㅈ|ㅊ|ㅋ|ㅌ|ㅍ|ㅎ".split("|");
// ㅗ, ㅜ, ㅡ는 모음을 더 치면 ㅘ, ㅝ, ㅢ 같은 겹모음이 된다. 값은 그 모음에서 이어지는 겹모음까지의 개수다.
const VOWEL_SPAN: Record<number, number> = { 8: 4, 13: 4, 18: 2 };

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const charRange = (start: number, count: number) => `${String.fromCharCode(start)}-${String.fromCharCode(start + count - 1)}`;

const choseongRange = (jamo: string) => charRange(SYLLABLE_START + CHOSEONG.indexOf(jamo) * SYLLABLES_PER_CHOSEONG, SYLLABLES_PER_CHOSEONG);

/**
 * 치는 중인 마지막 글자와 맞는 글자들의 정규식.
 * 한글은 조합이 끝나기 전에 모양이 바뀌어서(마라탕을 치는 중의 "말") 글자 그대로 비교하면 목록이 깜빡인다
 */
const typingCharPattern = (char: string) => {
  if (char.length === 1 && CHOSEONG.includes(char)) return `[${char}${choseongRange(char)}]`;
  const code = char.charCodeAt(0);
  if (char.length !== 1 || code < SYLLABLE_START || code > SYLLABLE_END) return escapeRegExp(char);
  const offset = code - SYLLABLE_START;
  const base = code - (offset % SYLLABLES_PER_VOWEL);
  const tail = JONGSEONG[offset % SYLLABLES_PER_VOWEL] ?? "";
  if (tail === "") {
    const vowel = Math.floor(offset / SYLLABLES_PER_VOWEL) % VOWEL_COUNT;
    return `[${charRange(base, SYLLABLES_PER_VOWEL * (VOWEL_SPAN[vowel] ?? 1))}]`;
  }
  // 받침은 더 쳐서 겹받침이 되거나(달, 닭), 마지막 자음이 다음 글자의 첫소리로 넘어간다(말, 마라).
  const grown = JONGSEONG.flatMap((each, index) => (each.startsWith(tail) ? [String.fromCharCode(base + index)] : [])).join("");
  const kept = String.fromCharCode(base + JONGSEONG.indexOf(tail.slice(0, -1)));
  return `(?:[${grown}]|${kept}[${choseongRange(tail.slice(-1))}])`;
};

/**
 * 이름을 치는 동안 보여 줄, 이미 추가한 비슷한 음식.
 * 같은 이름이 맨 앞이고, 치는 글자로 시작하는 이름, 그 글자가 들어 있는 이름, 치는 이름 안에 통째로 들어 있는 이름 순이다.
 * except는 고치는 중인 음식의 id다
 */
export const suggestFoods = <T extends IFoodItem>(items: T[], name: string, except?: string, limit = 5) => {
  const key = foodNameKey(name);
  if (key === "") return [];
  const chars = [...key];
  const pattern = new RegExp(escapeRegExp(chars.slice(0, -1).join("")) + typingCharPattern(chars.at(-1) ?? ""));
  const rankOf = (item: T) => {
    const itemKey = foodNameKey(item.name);
    if (itemKey === key) return 0;
    const at = itemKey.search(pattern);
    if (at >= 0) return at === 0 ? 1 : 2;
    return itemKey.length >= 2 && key.includes(itemKey) ? 3 : -1;
  };
  return items
    .filter(item => item.id !== except)
    .map(item => ({ item, rank: rankOf(item) }))
    .filter(each => each.rank >= 0)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map(each => each.item);
};

/** 뽑기 띠의 카드 수와 뽑힌 카드 자리. 띠가 오른쪽으로 흘러서 뒤쪽 카드에서 출발해 앞쪽의 뽑힌 카드에 멈춘다 */
export const REEL_LENGTH = 48;
export const REEL_WINNER_INDEX = 4;
export const REEL_START_INDEX = REEL_LENGTH - 4;

/**
 * 뽑기 띠에 늘어놓을 음식. 칸마다 후보에서 고르되 바로 옆과 겹치지 않게 하고, 뽑힌 음식은 정해진 자리에 둔다.
 * first를 주면 출발 자리에 두어서, 다시 돌릴 때 띠를 바꿔도 가운데 카드가 그대로 보인다.
 */
export const buildReel = <T>(candidates: T[], winner: T, first?: T, random = Math.random): T[] => {
  const reel: T[] = [];
  for (let i = 0; i < REEL_LENGTH; i++) {
    let item = candidates[Math.floor(random() * candidates.length)] as T;
    for (let tries = 0; candidates.length > 1 && item === reel[i - 1] && tries < 5; tries++) {
      item = candidates[Math.floor(random() * candidates.length)] as T;
    }
    reel.push(item);
  }
  reel[REEL_WINNER_INDEX] = winner;
  if (first !== undefined) reel[REEL_START_INDEX] = first;
  return reel;
};

/**
 * index번째 카드의 가운데가 보이는 칸의 가운데에 오도록 띠를 옮길 거리(px).
 * offset은 -0.5~0.5 사이로, 카드 안에서 멈추는 자리를 살짝 흔든다.
 */
export const reelOffset = (index: number, viewport: number, card: number, gap: number, offset = 0) =>
  viewport / 2 - (index * (card + gap) + card / 2) + offset * card * 0.7;

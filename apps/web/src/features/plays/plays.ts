import { storage } from "@/shared/lib/storage";
import type { IPlayItem, TPlayCategory } from "./api";

/** 편집 화면과 위쪽 태그에 보이는 순서. server/internal/play/play.go의 PlayCategories와 같다 */
export const PLAY_CATEGORIES: { id: TPlayCategory; label: string; color: string }[] = [
  { id: "movie", label: "영화", color: "#c48a94" },
  { id: "series", label: "시리즈", color: "#c9a25e" },
  { id: "show", label: "공연", color: "#8d97c4" },
  { id: "exhibition", label: "전시회", color: "#8fae86" },
];

export const playCategoryOf = (id: TPlayCategory) => PLAY_CATEGORIES.find(each => each.id === id) ?? PLAY_CATEGORIES[0]!;

/** 태그마다 붙는 개수의 키. all은 전체다 */
export type TPlayFilter = "all" | TPlayCategory;

export interface INumberedPlay extends IPlayItem {
  /** 도감 번호. 남긴 순서대로 1부터 센다 */
  no: number;
}

/** 걸러 보는 중에도 번호가 바뀌지 않게, 거르기 전의 전체 목록에 번호를 붙인다 */
export const numberPlays = (items: IPlayItem[]): INumberedPlay[] => items.map((item, index) => ({ ...item, no: index + 1 }));

/** 위쪽 태그로 고른 카테고리 중 하나에 맞는 것만 남긴다. 아무것도 안 골랐으면 모두 둔다 */
export const filterPlays = <T extends IPlayItem>(items: T[], filter: readonly TPlayCategory[]) =>
  filter.length === 0 ? items : items.filter(item => filter.includes(item.category));

/** 태그 하나를 켜거나 끈다. 모두 켜지면 전체와 같아서 비운다. 순서는 PLAY_CATEGORIES를 따른다 */
export const togglePlayCategory = (filter: readonly TPlayCategory[], id: TPlayCategory): TPlayCategory[] => {
  const next = PLAY_CATEGORIES.map(each => each.id).filter(each => (each === id ? !filter.includes(each) : filter.includes(each)));
  return next.length === PLAY_CATEGORIES.length ? [] : next;
};

type TPlayOrder = Pick<INumberedPlay, "seenOn" | "no">;

const comparePlays = (a: TPlayOrder, b: TPlayOrder) => {
  if (a.seenOn === b.seenOn) return b.no - a.no;
  if (a.seenOn === null) return -1;
  if (b.seenOn === null) return 1;
  return a.seenOn < b.seenOn ? 1 : -1;
};

/** 아직 안 본 것을 앞에 두고, 본 것은 최근에 본 것부터 둔다. 본 날이 같거나 둘 다 안 봤으면 나중에 남긴 것이 앞이다 */
export const sortPlays = <T extends INumberedPlay>(items: T[]) => [...items].sort(comparePlays);

export interface IArrangedPlay<T> {
  play: T;
  /** 본 것 거르기에 더는 맞지 않는데, 이 화면에서 방금 체크를 바꿔서 흐리게 남겨 둔 카드 */
  isStale: boolean;
}

/**
 * 본 것 거르기와 정렬을 함께 한다. held는 이 화면에서 체크를 바꾼 카드의 id와 바꾸기 전 본 날이다.
 * 그 카드는 바꾸기 전 본 날로 자리를 잡아서 누르자마자 손가락 밑에서 다른 자리로 가지 않고, 거르기에 안 맞게 돼도 빠지지 않는다
 */
export const arrangePlays = <T extends INumberedPlay>(
  items: T[],
  filter: readonly TPlaySeenFilter[],
  held: ReadonlyMap<string, string | null>,
): IArrangedPlay<T>[] => {
  const matches = (item: Pick<IPlayItem, "seenOn">) => filterPlaysBySeen([item], filter).length > 0;
  return items
    .map(play => ({ play, order: held.has(play.id) ? { no: play.no, seenOn: held.get(play.id) ?? null } : play }))
    .filter(each => matches(each.play) || matches(each.order))
    .sort((a, b) => comparePlays(a.order, b.order))
    .map(each => ({ play: each.play, isStale: !matches(each.play) }));
};

/** 제목과 메모에서 찾는다. 공백과 영문 대소문자는 가리지 않는다 */
export const searchPlays = <T extends IPlayItem>(items: T[], query: string) => {
  const key = query.replace(/\s+/g, "").toLowerCase();
  if (key === "") return items;
  return items.filter(item => `${item.title}${item.memo}`.replace(/\s+/g, "").toLowerCase().includes(key));
};

/** 태그마다 붙일 개수 */
export const countPlays = (items: IPlayItem[]): Record<TPlayFilter, number> => {
  const counts: Record<TPlayFilter, number> = { all: items.length, movie: 0, series: 0, show: 0, exhibition: 0 };
  for (const item of items) counts[item.category]++;
  return counts;
};

/** today와 같은 해에 본 것의 수 */
export const countThisYear = (items: IPlayItem[], today: string) => items.filter(item => item.seenOn?.slice(0, 4) === today.slice(0, 4)).length;

/** 찾기 칸 옆 드롭다운으로 거르는 기준. seen은 본 것, unseen은 안 본 것이다 */
export const PLAY_SEEN_FILTERS = ["seen", "unseen"] as const;

export type TPlaySeenFilter = (typeof PLAY_SEEN_FILTERS)[number];

/** 고른 기준 중 하나에 맞는 것만 남긴다. 아무것도 안 골랐으면 모두 둔다 */
export const filterPlaysBySeen = <T extends Pick<IPlayItem, "seenOn">>(items: T[], filter: readonly TPlaySeenFilter[]) =>
  filter.length === 0 ? items : items.filter(item => filter.includes(item.seenOn === null ? "unseen" : "seen"));

export const countSeen = (items: IPlayItem[]) => items.filter(item => item.seenOn !== null).length;

const NEW_PLAY_SEEN_KEY = "tod.newPlaySeen";

/** 새 항목을 "봤어요"를 켠 채로 열지. 이 기기에서 마지막으로 추가한 항목을 따르고, 아직 추가한 적이 없으면 켠 채로 연다 */
export const lastNewPlaySeen = () => storage.get(NEW_PLAY_SEEN_KEY) !== "false";

export const rememberNewPlaySeen = (seen: boolean) => storage.set(NEW_PLAY_SEEN_KEY, String(seen));

/** 서버의 cleanPlayTitle처럼 앞뒤와 사이의 공백을 한 칸으로 줄인다 */
export const cleanPlayTitle = (title: string) => title.trim().split(/\s+/).join(" ");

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

/** 아직 안 본 것을 앞에 두고, 본 것은 최근에 본 것부터 둔다. 본 날이 같거나 둘 다 안 봤으면 나중에 남긴 것이 앞이다 */
export const sortPlays = <T extends INumberedPlay>(items: T[]) =>
  [...items].sort((a, b) => {
    if (a.seenOn === b.seenOn) return b.no - a.no;
    if (a.seenOn === null) return -1;
    if (b.seenOn === null) return 1;
    return a.seenOn < b.seenOn ? 1 : -1;
  });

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
export const filterPlaysBySeen = <T extends IPlayItem>(items: T[], filter: readonly TPlaySeenFilter[]) =>
  filter.length === 0 ? items : items.filter(item => filter.includes(item.seenOn === null ? "unseen" : "seen"));

export const countSeen = (items: IPlayItem[]) => items.filter(item => item.seenOn !== null).length;

/** 서버의 cleanPlayTitle처럼 앞뒤와 사이의 공백을 한 칸으로 줄인다 */
export const cleanPlayTitle = (title: string) => title.trim().split(/\s+/).join(" ");

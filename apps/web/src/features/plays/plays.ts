import type { IPlayItem, TPlayCategory } from "./api";

/** 편집 화면과 위쪽 태그에 보이는 순서. server/internal/play/play.go의 PlayCategories와 같다 */
export const PLAY_CATEGORIES: { id: TPlayCategory; label: string; color: string }[] = [
  { id: "movie", label: "영화", color: "#c48a94" },
  { id: "show", label: "공연", color: "#8d97c4" },
  { id: "exhibition", label: "전시회", color: "#8fae86" },
];

export const playCategoryOf = (id: TPlayCategory) => PLAY_CATEGORIES.find(each => each.id === id) ?? PLAY_CATEGORIES[0]!;

/** 위쪽 태그로 고른 것. all이면 모두 본다 */
export type TPlayFilter = "all" | TPlayCategory;

export interface INumberedPlay extends IPlayItem {
  /** 도감 번호. 남긴 순서대로 1부터 센다 */
  no: number;
}

/** 걸러 보는 중에도 번호가 바뀌지 않게, 거르기 전의 전체 목록에 번호를 붙인다 */
export const numberPlays = (items: IPlayItem[]): INumberedPlay[] => items.map((item, index) => ({ ...item, no: index + 1 }));

export const filterPlays = <T extends IPlayItem>(items: T[], filter: TPlayFilter) => (filter === "all" ? items : items.filter(item => item.category === filter));

/** 최근에 본 것부터 둔다. 같은 날 본 것은 나중에 남긴 것이 앞이다 */
export const sortPlays = <T extends INumberedPlay>(items: T[]) =>
  [...items].sort((a, b) => (a.seenOn === b.seenOn ? b.no - a.no : a.seenOn < b.seenOn ? 1 : -1));

/** 제목과 메모에서 찾는다. 공백과 영문 대소문자는 가리지 않는다 */
export const searchPlays = <T extends IPlayItem>(items: T[], query: string) => {
  const key = query.replace(/\s+/g, "").toLowerCase();
  if (key === "") return items;
  return items.filter(item => `${item.title}${item.memo}`.replace(/\s+/g, "").toLowerCase().includes(key));
};

/** 태그마다 붙일 개수 */
export const countPlays = (items: IPlayItem[]): Record<TPlayFilter, number> => {
  const counts: Record<TPlayFilter, number> = { all: items.length, movie: 0, show: 0, exhibition: 0 };
  for (const item of items) counts[item.category]++;
  return counts;
};

/** today와 같은 해에 본 것의 수 */
export const countThisYear = (items: IPlayItem[], today: string) => items.filter(item => item.seenOn.slice(0, 4) === today.slice(0, 4)).length;

/** 서버의 cleanPlayTitle처럼 앞뒤와 사이의 공백을 한 칸으로 줄인다 */
export const cleanPlayTitle = (title: string) => title.trim().split(/\s+/).join(" ");

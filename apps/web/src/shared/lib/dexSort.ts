/** 먹도감과 놀도감의 정렬. default는 기본순이고 newest와 oldest는 도감 번호를 따른다 */
export const DEX_SORTS = ["default", "newest", "oldest"] as const;

export type TDexSort = (typeof DEX_SORTS)[number];

export const DEX_SORT_LABELS: Record<TDexSort, string> = { default: "기본순", newest: "최근 추가순", oldest: "등록순" };

export const compareText = (a: string, b: string) => (a === b ? 0 : a < b ? -1 : 1);

/** 기본순이면 compareDefault를 쓰고, 아니면 도감 번호로 견준다 */
export const compareBySort = <T extends { no: number }>(sort: TDexSort, compareDefault: (a: T, b: T) => number) => (a: T, b: T) =>
  sort === "default" ? compareDefault(a, b) : sort === "newest" ? b.no - a.no : a.no - b.no;

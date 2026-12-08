import type { IFoodItem } from "./api";

/** eaten은 같이 먹은 음식, wish는 아직 안 먹은 음식 */
export type TFoodFilter = "all" | "eaten" | "wish";

export interface INumberedFood extends IFoodItem {
  /** 도감 번호. 담은 순서대로 1부터 센다 */
  no: number;
}

/** 걸러 보는 중에도 번호가 바뀌지 않게, 거르기 전의 전체 목록에 번호를 붙인다 */
export const numberFoods = (items: IFoodItem[]): INumberedFood[] => items.map((item, index) => ({ ...item, no: index + 1 }));

export const filterFoods = <T extends IFoodItem>(items: T[], filter: TFoodFilter) =>
  filter === "all" ? items : items.filter(item => (item.eatenOn !== null) === (filter === "eaten"));

/** oldest는 담은 순서(도감 번호 순), newest는 최근에 담은 것부터다 */
export type TFoodSort = "oldest" | "newest";

export const sortFoods = <T extends INumberedFood>(items: T[], sort: TFoodSort) =>
  [...items].sort((a, b) => (sort === "oldest" ? a.no - b.no : b.no - a.no));

/** 이름과 메모에서 찾는다. 공백과 영문 대소문자는 가리지 않는다 */
export const searchFoods = <T extends IFoodItem>(items: T[], query: string) => {
  const key = query.replace(/\s+/g, "").toLowerCase();
  if (key === "") return items;
  return items.filter(item => `${item.name}${item.memo}`.replace(/\s+/g, "").toLowerCase().includes(key));
};

export const countFoods = (items: IFoodItem[]) => {
  const eaten = items.filter(item => item.eatenOn !== null).length;
  return { total: items.length, eaten, wish: items.length - eaten };
};

export const formatFoodNo = (no: number) => `No.${String(no).padStart(3, "0")}`;

/** 카드에 적는 먹은 날. 올해면 12월 3일, 지난해면 25년 12월 3일처럼 줄여 쓴다 */
export const formatEatenDay = (day: string, today: string) => {
  const [year = "", month = "", date = ""] = day.split("-");
  const label = `${Number(month)}월 ${Number(date)}일`;
  return year === today.slice(0, 4) ? label : `${year.slice(2)}년 ${label}`;
};

/** 서버의 cleanFoodName처럼 앞뒤와 사이의 공백을 한 칸으로 줄인다 */
export const cleanFoodName = (name: string) => name.trim().split(/\s+/).join(" ");

/** 먹도감에 같은 이름이 이미 있는지. 서버처럼 공백과 영문 대소문자 차이는 같은 이름으로 본다. except는 고치는 중인 음식의 id다 */
export const hasFoodNamed = (items: IFoodItem[], name: string, except?: string) => {
  const key = cleanFoodName(name).toLowerCase();
  return key !== "" && items.some(item => item.id !== except && item.name.toLowerCase() === key);
};

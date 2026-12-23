import type { IEatenDay, IFoodItem } from "./api";
import { eatenDaysOf } from "./foods";

/** 음식 창에서 고치는 중인 먹은 날 한 줄. 날짜를 고쳐도 같은 줄인지 알 수 있게 key를 따로 둔다 */
export interface IEatenDayRow {
  key: number;
  /** YYYY-MM-DD. 아직 안 골랐으면 비어 있다 */
  day: string;
  /** HH:MM. 안 적었으면 비어 있다 */
  time: string;
  /** 저장해 둔 날이면 누가 언제 적었는지 */
  mark?: IEatenDay;
}

/** 추가 창에서 적다가 이미 있는 음식으로 넘어갈 때 들고 가는 먹은 날 */
export type TEatenAt = Pick<IEatenDayRow, "day" | "time">;

const nextKey = (rows: IEatenDayRow[]) => Math.max(-1, ...rows.map(row => row.key)) + 1;

/** 창을 열 때의 줄. 최근 날부터 놓고, added를 주면 아직 없는 날일 때만 맨 위에 더한다. 먹은 날이 하나도 없으면 오늘 한 줄이다 */
export const eatenDayRowsOf = (food: Pick<IFoodItem, "eatenOn" | "eatenDays"> | null, today: string, added?: TEatenAt): IEatenDayRow[] => {
  const saved = (food ? eatenDaysOf(food) : []).map((mark, key) => ({ key, day: mark.day, time: mark.time ?? "", mark }));
  const first = added ?? (saved.length === 0 ? { day: today, time: "" } : undefined);
  return first === undefined || saved.some(row => row.day === first.day) ? saved : [{ key: nextKey(saved), ...first }, ...saved];
};

/** 또 먹은 날을 맨 위에 더한다. 처음 값은 오늘이고, 오늘이 이미 있으면 고르게 비워 둔다 */
export const addEatenDayRow = (rows: IEatenDayRow[], today: string): IEatenDayRow[] => [
  { key: nextKey(rows), day: rows.some(row => row.day === today) ? "" : today, time: "" },
  ...rows,
];

/** 서버에 보낼 먹은 시각. 같은 날을 두 줄 적었으면 시각을 적은 위쪽 줄을 따른다 */
export const eatenTimesOf = (rows: TEatenAt[]): Record<string, string> =>
  Object.fromEntries(rows.filter(row => row.time !== "").map(row => [row.day, row.time] as const).reverse());

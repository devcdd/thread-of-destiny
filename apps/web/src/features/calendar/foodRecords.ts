import type { IFoodItem } from "@/features/foods/api";
import { eatenDaysOf } from "@/features/foods/foods";

/** 달력에 보일 먹은 날 하나. 일정이 아니라서 ics 내려받기와 구독에는 들어가지 않는다 */
export interface IFoodRecord {
  id: string;
  day: string;
  /** HH:MM. 안 적었으면 빈 문자열 */
  time: string;
  name: string;
  /** 안 골랐으면 빈 문자열 */
  place: string;
  thumbUrl?: string;
}

/** 같은 음식을 여러 날 먹었으면 먹은 날마다 한 건씩 준다. 시각을 안 적은 것이 앞이고 그다음은 이른 시각부터다 */
export const foodRecordsOf = (foods: IFoodItem[]): IFoodRecord[] =>
  foods
    .flatMap(food => eatenDaysOf(food).map(({ day, time }) => ({ id: food.id, day, time: time ?? "", name: food.name, place: food.place?.label ?? "", thumbUrl: food.photo?.thumbUrl })))
    .sort((a, b) => a.time.localeCompare(b.time));

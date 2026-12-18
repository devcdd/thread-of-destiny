import type { IBucketLink } from "@/features/bucket/api";
import type { ISchedule } from "@/features/calendar/api";
import type { IFoodItem } from "@/features/foods/api";
import type { ILatLng } from "@/shared/api/types";
import type { IMapFlag } from "./api";
import { metersBetween, PAIR_METERS, placedSchedulesOf, type IMapPlace } from "./mapPlaces";

/** 찾은 곳 한 자리에 이미 등록해 둔 것의 종류별 개수 */
export interface IPlaceMarks {
  flags: number;
  /** 한 일정의 장소 둘이 이 자리에 같이 있어도 한 번만 센다 */
  schedules: number;
  foods: number;
  /** 그 자리의 깃발이나 음식과 이은 버킷리스트. 같은 것은 한 번만 센다 */
  buckets: number;
}

export interface IPlaceMarkSources {
  flags: readonly IMapFlag[];
  foods: readonly IFoodItem[];
  schedules: readonly ISchedule[];
}

/**
 * 검색에서 찾은 곳에 이미 등록해 둔 깃발, 일정, 먹도감 음식, 버킷리스트를 센다.
 * 지도가 한자리로 묶는 거리(PAIR_METERS) 안이면 같은 곳으로 본다. 지도에서 뽑아 숨긴 것도 등록한 적이 있어서 같이 센다
 */
export const placeMarksOf = (at: ILatLng, { flags, foods, schedules }: IPlaceMarkSources): IPlaceMarks => {
  const isHere = (spot: ILatLng | null | undefined) => spot != null && metersBetween(at, spot) <= PAIR_METERS;
  const hereFlags = flags.filter(isHere);
  const hereFoods = foods.filter(food => isHere(food.place));
  const buckets = new Set<IBucketLink["id"]>();
  for (const link of [...hereFlags.map(flag => flag.bucket), ...hereFoods.map(food => food.bucket)]) {
    if (link) buckets.add(link.id);
  }
  const hereSchedules = new Set(placedSchedulesOf(schedules, { withHidden: true }).filter(schedule => isHere(schedule.place)).map(schedule => schedule.id));
  return { flags: hereFlags.length, schedules: hereSchedules.size, foods: hereFoods.length, buckets: buckets.size };
};

/**
 * 지도의 한 자리에 붙어 지도에 보이는 것을 센다. 그 자리의 깃발 카드에 붙여서 깃발 자신은 세지 않는다.
 * 검색과 달리 뽑아 숨긴 것은 세지 않아서, 고치기 팝업에 보이는 목록과 개수가 같다
 */
export const linkedMarksOf = (place: IMapPlace): IPlaceMarks => ({
  flags: 0,
  schedules: new Set(place.schedules.map(schedule => schedule.id)).size,
  foods: place.foods.length,
  buckets: place.buckets.length,
});

export const hasPlaceMarks = (marks: IPlaceMarks) => marks.flags + marks.schedules + marks.foods + marks.buckets > 0;

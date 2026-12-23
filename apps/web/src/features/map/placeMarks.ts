import type { IBucketLink } from "@/features/bucket/api";
import type { ISchedule } from "@/features/calendar/api";
import type { IFoodItem } from "@/features/foods/api";
import type { IPlayItem } from "@/features/plays/api";
import type { ILatLng } from "@/shared/api/types";
import type { IMapFlag } from "./api";
import { metersBetween, PAIR_METERS, placedSchedulesOf, pulledSchedulesOf } from "./mapPlaces";

/** 찾은 곳 한 자리에 이미 등록해 둔 것의 종류별 개수 */
export interface IPlaceMarks {
  flags: number;
  /** 한 일정의 장소 둘이 이 자리에 같이 있어도 한 번만 센다 */
  schedules: number;
  foods: number;
  plays: number;
  /** 그 자리의 깃발이나 음식과 이은 버킷리스트. 같은 것은 한 번만 센다 */
  buckets: number;
  /** 등록해 둔 것이 모두 지도에서 뽑아 둔 것인 자리. 점선 깃발로 알리고, 고르면 다시 꽂을 수 있다 */
  isPulled: boolean;
}

export type TPlaceMarkKind = Exclude<keyof IPlaceMarks, "isPulled">;

export interface IPlaceMarkSources {
  flags: readonly IMapFlag[];
  foods: readonly IFoodItem[];
  plays?: readonly IPlayItem[];
  schedules: readonly ISchedule[];
}

/**
 * 검색에서 찾은 곳에 이미 등록해 둔 깃발, 일정, 먹도감 음식, 놀도감 작품, 버킷리스트를 센다.
 * 지도가 한자리로 묶는 거리(PAIR_METERS) 안이면 같은 곳으로 본다. 지도에서 뽑아 숨긴 것도 등록한 적이 있어서 같이 센다
 */
export const placeMarksOf = (at: ILatLng, { flags, foods, plays = [], schedules }: IPlaceMarkSources): IPlaceMarks => {
  const isHere = (spot: ILatLng | null | undefined) => spot != null && metersBetween(at, spot) <= PAIR_METERS;
  const hereFlags = flags.filter(isHere);
  const hereFoods = foods.filter(food => isHere(food.place));
  const herePlays = plays.filter(play => isHere(play.place));
  const buckets = new Set<IBucketLink["id"]>();
  for (const link of [...hereFlags.flatMap(flag => flag.buckets ?? []), ...hereFoods.map(food => food.bucket)]) {
    if (link) buckets.add(link.id);
  }
  const herePlaces = placedSchedulesOf(schedules, { withHidden: true }).filter(schedule => isHere(schedule.place));
  const pulled =
    hereFlags.filter(flag => flag.hidden).length +
    [...hereFoods, ...herePlays].filter(item => item.mapHidden).length +
    pulledSchedulesOf(schedules).filter(schedule => isHere(schedule.place)).length;
  const registered = hereFlags.length + hereFoods.length + herePlays.length + herePlaces.length;
  return {
    flags: hereFlags.length,
    schedules: new Set(herePlaces.map(schedule => schedule.id)).size,
    foods: hereFoods.length,
    plays: herePlays.length,
    buckets: buckets.size,
    isPulled: registered > 0 && pulled === registered,
  };
};

export const hasPlaceMarks = (marks: IPlaceMarks) => marks.flags + marks.schedules + marks.foods + marks.plays + marks.buckets > 0;

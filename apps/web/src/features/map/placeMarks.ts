import type { IBucketLink } from "@/features/bucket/api";
import type { IFoodItem } from "@/features/foods/api";
import type { ILatLng } from "@/shared/api/types";
import type { IMapFlag } from "./api";
import { metersBetween, PAIR_METERS } from "./mapPlaces";

export interface IPlaceMarks {
  /** 그 자리에 꽂아 둔 깃발 가운데 가장 가까운 것 */
  flag?: IMapFlag;
  /** 그 자리를 장소로 붙인 먹도감 음식. 한 가게에서 여러 음식을 담았으면 여럿이다 */
  foods: IFoodItem[];
  /** 그 깃발이나 음식과 이은 버킷리스트 */
  buckets: IBucketLink[];
}

/**
 * 검색에서 찾은 곳에 이미 등록해 둔 깃발, 먹도감 음식, 버킷리스트를 찾는다.
 * 지도가 깃발과 먹도감을 한자리로 묶는 거리(PAIR_METERS) 안이면 같은 곳으로 본다
 */
export const placeMarksOf = (at: ILatLng, flags: readonly IMapFlag[], foods: readonly IFoodItem[]): IPlaceMarks => {
  const flag = flags
    .map(candidate => ({ candidate, meters: metersBetween(at, candidate) }))
    .filter(({ meters }) => meters <= PAIR_METERS)
    .sort((a, b) => a.meters - b.meters)[0]?.candidate;
  const here = foods.filter(food => food.place && metersBetween(at, food.place) <= PAIR_METERS);
  const buckets = new Map<string, IBucketLink>();
  for (const link of [flag?.bucket, ...here.map(food => food.bucket)]) {
    if (link) buckets.set(link.id, link);
  }
  return { ...(flag && { flag }), foods: here, buckets: [...buckets.values()] };
};

export const hasPlaceMarks = (marks: IPlaceMarks) => marks.flag !== undefined || marks.foods.length > 0;

/** 여럿이면 첫 이름 뒤에 나머지 수를 붙인다 */
export const summarizeNames = (names: readonly string[]) => (names.length > 1 ? `${names[0]} 외 ${names.length - 1}` : (names[0] ?? ""));

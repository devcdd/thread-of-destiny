import type { IFoodItem } from "@/features/foods/api";
import { josa } from "@/shared/lib/josa";
import { shownFlags, type IMapFlag, type IMapTrip } from "./api";
import { groupMapPlaces, isPlacedFood } from "./mapPlaces";
import { TRAVELERS } from "./travel";

const formatNumber = (n: number) => n.toLocaleString("ko-KR");

/** 지도에 떠 있는 깃발과 먹은 곳의 수. 한 가게에서 먹은 음식이 여럿이면 지도에서 한 자리로 보이는 대로 한 곳으로 센다 */
export const mapSummaryOf = (flags: readonly IMapFlag[] | undefined, foods: readonly IFoodItem[]) => {
  const flagCount = shownFlags(flags).length;
  const eatenCount = groupMapPlaces([], foods.filter(isPlacedFood).filter(food => food.eatenOn !== null && !food.mapHidden)).length;
  const counts = [flagCount > 0 ? `깃발 ${formatNumber(flagCount)}개` : "", eatenCount > 0 ? `먹은 곳 ${formatNumber(eatenCount)}곳` : ""].filter(Boolean);
  return counts.join(", ") || "가고 싶은 곳에 깃발을 꽂아요";
};

/** 상대가 보낸 것 가운데 아직 가는 중인 것 */
export const comingTripOf = <T extends Pick<IMapTrip, "fromMe" | "arrivesAt">>(trips: readonly T[], nowMs: number) =>
  trips.find(trip => !trip.fromMe && Date.parse(trip.arrivesAt) > nowMs);

/** "도윤님의 토끼가 오는 중이에요" */
export const comingTripText = ({ traveler }: Pick<IMapTrip, "traveler">, partnerName: string) =>
  `${josa(`${partnerName}님의 ${TRAVELERS.find(({ id }) => id === traveler)?.name ?? "찾아가기"}`, "이", "가")} 오는 중이에요`;

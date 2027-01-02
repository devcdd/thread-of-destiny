import type { IBucketLink } from "@/features/bucket/api";
import type { IFoodItem } from "@/features/foods/api";
import { shownRatingOf, type TShownRating } from "@/features/foods/rating";
import type { IPlayItem } from "@/features/plays/api";
import type { ISchedule } from "@/features/calendar/api";
import { pastSpansOf } from "@/features/calendar/scheduleTime";
import type { ILatLng, IPlace } from "@/shared/api/types";
import { FLAG_MARKS, type IMapFlag, type IPlaceIds, type TFlagMark, type TPlantedFlag } from "./api";

// 같은 가게를 깃발로도 꽂고 먹도감에도 붙이면 카카오 좌표가 같거나 몇 m 차이다. 옆 가게까지 묶지 않을 만큼만 넉넉히 잡는다.
export const PAIR_METERS = 15;

export const metersBetween = (a: ILatLng, b: ILatLng) => {
  const toRad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toRad;
  const dLng = (b.lng - a.lng) * toRad * Math.cos(((a.lat + b.lat) / 2) * toRad);
  return 6_371_000 * Math.hypot(dLat, dLng);
};

/** 장소가 붙은 음식만 지도에 띄운다 */
export type TPlacedFood = IFoodItem & { place: NonNullable<IFoodItem["place"]> };

export const isPlacedFood = (food: IFoodItem): food is TPlacedFood => food.place !== null;

/** 장소가 붙은 놀도감 작품만 지도에 띄운다 */
export type TPlacedPlay = IPlayItem & { place: IPlace };

export const isPlacedPlay = (play: IPlayItem): play is TPlacedPlay => Boolean(play.place);

/** 일정의 좌표 있는 장소 하나. 장소가 여럿인 일정은 장소마다 하나씩 지도에 뜬다 */
export type TPlacedSchedule = ISchedule & { place: IPlace; placeId: string };

// 놀도감에 본 날을 적어 생긴 일정은 같은 자리에 작품이 이미 뜨니 뺀다.
const schedulePlacesOf = (schedules: readonly ISchedule[], keeps: (isPulled: boolean) => boolean): TPlacedSchedule[] =>
  schedules.filter(schedule => !schedule.fromSeen).flatMap(schedule =>
    (schedule.places ?? []).flatMap(({ id, label, address, lat, lng, mapHidden }) =>
      id && lat !== null && lng !== null && keeps(mapHidden === true) ? [{ ...schedule, placeId: id, place: { label, address, lat, lng } }] : [],
    ),
  );

/** 일정마다 장소 검색으로 고른 장소를 펼친다. withHidden이 아니면 지도에서 뽑은 장소는 뺀다 */
export const placedSchedulesOf = (schedules: readonly ISchedule[], { withHidden = false } = {}): TPlacedSchedule[] =>
  schedulePlacesOf(schedules, isPulled => withHidden || !isPulled);

/** 지도에서 뽑은 일정 장소만 펼친다 */
export const pulledSchedulesOf = (schedules: readonly ISchedule[]): TPlacedSchedule[] => schedulePlacesOf(schedules, isPulled => isPulled);

/** 지도의 한 자리. 깃발과 그 자리에 붙인 먹도감 음식과 놀도감 작품, 일정, 그것들과 이은 버킷리스트를 묶어 마커 하나로 그린다 */
export interface IMapPlace {
  /** 깃발이 있으면 깃발 id로, 없으면 처음 붙은 음식이나 작품, 일정 장소의 id로 만든다. 앱 지도가 누른 마커를 이 값으로 알려서 ":"을 쓰지 않는다 */
  key: string;
  lat: number;
  lng: number;
  /** 음식에만 장소를 붙인 자리에는 없다 */
  flag?: IMapFlag;
  foods: TPlacedFood[];
  plays: TPlacedPlay[];
  schedules: TPlacedSchedule[];
  buckets: IBucketLink[];
  /** 지도에서 뽑아 둔 것만 있는 자리(groupPulledPlaces). 지도에는 띄우지 않고, 찾아서 고르면 점선 깃발로 그려 다시 꽂게 한다 */
  isPulled?: boolean;
}

/** at과 한자리(PAIR_METERS 안)로 치는 자리 가운데 가장 가까운 것 */
export const nearestPlace = (places: readonly IMapPlace[], at: ILatLng) => {
  let nearest: IMapPlace | undefined;
  let nearestMeters = Infinity;
  for (const place of places) {
    const meters = metersBetween(place, at);
    if (meters <= PAIR_METERS && meters < nearestMeters) {
      nearest = place;
      nearestMeters = meters;
    }
  }
  return nearest;
};

/**
 * 깃발마다 자리를 하나씩 만들고, 음식과 놀도감 작품, 일정은 PAIR_METERS 안에서 가장 가까운 자리에 붙인다. 붙일 자리가 없으면 새 자리가 된다.
 * 한 가게에서 추가한 음식이나 같은 곳의 일정이 여럿이어도 한 자리에 모인다
 */
export const groupMapPlaces = (
  flags: readonly IMapFlag[],
  foods: readonly TPlacedFood[],
  schedules: readonly TPlacedSchedule[] = [],
  plays: readonly TPlacedPlay[] = [],
): IMapPlace[] => {
  const places: IMapPlace[] = flags.map(flag => ({ key: `flag-${flag.id}`, lat: flag.lat, lng: flag.lng, flag, foods: [], plays: [], schedules: [], buckets: [] }));
  for (const food of foods) {
    const nearest = nearestPlace(places, food.place);
    if (nearest) nearest.foods.push(food);
    else places.push({ key: `food-${food.id}`, lat: food.place.lat, lng: food.place.lng, foods: [food], plays: [], schedules: [], buckets: [] });
  }
  for (const play of plays) {
    const nearest = nearestPlace(places, play.place);
    if (nearest) nearest.plays.push(play);
    else places.push({ key: `play-${play.id}`, lat: play.place.lat, lng: play.place.lng, foods: [], plays: [play], schedules: [], buckets: [] });
  }
  for (const schedule of schedules) {
    const nearest = nearestPlace(places, schedule.place);
    if (nearest) nearest.schedules.push(schedule);
    else places.push({ key: `schedule-${schedule.placeId}`, lat: schedule.place.lat, lng: schedule.place.lng, foods: [], plays: [], schedules: [schedule], buckets: [] });
  }
  for (const place of places) {
    const buckets = new Map<string, IBucketLink>();
    for (const link of [...(place.flag?.buckets ?? []), ...place.foods.map(food => food.bucket)]) {
      if (link) buckets.set(link.id, link);
    }
    place.buckets = [...buckets.values()];
  }
  return places;
};

/**
 * 지도에서 뽑아 둔 깃발, 음식, 놀도감 작품, 일정 장소를 자리로 묶는다.
 * 지도에 보이는 자리(shown)와 한자리로 묶이는 음식과 작품, 일정은 그 자리가 등록한 곳으로 먼저 나와서 뺀다. 깃발은 이름과 메모가 따로 남아 있어서 빼지 않는다
 */
export const groupPulledPlaces = (
  shown: readonly IMapPlace[],
  flags: readonly IMapFlag[],
  foods: readonly TPlacedFood[],
  schedules: readonly TPlacedSchedule[],
  plays: readonly TPlacedPlay[] = [],
): IMapPlace[] =>
  groupMapPlaces(flags, foods, schedules, plays)
    .filter(place => place.flag || !nearestPlace(shown, place))
    .map(place => ({ ...place, isPulled: true }));

export const placeIdsOf = (place: IMapPlace): IPlaceIds => ({
  flagId: place.flag?.id,
  foodIds: place.foods.map(food => food.id),
  playIds: place.plays.map(play => play.id),
  schedulePlaceIds: place.schedules.map(schedule => schedule.placeId),
});

/** at에 등록해 둔 자리. 지도에 보이는 자리를 먼저 찾고, 없으면 뽑아 둔 자리를 준다 */
export const placeAt = (at: ILatLng, places: readonly IMapPlace[], pulledPlaces: readonly IMapPlace[]) => nearestPlace(places, at) ?? nearestPlace(pulledPlaces, at);

const lastAddedAt = ({ flag, foods, plays, schedules }: IMapPlace) =>
  Math.max(...[flag, ...foods, ...plays, ...schedules].map(item => (item?.createdAt ? Date.parse(item.createdAt) : 0)));

const linkedPlaceOf = ({ foods, plays, schedules }: IMapPlace) => (foods[0] ?? plays[0] ?? schedules[0])?.place;

/** 최근에 깃발을 꽂거나 음식, 놀도감 작품, 일정을 추가한 자리부터 놓은 목록 */
export const recentFirst = (places: readonly IMapPlace[]) => [...places].sort((a, b) => lastAddedAt(b) - lastAddedAt(a));

/** 깃발 이름이 있으면 그것을, 없으면 음식이나 놀도감 작품, 일정에 붙인 장소 이름을 쓴다 */
export const placeName = (place: IMapPlace) => place.flag?.name ?? linkedPlaceOf(place)?.label ?? "";

export const placeAddress = (place: IMapPlace) => place.flag?.address ?? linkedPlaceOf(place)?.address ?? "";

/** 이 자리에 음식을 추가하거나 버킷리스트에 담을 때 넘길 장소. 깃발 좌표를 그대로 써야 서버가 깃발을 새로 꽂지 않고 버킷리스트를 그 깃발에 잇는다 */
export const placeOf = (place: IMapPlace): IPlace => ({ label: placeName(place), address: placeAddress(place), lat: place.lat, lng: place.lng });

/** 이 자리에서 먹은 음식들의 별점 평균. 상대만 매긴 별점은 빼고 셈하고, 그런 것뿐이면 locked다 */
export const placeRatingOf = (place: Pick<IMapPlace, "foods">): TShownRating | undefined => {
  const shown = place.foods.map(shownRatingOf);
  const ratings = shown.filter(rating => typeof rating === "number");
  if (ratings.length === 0) return shown.find(rating => rating === "locked");
  return ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length;
};

/** 깃발에 표시하지 않아도 갔던 곳으로 치는 까닭. 거기서 같이 먹은 음식이 있으면 food, 같이 본 놀도감 작품이 있으면 play, 이은 버킷리스트 가운데 하나라도 체크했으면 bucket이다 */
export type TAutoVisited = "food" | "play" | "bucket";

export const autoVisitedBy = (place: IMapPlace): TAutoVisited | undefined => {
  if (place.foods.some(food => food.eatenOn !== null)) return "food";
  if (place.plays.some(play => play.seenOn !== null)) return "play";
  if (place.buckets.some(bucket => bucket.done)) return "bucket";
  return undefined;
};

/** 갔던 곳으로 표시했거나 autoVisitedBy가 까닭을 대는 자리 */
export const isPlaceDone = (place: IMapPlace) => Boolean(place.flag?.marks?.includes("visited")) || autoVisitedBy(place) !== undefined;

/**
 * 다녀온 자리(isPlaceDone) 가운데 두 번 이상 간 자리. 같이 먹은 날과 본 날, 지난 함께하는 일정으로 센다.
 * 여행 중에 먹은 음식처럼 날짜가 겹치는 기록은 한 번 간 것으로 친다
 */
export const isPlaceRevisited = (place: IMapPlace, today: string) => {
  if (!isPlaceDone(place)) return false;
  const visits = [
    ...place.foods.flatMap(({ eatenOn }) => (eatenOn === null ? [] : [{ from: eatenOn, to: eatenOn }])),
    ...place.plays.flatMap(({ seenOn }) => (seenOn === null ? [] : [{ from: seenOn, to: seenOn }])),
    ...place.schedules.filter(schedule => schedule.together).flatMap(schedule => pastSpansOf(schedule, today)),
  ].sort((a, b) => a.from.localeCompare(b.from));
  let count = 0;
  let lastDay = "";
  for (const { from, to } of visits) {
    if (from > lastDay) count += 1;
    if (to > lastDay) lastDay = to;
  }
  return count >= 2;
};

/** 깃발에 단 표시에, 다녀온 자리면 visited를 더한 것. 마커 배지와 깃발 거르기가 깃발의 marks 대신 이것을 본다 */
export const shownMarksOf = (place: IMapPlace): TFlagMark[] => {
  const marks = place.flag?.marks ?? [];
  return isPlaceDone(place) ? FLAG_MARKS.filter(mark => mark === "visited" || marks.includes(mark)) : marks;
};

/** 방금 꽂았거나 다시 띄운 깃발. 다시 띄운 깃발은 꽂은 순서의 마지막이 아니라서 flagId로 찾고, 예전 서버의 답에서만 마지막 내 깃발을 고른다 */
export const plantedFlagOf = ({ flagId, flags }: Pick<TPlantedFlag, "flagId" | "flags">) =>
  flagId === undefined ? flags?.findLast(flag => flag.mine) : flags?.find(flag => flag.id === flagId);

/** mark를 달았으면 떼고 안 달았으면 단다. FLAG_MARKS 순서를 지킨다 */
export const toggledMarks = (marks: readonly TFlagMark[], mark: TFlagMark): TFlagMark[] =>
  marks.includes(mark) ? marks.filter(each => each !== mark) : FLAG_MARKS.filter(each => each === mark || marks.includes(each));

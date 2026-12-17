import type { IBucketLink } from "@/features/bucket/api";
import type { IFoodItem } from "@/features/foods/api";
import type { ILatLng, IPlace } from "@/shared/api/types";
import type { IMapFlag } from "./api";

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

/** 지도의 한 자리. 깃발과 그 자리에 붙인 먹도감 음식, 그것들과 이은 버킷리스트를 묶어 마커 하나로 그린다 */
export interface IMapPlace {
  /** 깃발이 있으면 깃발 id로, 없으면 첫 음식 id로 만든다. 앱 지도가 누른 마커를 이 값으로 알려서 ":"을 쓰지 않는다 */
  key: string;
  lat: number;
  lng: number;
  /** 음식에만 장소를 붙인 자리에는 없다 */
  flag?: IMapFlag;
  foods: TPlacedFood[];
  buckets: IBucketLink[];
}

/**
 * 깃발마다 자리를 하나씩 만들고, 음식은 PAIR_METERS 안에서 가장 가까운 자리에 붙인다. 붙일 자리가 없는 음식은 새 자리가 된다.
 * 한 가게에서 담은 음식이 여럿이어도 한 자리에 모인다
 */
export const groupMapPlaces = (flags: readonly IMapFlag[], foods: readonly TPlacedFood[]): IMapPlace[] => {
  const places: IMapPlace[] = flags.map(flag => ({ key: `flag-${flag.id}`, lat: flag.lat, lng: flag.lng, flag, foods: [], buckets: [] }));
  for (const food of foods) {
    let nearest: IMapPlace | undefined;
    let nearestMeters = Infinity;
    for (const place of places) {
      const meters = metersBetween(place, food.place);
      if (meters <= PAIR_METERS && meters < nearestMeters) {
        nearest = place;
        nearestMeters = meters;
      }
    }
    if (nearest) nearest.foods.push(food);
    else places.push({ key: `food-${food.id}`, lat: food.place.lat, lng: food.place.lng, foods: [food], buckets: [] });
  }
  for (const place of places) {
    const buckets = new Map<string, IBucketLink>();
    for (const link of [place.flag?.bucket, ...place.foods.map(food => food.bucket)]) {
      if (link) buckets.set(link.id, link);
    }
    place.buckets = [...buckets.values()];
  }
  return places;
};

/** 깃발 이름이 있으면 그것을, 없으면 음식에 붙인 장소 이름을 쓴다 */
export const placeName = (place: IMapPlace) => place.flag?.name ?? place.foods[0]?.place.label ?? "";

export const placeAddress = (place: IMapPlace) => place.flag?.address ?? place.foods[0]?.place.address ?? "";

/** 이 자리에 음식이나 버킷리스트를 더 담을 때 넘길 장소. 깃발 좌표를 그대로 써야 서버가 버킷리스트를 그 깃발과 잇는다 */
export const placeOf = (place: IMapPlace): IPlace => ({ label: placeName(place), address: placeAddress(place), lat: place.lat, lng: place.lng });

/** 갔던 곳으로 표시했거나 거기서 같이 먹은 음식이 있는 자리 */
export const isPlaceDone = (place: IMapPlace) => Boolean(place.flag?.marks?.includes("visited")) || place.foods.some(food => food.eatenOn !== null);

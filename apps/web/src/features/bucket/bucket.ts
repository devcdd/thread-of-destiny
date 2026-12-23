import { josa, quotedJosa } from "@/shared/lib/josa";
import type { IBucketFood, IBucketItem, TBucketCategory } from "./api";

/** 칩을 보여 주는 순서. server/internal/bucket/bucket.go의 bucketCategories와 같다 */
export const BUCKET_CATEGORIES: { id: TBucketCategory; label: string }[] = [
  { id: "eat", label: "먹기" },
  { id: "go", label: "가기" },
  { id: "do", label: "하기" },
];

export type TBucketFilter = TBucketCategory | "all";

const FILTER_KEY = "tod.bucket.filter";

/** 저장해 둔 값이 지금 없는 카테고리면 전체로 연다 */
export const parseBucketFilter = (raw: string | null): TBucketFilter =>
  BUCKET_CATEGORIES.some(each => each.id === raw) ? (raw as TBucketCategory) : "all";

// 탭을 오가면 버킷리스트 화면을 버리고 새로 그려서, 고른 거르기를 이 창이 닫힐 때까지 남겨 둔다.
export const readBucketFilter = () => {
  try {
    return parseBucketFilter(sessionStorage.getItem(FILTER_KEY));
  } catch {
    return "all";
  }
};

export const saveBucketFilter = (filter: TBucketFilter) => {
  try {
    sessionStorage.setItem(FILTER_KEY, filter);
  } catch {
    // 남기지 못하면 다음에 전체로 열릴 뿐이다.
  }
};

/** 카테고리로 거르면 그 카테고리를 고른 것만 남긴다. 카테고리를 하나도 안 고른 것은 전체에서만 보인다 */
export const filterBucket = (items: IBucketItem[], filter: TBucketFilter) =>
  filter === "all" ? items : items.filter(item => item.categories.includes(filter));

/** 누가 이뤘다고 체크했는지. 체크한 사람이 탈퇴해서 비었으면 undefined다 */
export const doneByLabel = (doneBy: string | null, myId: string, partnerName: string) =>
  doneBy === null ? undefined : `${doneBy === myId ? "내가" : josa(partnerName, "이", "가")} 체크`;

/** 버킷리스트를 지워도 남는 것. 뽑아 둔 깃발은 지도에 없어서 말하지 않는다 */
export const bucketKeptText = ({ food, place }: Pick<IBucketItem, "food" | "place">) => {
  const isOnMap = Boolean(place && !place.hidden);
  if (food) return isOnMap ? `먹도감의 ${quotedJosa(food.name, "과", "와")} 지도의 깃발은 남아요.` : `먹도감의 ${quotedJosa(food.name, "은", "는")} 남아요.`;
  return isOnMap ? "지도의 깃발은 남아요." : "";
};

/** 이은 음식을 같이 먹었는지. 예전 서버는 먹은 날을 보내지 않아서 그때는 undefined다 */
export const isLinkedFoodEaten = (food: IBucketFood) => (food.eatenOn === undefined ? undefined : food.eatenOn !== null);

/** 버킷리스트를 체크했을 때 같이 먹은 음식으로 바꿀지 물어볼 음식. 이은 음식이 아직 먹을 음식일 때만 있다 */
export const foodToEatWith = (item: Pick<IBucketItem, "food">) => (item.food && isLinkedFoodEaten(item.food) === false ? item.food : undefined);

/** 고른 카테고리를 켜고 끈다. 순서는 BUCKET_CATEGORIES를 따른다 */
export const toggleCategory = (selected: TBucketCategory[], id: TBucketCategory) => {
  const next = selected.includes(id) ? selected.filter(each => each !== id) : [...selected, id];
  return BUCKET_CATEGORIES.map(each => each.id).filter(each => next.includes(each));
};

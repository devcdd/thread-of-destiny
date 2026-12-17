import type { IBucketItem, TBucketCategory } from "./api";

/** 칩을 보여 주는 순서. server/internal/bucket/bucket.go의 bucketCategories와 같다 */
export const BUCKET_CATEGORIES: { id: TBucketCategory; label: string }[] = [
  { id: "eat", label: "먹기" },
  { id: "go", label: "가기" },
  { id: "do", label: "하기" },
];

export type TBucketFilter = TBucketCategory | "all";

/** 카테고리로 거르면 그 카테고리를 고른 것만 남긴다. 카테고리를 하나도 안 고른 것은 전체에서만 보인다 */
export const filterBucket = (items: IBucketItem[], filter: TBucketFilter) =>
  filter === "all" ? items : items.filter(item => item.categories.includes(filter));

/** 고른 카테고리를 켜고 끈다. 순서는 BUCKET_CATEGORIES를 따른다 */
export const toggleCategory = (selected: TBucketCategory[], id: TBucketCategory) => {
  const next = selected.includes(id) ? selected.filter(each => each !== id) : [...selected, id];
  return BUCKET_CATEGORIES.map(each => each.id).filter(each => next.includes(each));
};

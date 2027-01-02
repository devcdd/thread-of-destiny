import type { IFoodItem } from "./api";

export const RATING_MAX = 5;
/** 가장 낮은 별점이자 버튼 한 번에 바뀌는 만큼. 서버 food/comments.go의 checkRating과 같다 */
export const RATING_STEP = 0.1;

const TAP_STEP = 0.5;

const toTenth = (rating: number) => Math.round(rating * 10) / 10;

/** 별 줄에서 누른 자리(왼쪽 끝이 0, 오른쪽 끝이 1)의 별점. 별의 왼쪽 반은 0.5점, 오른쪽 반은 1점이다 */
export const ratingAt = (ratio: number) => Math.min(RATING_MAX, Math.max(TAP_STEP, Math.ceil((ratio * RATING_MAX) / TAP_STEP) * TAP_STEP));

/** 버튼으로 한 칸 올리거나(1) 내린(-1) 별점. 끝에서는 그대로다 */
export const nudgeRating = (rating: number, direction: 1 | -1) => Math.min(RATING_MAX, Math.max(RATING_STEP, toTenth(rating + direction * RATING_STEP)));

/** 평균은 소수 첫째 자리까지 적는다 */
export const formatRating = (rating: number) => String(toTenth(rating));

/** 화면에 적을 별점. 상대만 매겨서 가린 별점은 locked다 */
export type TShownRating = number | "locked";

export const ratingTextOf = (rating: TShownRating) => (rating === "locked" ? "???" : formatRating(rating));

/** 먹을 음식으로 되돌린 음식은 댓글을 숨기니 별점도 빼고, 매긴 것이 없으면 undefined다 */
export const shownRatingOf = ({ eatenOn, rating, ratingLocked }: Pick<IFoodItem, "eatenOn" | "rating" | "ratingLocked">): TShownRating | undefined => {
  if (eatenOn === null) return undefined;
  return ratingLocked ? "locked" : (rating ?? undefined);
};

/** 기기에 남긴 초안이나 입력칸의 값을 별점으로 읽는다. 별점이 아니면 null이다 */
export const parseRating = (text: string) => {
  const rating = Number(text);
  // 1.1 * 10처럼 소수 셈의 끝자리가 어긋나서 정수인지 바로 보지 않는다.
  return Math.abs(rating - toTenth(rating)) < 1e-9 && rating >= RATING_STEP && rating <= RATING_MAX ? toTenth(rating) : null;
};

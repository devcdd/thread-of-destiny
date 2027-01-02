export const RATING_MAX = 5;
export const RATING_STEP = 0.5;

/** 별 줄에서 누른 자리(왼쪽 끝이 0, 오른쪽 끝이 1)의 별점. 별의 왼쪽 반은 0.5점, 오른쪽 반은 1점이다 */
export const ratingAt = (ratio: number) => Math.min(RATING_MAX, Math.max(RATING_STEP, Math.ceil(ratio * RATING_MAX * 2) / 2));

/** 평균은 소수 첫째 자리까지 적는다 */
export const formatRating = (rating: number) => String(Math.round(rating * 10) / 10);

/** 기기에 남긴 초안이나 입력칸의 값을 별점으로 읽는다. 별점이 아니면 null이다 */
export const parseRating = (text: string) => {
  const rating = Number(text);
  return Number.isInteger(rating * 2) && rating >= RATING_STEP && rating <= RATING_MAX ? rating : null;
};

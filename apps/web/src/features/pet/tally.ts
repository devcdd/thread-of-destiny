/** 실타래를 받거나 쓴 뒤 숫자를 세는 시간 */
export const TALLY_MS = 700;

/** 세는 중 progress(0~1)에서 보일 수. 처음에 빠르고 끝에서 느려져서 마지막 수가 읽힌다 */
export const tallyAt = (from: number, to: number, progress: number) => {
  if (progress >= 1) return to;
  const eased = 1 - (1 - Math.max(0, progress)) ** 3;
  return Math.round(from + (to - from) * eased);
};

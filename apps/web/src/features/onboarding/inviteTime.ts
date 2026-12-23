const MINUTE = 60_000;

/** 초대 링크가 닫히기까지 남은 시간. "23시간 59분"이나 "12분"으로 적고, 닫히기 직전에는 "1분"이다 */
export const inviteTimeLeft = (expiresAt: string, now: number) => {
  const minutes = Math.max(1, Math.ceil((Date.parse(expiresAt) - now) / MINUTE));
  const hours = Math.floor(minutes / 60);
  if (hours === 0) return `${minutes}분`;
  return minutes % 60 === 0 ? `${hours}시간` : `${hours}시간 ${minutes % 60}분`;
};

/** 지난 시간을 "방금", "3분 전"처럼 적는다. 일주일이 넘으면 날짜를 적는다 */
export const agoOf = (iso: string) => {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "방금";
  if (minutes < 60) return `${minutes}분 전`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}시간 전`;
  if (minutes < 7 * 24 * 60) return `${Math.floor(minutes / (24 * 60))}일 전`;
  const date = new Date(iso);
  return `${date.getMonth() + 1}월 ${date.getDate()}일`;
};

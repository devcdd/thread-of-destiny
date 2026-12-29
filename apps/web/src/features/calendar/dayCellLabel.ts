import { WEEKDAY_LABELS, weekdayOf } from "@/shared/lib/dates";

/** 달력 칸은 좁아서 이름을 줄이고 색과 모양으로 가린다. 스크린 리더에는 2026년 12월 23일 수요일, 서연의 일정 필라테스, 선물 2개처럼 줄이지 않고 읽어 준다 */
export const dayCellLabel = (
  day: string,
  {
    marks,
    schedules,
    foods,
    phoneEvents = [],
    giftCount,
  }: { marks: string[]; schedules: { owner: string; title: string }[]; foods: string[]; phoneEvents?: string[]; giftCount: number },
) => {
  const [year, month, date] = day.split("-").map(Number);
  return [
    `${year}년 ${month}월 ${date}일 ${WEEKDAY_LABELS[weekdayOf(day)]}요일`,
    ...marks,
    ...schedules.map(s => `${s.owner} ${s.title}`),
    ...foods.map(name => `먹도감 ${name}`),
    ...phoneEvents.map(title => `내 폰 캘린더 ${title}`),
    ...(giftCount > 0 ? [`선물 ${giftCount}개`] : []),
  ].join(", ");
};

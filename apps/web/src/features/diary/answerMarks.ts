import type { ICalendarDay, IDailyAnswer } from "./api";

/** 한 사람이 그날 남긴 것의 표시. 글을 썼으면 wrote, 글 없이 오늘의 질문에만 답했으면 answered다 */
export type TDayMark = "wrote" | "answered";

export const dayMarkOf = (wrote: boolean | undefined, answered: boolean | undefined): TDayMark | undefined =>
  wrote ? "wrote" : answered ? "answered" : undefined;

export const calendarMarksOf = (day: ICalendarDay | undefined) => ({
  mine: dayMarkOf(day?.mine, day?.mineAnswered),
  partner: dayMarkOf(day?.partner, day?.partnerAnswered),
});

const who = (mine: boolean, partner: boolean) => (mine && partner ? "둘 다" : mine ? "내가" : partner ? "상대가" : undefined);

/** 달력 날짜 버튼의 이름 뒤에 붙여 스크린 리더가 읽을 말. ", 내가 썼어요, 상대가 질문에 답했어요" */
export const dayMarksLabel = ({ mine, partner }: { mine?: TDayMark; partner?: TDayMark }) => {
  const wrote = who(mine === "wrote", partner === "wrote");
  const answered = who(mine === "answered", partner === "answered");
  return `${wrote ? `, ${wrote} 썼어요` : ""}${answered ? `, ${answered} 질문에 답했어요` : ""}`;
};

/** userId가 그날 질문에 남긴 답 수 */
export const answerCountOf = (answers: IDailyAnswer[] | undefined, userId: string) => (answers ?? []).filter(each => each.authorId === userId).length;

/** 상대가 글 없이 질문에만 답한 날, 상대 칸의 빈 상태 문구 대신 보여 줄 말 */
export const answeredOnlyNote = (isToday: boolean) => (isToday ? "오늘의 질문에 답했어요" : "이 날 질문에 답했어요");

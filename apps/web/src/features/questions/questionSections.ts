import type { IQuestionPage, IQuestionSummary, TQuestionSection } from "./api";
import { awaitsMe } from "./questionStatus";

export interface IQuestionGroup {
  /** 예전 서버가 묶음을 보내지 않으면 비어 있다 */
  section: TQuestionSection | undefined;
  questions: IQuestionSummary[];
}

/**
 * 이어 받은 쪽들을 서버가 준 차례 그대로 묶음별로 나눈다.
 * 쪽을 받는 사이에 차례가 바뀌면 같은 질문이 두 쪽에 올 수 있어서 앞의 것만 남긴다
 */
export const groupQuestions = (pages: IQuestionPage[]): IQuestionGroup[] => {
  const seen = new Set<string>();
  const groups = new Map<TQuestionSection | undefined, IQuestionSummary[]>();
  for (const question of pages.flatMap(page => page.questions)) {
    if (seen.has(question.id)) continue;
    seen.add(question.id);
    const group = groups.get(question.section);
    if (group) group.push(question);
    else groups.set(question.section, [question]);
  }
  return [...groups].map(([section, questions]) => ({ section, questions }));
};

/** 묶음의 제목. 내가 볼 것만 탭 배지와 같은 수를 붙인다. 보관함과 예전 서버의 목록은 묶지 않아서 undefined다 */
export const groupTitleOf = ({ section, questions }: IQuestionGroup, partnerName: string): { text: string; count?: number } | undefined => {
  switch (section) {
    case "pinned":
      return { text: "고정한 질문" };
    case "me": {
      const toAnswer = questions.filter(awaitsMe).length;
      const text = toAnswer === questions.length ? "답할 질문" : toAnswer === 0 ? "새 대화가 온 질문" : "답할 질문과 새 대화";
      return { text, count: questions.length };
    }
    case "partner":
      return { text: `${partnerName}의 답을 기다리는 질문` };
    case "done":
      return { text: "답한 질문" };
    default:
      return undefined;
  }
};

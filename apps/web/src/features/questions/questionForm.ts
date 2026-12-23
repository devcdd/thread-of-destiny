import type { TQuestionKind, TQuestionMode } from "./api";
import type { IQuestionExample } from "./questionExamples";
import { QUESTION_TYPES, questionTypeOf, type TQuestionType } from "./questionTypes";

export interface IQuestionForm {
  type: TQuestionType;
  options: string[];
  /** 내 답으로 같이 고른 선택지의 자리 */
  answer: number | null;
  /** false면 상대의 답만 듣는다. 마음 맞춰 보기는 둘 다 답해야 열려서 끌 수 없다 */
  authorAnswers: boolean;
}

export const EMPTY_QUESTION_FORM: IQuestionForm = { type: "together", options: ["", ""], answer: null, authorAnswers: true };

/** 새 질문을 처음 열 때의 폼. 글로 답하는 예시도 종류를 바꾸면 쓸 빈 선택지 두 칸을 둔다 */
export const formOf = (example?: IQuestionExample): IQuestionForm =>
  example
    ? {
        ...EMPTY_QUESTION_FORM,
        type: example.type,
        options: example.options.length >= 2 ? example.options : EMPTY_QUESTION_FORM.options,
        answer: example.answer ?? null,
      }
    : EMPTY_QUESTION_FORM;

/** 예전 버전은 종류를 kind와 mode로 남겼다 */
type TStoredForm = Partial<IQuestionForm> & { kind?: TQuestionKind; mode?: TQuestionMode };

const storedTypeOf = ({ type, kind, mode }: TStoredForm) => type ?? (kind && mode ? questionTypeOf({ kind, mode }) : undefined);

/** 초안에 남긴 폼을 읽는다. 깨진 초안은 버리고 initial로 시작한다 */
export const parseQuestionForm = (raw: string, initial: IQuestionForm): IQuestionForm => {
  try {
    const value = JSON.parse(raw) as TStoredForm;
    const type = storedTypeOf(value);
    if (type && type in QUESTION_TYPES && Array.isArray(value.options) && value.options.length >= 2) {
      const answer = typeof value.answer === "number" && value.answer < value.options.length ? value.answer : null;
      return { type, options: value.options.map(String), answer, authorAnswers: value.authorAnswers !== false };
    }
  } catch {
    // JSON이 아니면 아래에서 처음 상태로 시작한다.
  }
  return initial;
};

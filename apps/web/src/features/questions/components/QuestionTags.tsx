import type { TQuestionKind, TQuestionMode } from "@/features/questions/api";
import { isOpenText, QUESTION_TYPES, questionTypeOf } from "@/features/questions/questionTypes";

const TAG = "rounded-full border border-line px-2 py-0.5 text-muted";

export const QuestionTags = (form: { kind: TQuestionKind; mode: TQuestionMode }) => (
  <>
    <span className={TAG}>{QUESTION_TYPES[questionTypeOf(form)].label}</span>
    {isOpenText(form) && <span className={TAG}>답이 바로 보여요</span>}
  </>
);

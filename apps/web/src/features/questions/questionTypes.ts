import type { TQuestionKind, TQuestionMode } from "./api";

export type TQuestionType = "together" | "match" | "write";

export interface IQuestionType {
  label: string;
  hint: string;
  /** 새 질문의 빈 칸에 흐리게 보일 예시 */
  placeholder: string;
  kind: TQuestionKind;
  mode: TQuestionMode;
}

/** 답하는 방법(kind)과 정하는 방식(mode)의 조합을 세 가지로 줄여 보여 준다 */
export const QUESTION_TYPES: Record<TQuestionType, IQuestionType> = {
  together: {
    label: "같이 정하기",
    hint: "선택지에서 골라요. 답이 바로 보이고 언제든 바꿔요.",
    placeholder: "이번 주말에 뭐 먹을까?",
    kind: "choice",
    mode: "together",
  },
  match: {
    label: "마음 맞춰 보기",
    hint: "둘 다 고를 때까지 답을 가려요. 열린 뒤에는 못 바꿔요.",
    placeholder: "우리 커플템 뭐 맞출까?",
    kind: "choice",
    mode: "each",
  },
  write: {
    label: "글로 답하기",
    hint: "둘 다 쓸 때까지 답을 가려요. 열린 뒤에는 못 바꿔요.",
    placeholder: "요즘 제일 고마웠던 일은?",
    kind: "text",
    mode: "each",
  },
};

/** 답을 가리지 않는 글 질문. 새로 고를 수는 없고, 예전에 만들었거나 만든 사람이 묻기만 한 글 질문이 여기에 든다 */
export const isOpenText = ({ kind, mode }: { kind: TQuestionKind; mode: TQuestionMode }) => kind === "text" && mode === "together";

/** 답을 가리지 않는 글 질문도 글로 답하기로 본다 */
export const questionTypeOf = ({ kind, mode }: { kind: TQuestionKind; mode: TQuestionMode }): TQuestionType =>
  kind === "text" ? "write" : mode === "each" ? "match" : "together";

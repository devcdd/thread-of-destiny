import type { TQuestionKind, TQuestionMode } from "@/features/questions/api";

export const KIND_LABELS: Record<TQuestionKind, string> = { choice: "고르기", text: "직접 쓰기" };
export const MODE_LABELS: Record<TQuestionMode, string> = { each: "각자 답하기", together: "같이 정하기" };

export const QuestionTags = ({ kind, mode }: { kind: TQuestionKind; mode: TQuestionMode }) => (
  <>
    <span className="rounded-full border border-line px-2 py-0.5 text-muted">{KIND_LABELS[kind]}</span>
    <span className="rounded-full border border-line px-2 py-0.5 text-muted">{MODE_LABELS[mode]}</span>
  </>
);

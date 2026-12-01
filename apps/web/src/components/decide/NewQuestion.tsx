import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createQuestion, type TQuestionKind, type TQuestionMode } from "../../api";
import { queryKeys, useInvalidate } from "../../queries";
import { useDraft } from "../../drafts";
import { haptic } from "../../haptics";
import { navigate } from "../../router";
import { useToast } from "../Toast";
import { PageFooter } from "../PageFooter";
import { PageHeader } from "../PageHeader";
import { BackIcon, Button, Segmented } from "../ui";
import { KIND_LABELS, MODE_LABELS } from "./QuestionTags";

const KIND_OPTIONS = (Object.keys(KIND_LABELS) as TQuestionKind[]).map(id => ({ id, label: KIND_LABELS[id] }));
const MODE_OPTIONS = (Object.keys(MODE_LABELS) as TQuestionMode[]).map(id => ({ id, label: MODE_LABELS[id] }));

const MODE_HINTS: Record<TQuestionMode, string> = {
  each: "둘 다 답할 때까지 서로의 답이 가려져요.",
  together: "답이 바로 보이고, 질문 안에서 대화하며 정해요.",
};

const INPUT =
  "h-10 w-full rounded-2xl border border-line bg-card px-3 outline-none placeholder:text-muted/70 focus:border-ink/40";

export const NewQuestion = ({ onOpenSettings }: { onOpenSettings: () => void }) => {
  const queryClient = useQueryClient();
  const invalidate = useInvalidate();
  const [title, setTitle, clearTitle] = useDraft("new-question");
  const [kind, setKind] = useState<TQuestionKind>("choice");
  const [mode, setMode] = useState<TQuestionMode>("each");
  const [options, setOptions] = useState(["", ""]);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string>();
  const toast = useToast();

  const filled = options.filter(option => option.trim());
  const canSubmit = title.trim() && (kind === "text" || filled.length >= 2);

  const submit = () => {
    setIsSaving(true);
    setError(undefined);
    createQuestion({ title, kind, mode, options: kind === "choice" ? filled : [] })
      .then(question => {
        clearTitle();
        toast("질문을 보냈어요");
        // 방금 만든 질문은 캐시에 넣어 두고 바로 그 화면으로 간다. 목록과 앱바 배지는 다시 받는다.
        queryClient.setQueryData(queryKeys.question(question.id), question);
        void invalidate.questions();
        navigate(`/decide/${question.id}`, { replace: true });
      })
      .catch(reason => {
        haptic("error");
        setError(reason instanceof Error ? reason.message : String(reason));
      })
      .finally(() => setIsSaving(false));
  };

  return (
    <main className="relative mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader onOpenSettings={onOpenSettings}>
        <h1 className="min-w-0">
          <button type="button" onClick={() => navigate("/decide")} className="flex min-w-0 items-center gap-1 rounded-full py-1.5 pr-3 pl-1.5 text-muted hover:text-ink">
            <BackIcon />
            <span className="text-[1.2rem] font-bold text-ink">새 질문</span>
          </button>
        </h1>
      </PageHeader>
      <form
        className="mt-2 flex flex-col gap-5"
        onSubmit={event => {
          event.preventDefault();
          if (canSubmit) submit();
        }}
      >
        <label className="flex flex-col gap-1.5">
          <span className="text-[0.85rem] text-muted">질문</span>
          <input value={title} maxLength={100} placeholder="우리 커플템 뭐 맞출까?" onChange={event => setTitle(event.target.value)} className={INPUT} />
        </label>
        <div className="flex flex-col gap-1.5">
          <span className="text-[0.85rem] text-muted">답하는 방법</span>
          <Segmented options={KIND_OPTIONS} value={kind} onChange={setKind} />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-[0.85rem] text-muted">정하는 방식</span>
          <Segmented options={MODE_OPTIONS} value={mode} onChange={setMode} />
          <span className="text-[0.85rem] text-muted">{MODE_HINTS[mode]}</span>
        </div>
        {kind === "choice" && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[0.85rem] text-muted">선택지 (답하는 사람도 더할 수 있어요)</span>
            {options.map((option, index) => (
              <div key={index} className="flex gap-1.5">
                <input
                  value={option}
                  maxLength={30}
                  placeholder={`선택지 ${index + 1}`}
                  onChange={event => setOptions(current => current.map((each, i) => (i === index ? event.target.value : each)))}
                  className={INPUT}
                />
                {options.length > 2 && (
                  <Button variant="ghost" className="h-10 shrink-0 px-2" onClick={() => setOptions(current => current.filter((_, i) => i !== index))}>
                    빼기
                  </Button>
                )}
              </div>
            ))}
            {options.length < 10 && (
              <Button className="self-start" onClick={() => setOptions(current => [...current, ""])}>
                선택지 더하기
              </Button>
            )}
          </div>
        )}
        {error && <p className="text-thread">{error}</p>}
        <Button type="submit" variant="primary" className="h-11" disabled={!canSubmit || isSaving}>
          {isSaving ? "보내는 중" : "질문 보내기"}
        </Button>
      </form>
      <PageFooter />
    </main>
  );
};

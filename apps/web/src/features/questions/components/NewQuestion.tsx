import { type SetStateAction } from "react";
import { type TQuestionKind, type TQuestionMode } from "@/features/questions/api";
import { markCreatedQuestion } from "@/features/questions/createdQuestion";
import { useCreateQuestionMutation } from "@/features/questions/mutations";
import { useDraft } from "@/shared/lib/drafts";
import { haptic } from "@/shared/lib/haptics";
import { focusNextOnEnter } from "@/shared/lib/keyboard";
import { navigate } from "@/app/router";
import { useToast } from "@/shared/ui/Toast";
import { PageFooter } from "@/shared/ui/PageFooter";
import { goUpTo, PageHeader } from "@/shared/ui/PageHeader";
import { BackIcon, Button, CheckIcon, cx, Segmented, TAP_AREA } from "@/shared/ui/ui";
import { KIND_LABELS, MODE_LABELS } from "./QuestionTags";

const KIND_OPTIONS = (Object.keys(KIND_LABELS) as TQuestionKind[]).map(id => ({ id, label: KIND_LABELS[id] }));
const MODE_OPTIONS = (Object.keys(MODE_LABELS) as TQuestionMode[]).map(id => ({ id, label: MODE_LABELS[id] }));

const MODE_HINTS: Record<TQuestionMode, string> = {
  each: "둘 다 답할 때까지 서로의 답이 가려져요.",
  together: "답이 바로 보이고, 질문 안에서 대화하며 정해요.",
};

interface IFormDraft {
  kind: TQuestionKind;
  mode: TQuestionMode;
  options: string[];
  /** 내 답으로 같이 고른 선택지의 자리 */
  answer: number | null;
}

const EMPTY_FORM: IFormDraft = { kind: "choice", mode: "each", options: ["", ""], answer: null };
const EMPTY_FORM_JSON = JSON.stringify(EMPTY_FORM);

const parseForm = (raw: string): IFormDraft => {
  try {
    const value = JSON.parse(raw) as Partial<IFormDraft>;
    if (value.kind && value.kind in KIND_LABELS && value.mode && value.mode in MODE_LABELS && Array.isArray(value.options) && value.options.length >= 2) {
      const answer = typeof value.answer === "number" && value.answer < value.options.length ? value.answer : null;
      return { kind: value.kind, mode: value.mode, options: value.options.map(String), answer };
    }
  } catch {
    // 깨진 초안은 버리고 처음 상태로 시작한다.
  }
  return EMPTY_FORM;
};

const INPUT =
  "h-10 w-full rounded-2xl border border-line bg-card px-3 outline-none placeholder:text-muted/70 focus:border-ink/40";

export const NewQuestion = () => {
  const [title, setTitle, clearTitle] = useDraft("new-question");
  // 제목 말고 고른 방식과 선택지도 남겨서, 앱이 새로 불러와져도 쓰던 질문이 그대로 남는다.
  const [formJson, setFormJson, clearForm] = useDraft("new-question.form", EMPTY_FORM_JSON);
  const { kind, mode, options, answer } = parseForm(formJson);
  const updateForm = (patch: (form: IFormDraft) => Partial<IFormDraft>) =>
    setFormJson(raw => {
      const form = parseForm(raw);
      return JSON.stringify({ ...form, ...patch(form) });
    });
  const setKind = (next: TQuestionKind) => updateForm(() => ({ kind: next }));
  const setMode = (next: TQuestionMode) => updateForm(() => ({ mode: next }));
  const setOptions = (next: SetStateAction<string[]>) =>
    updateForm(form => ({ options: typeof next === "function" ? next(form.options) : next }));
  const removeOption = (index: number) =>
    updateForm(form => ({
      options: form.options.filter((_, i) => i !== index),
      answer: form.answer === index ? null : form.answer !== null && form.answer > index ? form.answer - 1 : form.answer,
    }));
  const toggleAnswer = (index: number) => {
    haptic("selection");
    updateForm(form => ({ answer: form.answer === index ? null : index }));
  };
  const createMutation = useCreateQuestionMutation();
  const toast = useToast();

  const filled = options.filter(option => option.trim());
  const canSubmit = title.trim() && (kind === "text" || filled.length >= 2);
  const answerLabel = kind === "choice" && answer !== null ? options[answer]?.trim() || undefined : undefined;

  const submit = () => {
    createMutation.mutate(
      { title, kind, mode, options: kind === "choice" ? filled : [], ...(answerLabel && { answer: answerLabel }) },
      {
        onSuccess: question => {
          clearTitle();
          clearForm();
          if (question.mine) toast("질문을 보냈어요");
          else {
            markCreatedQuestion(question.id);
            toast(kind === "text" ? "질문을 보냈어요. 내 답도 적어 주세요" : "질문을 보냈어요. 내 답도 골라 주세요");
          }
          // 방금 만든 질문은 캐시에 들어가 있어서 바로 그 화면으로 간다.
          navigate(`/decide/${question.id}`, { replace: true });
        },
        onError: () => haptic("error"),
      },
    );
  };

  return (
    <main className="relative mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader hasActions>
        <h1 className="min-w-0">
          <button type="button" onClick={() => goUpTo("/decide")} className="flex min-w-0 items-center gap-1 rounded-full py-1.5 pr-3 pl-1.5 text-muted hover:text-ink">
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
          <input
            value={title}
            maxLength={100}
            enterKeyHint={kind === "choice" ? "next" : "done"}
            placeholder="우리 커플템 뭐 맞출까?"
            onKeyDown={focusNextOnEnter}
            onChange={event => setTitle(event.target.value)}
            className={INPUT}
          />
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
          <div role="radiogroup" aria-label="선택지와 내 답" className="flex flex-col gap-1.5">
            <span className="text-[0.85rem] break-keep text-muted">선택지 (답하는 사람도 더할 수 있어요). 동그라미를 누르면 내 답으로 같이 골라요.</span>
            {options.map((option, index) => (
              <div key={index} className="flex items-center gap-2">
                <button
                  type="button"
                  role="radio"
                  aria-checked={answer === index}
                  aria-label={`선택지 ${index + 1} 내 답으로 고르기`}
                  disabled={!option.trim()}
                  onClick={() => toggleAnswer(index)}
                  className={cx(
                    "flex size-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors disabled:opacity-40",
                    TAP_AREA,
                    answer === index ? "border-ink bg-ink text-paper" : "border-line bg-card enabled:hover:border-ink/40",
                  )}
                >
                  {answer === index && <CheckIcon className="size-3.5" />}
                </button>
                <input
                  value={option}
                  maxLength={30}
                  enterKeyHint={index < options.length - 1 ? "next" : "done"}
                  placeholder={`선택지 ${index + 1}`}
                  onKeyDown={focusNextOnEnter}
                  onChange={event => setOptions(current => current.map((each, i) => (i === index ? event.target.value : each)))}
                  className={INPUT}
                />
                {options.length > 2 && (
                  <Button variant="ghost" size="sm" onClick={() => removeOption(index)}>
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
        {createMutation.error && <p className="text-thread">{createMutation.error.message}</p>}
        <Button type="submit" variant="primary" className="h-11" disabled={!canSubmit || createMutation.isPending}>
          {createMutation.isPending ? "보내는 중" : "질문 보내기"}
        </Button>
      </form>
      <PageFooter />
    </main>
  );
};

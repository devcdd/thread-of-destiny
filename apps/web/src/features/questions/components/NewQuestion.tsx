import { type SetStateAction } from "react";
import { useQuietNote } from "@/features/account/useQuietNote";
import { useCreateQuestionMutation } from "@/features/questions/mutations";
import type { IQuestionExample } from "@/features/questions/questionExamples";
import { formOf, parseQuestionForm, type IQuestionForm } from "@/features/questions/questionForm";
import { QUESTION_TYPES } from "@/features/questions/questionTypes";
import { useDraft } from "@/shared/lib/drafts";
import { haptic } from "@/shared/lib/haptics";
import { focusNextOnEnter } from "@/shared/lib/keyboard";
import { navigate } from "@/app/router";
import { useToast } from "@/shared/ui/Toast";
import { FIELD } from "@/shared/ui/form";
import { PageFooter } from "@/shared/ui/PageFooter";
import { Toggle } from "@/shared/ui/Toggle";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { Button, CheckIcon, cx, TAP_AREA } from "@/shared/ui/ui";
import { QuestionTypePicker } from "./QuestionTypePicker";

const goBack = goBackOr("/decide");

/** example을 주면 예시의 질문과 종류, 선택지를 채워서 연다 */
export const NewQuestion = ({ example }: { example?: IQuestionExample }) => {
  // 예시에서 고친 것이 따로 쓰던 질문을 덮지 않게 초안을 나눈다.
  const draftKey = example ? `new-question.${example.id}` : "new-question";
  const [title, setTitle, clearTitle] = useDraft(draftKey, example?.title);
  const initialForm = formOf(example);
  // 제목 말고 고른 방식과 선택지도 남겨서, 앱이 새로 불러와져도 쓰던 질문이 그대로 남는다.
  const [formJson, setFormJson, clearForm] = useDraft(`${draftKey}.form`, JSON.stringify(initialForm));
  const parseForm = (raw: string) => parseQuestionForm(raw, initialForm);
  const form = parseForm(formJson);
  const { type, options, answer } = form;
  const { kind, mode, placeholder } = QUESTION_TYPES[type];
  const canAskOnly = type !== "match";
  const authorAnswers = form.authorAnswers || !canAskOnly;
  const updateForm = (patch: (form: IQuestionForm) => Partial<IQuestionForm>) =>
    setFormJson(raw => {
      const current = parseForm(raw);
      return JSON.stringify({ ...current, ...patch(current) });
    });
  const setOptions = (next: SetStateAction<string[]>) =>
    updateForm(current => ({ options: typeof next === "function" ? next(current.options) : next }));
  const removeOption = (index: number) =>
    updateForm(current => ({
      options: current.options.filter((_, i) => i !== index),
      answer: current.answer === index ? null : current.answer !== null && current.answer > index ? current.answer - 1 : current.answer,
    }));
  const toggleAnswer = (index: number) => {
    haptic("selection");
    updateForm(current => ({ answer: current.answer === index ? null : index }));
  };
  const createMutation = useCreateQuestionMutation();
  const toast = useToast();
  const withQuietNote = useQuietNote();

  const filled = options.filter(option => option.trim());
  const canSubmit = title.trim() && (kind === "text" || filled.length >= 2);
  const answerLabel = kind === "choice" && authorAnswers && answer !== null ? options[answer]?.trim() || undefined : undefined;

  const submit = () => {
    createMutation.mutate(
      { title, kind, mode, options: kind === "choice" ? filled : [], authorAnswers, ...(answerLabel && { answer: answerLabel }) },
      {
        onSuccess: question => {
          clearTitle();
          clearForm();
          if (question.mine || !authorAnswers) toast(withQuietNote("질문을 보냈어요"));
          else toast(withQuietNote(kind === "text" ? "질문을 보냈어요. 내 답도 적어 주세요" : "질문을 보냈어요. 내 답도 골라 주세요"));
          // 방금 만든 질문은 캐시에 들어가 있어서 바로 그 화면으로 간다.
          navigate(`/decide/${question.id}`, { replace: true });
        },
        onError: () => haptic("error"),
      },
    );
  };

  return (
    <main className="relative mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader>
        <BackTitle title="새 질문" onBack={goBack} />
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
            placeholder={placeholder}
            onKeyDown={focusNextOnEnter}
            onChange={event => setTitle(event.target.value)}
            className={cx(FIELD, "h-12 font-bold")}
          />
        </label>
        <QuestionTypePicker value={type} onChange={next => updateForm(() => ({ type: next }))} />
        {kind === "choice" && (
          <div role={authorAnswers ? "radiogroup" : "group"} aria-label={authorAnswers ? "선택지와 내 답" : "선택지"} className="flex flex-col gap-1.5">
            <span className="text-[0.85rem] break-keep text-muted">
              선택지 (답하는 사람도 더할 수 있어요){authorAnswers && ". 동그라미를 누르면 내 답으로 같이 골라요."}
            </span>
            {options.map((option, index) => (
              <div key={index} className="flex items-center gap-2">
                {authorAnswers && (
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
                )}
                <input
                  value={option}
                  maxLength={30}
                  enterKeyHint={index < options.length - 1 ? "next" : "done"}
                  placeholder={`선택지 ${index + 1}`}
                  onKeyDown={focusNextOnEnter}
                  onChange={event => setOptions(current => current.map((each, i) => (i === index ? event.target.value : each)))}
                  className={cx(FIELD, "h-12 min-w-0")}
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
        {canAskOnly && (
          <Toggle
            label="나도 답할게요"
            hint={authorAnswers ? "내 답은 보낸 뒤에 적어도 돼요." : "상대의 답만 들어요. 내 답은 기다리지 않아요."}
            checked={authorAnswers}
            onChange={() => updateForm(current => ({ authorAnswers: !current.authorAnswers }))}
          />
        )}
        {createMutation.error && <p className="text-thread">{createMutation.error.message}</p>}
        <Button type="submit" variant="primary" className="h-11" disabled={!canSubmit || createMutation.isPending}>
          {createMutation.isPending ? "보내는 중" : "질문 보내기"}
        </Button>
      </form>
      <PageFooter hasTabBar={false} />
    </main>
  );
};

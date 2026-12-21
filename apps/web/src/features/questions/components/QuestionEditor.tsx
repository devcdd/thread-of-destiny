import { useState } from "react";
import { type IQuestion } from "@/features/questions/api";
import { useUpdateQuestionMutation } from "@/features/questions/mutations";
import { haptic } from "@/shared/lib/haptics";
import { focusNextOnEnter } from "@/shared/lib/keyboard";
import { useToast } from "@/shared/ui/Toast";
import { Button, Modal } from "@/shared/ui/ui";

const INPUT = "h-10 w-full min-w-0 rounded-2xl border border-line bg-paper/60 px-3 outline-none placeholder:text-muted/70 focus:border-ink/40";

/** 상대가 답하기 전까지 만든 사람이 질문과 선택지를 고친다 */
export const QuestionEditor = ({ question, partnerName, onClose }: { question: IQuestion; partnerName: string; onClose: () => void }) => {
  const [initial] = useState(() => ({ title: question.title, options: question.options.map(({ id, label }) => ({ id, label })) }));
  const [title, setTitle] = useState(initial.title);
  const [options, setOptions] = useState<{ id?: string; label: string }[]>(initial.options);
  const updateMutation = useUpdateQuestionMutation();
  const toast = useToast();
  const isChoice = question.kind === "choice";
  const filled = options.filter(option => option.label.trim());
  const canSave = title.trim() !== "" && (!isChoice || filled.length >= 2) && !updateMutation.isPending;
  const isDirty = title !== initial.title || JSON.stringify(options) !== JSON.stringify(initial.options);
  const myOptionId = question.mine?.optionId;
  const dropsMyAnswer = isChoice && myOptionId && !filled.some(option => option.id === myOptionId);
  const setLabel = (index: number, label: string) => setOptions(current => current.map((each, i) => (i === index ? { ...each, label } : each)));

  const save = () => {
    if (!canSave) return;
    updateMutation.mutate(
      { id: question.id, input: { title, options: isChoice ? filled : [] } },
      {
        onSuccess: () => {
          toast("질문을 수정했어요");
          onClose();
        },
        onError: () => haptic("error"),
      },
    );
  };

  return (
    <Modal label="질문 수정하기" title="질문 수정하기" isDirty={isDirty} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={event => {
          event.preventDefault();
          save();
        }}
      >
        <label className="flex flex-col gap-1.5">
          <span className="text-[0.85rem] text-muted">질문</span>
          <input
            value={title}
            maxLength={100}
            enterKeyHint={isChoice ? "next" : "done"}
            onKeyDown={focusNextOnEnter}
            onChange={event => setTitle(event.target.value)}
            className={INPUT}
          />
        </label>
        {isChoice && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[0.85rem] text-muted">선택지</span>
            {options.map((option, index) => (
              <div key={option.id ?? `new-${index}`} className="flex items-center gap-1.5">
                <input
                  value={option.label}
                  maxLength={30}
                  enterKeyHint={index < options.length - 1 ? "next" : "done"}
                  placeholder={`선택지 ${index + 1}`}
                  aria-label={`선택지 ${index + 1}`}
                  onKeyDown={focusNextOnEnter}
                  onChange={event => setLabel(index, event.target.value)}
                  className={INPUT}
                />
                {options.length > 2 && (
                  <Button variant="ghost" size="sm" onClick={() => setOptions(current => current.filter((_, i) => i !== index))}>
                    빼기
                  </Button>
                )}
              </div>
            ))}
            {options.length < 10 && (
              <Button size="sm" className="mt-1 self-start" onClick={() => setOptions(current => [...current, { label: "" }])}>
                선택지 더하기
              </Button>
            )}
          </div>
        )}
        <p className="text-[0.85rem] break-keep text-muted">
          {dropsMyAnswer ? "내가 고른 선택지를 빼면 내 답도 지워져요. " : ""}
          수정해도 {partnerName}에게 다시 알리지 않아요.
        </p>
        {updateMutation.error && <p className="text-[0.85rem] text-thread">{updateMutation.error.message}</p>}
        <Button type="submit" variant="primary" className="self-end" disabled={!canSave}>
          {updateMutation.isPending ? "저장하는 중" : "저장"}
        </Button>
      </form>
    </Modal>
  );
};

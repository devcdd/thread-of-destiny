import { useMe } from "@/features/account/queries";
import { useState } from "react";
import { type IQuestion } from "@/features/questions/api";
import { useUpdateQuestionMutation } from "@/features/questions/mutations";
import { QUESTION_TYPES, questionTypeOf } from "@/features/questions/questionTypes";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { focusNextOnEnter } from "@/shared/lib/keyboard";
import { useToast } from "@/shared/ui/Toast";
import { Toggle } from "@/shared/ui/Toggle";
import { FIELD } from "@/shared/ui/form";
import { Button, cx, Modal } from "@/shared/ui/ui";
import { QuestionTypePicker } from "./QuestionTypePicker";

interface IOptionDraft {
  id?: string;
  label: string;
}

const EMPTY_OPTIONS: IOptionDraft[] = [{ label: "" }, { label: "" }];

/** 상대가 답하기 전까지 만든 사람이 질문과 선택지, 종류를 고친다. 상대가 답한 뒤에는 질문 글만 고친다 */
export const QuestionEditor = ({ question, partnerName, onClose }: { question: IQuestion; partnerName: string; onClose: () => void }) => {
  const [initial] = useState(() => ({
    title: question.title,
    type: questionTypeOf(question),
    authorAnswers: question.authorAnswers !== false,
    options: question.kind === "choice" ? question.options.map(({ id, label }): IOptionDraft => ({ id, label })) : EMPTY_OPTIONS,
  }));
  const [title, setTitle] = useState(initial.title);
  const [type, setType] = useState(initial.type);
  const [authorAnswers, setAuthorAnswers] = useState(initial.authorAnswers);
  const [options, setOptions] = useState(initial.options);
  const updateMutation = useUpdateQuestionMutation();
  const toast = useToast();
  const isQuiet = useMe().data?.quietMode ?? false;
  // 예전 대화는 답으로도 쳐서, 종류를 바꾸면 답했는지가 달라져 서버도 막는다.
  const canChangeType = question.messages.length === 0;
  const { kind, mode } = QUESTION_TYPES[type];
  const isTitleOnly = !question.canEdit;
  const isChoice = kind === "choice" && !isTitleOnly;
  // 이미 답했으면 묻기만 한 질문이 될 수 없고, 마음 맞춰 보기는 둘 다 답해야 열린다.
  const canAskOnly = canChangeType && !isTitleOnly && type !== "match" && !question.mine;
  const willAnswer = authorAnswers || type === "match";
  const isTypeChanged = type !== initial.type || willAnswer !== initial.authorAnswers;
  const filled = options.filter(option => option.label.trim());
  const canSave = title.trim() !== "" && (!isChoice || filled.length >= 2) && !updateMutation.isPending;
  const isDirty = title !== initial.title || isTypeChanged || JSON.stringify(options) !== JSON.stringify(initial.options);
  const dropsMyAnswer = question.mine && (kind !== question.kind || (isChoice && !filled.some(option => option.id === question.mine?.optionId)));
  const setLabel = (index: number, label: string) => setOptions(current => current.map((each, i) => (i === index ? { ...each, label } : each)));

  const save = () => {
    if (!canSave) return;
    const rest = { options: isChoice ? filled : [], ...(isTypeChanged && { form: { kind, mode, authorAnswers: willAnswer } }) };
    updateMutation.mutate(
      { id: question.id, input: { title, ...(!isTitleOnly && rest) } },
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
            className={cx(FIELD, "h-12 font-bold")}
          />
        </label>
        {!isTitleOnly &&
          (canChangeType ? (
            <QuestionTypePicker value={type} onChange={setType} />
          ) : (
            <p className="text-[0.85rem] break-keep text-muted">예전 대화가 있는 질문이라 {QUESTION_TYPES[type].label}에서 다른 종류로는 바꿀 수 없어요.</p>
          ))}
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
                  className={cx(FIELD, "h-12 min-w-0")}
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
        {canAskOnly && (
          <Toggle
            label="나도 답할게요"
            hint={authorAnswers ? undefined : `${partnerName}의 답만 들어요. 내 답은 기다리지 않아요.`}
            checked={authorAnswers}
            onChange={() => setAuthorAnswers(on => !on)}
          />
        )}
        {isTitleOnly ? (
          <p className="text-[0.85rem] break-keep text-muted">
            {josa(partnerName, "이", "가")} 답한 뒤라 질문 글만 수정할 수 있어요. 수정하면 질문 옆에 수정됨이 붙어요.
          </p>
        ) : (
          <p className="text-[0.85rem] break-keep text-muted">
            {dropsMyAnswer ? (kind === question.kind ? "내가 고른 선택지를 빼면 내 답도 지워져요. " : "종류를 바꾸면 내가 한 답은 지워져요. ") : ""}
            {isQuiet ? "살금살금 모드라 알림은 가지 않아요." : `수정하면 ${partnerName}에게 알림이 가요.`}
          </p>
        )}
        {updateMutation.error && <p className="text-[0.85rem] text-thread">{updateMutation.error.message}</p>}
        <Button type="submit" variant="primary" className="self-end" disabled={!canSave}>
          {updateMutation.isPending ? "수정하는 중" : "수정하기"}
        </Button>
      </form>
    </Modal>
  );
};

import { useState, type ReactNode } from "react";
import { type IQuestion } from "@/features/questions/api";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { Button, cx } from "@/shared/ui/ui";

/** 답이 갈린 질문의 결론을 하나 고른다. 정하는 순간 상대에게 알림이 가서, 고른 뒤 버튼을 한 번 더 눌러야 정해진다 */
export const DecisionPicker = ({
  question: q,
  userId,
  partnerName,
  isBusy,
  onDecide,
  children,
}: {
  question: IQuestion;
  userId: string;
  partnerName: string;
  isBusy: boolean;
  onDecide: (option: IQuestion["options"][number]) => Promise<void>;
  /** 선택지 아래에 둘 것. 답이 잠긴 질문은 여기서 선택지를 더한다 */
  children?: ReactNode;
}) => {
  const [pickedId, setPickedId] = useState<string>();
  const [isChanging, setIsChanging] = useState(false);
  const { decision } = q;

  if (decision && !isChanging) {
    return (
      <p className="mt-2 flex flex-wrap items-center justify-center gap-2 text-[0.9rem] text-muted">
        <span>{decision.by === userId ? "내가" : josa(partnerName, "이", "가")} 골랐어요.</span>
        <Button size="sm" disabled={isBusy} onClick={() => setIsChanging(true)}>
          결론 바꾸기
        </Button>
      </p>
    );
  }

  const picked = q.options.find(option => option.id === (pickedId ?? decision?.optionId));
  const close = () => {
    setPickedId(undefined);
    setIsChanging(false);
  };
  return (
    <div className="mt-1 flex flex-col items-center gap-3">
      <p className="text-center text-[0.95rem] break-keep text-muted">{decision ? "무엇으로 바꿀까요?" : "그래서 뭐로 할까요?"}</p>
      <div role="radiogroup" aria-label="결론" className="flex max-w-full flex-wrap justify-center gap-2">
        {q.options.map(option => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={option.id === picked?.id}
            disabled={isBusy}
            onClick={() => {
              haptic("selection");
              setPickedId(option.id);
            }}
            className={cx(
              "min-h-11 max-w-full rounded-3xl border px-4 py-1.5 break-keep transition-colors",
              option.id === picked?.id ? "border-ink bg-ink text-paper" : "border-line hover:border-ink/40",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
      {children && <div className="w-full">{children}</div>}
      <div className="flex gap-1">
        {decision && (
          <Button variant="ghost" onClick={close}>
            취소
          </Button>
        )}
        <Button
          variant="primary"
          disabled={isBusy || !picked || picked.id === decision?.optionId}
          onClick={() => picked && void onDecide(picked).then(close).catch(() => undefined)}
        >
          {decision ? "이걸로 바꾸기" : "이걸로 정하기"}
        </Button>
      </div>
    </div>
  );
};

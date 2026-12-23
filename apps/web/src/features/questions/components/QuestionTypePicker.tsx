import { QUESTION_TYPES, type TQuestionType } from "@/features/questions/questionTypes";
import { haptic } from "@/shared/lib/haptics";
import { CheckIcon, cx } from "@/shared/ui/ui";

const TYPES = Object.keys(QUESTION_TYPES) as TQuestionType[];

/** 눌러 보지 않아도 무엇이 다른지 알게 세 가지의 설명을 모두 펼쳐 둔다 */
export const QuestionTypePicker = ({ value, onChange }: { value: TQuestionType; onChange: (type: TQuestionType) => void }) => (
  <div role="radiogroup" aria-label="어떤 질문이에요?" className="flex flex-col gap-1.5">
    <span aria-hidden className="text-[0.85rem] text-muted">
      어떤 질문이에요?
    </span>
    {TYPES.map(type => {
      const isPicked = type === value;
      return (
        <button
          key={type}
          type="button"
          role="radio"
          aria-checked={isPicked}
          onClick={() => {
            if (isPicked) return;
            haptic("selection");
            onChange(type);
          }}
          className={cx(
            "flex min-h-11 items-center gap-2 rounded-xl border bg-card px-4 py-2 text-left transition-colors",
            isPicked ? "border-ink" : "border-line hover:border-ink/40",
          )}
        >
          <span className="min-w-0 flex-1">
            <span className={cx("block", isPicked && "font-bold")}>{QUESTION_TYPES[type].label}</span>
            <span className="block text-[0.85rem] break-keep text-muted">{QUESTION_TYPES[type].hint}</span>
          </span>
          {isPicked && <CheckIcon className="size-4 shrink-0" />}
        </button>
      );
    })}
  </div>
);

import { navigate } from "@/app/router";
import { useQuestion } from "@/features/questions/queries";
import { ApiError } from "@/shared/api/client";
import { CloseIcon, cx, TAP_AREA, TAP_AREA_Y } from "@/shared/ui/ui";

/** 말풍선 위에 작게 보이는 질문. 누르면 질문으로 간다 */
export const AttachedQuestionLabel = ({ id }: { id: string }) => {
  const { data: question } = useQuestion(id);
  return (
    <button
      type="button"
      aria-label={question && `질문 열기: ${question.title}`}
      onClick={() => navigate(`/decide/${id}`)}
      className={cx("mb-0.5 flex h-5 max-w-[80%] items-center gap-1 px-1 text-[0.75rem] text-muted hover:text-ink active:opacity-60", TAP_AREA_Y)}
    >
      <span className="shrink-0 font-bold text-thread">정하자</span>
      <span className="truncate">{question?.title}</span>
    </button>
  );
};

/** 입력칸 위에 붙은 질문. 떼기 전까지 보내는 메시지마다 이 질문이 붙는다 */
export const AttachedQuestionChip = ({ id, onDetach }: { id: string; onDetach: () => void }) => {
  const { data: question, error } = useQuestion(id);
  const isGone = error instanceof ApiError && error.status === 404;
  return (
    <span className="flex h-8 max-w-full min-w-0 items-center gap-1.5 rounded-full border border-line bg-card pr-1 pl-2.5 text-[0.85rem]">
      <span className="shrink-0 font-bold text-thread">정하자</span>
      <span className="truncate">{isGone ? "지워진 질문이에요" : question?.title}</span>
      <button
        type="button"
        aria-label="질문 떼기"
        onMouseDown={event => event.preventDefault()}
        onClick={onDetach}
        className={cx("flex size-6 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink active:opacity-60 [&_svg]:size-3.5", TAP_AREA)}
      >
        <CloseIcon />
      </button>
    </span>
  );
};

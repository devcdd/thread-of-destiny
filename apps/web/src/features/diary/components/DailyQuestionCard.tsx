import { ChevronIcon, cx } from "@/shared/ui/ui";

/** 끄적끄적의 나, 상대 탭과 글 칸 사이에 두는 그날의 질문. 누르면 질문 답하기를 켠 채 내 에디터를 연다 */
export const DailyQuestionCard = ({
  text,
  isToday,
  hasAnswered,
  onAnswer,
}: {
  /** 상대 이름을 채운 질문 */
  text: string;
  isToday: boolean;
  hasAnswered: boolean;
  /** 지금 답을 쓰거나 고칠 수 없으면 주지 않는다 */
  onAnswer?: () => void;
}) => {
  const body = (
    <>
      <span className="line-clamp-2 min-w-0 flex-1 text-[0.9rem] leading-snug break-keep">
        <span className="font-bold text-thread">Q.</span>
        <span className="sr-only">{isToday ? "오늘의 질문" : "이 날의 질문"}</span> {text}
      </span>
      {hasAnswered && <span className="shrink-0 text-[0.75rem] text-muted">답했어요</span>}
      {onAnswer && (
        <span className="-ml-1 flex shrink-0 text-muted">
          <ChevronIcon direction="right" />
        </span>
      )}
    </>
  );
  const className = "mb-3 flex w-full items-center gap-2 rounded-2xl border border-line bg-card py-2 pr-2 pl-3.5 text-left";
  return onAnswer ? (
    <button type="button" onClick={onAnswer} className={cx(className, "hover:border-ink/30 active:opacity-60")}>
      {body}
    </button>
  ) : (
    <section className={className}>{body}</section>
  );
};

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
      <span className="flex w-full items-center justify-between gap-2">
        <span className="text-[0.8rem] font-bold text-thread">{isToday ? "오늘의 질문" : "이 날의 질문"}</span>
        {(hasAnswered || onAnswer) && (
          <span className="flex items-center text-[0.8rem] text-muted">
            {hasAnswered ? (onAnswer ? "답 고치기" : "답했어요") : "답하기"}
            {onAnswer && (
              <span className="-mr-1.5 flex">
                <ChevronIcon direction="right" />
              </span>
            )}
          </span>
        )}
      </span>
      <span className="block text-[1.05rem] leading-snug font-bold break-keep">{text}</span>
    </>
  );
  const className = "mb-3 flex w-full flex-col gap-1 rounded-3xl border border-line bg-card px-4 pt-3 pb-3.5 text-left";
  return onAnswer ? (
    <button type="button" onClick={onAnswer} className={cx(className, "hover:border-ink/30 active:opacity-60")}>
      {body}
    </button>
  ) : (
    <section aria-label={isToday ? "오늘의 질문" : "이 날의 질문"} className={className}>
      {body}
    </section>
  );
};

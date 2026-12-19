import type { IDailyAnswer } from "@/features/diary/api";
import { ChevronIcon } from "@/shared/ui/ui";

/** 끄적끄적의 나, 상대 탭과 글 칸 사이에 두는 그날의 질문. 누르면 두 사람의 답을 보고 답을 남기는 창을 연다 */
export const DailyQuestionCard = ({
  text,
  isToday,
  answers,
  colorOf,
  onOpen,
}: {
  /** 상대 이름을 채운 질문 */
  text: string;
  isToday: boolean;
  answers: IDailyAnswer[];
  colorOf: (userId: string) => string;
  onOpen: () => void;
}) => {
  const authors = [...new Set(answers.map(each => each.authorId))];
  return (
    <button
      type="button"
      onClick={onOpen}
      className="mb-3 flex w-full items-center gap-2 rounded-2xl border border-line bg-card py-2 pr-2 pl-3.5 text-left hover:border-ink/30 active:opacity-60"
    >
      <span className="line-clamp-2 min-w-0 flex-1 text-[0.9rem] leading-snug break-keep">
        <span className="font-bold text-thread">Q.</span>
        <span className="sr-only">{isToday ? "오늘의 질문" : "이 날의 질문"}</span> {text}
      </span>
      {answers.length > 0 && (
        <span className="flex shrink-0 items-center gap-1 text-[0.75rem] text-muted">
          {authors.map(id => (
            <span key={id} aria-hidden className="size-1.5 rounded-full" style={{ background: colorOf(id) }} />
          ))}
          답 {answers.length}개
        </span>
      )}
      <span className="-ml-1 flex shrink-0 text-muted">
        <ChevronIcon direction="right" />
      </span>
    </button>
  );
};

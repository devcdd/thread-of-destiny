import type { TDayMark } from "@/features/diary/answerMarks";
import { cx } from "@/shared/ui/ui";

/** 그날 남긴 것을 알리는 점. 글을 썼으면 채우고, 글 없이 오늘의 질문에만 답했으면 테두리만 그린다 */
export const DayMarkDot = ({ mark, color, className }: { mark: TDayMark; color: string; className?: string }) => (
  <span
    aria-hidden
    className={cx("size-1.5 shrink-0 rounded-full", mark === "answered" && "border", className)}
    style={mark === "wrote" ? { background: color } : { borderColor: color }}
  />
);

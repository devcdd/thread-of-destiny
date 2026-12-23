import { useState } from "react";
import { type IQuestion } from "@/features/questions/api";
import { resultOf } from "@/features/questions/questionStatus";
import { type IUser } from "@/shared/api/types";
import { inkOf } from "@/shared/lib/colors";
import { ChevronIcon, cx, TAP_AREA } from "@/shared/ui/ui";

/** 대화 위에 붙여 두는 질문과 서로의 답. 글로 쓴 답은 길어서 한 줄로 줄이고, 펼치면 대화를 떠나지 않고 다 읽는다 */
export const ChatTopic = ({
  question: q,
  user,
  partner,
  colors,
}: {
  question: IQuestion;
  user: IUser;
  partner: IUser;
  colors: { mine: string; partner: string };
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const isText = q.kind === "text";
  const result = resultOf(q, partner.nickname);
  const answers = [
    { name: user.nickname, color: colors.mine, answer: q.mine },
    { name: partner.nickname, color: colors.partner, answer: q.partner },
  ].flatMap(({ name, color, answer }) => {
    const text = answer?.body ?? q.options.find(option => option.id === answer?.optionId)?.label;
    return text ? { name, color, text } : [];
  });
  const canOpen = isText && answers.length > 0;
  return (
    <div className="shrink-0 border-b border-line px-3 pb-2 sm:px-0">
      <div className="mx-auto flex max-w-3xl items-start gap-1 px-1 text-[0.9rem] sm:px-7">
        <div className={cx("min-w-0 flex-1 select-text", isOpen && "max-h-[40dvh] overflow-y-auto overscroll-contain")}>
          <p className={cx("break-keep text-muted", !isOpen && "line-clamp-2")}>{q.title}</p>
          {result?.isSettled ? (
            <p className="font-bold break-keep text-thread">{result.text}</p>
          ) : (
            answers.map(({ name, color, text }) => (
              <p key={name} className={isOpen ? "mt-1 break-keep wrap-break-word whitespace-pre-wrap" : isText ? "truncate" : "break-keep"}>
                <span className="mr-1.5 font-bold" style={{ color: inkOf(color) }}>
                  {name}
                </span>
                {text}
              </p>
            ))
          )}
        </div>
        {canOpen && (
          <button
            type="button"
            aria-label={isOpen ? "답 접기" : "답 펼치기"}
            aria-expanded={isOpen}
            onClick={() => setIsOpen(open => !open)}
            className={cx("mt-2 flex size-7 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink active:opacity-60", TAP_AREA)}
          >
            <span className={isOpen ? "-rotate-90" : "rotate-90"}>
              <ChevronIcon direction="right" />
            </span>
          </button>
        )}
      </div>
    </div>
  );
};

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { addQuestionMessage, type IUser } from "../../api";
import { onColorOf } from "../../colors";
import { formatTime } from "../../dates";
import { useDraft } from "../../drafts";
import { haptic } from "../../haptics";
import { queryKeys, useInvalidate, useQuestion } from "../../queries";
import { navigate } from "../../router";
import { IS_NATIVE_SHELL } from "../../shell";
import { PageHeader } from "../PageHeader";
import { BackIcon, Button, cx, smoothScroll } from "../ui";

// 대화 알림은 상대가 끈 동안 오지 않고 앱 밖 웹에는 아예 없어서, 화면을 열어 둔 동안 이 간격으로 새 메시지를 받아온다. 창이 가려지면 쿼리가 알아서 멈춘다.
const POLL_MS = 5000;

interface IQuestionChatProps {
  id: string;
  user: IUser;
  partner: IUser;
  colors: { mine: string; partner: string };
  onOpenSettings: () => void;
}

/** 같이 정하기 질문의 대화. 질문 화면의 "대화 더 나누기"로 들어온다 */
export const QuestionChat = ({ id, user, partner, colors, onOpenSettings }: IQuestionChatProps) => {
  const questionQuery = useQuestion(id, { refetchInterval: POLL_MS });
  const question = questionQuery.data;
  const queryClient = useQueryClient();
  const invalidate = useInvalidate();
  const [sendError, setError] = useState<string>();
  const error = sendError ?? questionQuery.error?.message;
  const [text, setText] = useDraft(`chat.${id}`);
  const [isSending, setIsSending] = useState(false);
  const lastCountRef = useRef(0);

  // 새 메시지가 오면 맨 아래로 내린다. 처음 열 때는 바로, 그 뒤에는 부드럽게 내린다.
  const count = question?.messages.length ?? 0;
  useEffect(() => {
    if (count === 0 || count === lastCountRef.current) return;
    window.scrollTo({ top: document.body.scrollHeight, behavior: lastCountRef.current === 0 ? "auto" : smoothScroll() });
    lastCountRef.current = count;
  }, [count]);

  const send = () => {
    if (!text.trim()) return;
    setIsSending(true);
    addQuestionMessage(id, text)
      .then(next => {
        haptic("light");
        queryClient.setQueryData(queryKeys.question(id), next);
        // 목록의 대화 수가 같이 바뀐다.
        void invalidate.questions();
        setError(undefined);
        setText("");
      })
      .catch(reason => {
        haptic("error");
        setError(reason instanceof Error ? reason.message : String(reason));
      })
      .finally(() => setIsSending(false));
  };

  const colorOf = (authorId: string) => (authorId === user.id ? colors.mine : colors.partner);

  return (
    <main className={cx("mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6", IS_NATIVE_SHELL ? "pb-24" : "pb-44")}>
      <PageHeader onOpenSettings={onOpenSettings}>
        <button type="button" onClick={() => navigate(`/decide/${id}`)} className="flex min-w-0 items-center gap-1 rounded-full py-1.5 pr-3 pl-1.5 text-muted hover:text-ink">
          <BackIcon />
          <span className="min-w-0 truncate font-bold text-ink">{question?.title ?? "대화"}</span>
        </button>
      </PageHeader>

      {question && question.mode !== "together" && (
        <p className="py-16 text-center text-muted">같이 정하기 질문에서만 대화할 수 있어요.</p>
      )}
      {question?.mode === "together" && question.messages.length === 0 && (
        <p className="py-16 text-center text-muted">{partner.nickname}에게 먼저 말을 걸어 봐요.</p>
      )}
      <ul className="mt-2 flex flex-col gap-1.5">
        {question?.messages.map((message, index, all) => {
          const isMine = message.authorId === user.id;
          // 같은 사람이 같은 분에 이어 보낸 메시지는 마지막 것에만 시각을 붙인다.
          const next = all[index + 1];
          const showTime =
            !next || next.authorId !== message.authorId || formatTime(next.createdAt) !== formatTime(message.createdAt);
          return (
            <li key={message.id} className={cx("flex flex-col", isMine ? "items-end" : "items-start")}>
              <p
                className="max-w-[80%] rounded-2xl px-3.5 py-2 leading-snug break-keep wrap-break-word whitespace-pre-wrap"
                style={{ background: colorOf(message.authorId), color: onColorOf(colorOf(message.authorId)) }}
              >
                {message.body}
              </p>
              {showTime && <span className="mt-0.5 px-1 text-[0.75rem] text-muted">{formatTime(message.createdAt)}</span>}
            </li>
          );
        })}
      </ul>
      {error && <p className="mt-3 text-center text-[0.9rem] text-thread">{error}</p>}

      {question?.mode === "together" && (
        <form
          onSubmit={event => {
            event.preventDefault();
            send();
          }}
          className={cx(
            "fixed inset-x-0 z-20 border-t border-line bg-paper/95 px-3 py-2.5 backdrop-blur sm:px-0",
            // 웹은 하단 앱바 바로 위에 붙인다. 키보드가 올라오면 키보드 바로 위로 올린다.
            IS_NATIVE_SHELL
              ? "bottom-[var(--kb,0px)] pb-[max(0.625rem,env(safe-area-inset-bottom))]"
              : "bottom-[max(calc(4rem+env(safe-area-inset-bottom)),var(--kb,0px))]",
          )}
        >
          <div className="mx-auto flex max-w-3xl gap-1.5 sm:px-6">
            <input
              value={text}
              maxLength={500}
              placeholder="대화 남기기"
              onChange={event => setText(event.target.value)}
              className="h-11 min-w-0 flex-1 rounded-full border border-line bg-card px-4 outline-none placeholder:text-muted/70 focus:border-ink/40"
            />
            <Button type="submit" variant="primary" className="h-11 shrink-0" disabled={isSending || !text.trim()}>
              보내기
            </Button>
          </div>
        </form>
      )}
    </main>
  );
};

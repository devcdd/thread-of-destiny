import { useCallback, useEffect, useRef, useState } from "react";
import { addQuestionMessage, getQuestion, type IQuestion, type IUser } from "../../api";
import { formatTime } from "../../dates";
import { haptic } from "../../haptics";
import { navigate } from "../../router";
import { IS_NATIVE_SHELL } from "../../shell";
import { BackIcon, Button, cx, PageHeader } from "../ui";

// 푸시가 없어서 화면을 열어 둔 동안 이 간격으로 새 메시지를 받아온다.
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
  const [question, setQuestion] = useState<IQuestion>();
  const [error, setError] = useState<string>();
  const [text, setText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const lastCountRef = useRef(0);

  const load = useCallback(
    () =>
      getQuestion(id)
        .then(next => {
          setQuestion(next);
          setError(undefined);
        })
        .catch(reason => setError(reason instanceof Error ? reason.message : String(reason))),
    [id],
  );

  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  // 새 메시지가 오면 맨 아래로 내린다. 처음 열 때는 바로, 그 뒤에는 부드럽게 내린다.
  const count = question?.messages.length ?? 0;
  useEffect(() => {
    if (count === 0 || count === lastCountRef.current) return;
    window.scrollTo({ top: document.body.scrollHeight, behavior: lastCountRef.current === 0 ? "auto" : "smooth" });
    lastCountRef.current = count;
  }, [count]);

  const send = () => {
    if (!text.trim()) return;
    setIsSending(true);
    addQuestionMessage(id, text)
      .then(next => {
        haptic("light");
        setQuestion(next);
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
    <main className="mx-auto min-h-dvh max-w-2xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-44 sm:px-6">
      <PageHeader onOpenSettings={onOpenSettings}>
        <button
          type="button"
          aria-label="질문으로"
          onClick={() => navigate(`/decide/${id}`)}
          className="rounded-full p-1.5 text-muted hover:text-ink"
        >
          <BackIcon />
        </button>
        <span className="min-w-0 truncate font-bold">{question?.title ?? "대화"}</span>
      </PageHeader>

      {question && question.mode !== "together" && (
        <p className="py-16 text-center text-muted">같이 정하기 질문에서만 이야기할 수 있어요.</p>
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
                className="max-w-[80%] rounded-2xl px-3.5 py-2 leading-snug break-keep wrap-break-word whitespace-pre-wrap text-white"
                style={{ background: colorOf(message.authorId) }}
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
            "fixed inset-x-0 z-20 border-t border-line bg-paper/95 px-3 py-2.5 backdrop-blur",
            // 웹은 하단 앱바 바로 위에 붙인다.
            IS_NATIVE_SHELL ? "bottom-0 pb-[max(0.625rem,env(safe-area-inset-bottom))]" : "bottom-[calc(4rem+env(safe-area-inset-bottom))]",
          )}
        >
          <div className="mx-auto flex max-w-2xl gap-1.5">
            <input
              value={text}
              maxLength={500}
              placeholder="이야기 남기기"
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

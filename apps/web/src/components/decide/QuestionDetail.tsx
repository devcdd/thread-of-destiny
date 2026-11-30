import { useCallback, useEffect, useState } from "react";
import {
  addQuestionMessage,
  addQuestionOption,
  answerQuestion,
  getQuestion,
  pokeQuestion,
  type IQuestion,
  type IUser,
} from "../../api";
import { josa } from "../../josa";
import { navigate } from "../../router";
import { useToast } from "../Toast";
import { Avatar, BackIcon, Button, cx, PageHeader } from "../ui";
import { QuestionTags } from "./QuestionTags";

const POKE_INTERVAL_MS = 60 * 60 * 1000;

interface IQuestionDetailProps {
  id: string;
  user: IUser;
  partner: IUser;
  colors: { mine: string; partner: string };
  onOpenSettings: () => void;
  /** 답하면 앱바의 기다리는 질문 수가 바뀐다 */
  onChanged: () => void;
}

const errorText = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));

const InlineForm = ({
  placeholder,
  submitLabel,
  maxLength,
  onSubmit,
}: {
  placeholder: string;
  submitLabel: string;
  maxLength: number;
  onSubmit: (text: string) => Promise<void>;
}) => {
  const [text, setText] = useState("");
  const [isSending, setIsSending] = useState(false);
  return (
    <form
      className="flex gap-1.5"
      onSubmit={event => {
        event.preventDefault();
        if (!text.trim()) return;
        setIsSending(true);
        onSubmit(text)
          .then(() => setText(""))
          .finally(() => setIsSending(false));
      }}
    >
      <input
        value={text}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={event => setText(event.target.value)}
        className="h-10 min-w-0 flex-1 rounded-full border border-line bg-paper/60 px-3 outline-none placeholder:text-muted/70 focus:border-ink/40"
      />
      <Button type="submit" className="h-10 shrink-0" disabled={isSending || !text.trim()}>
        {submitLabel}
      </Button>
    </form>
  );
};

export const QuestionDetail = ({ id, user, partner, colors, onOpenSettings, onChanged }: IQuestionDetailProps) => {
  const [question, setQuestion] = useState<IQuestion>();
  const [error, setError] = useState<string>();
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const toast = useToast();

  const load = useCallback(() => {
    getQuestion(id)
      .then(setQuestion)
      .catch(reason => setError(errorText(reason)));
  }, [id]);
  useEffect(load, [load]);

  /** 서버가 바뀐 질문을 돌려주면 그대로 그린다 */
  const act = async (task: () => Promise<IQuestion>, done?: string) => {
    setIsBusy(true);
    setError(undefined);
    try {
      setQuestion(await task());
      if (done) toast(done);
      onChanged();
    } catch (reason) {
      setError(errorText(reason));
      throw reason;
    } finally {
      setIsBusy(false);
    }
  };

  if (!question) {
    return (
      <main className="mx-auto max-w-2xl px-3 pt-16 text-center text-muted">{error ?? "불러오는 중"}</main>
    );
  }

  const q = question;
  const nameOf = (authorId: string) =>
    authorId === user.id ? { name: user.nickname, color: colors.mine } : { name: partner.nickname, color: colors.partner };
  const isPokeCooling = q.myPokeAt !== null && Date.now() - Date.parse(q.myPokeAt) < POKE_INTERVAL_MS;

  const waitingText = (() => {
    if (q.revealed) return undefined;
    if (!q.mineAnswered) return `답하면 ${partner.nickname}의 답도 열려요.`;
    return `${josa(partner.nickname, "이", "가")} 답하면 서로의 답이 열려요.`;
  })();

  return (
    <main className="mx-auto min-h-dvh max-w-2xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader onOpenSettings={onOpenSettings}>
        <button type="button" aria-label="목록으로" onClick={() => navigate("/decide")} className="rounded-full p-1.5 text-muted hover:text-ink">
          <BackIcon />
        </button>
        <span className="text-muted">우리 이거 정하자</span>
      </PageHeader>

      {q.pokedAt && (
        <p className="mb-3 rounded-2xl bg-thread/10 px-4 py-2.5 text-thread">
          콕! {josa(partner.nickname, "이", "가")} 답을 기다리고 있어요.
        </p>
      )}

      <section className="rounded-3xl border border-line bg-card p-4">
        <div className="flex items-center gap-2 text-[0.8rem]">
          <Avatar user={q.authorId === user.id ? user : partner} color={nameOf(q.authorId).color} size={24} />
          <span style={{ color: nameOf(q.authorId).color }}>{nameOf(q.authorId).name}의 질문</span>
          <span className="ml-auto flex gap-1.5">
            <QuestionTags kind={q.kind} mode={q.mode} />
          </span>
        </div>
        <h1 className="mt-3 text-[1.25rem] leading-snug font-bold break-keep">{q.title}</h1>

        {q.kind === "choice" ? (
          <ul className="mt-4 flex flex-col gap-2">
            {q.options.map(option => {
              const isMine = q.mine?.optionId === option.id;
              const isPartner = q.partner?.optionId === option.id;
              return (
                <li key={option.id}>
                  <button
                    type="button"
                    disabled={!q.canChange || isBusy}
                    onClick={() => void act(() => answerQuestion(q.id, { optionId: option.id }), "답을 골랐어요").catch(() => undefined)}
                    className={cx(
                      "flex min-h-11 w-full items-center gap-2 rounded-2xl border px-3.5 py-2 text-left transition-colors",
                      isMine ? "border-2" : "border-line",
                      q.canChange ? "hover:border-ink/40" : "cursor-default",
                    )}
                    style={isMine ? { borderColor: colors.mine } : undefined}
                  >
                    <span className="min-w-0 flex-1 break-keep">{option.label}</span>
                    {isMine && (
                      <span className="rounded-full px-2 py-0.5 text-[0.8rem] text-white" style={{ background: colors.mine }}>
                        {user.nickname}
                      </span>
                    )}
                    {isPartner && (
                      <span className="rounded-full px-2 py-0.5 text-[0.8rem] text-white" style={{ background: colors.partner }}>
                        {partner.nickname}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
            {q.canChange && q.options.length < 10 && (
              <li className="mt-1">
                <InlineForm
                  placeholder="다른 선택지 더하기"
                  submitLabel="더하기"
                  maxLength={30}
                  onSubmit={label => act(() => addQuestionOption(q.id, label), "선택지를 더했어요")}
                />
              </li>
            )}
          </ul>
        ) : (
          <div className="mt-4 flex flex-col gap-3">
            <div className="rounded-2xl border-l-4 bg-paper/60 px-3.5 py-3" style={{ borderColor: colors.mine }}>
              <p className="mb-1 text-[0.8rem]" style={{ color: colors.mine }}>
                {user.nickname} (나)
              </p>
              {q.mine && !isEditing ? (
                <>
                  <p className="leading-relaxed break-keep wrap-break-word whitespace-pre-wrap">{q.mine.body}</p>
                  {q.canChange && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraft(q.mine?.body ?? "");
                        setIsEditing(true);
                      }}
                      className="mt-1 text-[0.8rem] text-muted hover:text-ink"
                    >
                      고치기
                    </button>
                  )}
                </>
              ) : (
                <form
                  className="flex flex-col gap-2"
                  onSubmit={event => {
                    event.preventDefault();
                    void act(() => answerQuestion(q.id, { body: draft }), q.mine ? "답을 고쳤어요" : "답을 남겼어요")
                      .then(() => setIsEditing(false))
                      .catch(() => undefined);
                  }}
                >
                  <textarea
                    value={draft}
                    rows={4}
                    maxLength={2000}
                    placeholder="내 생각을 적어 봐"
                    onChange={event => setDraft(event.target.value)}
                    className="w-full resize-none rounded-2xl border border-line bg-card px-3 py-2.5 leading-relaxed outline-none focus:border-ink/40"
                  />
                  <div className="flex justify-end gap-1">
                    {isEditing && (
                      <Button variant="ghost" onClick={() => setIsEditing(false)}>
                        취소
                      </Button>
                    )}
                    <Button type="submit" variant="primary" disabled={isBusy || !draft.trim()}>
                      {q.mine ? "고치기" : "답하기"}
                    </Button>
                  </div>
                </form>
              )}
            </div>
            <div className="rounded-2xl border-l-4 bg-paper/60 px-3.5 py-3" style={{ borderColor: colors.partner }}>
              <p className="mb-1 text-[0.8rem]" style={{ color: colors.partner }}>
                {partner.nickname}
              </p>
              {q.partner ? (
                <p className="leading-relaxed break-keep wrap-break-word whitespace-pre-wrap">{q.partner.body}</p>
              ) : (
                <p className="text-muted">{q.partnerAnswered ? "답했어요. 내가 답하면 열려요." : "아직 답하지 않았어요."}</p>
              )}
            </div>
          </div>
        )}

        {(waitingText || !q.partnerAnswered) && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-line pt-3 text-[0.9rem] text-muted">
            <span>{waitingText ?? `${josa(partner.nickname, "이", "가")} 아직 답하지 않았어요.`}</span>
            {!q.partnerAnswered && (
              <Button
                disabled={isPokeCooling || isBusy}
                onClick={() => void act(() => pokeQuestion(q.id), `${josa(partner.nickname, "을", "를")} 콕 찔렀어요`).catch(() => undefined)}
              >
                {isPokeCooling ? "콕 찔렀어요" : "콕 찌르기"}
              </Button>
            )}
          </div>
        )}
        {error && <p className="mt-3 text-[0.9rem] text-thread">{error}</p>}
      </section>

      {q.mode === "together" && (
        <section className="mt-4 rounded-3xl border border-line bg-card p-4">
          <h2 className="mb-3 text-[0.9rem] text-muted">같이 이야기하기</h2>
          {q.messages.length === 0 && <p className="mb-3 text-[0.9rem] text-muted">아직 나눈 이야기가 없어요.</p>}
          <ul className="mb-3 flex flex-col gap-2">
            {q.messages.map(message => {
              const author = nameOf(message.authorId);
              const isMine = message.authorId === user.id;
              return (
                <li key={message.id} className={cx("flex", isMine ? "justify-end" : "justify-start")}>
                  <p
                    className="max-w-[80%] rounded-2xl px-3 py-2 leading-snug break-keep wrap-break-word whitespace-pre-wrap text-white"
                    style={{ background: author.color }}
                  >
                    {message.body}
                  </p>
                </li>
              );
            })}
          </ul>
          <InlineForm placeholder="이야기 남기기" submitLabel="보내기" maxLength={500} onSubmit={text => act(() => addQuestionMessage(q.id, text))} />
        </section>
      )}
    </main>
  );
};

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { addQuestionOption, answerQuestion, ApiError, archiveQuestion, pinQuestion, pokeQuestion, type IQuestion, type IUser } from "../../api";
import { ANSWERED_BORDER_WIDTH, inkOf, onColorOf, strokeOf, tintOf } from "../../colors";
import { queryKeys, useInvalidate, useQuestion } from "../../queries";
import { useDraft } from "../../drafts";
import { haptic, type THaptic } from "../../haptics";
import { josa } from "../../josa";
import { navigate } from "../../router";
import { CountedTextarea } from "../CountedTextarea";
import { useToast } from "../Toast";
import { PageFooter } from "../PageFooter";
import { PageHeader } from "../PageHeader";
import { Avatar, BackIcon, Button, ChevronIcon, cx, PinIcon } from "../ui";
import { QuestionTags } from "./QuestionTags";

const POKE_INTERVAL_MS = 60 * 60 * 1000;
// 상대가 답하거나 고르는 것을 화면을 연 채로 보게 한다. 공개된 각자 답하기는 더 바뀔 게 적어서 받지 않는다.
const LIVE_POLL_MS = 8000;

interface IQuestionDetailProps {
  id: string;
  user: IUser;
  partner: IUser;
  colors: { mine: string; partner: string };
  onOpenSettings: () => void;
}

const errorText = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));

/** 답이 들어온 칸은 답한 사람 색으로 테두리를 두르고 배경에 그 색을 섞는다. 공개 전이어도 답했으면 칠한다 */
const answeredStyle = (color: string, isAnswered: boolean) =>
  isAnswered ? { borderWidth: ANSWERED_BORDER_WIDTH, borderColor: strokeOf(color), backgroundColor: tintOf(color) } : undefined;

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

export const QuestionDetail = ({ id, user, partner, colors, onOpenSettings }: IQuestionDetailProps) => {
  const questionQuery = useQuestion(id, {
    refetchInterval: current => (current && (current.mode === "together" || !current.revealed) ? LIVE_POLL_MS : false),
  });
  const question = questionQuery.data;
  const queryClient = useQueryClient();
  const invalidate = useInvalidate();
  const [actionError, setError] = useState<string>();
  const error = actionError ?? questionQuery.error?.message;
  const [isEditing, setIsEditing] = useState(false);
  // 서술형 답을 쓰던 중 앱이 새로 불러와져도 이어 쓰게 브라우저에 남긴다.
  const [draft, setDraft, clearAnswerDraft] = useDraft(`answer.${id}`);
  const [isBusy, setIsBusy] = useState(false);
  // 상대가 먼저 답한 각자 답하기는 고르는 순간 답이 공개돼서, 고른 뒤 버튼을 한 번 더 눌러야 보낸다.
  const [pendingOptionId, setPendingOptionId] = useState<string>();
  const toast = useToast();

  // 상대가 콕 찔러서 들어온 질문이면 처음 열 때 한 번 찌른 느낌을 그대로 전한다.
  const feltPokeRef = useRef(false);
  useEffect(() => {
    if (!question?.pokedAt || feltPokeRef.current) return;
    feltPokeRef.current = true;
    haptic("heavy");
  }, [question?.pokedAt]);

  /** 서버가 바뀐 질문을 돌려주면 캐시에 그대로 넣고, 목록과 앱바 배지를 다시 받는다 */
  const act = async (task: () => Promise<IQuestion>, done?: string | ((next: IQuestion) => string), feel?: THaptic) => {
    setIsBusy(true);
    setError(undefined);
    try {
      const next = await task();
      queryClient.setQueryData(queryKeys.question(id), next);
      const message = typeof done === "function" ? done(next) : done;
      if (message) toast(message, feel);
      void invalidate.questions();
    } catch (reason) {
      haptic("error");
      setError(errorText(reason));
      // 상대가 먼저 바꿔서 막힌 것이라 지금 상태를 다시 받는다.
      if (reason instanceof ApiError && (reason.status === 409 || reason.status === 403)) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.question(id) });
      }
      throw reason;
    } finally {
      setIsBusy(false);
    }
  };

  const backButton = (archived: boolean) => (
    <button
      type="button"
      onClick={() => navigate(archived ? "/decide?view=archived" : "/decide")}
      className="flex min-w-0 items-center gap-1 rounded-full py-1.5 pr-3 pl-1.5 text-muted hover:text-ink"
    >
      <BackIcon />
      <span>우리 이거 정하자</span>
    </button>
  );

  if (!question) {
    return (
      <main className="relative mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
        <PageHeader onOpenSettings={onOpenSettings}>{backButton(false)}</PageHeader>
        <p className={cx("py-16 text-center", error ? "text-thread" : "text-muted")}>{error ?? "불러오는 중"}</p>
      </main>
    );
  }

  const q = question;
  const needsConfirm = q.kind === "choice" && q.mode === "each" && q.partnerAnswered && !q.mineAnswered;
  const pendingOption = needsConfirm ? q.options.find(option => option.id === pendingOptionId) : undefined;
  const chooseOption = (optionId: string) => {
    if (needsConfirm) {
      haptic("selection");
      setPendingOptionId(optionId);
      return;
    }
    void act(() => answerQuestion(q.id, { optionId }), "답을 골랐어요", "medium").catch(() => undefined);
  };
  const nameOf = (authorId: string) =>
    authorId === user.id ? { name: user.nickname, color: colors.mine } : { name: partner.nickname, color: colors.partner };
  const lastMessage = q.messages.at(-1);
  const isPokeCooling = q.myPokeAt !== null && Date.now() - Date.parse(q.myPokeAt) < POKE_INTERVAL_MS;

  const waitingText = (() => {
    if (q.revealed) return undefined;
    if (!q.mineAnswered) return `답하면 ${partner.nickname}의 답도 열려요.`;
    return `${josa(partner.nickname, "이", "가")} 답하면 서로의 답이 열려요.`;
  })();

  return (
    <main className="relative mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader onOpenSettings={onOpenSettings}>{backButton(Boolean(q.archivedAt))}</PageHeader>

      {q.archivedAt && <p className="mb-3 rounded-2xl bg-ink/5 px-4 py-2.5 text-muted">보관함에 있는 질문이에요.</p>}
      {q.pokedAt && (
        <p className="mb-3 rounded-2xl bg-thread/10 px-4 py-2.5 text-thread">
          콕! {josa(partner.nickname, "이", "가")} 답을 기다리고 있어요.
        </p>
      )}

      <section className="rounded-3xl border border-line bg-card p-4">
        <div className="flex items-center gap-2 text-[0.8rem]">
          <Avatar user={q.authorId === user.id ? user : partner} color={nameOf(q.authorId).color} size={24} />
          <span style={{ color: inkOf(nameOf(q.authorId).color) }}>{nameOf(q.authorId).name}의 질문</span>
          {q.pinnedAt && (
            <span className="text-thread">
              <PinIcon className="size-4" />
              <span className="sr-only">고정한 질문</span>
            </span>
          )}
          <span className="ml-auto flex gap-1.5">
            <QuestionTags kind={q.kind} mode={q.mode} />
          </span>
        </div>
        <h1 className="mt-3 text-[1.25rem] leading-snug font-bold break-keep">{q.title}</h1>

        {q.kind === "choice" ? (
          <ul className="mt-4 flex flex-col gap-2">
            {q.options.map(option => {
              const isMine = pendingOption ? pendingOption.id === option.id : q.mine?.optionId === option.id;
              const isPartner = q.partner?.optionId === option.id;
              return (
                <li key={option.id}>
                  <button
                    type="button"
                    disabled={!q.canChange || isBusy}
                    onClick={() => chooseOption(option.id)}
                    className={cx(
                      "flex min-h-11 w-full items-center gap-2 rounded-2xl border px-3.5 py-2 text-left transition-colors",
                      isMine ? "border-2" : "border-line",
                      q.canChange ? "hover:border-ink/40" : "cursor-default",
                    )}
                    style={isMine ? { borderColor: colors.mine } : undefined}
                  >
                    <span className="min-w-0 flex-1 break-keep">{option.label}</span>
                    {isMine && (
                      <span className="max-w-[40%] truncate rounded-full px-2 py-0.5 text-[0.8rem]" style={{ background: colors.mine, color: onColorOf(colors.mine) }}>
                        {user.nickname}
                      </span>
                    )}
                    {isPartner && (
                      <span className="max-w-[40%] truncate rounded-full px-2 py-0.5 text-[0.8rem]" style={{ background: colors.partner, color: onColorOf(colors.partner) }}>
                        {partner.nickname}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
            {pendingOption && (
              <li className="mt-1 flex flex-wrap items-center justify-end gap-1">
                <span className="mr-auto text-[0.85rem] break-keep text-muted">정하면 서로의 답이 열려요.</span>
                <Button variant="ghost" onClick={() => setPendingOptionId(undefined)}>
                  취소
                </Button>
                <Button
                  variant="primary"
                  disabled={isBusy}
                  onClick={() =>
                    void act(() => answerQuestion(q.id, { optionId: pendingOption.id }), "답을 골랐어요", "medium")
                      .then(() => setPendingOptionId(undefined))
                      .catch(() => undefined)
                  }
                >
                  이 답으로 정하기
                </Button>
              </li>
            )}
            {q.canChange && q.options.length < 10 && (
              <li className="mt-1">
                <InlineForm
                  placeholder="다른 선택지 더하기"
                  submitLabel="더하기"
                  maxLength={30}
                  onSubmit={label =>
                    act(
                      () => addQuestionOption(q.id, label),
                      next => (next.options.length > q.options.length ? "선택지를 더했어요" : "이미 있는 선택지예요"),
                    )
                  }
                />
              </li>
            )}
          </ul>
        ) : (
          <div className="mt-4 flex flex-col gap-3">
            <div className="rounded-2xl border border-line bg-paper/60 px-3.5 py-3" style={answeredStyle(colors.mine, Boolean(q.mine))}>
              <p className="mb-1 text-[0.8rem]" style={{ color: inkOf(colors.mine) }}>
                {user.nickname} (나)
              </p>
              {q.mine && !isEditing && !(q.canChange && draft.trim() && draft !== q.mine.body) ? (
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
                      .then(() => {
                        setIsEditing(false);
                        setDraft("");
                        clearAnswerDraft();
                      })
                      .catch(() => undefined);
                  }}
                >
                  <CountedTextarea
                    value={draft}
                    rows={4}
                    placeholder="내 생각을 적어 봐"
                    onChange={event => setDraft(event.target.value)}
                    className="w-full resize-none rounded-2xl border border-line bg-card px-3 py-2.5 leading-relaxed outline-none focus:border-ink/40"
                  />
                  <div className="flex justify-end gap-1">
                    {q.mine && (
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setIsEditing(false);
                          setDraft("");
                        }}
                      >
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
            <div className="rounded-2xl border border-line bg-paper/60 px-3.5 py-3" style={answeredStyle(colors.partner, q.partnerAnswered)}>
              <p className="mb-1 text-[0.8rem]" style={{ color: inkOf(colors.partner) }}>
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
                onClick={() => void act(() => pokeQuestion(q.id), `${josa(partner.nickname, "을", "를")} 콕 찔렀어요`, "heavy").catch(() => undefined)}
              >
                {isPokeCooling ? "콕 찔렀어요" : "콕 찌르기"}
              </Button>
            )}
          </div>
        )}
        {error && <p className="mt-3 text-[0.9rem] text-thread">{error}</p>}
      </section>

      <div className="mt-2 flex justify-end gap-1 text-[0.85rem]">
        {!q.archivedAt && (
          <Button
            variant="ghost"
            disabled={isBusy}
            onClick={() =>
              void act(() => pinQuestion(q.id, !q.pinnedAt), q.pinnedAt ? "고정을 풀었어요" : "목록 맨 위에 고정했어요").catch(() => undefined)
            }
          >
            {q.pinnedAt ? "고정 풀기" : "고정"}
          </Button>
        )}
        <Button
          variant="ghost"
          disabled={isBusy}
          onClick={() =>
            void act(() => archiveQuestion(q.id, !q.archivedAt), q.archivedAt ? "보관함에서 꺼냈어요" : "보관함으로 옮겼어요").catch(() => undefined)
          }
        >
          {q.archivedAt ? "보관함에서 꺼내기" : "보관"}
        </Button>
      </div>

      {q.mode === "together" && (
        <button
          type="button"
          onClick={() => navigate(`/decide/${q.id}/chat`)}
          className="mt-4 flex w-full items-center gap-3 rounded-3xl border border-line bg-card p-4 text-left hover:border-ink/30"
        >
          <span className="min-w-0 flex-1">
            <span className="block font-bold">대화 더 나누기{q.messages.length > 0 && ` (${q.messages.length})`}</span>
            <span className="mt-0.5 block truncate text-[0.9rem] text-muted">
              {lastMessage ? `${nameOf(lastMessage.authorId).name}: ${lastMessage.body}` : "아직 나눈 대화가 없어요"}
            </span>
          </span>
          <span className="shrink-0 text-muted">
            <ChevronIcon direction="right" />
          </span>
        </button>
      )}
      <PageFooter />
    </main>
  );
};

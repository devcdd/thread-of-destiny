import { type UseMutationResult } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useMe } from "@/features/account/queries";
import { type IQuestion } from "@/features/questions/api";
import { ApiError } from "@/shared/api/client";
import { type IUser } from "@/shared/api/types";
import { ANSWERED_BORDER_WIDTH, fillOf, inkOf, strokeOf, tintOf } from "@/shared/lib/colors";
import {
  useAddQuestionOptionMutation,
  useAnswerLaterMutation,
  useAnswerQuestionMutation,
  useArchiveQuestionMutation,
  useDecideQuestionMutation,
  useDeleteQuestionMutation,
  usePinQuestionMutation,
  usePokeQuestionMutation,
} from "@/features/questions/mutations";
import { ShareButton } from "@/features/chat/components/ShareButton";
import { useQuestion } from "@/features/questions/queries";
import { useMarkQuestionRead } from "@/features/questions/useMarkQuestionRead";
import { useSeenLine } from "@/features/questions/useSeenLine";
import { useDraft } from "@/shared/lib/drafts";
import { haptic, type THaptic } from "@/shared/lib/haptics";
import { josa, josaRo } from "@/shared/lib/josa";
import { navigate } from "@/app/router";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { CountedTextarea } from "@/shared/ui/CountedTextarea";
import { LoadState } from "@/shared/ui/LoadState";
import { useToast } from "@/shared/ui/Toast";
import { PageFooter } from "@/shared/ui/PageFooter";
import { BackTitle, PageHeader } from "@/shared/ui/PageHeader";
import { Avatar, Button, ChevronIcon, cx, PinIcon } from "@/shared/ui/ui";
import { backToQuestionList } from "@/features/questions/navigation";
import { awaitsPartner, resultOf } from "@/features/questions/questionStatus";
import { DecisionPicker } from "./DecisionPicker";
import { QuestionEditor } from "./QuestionEditor";
import { QuestionTags } from "./QuestionTags";
import { RevealConfirm } from "./RevealConfirm";
import { SettledActions } from "./SettledActions";
import { WaitingRow } from "./WaitingRow";

const ARCHIVED_TOAST = "두 사람 목록에서 보관함으로 옮겼어요";

interface IQuestionDetailProps {
  id: string;
  user: IUser;
  partner: IUser;
  colors: { mine: string; partner: string };
}

/** 답이 들어온 칸은 답한 사람 색으로 테두리를 두르고 배경에 그 색을 섞는다. 공개 전이어도 답했으면 칠한다 */
const answeredStyle = (color: string, isAnswered: boolean) =>
  isAnswered ? { borderWidth: ANSWERED_BORDER_WIDTH, borderColor: strokeOf(color), backgroundColor: tintOf(color) } : undefined;

/** 이 선택지를 고른 사람. 둘 다 답한 뒤에 바꾼 답이면 바꿈을 붙인다 */
const PickTag = ({ name, color, isChanged }: { name: string; color: string; isChanged: boolean }) => (
  <span className="flex max-w-[45%] min-w-0 items-center gap-1">
    <span className="truncate rounded-full px-2 py-0.5 text-[0.8rem]" style={fillOf(color)}>
      {name}
    </span>
    {isChanged && <span className="shrink-0 text-[0.75rem] text-muted">바꿈</span>}
  </span>
);

const InlineForm = ({
  placeholder,
  submitLabel,
  maxLength,
  isSending,
  onSubmit,
}: {
  placeholder: string;
  submitLabel: string;
  maxLength: number;
  isSending: boolean;
  onSubmit: (text: string) => Promise<void>;
}) => {
  const [text, setText] = useState("");
  return (
    <form
      className="flex gap-1.5"
      onSubmit={event => {
        event.preventDefault();
        if (!text.trim()) return;
        void onSubmit(text).then(() => setText(""));
      }}
    >
      <input
        value={text}
        maxLength={maxLength}
        enterKeyHint="send"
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

export const QuestionDetail = ({ id, user, partner, colors }: IQuestionDetailProps) => {
  const questionQuery = useQuestion(id);
  const question = questionQuery.data;
  // 만든 사람이 지운 질문도 알림과 소식에는 남아 있어서 그 주소로 들어올 수 있다. 보는 중에 지워지면 다시 받다 404가 나도 앞 데이터가 남아서 따로 본다.
  const isGone = questionQuery.error instanceof ApiError && questionQuery.error.status === 404;
  // 지운 메시지는 새 대화로 세지 않아서, 한 줄로 보여 줄 때도 건너뛴다.
  const messages = question?.messages.filter(message => !message.deletedAt) ?? [];
  const lastMessage = messages.at(-1);
  const { ref: lastLineRef, isSeen: isLastLineSeen } = useSeenLine(lastMessage?.id);
  const newMessageCount = useMarkQuestionRead(isGone ? undefined : question, isLastLineSeen ? "line" : "none");
  const answerMutation = useAnswerQuestionMutation();
  const optionMutation = useAddQuestionOptionMutation();
  const decideMutation = useDecideQuestionMutation();
  const pokeMutation = usePokeQuestionMutation();
  const laterMutation = useAnswerLaterMutation();
  const pinMutation = usePinQuestionMutation();
  const archiveMutation = useArchiveQuestionMutation();
  const deleteMutation = useDeleteQuestionMutation();
  const actions = [answerMutation, optionMutation, decideMutation, pokeMutation, laterMutation, pinMutation, archiveMutation];
  const isBusy = actions.some(action => action.isPending);
  const error = actions.find(action => action.error)?.error?.message;
  const [isEditing, setIsEditing] = useState(false);
  const [openDialog, setOpenDialog] = useState<"edit" | "delete" | "archive">();
  // 서술형 답을 쓰던 중 앱이 새로 불러와져도 이어 쓰게 브라우저에 남긴다.
  const [draft, setDraft, clearAnswerDraft] = useDraft(`answer.${id}`);
  // 상대가 먼저 답한 각자 답하기는 답하는 순간 서로의 답이 열리고 잠겨서, 고르거나 쓴 뒤 버튼을 한 번 더 눌러야 보낸다.
  const [pendingOptionId, setPendingOptionId] = useState<string>();
  const [isTextPending, setIsTextPending] = useState(false);
  const toast = useToast();
  const isQuiet = useMe().data?.quietMode ?? false;

  // 상대가 콕 찔러서 들어온 질문이면 처음 열 때 한 번 찌른 느낌을 그대로 전한다. 이따 답한다고 한 뒤에는 되풀이하지 않는다.
  const isPoked = Boolean(question?.pokedAt && !question.laterAt);
  const feltPokeRef = useRef(false);
  useEffect(() => {
    if (!isPoked || feltPokeRef.current) return;
    feltPokeRef.current = true;
    haptic("heavy");
  }, [isPoked]);

  /** 오류는 마지막에 한 동작 것만 보여서, 하나를 시작하면 다른 동작의 오류는 지운다 */
  const act = async <T,>(mutation: UseMutationResult<IQuestion, Error, T>, variables: T, done?: string | ((next: IQuestion) => string), feel?: THaptic) => {
    for (const action of actions) if (action !== mutation) action.reset();
    try {
      const next = await mutation.mutateAsync(variables);
      const message = typeof done === "function" ? done(next) : done;
      if (message) toast(message, feel);
    } catch (reason) {
      haptic("error");
      throw reason;
    }
  };

  const header = (archived: boolean) => (
    <PageHeader>
      <BackTitle title="질문" onBack={() => backToQuestionList(archived)} />
    </PageHeader>
  );

  if (!question || isGone) {
    return (
      <main className="relative mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
        {header(false)}
        {isGone ? (
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <p className="text-muted">지워진 질문이에요.</p>
            <Button onClick={() => backToQuestionList(false)}>질문 목록으로</Button>
          </div>
        ) : (
          <LoadState query={questionQuery} />
        )}
      </main>
    );
  }

  const q = question;
  const needsConfirm = q.mode === "each" && q.partnerAnswered && !q.mineAnswered;
  const pendingOption = needsConfirm ? q.options.find(option => option.id === pendingOptionId) : undefined;
  const isConfirmingText = needsConfirm && isTextPending && draft.trim() !== "";
  const chooseOption = (optionId: string) => {
    if (needsConfirm) {
      haptic("selection");
      setPendingOptionId(optionId);
      return;
    }
    const done = q.mine && q.mine.optionId !== optionId ? "답을 바꿨어요" : "답을 골랐어요";
    void act(answerMutation, { id: q.id, answer: { optionId } }, done, "medium").catch(() => undefined);
  };
  const sendText = () =>
    void act(answerMutation, { id: q.id, answer: { body: draft } }, q.mine ? "답을 수정했어요" : "답을 남겼어요")
      .then(() => {
        setIsEditing(false);
        setIsTextPending(false);
        setDraft("");
        clearAnswerDraft();
      })
      .catch(() => undefined);
  const nameOf = (authorId: string) =>
    authorId === user.id ? { name: user.nickname, color: colors.mine } : { name: partner.nickname, color: colors.partner };
  const isAuthor = q.authorId === user.id;
  // 묻기만 한 사람은 답을 기다리지 않는다.
  const answersWithMe = q.authorAnswers !== false || !isAuthor;
  const answersWithPartner = q.authorAnswers !== false || isAuthor;
  const asksMyAnswer = !q.mineAnswered && q.canChange && answersWithMe;
  const result = resultOf(q, partner.nickname);
  const addOptionForm = q.options.length < 10 && (
    <InlineForm
      placeholder="다른 선택지 더하기"
      submitLabel="더하기"
      maxLength={30}
      isSending={optionMutation.isPending}
      onSubmit={label =>
        act(optionMutation, { id: q.id, label }, next => (next.options.length > q.options.length ? "선택지를 더했어요" : "이미 있는 선택지예요"))
      }
    />
  );

  return (
    <main className="relative mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      {header(Boolean(q.archivedAt))}

      {q.archivedAt && <p className="mb-3 rounded-2xl bg-ink/5 px-4 py-2.5 text-muted">보관함에 있는 질문이에요.</p>}
      {isPoked && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-thread/10 px-4 py-2.5 text-thread-strong">
          <span className="break-keep">콕! {josa(partner.nickname, "이", "가")} 답을 기다리고 있어요.</span>
          <Button
            size="sm"
            className="ml-auto text-ink"
            disabled={isBusy}
            onClick={() =>
              void act(laterMutation, { id: q.id }, isQuiet ? "살금살금 모드라 알림은 가지 않고, 질문 화면에만 보여요" : "이따 답한다고 알렸어요").catch(() => undefined)
            }
          >
            이따 답할게요
          </Button>
        </div>
      )}
      {q.laterAt && (
        <p className="mb-3 rounded-2xl bg-ink/5 px-4 py-2.5 break-keep text-muted">
          이따 답한다고 했어요. 답할 때까지 {josa(partner.nickname, "은", "는")} 이 질문을 다시 찌를 수 없어요.
        </p>
      )}

      <section className="rounded-3xl border border-line bg-card p-4">
        <div className="flex items-center gap-2 text-[0.8rem]">
          <Avatar user={isAuthor ? user : partner} color={nameOf(q.authorId).color} size={24} />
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
        <h2 className="mt-3 text-[1.25rem] leading-snug font-bold break-keep select-text">
          {q.title}
          {q.editedAt && <span className="ml-1.5 text-[0.75rem] font-normal text-muted">수정됨</span>}
        </h2>

        {q.kind === "choice" ? (
          <ul className="mt-4 flex flex-col gap-2">
            {asksMyAnswer && <li className="text-[0.9rem] font-bold text-thread">내 답을 골라 주세요</li>}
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
                    {isMine && <PickTag name={user.nickname} color={colors.mine} isChanged={Boolean(q.mine?.changedAt)} />}
                    {isPartner && <PickTag name={partner.nickname} color={colors.partner} isChanged={Boolean(q.partner?.changedAt)} />}
                  </button>
                </li>
              );
            })}
            {pendingOption && (
              <li className="mt-1">
                <RevealConfirm
                  submitLabel="이 답으로 정하기"
                  isBusy={isBusy}
                  onCancel={() => setPendingOptionId(undefined)}
                  onSubmit={() =>
                    void act(answerMutation, { id: q.id, answer: { optionId: pendingOption.id } }, "답을 골랐어요", "medium")
                      .then(() => setPendingOptionId(undefined))
                      .catch(() => undefined)
                  }
                />
              </li>
            )}
            {q.canChange && addOptionForm && <li className="mt-1">{addOptionForm}</li>}
          </ul>
        ) : (
          <div className="mt-4 flex flex-col gap-3">
            {(answersWithMe || q.mine) && (
              <div
                className={cx("rounded-2xl border border-line bg-paper/60 px-3.5 py-3", asksMyAnswer && "ring-2 ring-thread/50")}
                style={answeredStyle(colors.mine, Boolean(q.mine))}
              >
                <p className="mb-1 text-[0.8rem]" style={{ color: inkOf(colors.mine) }}>
                  {user.nickname} (나)
                  {q.mine?.changedAt && <span className="text-muted"> · 바꿈</span>}
                  {asksMyAnswer && <span className="font-bold text-thread"> · 내 답을 적어 주세요</span>}
                  {!q.mine && q.mineAnswered && <span className="text-muted"> · 대화로 답했어요</span>}
                </p>
                {q.mine && !isEditing && !(q.canChange && draft.trim() && draft !== q.mine.body) ? (
                  <>
                    <p className="leading-relaxed break-keep wrap-break-word whitespace-pre-wrap select-text">{q.mine.body}</p>
                    {q.canChange && (
                      <Button
                        size="sm"
                        className="mt-2"
                        onClick={() => {
                          setDraft(q.mine?.body ?? "");
                          setIsEditing(true);
                        }}
                      >
                        답 수정하기
                      </Button>
                    )}
                  </>
                ) : (
                  <form
                    className="flex flex-col gap-2"
                    onSubmit={event => {
                      event.preventDefault();
                      if (needsConfirm) setIsTextPending(true);
                      else sendText();
                    }}
                  >
                    <CountedTextarea
                      value={draft}
                      rows={4}
                      placeholder="내 생각을 적어 주세요"
                      onChange={event => setDraft(event.target.value)}
                      className="w-full resize-none rounded-2xl border border-line bg-card px-3 py-2.5 leading-relaxed outline-none focus:border-ink/40"
                    />
                    {isConfirmingText ? (
                      <RevealConfirm submitLabel="이대로 답하기" isBusy={isBusy} onCancel={() => setIsTextPending(false)} onSubmit={sendText} />
                    ) : (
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
                          {q.mine ? "수정하기" : "답하기"}
                        </Button>
                      </div>
                    )}
                  </form>
                )}
              </div>
            )}
            {(answersWithPartner || q.partner) && (
              <div className="rounded-2xl border border-line bg-paper/60 px-3.5 py-3" style={answeredStyle(colors.partner, q.partnerAnswered)}>
                <p className="mb-1 text-[0.8rem]" style={{ color: inkOf(colors.partner) }}>
                  {partner.nickname}
                  {q.partner?.changedAt && <span className="text-muted"> · 바꿈</span>}
                </p>
                {q.partner ? (
                  <p className="leading-relaxed break-keep wrap-break-word whitespace-pre-wrap select-text">{q.partner.body}</p>
                ) : (
                  <p className="text-muted">
                    {q.partnerAnswered ? (q.revealed ? "대화로 답했어요." : "답했어요. 내가 답하면 열려요.") : "아직 답하지 않았어요."}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {result && <p className={cx("mt-4 text-center text-[1.05rem] font-bold break-keep", result.isSettled && "text-thread")}>{result.text}</p>}
        {q.matched === false && (
          <DecisionPicker
            question={q}
            userId={user.id}
            partnerName={partner.nickname}
            isBusy={isBusy}
            onDecide={option =>
              act(decideMutation, { id: q.id, optionId: option.id, baseOptionId: q.decision?.optionId ?? null }, `${josaRo(option.label)} 정했어요`, "medium")
            }
          >
            {!q.canChange && addOptionForm}
          </DecisionPicker>
        )}
        {q.result && <SettledActions questionId={q.id} result={q.result} />}
        {!q.canChange && (
          <p className="mt-4 border-t border-dashed border-line pt-3 text-[0.9rem] break-keep text-muted">
            서로 답을 확인해서 각자 {q.kind === "choice" ? "고른" : "쓴"} 답은 이제 바꿀 수 없어요.
          </p>
        )}
        {!pendingOption && !isConfirmingText && (
          <WaitingRow
            question={q}
            partnerName={partner.nickname}
            isQuiet={isQuiet}
            isBusy={isBusy}
            onPoke={() => void act(pokeMutation, { id: q.id }, `${josa(partner.nickname, "을", "를")} 콕 찔렀어요`, "heavy").catch(() => undefined)}
          />
        )}
        {error && <p className="mt-3 text-[0.9rem] text-thread">{error}</p>}
      </section>

      <div className="mt-2 flex flex-wrap justify-end gap-1 text-[0.85rem]">
        <ShareButton isGhost card={{ questionId: q.id }} />
        {(q.canEdit || q.canEditTitle) && (
          <Button variant="ghost" aria-label="질문 수정하기" disabled={isBusy} onClick={() => setOpenDialog("edit")}>
            수정하기
          </Button>
        )}
        {q.canEdit && (
          <Button variant="ghost" aria-label="질문 지우기" disabled={isBusy} onClick={() => setOpenDialog("delete")}>
            지우기
          </Button>
        )}
        {!q.archivedAt && (
          <Button
            variant="ghost"
            disabled={isBusy}
            onClick={() =>
              void act(pinMutation, { id: q.id, pinned: !q.pinnedAt }, q.pinnedAt ? "두 사람 목록에서 고정을 풀었어요" : "두 사람 목록 맨 위에 고정했어요").catch(() => undefined)
            }
          >
            {q.pinnedAt ? "고정 풀기" : "고정"}
          </Button>
        )}
        <Button
          variant="ghost"
          disabled={isBusy}
          onClick={() => {
            if (!q.archivedAt && awaitsPartner(q)) setOpenDialog("archive");
            else void act(archiveMutation, { id: q.id, archived: !q.archivedAt }, q.archivedAt ? "보관함에서 꺼냈어요" : ARCHIVED_TOAST).catch(() => undefined);
          }}
        >
          {q.archivedAt ? "보관함에서 꺼내기" : "보관"}
        </Button>
      </div>

      {/* 각자 답하기는 답이 열린 뒤에야 서로의 답을 두고 이야기할 수 있다. 같이 정하기는 늘 열려 있다. */}
      {q.revealed && (
        <button
          type="button"
          onClick={() => navigate(`/decide/${q.id}/chat`)}
          className="mt-4 flex w-full items-center gap-3 rounded-3xl border border-line bg-card p-4 text-left hover:border-ink/30"
        >
          <span className="min-w-0 flex-1">
            <span className="block font-bold">
              대화 더 나누기{messages.length > 0 && ` (${messages.length})`}
              {newMessageCount > 0 && (
                <span className="ml-1.5 rounded-full bg-thread/15 px-2 py-0.5 text-[0.8rem] font-normal text-thread-strong">새 대화 {newMessageCount}</span>
              )}
            </span>
            <span ref={lastLineRef} className="mt-0.5 block truncate text-[0.9rem] text-muted">
              {lastMessage ? `${nameOf(lastMessage.authorId).name}: ${lastMessage.body}` : "아직 나눈 대화가 없어요"}
            </span>
          </span>
          <span className="shrink-0 text-muted">
            <ChevronIcon direction="right" />
          </span>
        </button>
      )}
      {openDialog === "edit" && <QuestionEditor question={q} partnerName={partner.nickname} onClose={() => setOpenDialog(undefined)} />}
      {openDialog === "delete" && (
        <ConfirmDialog
          title="이 질문을 지울까요?"
          description={`${partner.nickname}에게 간 알림은 남지만 열면 지워진 질문으로 보여요.${messages.length > 0 ? " 나눈 대화도 같이 지워져요." : ""}`}
          confirmLabel="지우기"
          workingLabel="지우는 중"
          onConfirm={async () => {
            await deleteMutation.mutateAsync(q.id);
            toast("질문을 지웠어요");
            backToQuestionList(Boolean(q.archivedAt));
          }}
          onClose={() => setOpenDialog(undefined)}
        />
      )}
      {openDialog === "archive" && (
        <ConfirmDialog
          title="이 질문을 보관할까요?"
          description={`${josa(partner.nickname, "이", "가")} 아직 답하지 않았어요. 보관하면 ${partner.nickname}의 목록에서도 빠져요.`}
          confirmLabel="보관하기"
          workingLabel="보관하는 중"
          tone="neutral"
          onConfirm={async () => {
            await archiveMutation.mutateAsync({ id: q.id, archived: true });
            toast(ARCHIVED_TOAST);
          }}
          onClose={() => setOpenDialog(undefined)}
        />
      )}
      <PageFooter hasTabBar={false} />
    </main>
  );
};

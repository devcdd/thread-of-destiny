import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ApiError } from "@/shared/api/client";
import { type IUser } from "@/shared/api/types";
import { fillOf } from "@/shared/lib/colors";
import { formatDayLabel } from "@/shared/lib/dates";
import { useDraft } from "@/shared/lib/drafts";
import { haptic } from "@/shared/lib/haptics";
import { useKeyboardOpen } from "@/shared/lib/keyboard";
import { MESSAGE_MAX_LENGTH, type IQuestionMessage } from "@/features/questions/api";
import { chatLayoutOf, messageMetaOf } from "@/features/questions/chatLayout";
import { useAddQuestionMessageMutation, useDeleteQuestionMessageMutation, useUpdateQuestionMessageMutation } from "@/features/questions/mutations";
import { useQuestion } from "@/features/questions/queries";
import { isSubmitEnter } from "@/features/questions/submitEnter";
import { useMarkQuestionRead } from "@/features/questions/useMarkQuestionRead";
import { useFocusItem } from "@/shared/hooks/useFocusItem";
import { HAS_NATIVE_TAB_BAR } from "@/shared/lib/shell";
import { AutoGrowTextarea } from "@/shared/ui/AutoGrowTextarea";
import { LoadState } from "@/shared/ui/LoadState";
import { BackTitle, goUpTo, PageHeader } from "@/shared/ui/PageHeader";
import { useToast } from "@/shared/ui/Toast";
import { Button, cx, PencilIcon, smoothScroll, TAP_AREA, usePinnedScreen } from "@/shared/ui/ui";
import { ChatTopic } from "./ChatTopic";
import { MessageEditDialog } from "./MessageEditDialog";
import { MessageText } from "./MessageText";

// 창 대신 메시지 목록만 스크롤한다. 키보드가 올라오면 --kb만큼 줄어서 머리는 위에, 입력 막대는 키보드 바로 위에 남는다.
const PINNED_MAIN = "fixed inset-x-0 top-0 flex h-[calc(100dvh-var(--kb,0px))] flex-col bg-paper pt-[max(0.75rem,env(safe-area-inset-top))]";

// 키보드가 내려가 있으면 아래 탭바만큼 띄우고, 올라오면 탭바가 키보드 뒤로 숨어서 그만큼 줄인다.
// iOS 앱은 safe-area-inset-bottom에 탭바 높이까지 들어 있고, 웹과 Android 앱은 하단 앱바(4rem)를 따로 더한다.
const BAR_PADDING = HAS_NATIVE_TAB_BAR
  ? "pb-[max(0.625rem,calc(env(safe-area-inset-bottom)-var(--kb,0px)))]"
  : "pb-[max(0.625rem,calc(4.625rem+env(safe-area-inset-bottom)-var(--kb,0px)))]";

// 맨 아래에서 이만큼 안쪽이면 마지막 말을 보고 있는 것으로 친다.
const END_SLOP_PX = 24;

const messageElementId = (id: string) => `message-${id}`;

interface IQuestionChatProps {
  id: string;
  /** 주소의 ?message=. 대화 알림으로 들어오면 그 메시지까지 올라가 잠깐 강조한다 */
  focusMessageId?: string;
  user: IUser;
  partner: IUser;
  colors: { mine: string; partner: string };
}

const QuestionMessageEdit = ({ questionId, message, partnerName, onClose }: { questionId: string; message: IQuestionMessage; partnerName: string; onClose: () => void }) => {
  const update = useUpdateQuestionMessageMutation();
  const remove = useDeleteQuestionMessageMutation();
  const target = { id: questionId, messageId: message.id };
  return (
    <MessageEditDialog
      body={message.body}
      maxLength={MESSAGE_MAX_LENGTH}
      partnerName={partnerName}
      updateMutation={{ ...update, mutate: (body, options) => update.mutate({ ...target, body }, options) }}
      deleteMutation={{ ...remove, mutate: (_, options) => remove.mutate(target, options) }}
      onClose={onClose}
    />
  );
};

/** 질문 안의 대화. 같이 정하기와 답이 열린 각자 답하기에서 질문 화면의 "대화 더 나누기"로 들어온다 */
export const QuestionChat = ({ id, focusMessageId, user, partner, colors }: IQuestionChatProps) => {
  usePinnedScreen();
  const questionQuery = useQuestion(id);
  // 보는 중에 만든 사람이 질문을 지우면 다시 받다 404가 나도 앞 데이터가 남아서 따로 본다.
  const isGone = questionQuery.error instanceof ApiError && questionQuery.error.status === 404;
  const question = isGone ? undefined : questionQuery.data;
  useMarkQuestionRead(question, "all");
  const sendMutation = useAddQuestionMessageMutation();
  const toast = useToast();
  const [text, setText] = useDraft(`chat.${id}`);
  const [editingId, setEditingId] = useState<string>();
  const listRef = useRef<HTMLDivElement>(null);
  const lastCountRef = useRef(0);
  const isAtEndRef = useRef(true);
  const isKeyboardOpen = useKeyboardOpen();

  const scrollToEnd = (behavior: ScrollBehavior) => {
    const list = listRef.current;
    if (list) list.scrollTo({ top: list.scrollHeight, behavior });
  };

  // 새 메시지가 오면 맨 아래로 내린다. 처음 열 때는 바로, 그 뒤에는 부드럽게 내린다.
  const count = question?.messages.length ?? 0;
  useEffect(() => {
    if (count === 0 || count === lastCountRef.current) return;
    scrollToEnd(lastCountRef.current === 0 ? "auto" : smoothScroll());
    lastCountRef.current = count;
  }, [count]);

  // 처음 열 때 맨 아래로 내리는 위 이펙트보다 뒤에 둬서, 알림이 가리킨 메시지로 옮긴 자리가 남게 한다.
  useFocusItem({
    id: focusMessageId,
    param: "message",
    query: questionQuery,
    stateOf: messageId => (isGone ? "missing" : !question ? "loading" : question.messages.some(message => message.id === messageId) ? "shown" : "missing"),
    elementId: messageElementId,
  });

  // 키보드가 올라오면 목록 칸이 줄어서 마지막 말풍선이 입력 막대 뒤로 숨는다. 칸이 줄어든 다음 프레임에 맨 아래로 내린다.
  useEffect(() => {
    if (!isKeyboardOpen) return;
    const frame = requestAnimationFrame(() => scrollToEnd("auto"));
    return () => cancelAnimationFrame(frame);
  }, [isKeyboardOpen]);

  // 입력칸이 여러 줄로 늘거나 그 위에 오류가 뜨면 목록 칸이 그만큼 줄어서, 맨 아래를 보던 중이면 마지막 말이 가려지지 않게 다시 내린다.
  useLayoutEffect(() => {
    if (isAtEndRef.current) scrollToEnd("auto");
  }, [text, sendMutation.error]);

  // 잇달아 누른 Enter는 isPending이 화면에 닿기 전에 들어와서 ref로 막는다.
  const isSendingRef = useRef(false);
  const send = () => {
    if (!text.trim() || isSendingRef.current) return;
    isSendingRef.current = true;
    sendMutation.mutate(
      { id, body: text },
      {
        onSuccess: () => {
          haptic("light");
          setText("");
          if (question?.archivedAt) toast("대화를 남겨서 진행 중으로 옮겼어요");
        },
        onError: () => haptic("error"),
        onSettled: () => (isSendingRef.current = false),
      },
    );
  };

  const colorOf = (authorId: string) => (authorId === user.id ? colors.mine : colors.partner);
  const layout = chatLayoutOf(question?.messages ?? []);
  const editingMessage = question?.messages.find(message => message.id === editingId);

  return (
    <main className={PINNED_MAIN}>
      <PageHeader>
        <BackTitle title="대화" onBack={() => goUpTo(`/decide/${id}`)} />
      </PageHeader>
      {question && <ChatTopic question={question} user={user} partner={partner} colors={colors} />}
      <div
        ref={listRef}
        onScroll={({ currentTarget: list }) => (isAtEndRef.current = list.scrollHeight - list.clientHeight - list.scrollTop < END_SLOP_PX)}
        className="mx-auto min-h-0 w-full max-w-3xl flex-1 overflow-y-auto overscroll-contain px-3 pb-3 sm:px-6"
      >
        {isGone ? <p className="py-16 text-center text-muted">지워진 질문이에요.</p> : !question && <LoadState query={questionQuery} />}
        {question && !question.revealed && <p className="py-16 text-center text-muted">서로의 답이 열린 뒤에 대화할 수 있어요.</p>}
        {question?.revealed && question.messages.length === 0 && (
          <p className="py-16 text-center text-muted">{partner.nickname}에게 먼저 말을 걸어 봐요.</p>
        )}
        <ul className="mt-2 flex flex-col gap-1.5">
          {question?.messages.map((message, index) => {
            const isMine = message.authorId === user.id;
            const { day, showTime } = layout[index]!;
            const meta = messageMetaOf(message, showTime);
            return (
              <Fragment key={message.id}>
                {day && (
                  <li className="my-2 flex items-center gap-2 text-[0.8rem] text-muted">
                    <span aria-hidden className="h-px flex-1 bg-line" />
                    {formatDayLabel(day)}
                    <span aria-hidden className="h-px flex-1 bg-line" />
                  </li>
                )}
                <li id={messageElementId(message.id)} className={cx("flex flex-col", isMine ? "items-end" : "items-start")}>
                  <div className={cx("flex w-full items-end gap-1", isMine && "justify-end")}>
                    {isMine && !message.deletedAt && (
                      <button
                        type="button"
                        aria-label="메시지 수정하거나 지우기"
                        onClick={() => setEditingId(message.id)}
                        className={cx("flex size-7 shrink-0 items-center justify-center rounded-full text-muted/70 hover:bg-ink/5 hover:text-ink active:opacity-60", TAP_AREA)}
                      >
                        <PencilIcon className="size-3.5" />
                      </button>
                    )}
                    {message.deletedAt ? (
                      <p className="rounded-2xl border border-dashed border-line px-3.5 py-2 leading-snug text-muted">지운 메시지예요</p>
                    ) : (
                      <p
                        className="max-w-[80%] min-w-0 rounded-2xl px-3.5 py-2 leading-snug break-keep wrap-break-word whitespace-pre-wrap select-text"
                        style={fillOf(colorOf(message.authorId))}
                      >
                        <MessageText body={message.body} />
                      </p>
                    )}
                  </div>
                  {meta && <span className="mt-0.5 px-1 text-[0.75rem] text-muted">{meta}</span>}
                </li>
              </Fragment>
            );
          })}
        </ul>
      </div>

      {question?.revealed && (
        <form
          onSubmit={event => {
            event.preventDefault();
            send();
          }}
          className={cx("shrink-0 border-t border-line bg-paper px-3 pt-2.5 sm:px-0", BAR_PADDING)}
        >
          {sendMutation.error && (
            <p role="alert" className="mx-auto max-w-3xl px-1 pb-2 text-[0.9rem] break-keep text-thread sm:px-7">
              {sendMutation.error.message}
            </p>
          )}
          <div className="mx-auto flex max-w-3xl items-end gap-1.5 sm:px-6">
            <AutoGrowTextarea
              value={text}
              maxRows={4}
              maxLength={MESSAGE_MAX_LENGTH}
              data-keeps-keyboard
              placeholder="대화 남기기"
              aria-label="대화 남기기"
              onChange={event => setText(event.target.value)}
              onKeyDown={event => {
                if (!isSubmitEnter(event)) return;
                event.preventDefault();
                send();
              }}
              className="min-h-11 min-w-0 flex-1 resize-none rounded-[1.375rem] border border-line bg-card px-4 py-[0.55rem] leading-[1.5] outline-none placeholder:text-muted/70 focus:border-ink/40"
            />
            <Button
              type="submit"
              variant="primary"
              className="h-11 shrink-0"
              disabled={sendMutation.isPending || !text.trim()}
              // 버튼으로 초점이 옮겨 가면 이어서 쓰는 중에 키보드가 내려간다.
              onMouseDown={event => event.preventDefault()}
            >
              보내기
            </Button>
          </div>
        </form>
      )}
      {editingMessage && <QuestionMessageEdit questionId={id} message={editingMessage} partnerName={partner.nickname} onClose={() => setEditingId(undefined)} />}
    </main>
  );
};

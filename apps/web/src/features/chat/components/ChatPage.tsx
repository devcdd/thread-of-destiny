import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { dropQueryParam, navigate } from "@/app/router";
import { useIsScreenActive } from "@/app/screenStack";
import { hasBalanceNews } from "@/features/balance/balance";
import { readBalanceSeen } from "@/features/balance/deviceMemory";
import { useBalanceGames } from "@/features/balance/queries";
import { CHAT_MAX_LENGTH, type IChatHit, type IChatMessage } from "@/features/chat/api";
import { BOTTOM_SPACE, END_SLOP_PX, FAR_FROM_END_PX, PINNED_MAIN } from "@/features/chat/chatFrame";
import type { CHAT_SIZES } from "@/features/chat/chatSize";
import { unseenEffectOf, type IOutgoing } from "@/features/chat/chatState";
import { newId } from "@/shared/lib/newId";
import { autoEffectOf, chatEffectOf, type TChatEffect } from "@/features/chat/effects/chatEffects";
import { EffectStage, type IPlaying } from "@/features/chat/effects/EffectStage";
import { useDeleteChatMutation, useDropOutgoing, useLikeChatMutation, useLoadOlderMutation, useSendChatMutation, useUpdateChatMutation } from "@/features/chat/mutations";
import { useChat, useOutbox } from "@/features/chat/queries";
import { replyToOf } from "@/features/chat/reply";
import { useMarkChatRead } from "@/features/chat/useMarkChatRead";
import { useSendPhotos } from "@/features/chat/useSendPhotos";
import { PHOTO_ACCEPT } from "@/features/diary/components/Photos";
import { VoiceComposer } from "@/features/diary/components/VoiceComment";
import { unsentVoiceKey, useUnsentVoice } from "@/features/diary/voiceDrafts";
import { DoodleButton, DoorIcon } from "@/features/pet/components/PetIcons";
import { MessageEditDialog } from "@/features/questions/components/MessageEditDialog";
import { isSubmitEnter } from "@/features/questions/submitEnter";
import type { IMe, IUser } from "@/shared/api/types";
import { useFocusItem } from "@/shared/hooks/useFocusItem";
import { usePageVisible } from "@/shared/hooks/usePageVisible";
import { useDraft } from "@/shared/lib/drafts";
import { haptic } from "@/shared/lib/haptics";
import { AutoGrowTextarea } from "@/shared/ui/AutoGrowTextarea";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { ImageViewer } from "@/shared/ui/ImageViewer";
import { LoadState } from "@/shared/ui/LoadState";
import { goBackOr, PageHeader, PokeButton } from "@/shared/ui/PageHeader";
import { Button, ChevronIcon, CloseIcon, cx, GearIcon, SearchIcon, smoothScroll, TAP_AREA, TAP_AREA_Y, useIsOverlayOpen, usePinnedScreen } from "@/shared/ui/ui";
import { AttachedQuestionChip } from "./AttachedQuestion";
import { EffectIcon, PaperPlaneIcon, PlusIcon } from "./ChatIcons";
import { ChatSearch } from "./ChatSearch";
import { ChatSearchBar } from "./ChatSearchBar";
import { ChatSheet } from "./ChatSheet";
import { EndButton } from "./EndButton";
import { MessageMenu } from "./MessageMenu";
import { MessageList, messageElementId } from "./MessageList";
import { NoticeBar, NoticeDialog } from "./NoticeDialog";
import { ReplyBar } from "./ReplyQuote";

const goBack = goBackOr("/");

// 스크롤이 이만큼 멎어 있으면 다 내려간 것으로 본다.
const SCROLL_REST_MS = 150;
// 맨 위에 닿기 전에 미리 받아서 올리는 손이 멈추지 않게 한다.
const OLDER_AHEAD_PX = 600;
// 그릴 때마다 새 배열이면 MessageList가 매번 다시 그려진다.
const NO_MESSAGES: IChatMessage[] = [];

/** 채팅 위에 열려 있는 것. 한 번에 하나만 연다 */
type TOpened = { name: "sheet" } | { name: "notice" } | { name: "search" } | { name: "photo"; photoId: string } | { name: "menu" | "edit" | "delete"; id: string };

/** 둘만의 채팅. 하단 앱바 없이 나가기 버튼으로 나간다. 둘이 이야기하고, 정하자와 밸런스게임과 효과는 + 시트에서 꺼낸다 */
export const ChatPage = ({
  me,
  partner,
  colors,
  focusMessageId,
  attachedQuestionId,
  size,
  isSettingsOpen,
  onOpenSettings,
}: {
  me: IMe;
  partner: IUser;
  colors: { mine: string; partner: string };
  focusMessageId?: string;
  /** 주소의 ?question=. 질문 화면에서 "채팅에서 이야기하기"로 들어오면 보낼 메시지에 그 질문을 붙인다 */
  attachedQuestionId?: string;
  size: (typeof CHAT_SIZES)[number];
  isSettingsOpen: boolean;
  onOpenSettings: () => void;
}) => {
  usePinnedScreen();
  const { user } = me;
  const isActive = useIsScreenActive();
  const isPageVisible = usePageVisible();
  const [opened, setOpened] = useState<TOpened>();
  // 검색에서 고른 결과. 있는 동안 채팅 위에 앞뒤 결과로 옮겨 가는 바가 보인다.
  const [found, setFound] = useState<{ q: string; seq: number }>();
  const close = () => setOpened(undefined);
  // 시트에서 고른 것이 다른 창을 열었으면, 시트가 다 내려갔다는 알림이 그 창을 닫지 않게 한다.
  const closeOf = (name: TOpened["name"]) => () => setOpened(current => (current?.name === name ? undefined : current));
  // + 시트와 설정, 메시지 메뉴 뒤로는 채팅이 그대로 보여서 가린 것으로 치지 않는다.
  const isCovered = useIsOverlayOpen() && !isSettingsOpen && !["sheet", "menu"].includes(opened?.name ?? "");
  // 선물 팝업 같은 것이 덮고 있으면 닫을 때까지 읽지 않은 것으로 두고 효과도 기다린다.
  const isVisible = isPageVisible && isActive && !isCovered;
  const chatQuery = useChat();
  const chat = chatQuery.data;
  const outgoing = useOutbox();
  const sendMutation = useSendChatMutation();
  const dropOutgoing = useDropOutgoing();
  const { mutate: setLike } = useLikeChatMutation();
  const [replyToId, setReplyToId] = useState<string>();
  const formRef = useRef<HTMLFormElement>(null);
  const olderMutation = useLoadOlderMutation();
  const games = useBalanceGames().data ?? [];
  const { sendPhotos, isPreparing } = useSendPhotos();
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [isRecording, setIsRecording] = useState(false);
  const voiceKey = unsentVoiceKey(user.id, "chat");
  const showsRecorder = useUnsentVoice(voiceKey) !== undefined || isRecording;
  const [text, setText] = useDraft("chat");
  // 주소에서 바로 빼고 따로 들어서, 알림이 가리킨 메시지로 옮겨 가도 떼기 전까지 붙어 있다.
  const [questionId, setQuestionId] = useState(attachedQuestionId);
  useEffect(() => {
    if (!attachedQuestionId || !isActive) return;
    setQuestionId(attachedQuestionId);
    dropQueryParam("question");
  }, [attachedQuestionId, isActive]);
  const [picked, setPicked] = useState<TChatEffect>();
  const [isAutoOff, setIsAutoOff] = useState(false);
  const [playing, setPlaying] = useState<IPlaying>();
  const [hasNewBelow, setHasNewBelow] = useState(false);
  const [isFarFromEnd, setIsFarFromEnd] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const isAtEndRef = useRef(true);
  const scrollTopRef = useRef(0);
  const isScrolledByHandRef = useRef(false);
  const restTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const effect = picked ?? (isAutoOff ? undefined : autoEffectOf(text));
  const play = useCallback((next: TChatEffect) => setPlaying({ effect: next }), []);
  const stopPlaying = useCallback(() => setPlaying(undefined), []);

  const scrollToEnd = (behavior: ScrollBehavior) => {
    const list = listRef.current;
    if (!list) return;
    isAtEndRef.current = true;
    isScrolledByHandRef.current = false;
    list.scrollTo({ top: list.scrollHeight, behavior });
  };

  const messages = chat?.messages ?? NO_MESSAGES;
  // 보냈는데 답만 못 받은 것은 변경을 받을 때 먼저 들어와서 두 번 보이지 않게 뺀다.
  const outbox = useMemo(() => (outgoing ?? []).filter(({ id }) => !messages.some(message => message.id === id)), [outgoing, messages]);
  const hasOlder = chat?.hasOlder ?? false;
  const firstSeq = messages[0]?.seq;
  const loadOlder = (throughId?: string) => {
    if (hasOlder && firstSeq !== undefined && !olderMutation.isPending) olderMutation.mutate({ seq: firstSeq, throughId });
  };

  // 지난 대화를 위에 붙이면 보던 말이 아래로 밀려난다. 늘어난 만큼 내려서 그 자리에 둔다.
  const beforeRef = useRef<{ firstSeq: number | undefined; height: number }>({ firstSeq: undefined, height: 0 });
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const before = beforeRef.current;
    if (before.firstSeq !== undefined && firstSeq !== undefined && firstSeq < before.firstSeq) list.scrollTop += list.scrollHeight - before.height;
    beforeRef.current = { firstSeq, height: list.scrollHeight };
  });

  // 새 말이 오면 맨 아래를 보던 중일 때만 따라 내려간다. 내가 보낸 말은 지난 대화를 보던 중에도 따라간다.
  const lastEntry = outbox.at(-1) ?? messages.at(-1);
  const isLastMine = outbox.length > 0 || messages.at(-1)?.authorId === user.id;
  const lastIdRef = useRef<string>(undefined);
  useLayoutEffect(() => {
    if (!lastEntry || lastEntry.id === lastIdRef.current) return;
    const isFirst = lastIdRef.current === undefined;
    lastIdRef.current = lastEntry.id;
    // 지난 대화를 보던 중이면 바로 옮긴다. 먼 거리를 부드럽게 내려가면 그동안 음성 메시지가 늦게 채워지거나 관성 스크롤이 섞여 도중에 멈출 수 있다.
    if (isFirst || isLastMine || isAtEndRef.current) scrollToEnd(isFirst || !isAtEndRef.current ? "auto" : smoothScroll());
    else setHasNewBelow(true);
  }, [lastEntry?.id]);

  // 키보드나 시트가 올라오고, 입력칸이 늘고, 질문 카드가 늦게 채워져도 마지막 말이 가려지지 않게 한다.
  useEffect(() => {
    const [list, content] = [listRef.current, contentRef.current];
    if (!list || !content) return;
    const observer = new ResizeObserver(() => {
      if (isAtEndRef.current && list.clientHeight > 0) list.scrollTop = list.scrollHeight;
    });
    observer.observe(list);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  // 다른 화면에 가려진 동안에는 display: none이라 목록의 스크롤이 풀린다. 돌아오면 보던 자리로 되돌린다.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (isActive && list) list.scrollTop = isAtEndRef.current ? list.scrollHeight : scrollTopRef.current;
  }, [isActive]);

  const holdScroll = () => {
    isScrolledByHandRef.current = true;
  };
  const handleScroll = (list: HTMLDivElement) => {
    if (list.clientHeight === 0) return;
    const distance = list.scrollHeight - list.clientHeight - list.scrollTop;
    const isNearEnd = distance < END_SLOP_PX;
    // 부드럽게 내려가는 동안은 아직 끝이 아니어도 끝을 보는 것으로 두고, 손으로 위로 올렸을 때만 푼다.
    isAtEndRef.current = isNearEnd || (isAtEndRef.current && (!isScrolledByHandRef.current || list.scrollTop >= scrollTopRef.current));
    scrollTopRef.current = list.scrollTop;
    setIsFarFromEnd(!isAtEndRef.current && distance > FAR_FROM_END_PX);
    clearTimeout(restTimerRef.current);
    if (isAtEndRef.current && !isNearEnd && !isScrolledByHandRef.current) {
      restTimerRef.current = setTimeout(() => {
        if (isAtEndRef.current && !isScrolledByHandRef.current) list.scrollTop = list.scrollHeight;
      }, SCROLL_REST_MS);
    }
    if (isNearEnd) setHasNewBelow(false);
    if (list.scrollTop < OLDER_AHEAD_PX && !olderMutation.isError) loadOlder();
  };

  // 알림이 가리킨 말이 아직 받지 않은 지난 대화에 있으면 나올 때까지 받는다.
  const [wantedId, setWantedId] = useState(focusMessageId);
  useEffect(() => {
    if (focusMessageId) setWantedId(focusMessageId);
  }, [focusMessageId]);
  const isWantedMissing = Boolean(wantedId && chat && !messages.some(message => message.id === wantedId));
  useEffect(() => {
    if (isWantedMissing && !chatQuery.isFetching && !olderMutation.isError) loadOlder(wantedId);
  }, [isWantedMissing, chatQuery.isFetching, firstSeq, olderMutation.isPending, olderMutation.isError]);
  // 먼저 그 자리로 바로 옮겨 둔다. 부드럽게 올라가는 동안 지난 대화가 더 붙거나 카드가 채워지면 스크롤이 도중에 끊긴다.
  const isWantedShown = Boolean(wantedId && isActive && messages.some(message => message.id === wantedId));
  useLayoutEffect(() => {
    if (!isWantedShown || !wantedId) return;
    isAtEndRef.current = false;
    document.getElementById(messageElementId(wantedId))?.scrollIntoView({ block: "center" });
    setWantedId(undefined);
  }, [isWantedShown, wantedId]);
  const focusMessage = useFocusItem({
    id: focusMessageId,
    param: "message",
    query: chatQuery,
    stateOf: id => {
      if (!chat) return "loading";
      if (messages.some(message => message.id === id)) return "shown";
      return hasOlder && !olderMutation.isError ? "loading" : "missing";
    },
    elementId: messageElementId,
  });

  // 읽기 전에 온 효과를 한 번 띄운다. 이미 띄운 차례를 적어 둬서, 읽음을 알리기 전에 다시 그려도 두 번 뜨지 않는다.
  const playedSeqRef = useRef(0);
  useEffect(() => {
    if (!isVisible || !chat) return;
    const unseen = unseenEffectOf(chat, user.id, Math.max(chat.myReadSeq, playedSeqRef.current));
    if (!unseen?.effect) return;
    playedSeqRef.current = unseen.seq;
    play(unseen.effect);
  }, [isVisible, chat, user.id, play]);
  useMarkChatRead(chat, user.id, isVisible);

  const writeText = (next: string) => {
    setText(next);
    if (!next.trim()) setIsAutoOff(false);
  };
  // 답장을 쓰는 사이 상대가 지운 메시지면 답장이 풀린다.
  const replyTarget = messages.find(message => message.id === replyToId && !message.deletedAt);
  const replyInput = replyTarget && { replyToId: replyTarget.id };
  const startReply = useCallback((id: string) => {
    setReplyToId(id);
    formRef.current?.querySelector("textarea")?.focus({ preventScroll: true });
  }, []);
  const send = () => {
    if (!text.trim()) return;
    haptic("light");
    sendMutation.mutate({ id: newId(), body: text, questionId, ...(effect && { effect }), ...replyInput });
    setReplyToId(undefined);
    if (effect) play(effect);
    setPicked(undefined);
    setIsAutoOff(false);
    setText("");
  };
  const { mutate: sendAgain } = sendMutation;
  const resend = useCallback(({ createdAt: _createdAt, status: _status, ...input }: IOutgoing) => sendAgain(input), [sendAgain]);
  const pickEffect = (next: TChatEffect) => {
    haptic("selection");
    setPicked(next);
    if (!text.trim()) setText(chatEffectOf(next).phrase);
  };
  const dropEffect = () => {
    setPicked(undefined);
    setIsAutoOff(true);
  };

  const people = useMemo(
    () => ({ mine: { name: user.nickname, color: colors.mine }, partner: { name: partner.nickname, color: colors.partner } }),
    [user.nickname, partner.nickname, colors.mine, colors.partner],
  );
  const targetId = opened && "id" in opened ? opened.id : undefined;
  const target = messages.find(message => message.id === targetId && !message.deletedAt);
  const photos = messages.flatMap(({ photo }) => photo ?? []);
  const notice = chat?.notice ?? null;
  const personOf = (authorId: string) => (authorId === user.id ? people.mine : people.partner);
  const { reset: resetOlder } = olderMutation;
  const goToMessage = useCallback(
    (id: string) => {
      resetOlder();
      setWantedId(id);
      focusMessage(id);
    },
    [resetOlder, focusMessage],
  );
  const goToHit = ({ id, seq }: IChatHit, q: string) => {
    setFound({ q, seq });
    goToMessage(id);
  };

  return (
    <main className={PINNED_MAIN}>
      <PageHeader
        end={
          <>
            <button
              type="button"
              aria-label="채팅 검색"
              onClick={() => setOpened({ name: "search" })}
              className={cx("rounded-full p-2 text-muted hover:bg-card hover:text-ink active:opacity-60", TAP_AREA_Y)}
            >
              <SearchIcon />
            </button>
            <PokeButton />
          </>
        }
      >
        <DoodleButton label="나가기" onClick={goBack} className="size-10! shrink-0">
          <DoorIcon className="size-7" />
        </DoodleButton>
        <h1 className="min-w-0 truncate text-[1.3rem] font-bold">소곤소곤</h1>
        <button
          type="button"
          aria-label="채팅 설정"
          aria-haspopup="dialog"
          onClick={onOpenSettings}
          className={cx("shrink-0 rounded-full p-2 text-muted hover:bg-card hover:text-ink active:opacity-60", TAP_AREA_Y)}
        >
          <GearIcon />
        </button>
      </PageHeader>
      {found && (
        <div className="mx-auto w-full max-w-3xl shrink-0 px-3 pb-2 sm:px-6">
          <ChatSearchBar q={found.q} seq={found.seq} onGo={hit => goToHit(hit, found.q)} onOpen={() => setOpened({ name: "search" })} onClose={() => setFound(undefined)} />
        </div>
      )}
      {notice?.body && (
        <div className="mx-auto w-full max-w-3xl shrink-0 px-3 pb-2 sm:px-6">
          <NoticeBar notice={notice} onOpen={() => setOpened({ name: "notice" })} />
        </div>
      )}
      {me.waitingQuestions > 0 && (
        <div className="mx-auto w-full max-w-3xl shrink-0 px-3 pb-2 sm:px-6">
          <button
            type="button"
            onClick={() => navigate("/decide/questions")}
            className="flex h-11 w-full items-center justify-between gap-2 rounded-2xl bg-thread/10 pr-2.5 pl-4 text-[0.9rem] font-bold text-thread-strong active:opacity-60"
          >
            답할 질문이 {me.waitingQuestions}개 있어요
            <ChevronIcon direction="right" />
          </button>
        </div>
      )}
      <div className="relative min-h-0 flex-1">
        <div
          ref={listRef}
          onScroll={({ currentTarget }) => handleScroll(currentTarget)}
          onPointerDown={holdScroll}
          onWheel={holdScroll}
          onKeyDown={holdScroll}
          className="h-full overflow-x-hidden overflow-y-auto overscroll-contain [overflow-anchor:none]"
        >
          <div ref={contentRef} className="mx-auto w-full max-w-3xl px-3 pb-3 sm:px-6">
            {!chat && <LoadState query={chatQuery} />}
            {olderMutation.isError && (
              <div className="flex justify-center py-3">
                <Button size="sm" onClick={() => loadOlder(wantedId)}>
                  지난 대화 다시 받기
                </Button>
              </div>
            )}
            {chat && messages.length + outbox.length === 0 && <p className="py-16 text-center break-keep text-muted">{partner.nickname}에게 먼저 말을 걸어 봐요.</p>}
            <MessageList
              messages={messages}
              outbox={outbox}
              people={people}
              myId={user.id}
              partnerReadSeq={chat?.partnerReadSeq ?? 0}
              size={size}
              onOpen={setOpened}
              onReply={startReply}
              onLike={setLike}
              onPlay={play}
              onGoTo={goToMessage}
              onResend={resend}
              onDrop={dropOutgoing}
            />
          </div>
        </div>
        <EndButton isFar={isFarFromEnd} hasNew={hasNewBelow} newLabel="새 메시지 보기" onClick={() => scrollToEnd(smoothScroll())} />
      </div>

      <form
        ref={formRef}
        onSubmit={event => {
          event.preventDefault();
          send();
        }}
        className="shrink-0 border-t border-line bg-paper px-3 py-2.5 sm:px-0"
      >
        {questionId && (
          <div className="mx-auto flex max-w-3xl pb-2 sm:px-6">
            <AttachedQuestionChip id={questionId} onDetach={() => setQuestionId(undefined)} />
          </div>
        )}
        {replyTarget && <ReplyBar replyTo={replyToOf(replyTarget)} person={personOf(replyTarget.authorId)} onCancel={() => setReplyToId(undefined)} />}
        {effect && (
          <div className="mx-auto flex max-w-3xl pb-2 sm:px-6">
            <span className="flex h-8 items-center gap-1.5 rounded-full border border-line bg-card pr-1 pl-2.5 text-[0.85rem]">
              <EffectIcon effect={effect} className="size-4.5" />
              {chatEffectOf(effect).hint}
              <button
                type="button"
                aria-label="효과 빼기"
                onMouseDown={event => event.preventDefault()}
                onClick={dropEffect}
                className={cx("flex size-6 items-center justify-center rounded-full text-muted hover:text-ink active:opacity-60 [&_svg]:size-3.5", TAP_AREA)}
              >
                <CloseIcon />
              </button>
            </span>
          </div>
        )}
        {isPreparing && (
          <p role="status" className="mx-auto max-w-3xl px-2 pb-1.5 text-[0.85rem] text-muted sm:px-6">
            사진을 준비하는 중이에요
          </p>
        )}
        {showsRecorder && (
          <div className="mx-auto max-w-3xl sm:px-6">
            <VoiceComposer
              draftKey={voiceKey}
              label="음성 메시지"
              onCancel={() => setIsRecording(false)}
              // 보내는 중과 실패는 다른 메시지처럼 대화 끝에 보여서, 녹음 줄은 바로 닫는다.
              onSend={async voice => {
                sendMutation.mutate({ id: newId(), voice, questionId, ...replyInput });
                setReplyToId(undefined);
                setIsRecording(false);
              }}
            />
          </div>
        )}
        <div className={cx("mx-auto flex max-w-3xl items-end gap-1.5 sm:px-6", showsRecorder && "hidden")}>
          <button
            type="button"
            aria-label="사진, 음성 메시지, 선물, 공지사항, 정하자, 밸런스게임, 효과 꺼내기"
            aria-haspopup="dialog"
            onClick={() => {
              haptic("light");
              setOpened({ name: "sheet" });
            }}
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-card hover:text-ink active:opacity-60"
          >
            <PlusIcon />
          </button>
          <AutoGrowTextarea
            value={text}
            maxRows={4}
            maxLength={CHAT_MAX_LENGTH}
            data-keeps-keyboard
            placeholder="메시지 보내기"
            aria-label="메시지"
            onChange={event => writeText(event.target.value)}
            onKeyDown={event => {
              if (!isSubmitEnter(event)) return;
              event.preventDefault();
              send();
            }}
            className="min-h-11 min-w-0 flex-1 resize-none rounded-[1.375rem] border border-line bg-card px-4 py-[0.55rem] leading-[1.5] outline-none placeholder:text-muted/70 focus:border-ink/40"
          />
          <button
            type="submit"
            aria-label="보내기"
            disabled={!text.trim()}
            // 버튼으로 초점이 옮겨 가면 이어서 쓰는 중에 키보드가 내려간다.
            onMouseDown={event => event.preventDefault()}
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-ink text-paper transition-opacity enabled:active:opacity-60 disabled:cursor-not-allowed disabled:opacity-30"
          >
            <PaperPlaneIcon />
          </button>
        </div>
      </form>

      <div className="shrink-0" style={{ height: BOTTOM_SPACE }} />
      <input
        ref={photoInputRef}
        type="file"
        accept={PHOTO_ACCEPT}
        multiple
        hidden
        onChange={({ currentTarget }) => {
          const files = [...(currentTarget.files ?? [])];
          currentTarget.value = "";
          if (files.length === 0) return;
          void sendPhotos(files, { questionId, ...replyInput });
          setReplyToId(undefined);
        }}
      />

      {isActive && <EffectStage playing={playing} upcoming={effect} onDone={stopPlaying} />}
      {opened?.name === "sheet" && (
        <ChatSheet
          waiting={me.waitingQuestions}
          hasBalanceNews={hasBalanceNews(games, readBalanceSeen(me.user.id))}
          effect={effect}
          onPickPhotos={() => photoInputRef.current?.click()}
          onRecord={() => setIsRecording(true)}
          onNotice={() => setOpened({ name: "notice" })}
          onPickEffect={pickEffect}
          onClose={closeOf("sheet")}
        />
      )}
      {opened?.name === "menu" && target && (
        <MessageMenu
          message={target}
          myId={user.id}
          onReply={() => startReply(target.id)}
          onLike={() => setLike({ id: target.id, liked: !target.liked })}
          onEdit={() => setOpened({ name: "edit", id: target.id })}
          onDelete={() => setOpened({ name: "delete", id: target.id })}
          onShare={() => sendMutation.mutate({ id: newId(), ...(target.questionId ? { questionId: target.questionId } : { gameId: target.gameId ?? undefined }) })}
          onClose={closeOf("menu")}
        />
      )}
      {opened?.name === "edit" && target && <EditMessage message={target} onClose={close} />}
      {opened?.name === "delete" && target && <DeleteMessage message={target} partnerName={partner.nickname} onClose={close} />}
      {opened?.name === "notice" && <NoticeDialog notice={notice} personOf={personOf} onClose={close} />}
      {opened?.name === "search" && (
        <ChatSearch
          initialQ={found?.q}
          personOf={personOf}
          onPick={(hit, q) => {
            close();
            goToHit(hit, q);
          }}
          onClose={close}
        />
      )}
      {opened?.name === "photo" && photos.some(({ id }) => id === opened.photoId) && (
        <ImageViewer
          images={photos.map(({ id, url }) => ({ id, url, fileName: "운명의실-채팅.jpg" }))}
          index={photos.findIndex(({ id }) => id === opened.photoId)}
          onIndexChange={index => setOpened({ name: "photo", photoId: photos[index]!.id })}
          onClose={close}
        />
      )}
    </main>
  );
};

const EditMessage = ({ message, onClose }: { message: IChatMessage; onClose: () => void }) => {
  const update = useUpdateChatMutation();
  return (
    <MessageEditDialog
      body={message.body}
      maxLength={CHAT_MAX_LENGTH}
      updateMutation={{ ...update, mutate: (body, options) => update.mutate({ id: message.id, body }, options) }}
      onClose={onClose}
    />
  );
};

const DeleteMessage = ({ message, partnerName, onClose }: { message: IChatMessage; partnerName: string; onClose: () => void }) => {
  const remove = useDeleteChatMutation();
  return (
    <ConfirmDialog
      title="이 메시지를 지울까요?"
      description={`되돌릴 수 없고, ${partnerName}에게는 삭제된 메시지라고 보여요.`}
      confirmLabel="지우기"
      workingLabel="지우는 중"
      onConfirm={async () => void (await remove.mutateAsync(message.id))}
      onClose={onClose}
    />
  );
};

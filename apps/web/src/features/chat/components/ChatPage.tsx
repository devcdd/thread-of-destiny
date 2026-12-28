import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { dropQueryParam, navigate } from "@/app/router";
import { useIsScreenActive } from "@/app/screenStack";
import { hasBalanceNews } from "@/features/balance/balance";
import { readBalanceSeen } from "@/features/balance/deviceMemory";
import { useBalanceGames } from "@/features/balance/queries";
import { CHAT_MAX_LENGTH, type IChatMessage } from "@/features/chat/api";
import { attachedQuestionOf, outgoingQuestionOf } from "@/features/chat/attachedQuestion";
import { newMessageId, readSeqOf, unseenEffectOf, type IOutgoing } from "@/features/chat/chatState";
import { autoEffectOf, chatEffectOf, type TChatEffect } from "@/features/chat/effects/chatEffects";
import { EffectStage, type IPlaying } from "@/features/chat/effects/EffectStage";
import { useDeleteChatMutation, useDropOutgoing, useLikeChatMutation, useLoadOlderMutation, useReadChatMutation, useSendChatMutation, useUpdateChatMutation } from "@/features/chat/mutations";
import { useChat, useOutbox } from "@/features/chat/queries";
import { useChatSize } from "@/features/chat/chatSize";
import { replyToOf } from "@/features/chat/reply";
import { isSoloEmoji } from "@/features/chat/soloEmoji";
import { useSendPhotos } from "@/features/chat/useSendPhotos";
import { PHOTO_ACCEPT } from "@/features/diary/components/Photos";
import { VoiceComposer } from "@/features/diary/components/VoiceComment";
import { unsentVoiceKey, useUnsentVoice } from "@/features/diary/voiceDrafts";
import { DoodleButton, DoorIcon } from "@/features/pet/components/PetIcons";
import { chatLayoutOf, messageMetaOf } from "@/features/questions/chatLayout";
import { MessageEditDialog } from "@/features/questions/components/MessageEditDialog";
import { MessageText } from "@/features/questions/components/MessageText";
import { isSubmitEnter } from "@/features/questions/submitEnter";
import type { IMe, IUser } from "@/shared/api/types";
import { useFocusItem } from "@/shared/hooks/useFocusItem";
import { fillOf } from "@/shared/lib/colors";
import { formatDayLabel } from "@/shared/lib/dates";
import { useDraft } from "@/shared/lib/drafts";
import { haptic } from "@/shared/lib/haptics";
import { AutoGrowTextarea } from "@/shared/ui/AutoGrowTextarea";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { ImageViewer } from "@/shared/ui/ImageViewer";
import { LoadState } from "@/shared/ui/LoadState";
import { goBackOr, PageHeader, PokeButton } from "@/shared/ui/PageHeader";
import { Button, ChevronIcon, CloseIcon, cx, GearIcon, HeartIcon, smoothScroll, TAP_AREA, TAP_AREA_Y, useIsOverlayOpen, usePinnedScreen } from "@/shared/ui/ui";
import { AttachedQuestionChip, AttachedQuestionLabel } from "./AttachedQuestion";
import { GameCard, GiftCard, GoneCard, NoticeCard, QuestionCard } from "./ChatCards";
import { EffectIcon, PaperPlaneIcon, PlusIcon, SearchIcon } from "./ChatIcons";
import { OutgoingPhoto, OutgoingVoice, PhotoBubble, VoiceBubble } from "./ChatMedia";
import { ChatSearch } from "./ChatSearch";
import { ChatSettings } from "./ChatSettings";
import { ChatSheet } from "./ChatSheet";
import { MessageMenu } from "./MessageMenu";
import { MessageRow } from "./MessageRow";
import { NoticeBar, NoticeDialog } from "./NoticeDialog";
import { ReplyBar, ReplyQuote } from "./ReplyQuote";

// 창 대신 메시지 목록만 스크롤한다.
const PINNED_MAIN = "fixed inset-x-0 top-0 flex h-[calc(100dvh-var(--kb,0px))] flex-col bg-paper pt-[max(0.75rem,env(safe-area-inset-top))]";

// 입력 막대 아래에 비우는 높이. 막대의 아래 여백(0.625rem)은 빼고, 키보드가 올라오면 그만큼 줄인다.
const BOTTOM_SPACE = "max(0px, calc(env(safe-area-inset-bottom) - 0.625rem - var(--kb, 0px)))";

const goBack = goBackOr("/");

const END_SLOP_PX = 24;
// 스크롤이 이만큼 멎어 있으면 다 내려간 것으로 본다.
const SCROLL_REST_MS = 150;
// 맨 위에 닿기 전에 미리 받아서 올리는 손이 멈추지 않게 한다.
const OLDER_AHEAD_PX = 600;
const messageElementId = (id: string) => `chat-${id}`;

const subscribeVisibility = (listener: () => void) => {
  document.addEventListener("visibilitychange", listener);
  return () => document.removeEventListener("visibilitychange", listener);
};
const usePageVisible = () => useSyncExternalStore(subscribeVisibility, () => document.visibilityState === "visible");

/** 채팅 위에 열려 있는 것. 한 번에 하나만 연다 */
type TOpened = { name: "sheet" } | { name: "settings" } | { name: "notice" } | { name: "search" } | { name: "photo"; photoId: string } | { name: "menu" | "edit" | "delete"; id: string };

/** 소곤소곤 탭의 첫 화면. 하단 앱바 없이 나가기 버튼으로 나간다. 둘이 이야기하고, 정하자와 밸런스게임과 효과는 + 시트에서 꺼낸다 */
export const ChatPage = ({
  me,
  partner,
  colors,
  focusMessageId,
  attachedQuestionId,
}: {
  me: IMe;
  partner: IUser;
  colors: { mine: string; partner: string };
  focusMessageId?: string;
  /** 주소의 ?question=. 질문 화면에서 "채팅에서 이야기하기"로 들어오면 보낼 메시지에 그 질문을 붙인다 */
  attachedQuestionId?: string;
}) => {
  usePinnedScreen();
  const { user } = me;
  const isActive = useIsScreenActive();
  const isPageVisible = usePageVisible();
  const [opened, setOpened] = useState<TOpened>();
  const close = () => setOpened(undefined);
  // 시트에서 고른 것이 다른 창을 열었으면, 시트가 다 내려갔다는 알림이 그 창을 닫지 않게 한다.
  const closeOf = (name: TOpened["name"]) => () => setOpened(current => (current?.name === name ? undefined : current));
  // + 시트와 설정, 메시지 메뉴 뒤로는 채팅이 그대로 보여서 가린 것으로 치지 않는다.
  const isCovered = useIsOverlayOpen() && !["sheet", "settings", "menu"].includes(opened?.name ?? "");
  // 선물 팝업 같은 것이 덮고 있으면 닫을 때까지 읽지 않은 것으로 두고 효과도 기다린다.
  const isVisible = isPageVisible && isActive && !isCovered;
  const chatQuery = useChat();
  const chat = chatQuery.data;
  const outgoing = useOutbox();
  const sendMutation = useSendChatMutation();
  const dropOutgoing = useDropOutgoing();
  const { mutate: setLike } = useLikeChatMutation();
  const [size, setSize] = useChatSize();
  const [replyToId, setReplyToId] = useState<string>();
  const formRef = useRef<HTMLFormElement>(null);
  const olderMutation = useLoadOlderMutation();
  const { mutate: markRead } = useReadChatMutation();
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

  const messages = chat?.messages ?? [];
  // 보냈는데 답만 못 받은 것은 변경을 받을 때 먼저 들어와서 두 번 보이지 않게 뺀다.
  const outbox = (outgoing ?? []).filter(({ id }) => !messages.some(message => message.id === id));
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
    const isNearEnd = list.scrollHeight - list.clientHeight - list.scrollTop < END_SLOP_PX;
    // 부드럽게 내려가는 동안은 아직 끝이 아니어도 끝을 보는 것으로 두고, 손으로 위로 올렸을 때만 푼다.
    isAtEndRef.current = isNearEnd || (isAtEndRef.current && (!isScrolledByHandRef.current || list.scrollTop >= scrollTopRef.current));
    scrollTopRef.current = list.scrollTop;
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
  const readSeq = readSeqOf(chat, user.id);
  const readTriedRef = useRef(0);
  useEffect(() => {
    if (!isVisible || !chat || readSeq === undefined) return;
    const unseen = unseenEffectOf(chat, user.id, Math.max(chat.myReadSeq, playedSeqRef.current));
    if (unseen?.effect) {
      playedSeqRef.current = unseen.seq;
      play(unseen.effect);
    }
    // 실패한 차례를 다시 그릴 때마다 되풀이해서 보내지 않는다. 다음 말이 오거나 화면을 다시 열면 보낸다.
    if (readTriedRef.current === readSeq) return;
    readTriedRef.current = readSeq;
    markRead(readSeq);
  }, [isVisible, chat, readSeq, user.id, markRead, play]);
  useEffect(() => {
    if (!isVisible) readTriedRef.current = 0;
  }, [isVisible]);

  const writeText = (next: string) => {
    setText(next);
    if (!next.trim()) setIsAutoOff(false);
  };
  // 답장을 쓰는 사이 상대가 지운 메시지면 답장이 풀린다.
  const replyTarget = messages.find(message => message.id === replyToId && !message.deletedAt);
  const replyInput = replyTarget && { replyToId: replyTarget.id };
  const startReply = (id: string) => {
    setReplyToId(id);
    formRef.current?.querySelector("textarea")?.focus({ preventScroll: true });
  };
  const send = () => {
    if (!text.trim()) return;
    haptic("light");
    sendMutation.mutate({ id: newMessageId(), body: text, questionId, ...(effect && { effect }), ...replyInput });
    setReplyToId(undefined);
    if (effect) play(effect);
    setPicked(undefined);
    setIsAutoOff(false);
    setText("");
  };
  const resend = ({ createdAt: _createdAt, status: _status, ...input }: IOutgoing) => sendMutation.mutate(input);
  const pickEffect = (next: TChatEffect) => {
    haptic("selection");
    setPicked(next);
    if (!text.trim()) setText(chatEffectOf(next).phrase);
  };
  const dropEffect = () => {
    setPicked(undefined);
    setIsAutoOff(true);
  };

  const people = { mine: { name: user.nickname, color: colors.mine }, partner: { name: partner.nickname, color: colors.partner } };
  const entries = [
    ...messages.map(message => ({ message, outgoing: undefined, id: message.id, authorId: message.authorId, createdAt: message.createdAt, questionId: attachedQuestionOf(message) })),
    ...outbox.map(outgoing => ({ message: undefined, outgoing, id: outgoing.id, authorId: user.id, createdAt: outgoing.createdAt, questionId: outgoingQuestionOf(outgoing) })),
  ];
  const layout = chatLayoutOf(entries);
  const targetId = opened && "id" in opened ? opened.id : undefined;
  const target = messages.find(message => message.id === targetId && !message.deletedAt);
  const photos = messages.flatMap(({ photo }) => photo ?? []);
  const notice = chat?.notice ?? null;
  const personOf = (authorId: string) => (authorId === user.id ? people.mine : people.partner);
  const goToMessage = (id: string) => {
    olderMutation.reset();
    setWantedId(id);
    focusMessage(id);
  };

  const contentOf = (message: IChatMessage) => {
    if (message.kind === "question") return message.questionId && !message.deletedAt ? <QuestionCard id={message.questionId} partnerName={partner.nickname} /> : <GoneCard text="지운 질문이에요" />;
    if (message.deletedAt) return <GoneCard text="삭제된 메시지입니다" />;
    if (message.kind === "game") return message.gameId && <GameCard id={message.gameId} me={people.mine} partner={people.partner} />;
    if (message.kind === "gift") {
      const isMine = message.authorId === user.id;
      const [from, to] = isMine ? [people.mine, people.partner] : [people.partner, people.mine];
      return <GiftCard items={message.giftItems ?? []} note={message.body} from={from.name} to={to.name} isMine={isMine} />;
    }
    if (message.kind === "notice") return <NoticeCard body={message.body} onOpen={() => setOpened({ name: "notice" })} />;
    const { photo, voice } = message;
    if (photo) return <PhotoBubble photo={photo} scale={size.scale} onOpen={() => setOpened({ name: "photo", photoId: photo.id })} />;
    if (voice) return <VoiceBubble {...voice} color={personOf(message.authorId).color} />;
    return <Bubble body={message.body} color={personOf(message.authorId).color} />;
  };
  const outgoingContentOf = (outgoing: IOutgoing) => {
    const { gameId, questionId, photo, voice, body, status } = outgoing;
    const isDim = status === "sending";
    if (gameId) return <GameCard id={gameId} me={people.mine} partner={people.partner} />;
    if (questionId && !outgoingQuestionOf(outgoing)) return <QuestionCard id={questionId} partnerName={partner.nickname} />;
    if (photo) return <OutgoingPhoto file={photo} isDim={isDim} />;
    if (voice) return <OutgoingVoice recording={voice} color={colors.mine} isDim={isDim} />;
    return <Bubble body={body ?? ""} color={colors.mine} isDim={isDim} />;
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
          onClick={() => setOpened({ name: "settings" })}
          className={cx("shrink-0 rounded-full p-2 text-muted hover:bg-card hover:text-ink active:opacity-60", TAP_AREA_Y)}
        >
          <GearIcon />
        </button>
      </PageHeader>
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
            {chat && entries.length === 0 && <p className="py-16 text-center break-keep text-muted">{partner.nickname}에게 먼저 말을 걸어 봐요.</p>}
            <ul className={cx("mt-2 flex flex-col", size.id === "small" ? "gap-1" : "gap-1.5")} style={{ fontSize: `${size.scale}rem` }}>
              {entries.map(({ id, authorId, message, outgoing, questionId: attachedId }, index) => {
                const isMine = authorId === user.id;
                const { day, showTime } = layout[index]!;
                const meta = message && messageMetaOf(message, showTime);
                // 같은 질문을 두고 이어 말하면 첫 말풍선에만 적는다.
                const labelId = day || entries[index - 1]?.questionId !== attachedId ? attachedId : undefined;
                const isUnread = isMine && message && !message.deletedAt && message.seq > (chat?.partnerReadSeq ?? 0);
                const shownEffect = message && !message.deletedAt ? message.effect : undefined;
                const canAct = message && !message.deletedAt;
                const openMenu = () => setOpened({ name: "menu", id });
                const like = (liked: boolean) => {
                  if (message && message.liked !== liked) setLike({ id, liked });
                };
                const originalId = message ? message.replyTo?.id : outgoing.replyToId;
                // 받아 둔 메시지면 그것을 보여 준다. 방금 수정하거나 지운 것이 답장 위에도 바로 바뀐다.
                const original = originalId ? messages.find(item => item.id === originalId) : undefined;
                const replyTo = original ? replyToOf(original) : message?.replyTo;
                return (
                  <Fragment key={id}>
                    {day && (
                      <li className="my-2 flex items-center gap-2 text-[0.8em] text-muted">
                        <span aria-hidden className="h-px flex-1 bg-line" />
                        {formatDayLabel(day)}
                        <span aria-hidden className="h-px flex-1 bg-line" />
                      </li>
                    )}
                    <li id={messageElementId(id)} className={cx("flex flex-col", isMine ? "items-end" : "items-start")}>
                      {labelId && <AttachedQuestionLabel id={labelId} />}
                      {replyTo && <ReplyQuote replyTo={replyTo} person={personOf(replyTo.authorId)} onOpen={() => goToMessage(replyTo.id)} />}
                      <MessageRow
                        isMine={isMine}
                        onHold={canAct ? openMenu : undefined}
                        onReply={canAct ? () => startReply(id) : undefined}
                        onDoubleTap={canAct && !isMine ? () => like(true) : undefined}
                        side={
                          <>
                            {canAct && message.liked && <Heart onDrop={isMine ? undefined : () => like(false)} />}
                            {isUnread && (
                              <span className="shrink-0 px-0.5 font-sans text-[0.75em] font-bold text-thread">
                                <span aria-hidden>1</span>
                                <span className="sr-only">아직 읽지 않았어요</span>
                              </span>
                            )}
                            {/* 키보드와 스크린 리더로는 길게 누를 수 없어서, 초점이 왔을 때만 보이는 버튼을 둔다. */}
                            {canAct && (
                              <button
                                type="button"
                                onClick={openMenu}
                                className="sr-only focus-visible:not-sr-only focus-visible:shrink-0 focus-visible:rounded-full focus-visible:border focus-visible:border-line focus-visible:px-2 focus-visible:text-[0.75em] focus-visible:text-muted"
                              >
                                메시지 메뉴
                              </button>
                            )}
                          </>
                        }
                      >
                        {message ? contentOf(message) : outgoingContentOf(outgoing)}
                      </MessageRow>
                      {shownEffect && (
                        <button
                          type="button"
                          onClick={() => play(shownEffect)}
                          className={cx("mt-1 flex h-7 items-center gap-1 rounded-full border border-line bg-card pr-2.5 pl-1.5 text-[0.75em] text-muted active:opacity-60", TAP_AREA_Y)}
                        >
                          <EffectIcon effect={shownEffect} className="size-4" />
                          다시 보기
                        </button>
                      )}
                      {meta && <span className="mt-0.5 px-1 text-[0.75em] text-muted">{meta}</span>}
                      {outgoing?.status === "failed" && (
                        <span role="alert" className="mt-1 flex items-center gap-1 text-[0.8rem] text-thread">
                          보내지 못했어요
                          <Button size="sm" onClick={() => resend(outgoing)}>
                            다시 보내기
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => dropOutgoing(id)}>
                            지우기
                          </Button>
                        </span>
                      )}
                    </li>
                  </Fragment>
                );
              })}
            </ul>
          </div>
        </div>
        {hasNewBelow && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
            <Button variant="primary" className="pointer-events-auto shadow-lg" onClick={() => scrollToEnd(smoothScroll())}>
              새 메시지 보기
            </Button>
          </div>
        )}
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
                sendMutation.mutate({ id: newMessageId(), voice, questionId, ...replyInput });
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
          hasBalanceNews={hasBalanceNews(games, readBalanceSeen())}
          effect={effect}
          onPickPhotos={() => photoInputRef.current?.click()}
          onRecord={() => setIsRecording(true)}
          onNotice={() => setOpened({ name: "notice" })}
          onPickEffect={pickEffect}
          onClose={closeOf("sheet")}
        />
      )}
      {opened?.name === "settings" && <ChatSettings size={size.id} onSizeChange={setSize} onClose={closeOf("settings")} />}
      {opened?.name === "menu" && target && (
        <MessageMenu
          message={target}
          myId={user.id}
          onReply={() => startReply(target.id)}
          onLike={() => setLike({ id: target.id, liked: !target.liked })}
          onEdit={() => setOpened({ name: "edit", id: target.id })}
          onDelete={() => setOpened({ name: "delete", id: target.id })}
          onShare={() => sendMutation.mutate({ id: newMessageId(), ...(target.questionId ? { questionId: target.questionId } : { gameId: target.gameId ?? undefined }) })}
          onClose={closeOf("menu")}
        />
      )}
      {opened?.name === "edit" && target && <EditMessage message={target} onClose={close} />}
      {opened?.name === "delete" && target && <DeleteMessage message={target} partnerName={partner.nickname} onClose={close} />}
      {opened?.name === "notice" && <NoticeDialog notice={notice} personOf={personOf} onClose={close} />}
      {opened?.name === "search" && (
        <ChatSearch
          personOf={personOf}
          onPick={id => {
            close();
            goToMessage(id);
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

const Bubble = ({ body, color, isDim = false }: { body: string; color: string; isDim?: boolean }) =>
  isSoloEmoji(body) ? (
    <p className={cx("text-[2.75em] leading-tight transition-opacity select-text", isDim && "opacity-60")}>{body}</p>
  ) : (
    <p
      className={cx("max-w-[80%] min-w-0 rounded-2xl px-[0.875em] py-[0.5em] leading-snug break-keep wrap-break-word whitespace-pre-wrap transition-opacity select-text", isDim && "opacity-60")}
      style={fillOf(color)}
    >
      <MessageText body={body} />
    </p>
  );

/** 말풍선 옆의 하트. 내가 누른 하트면 onDrop으로 뺀다 */
const Heart = ({ onDrop }: { onDrop?: () => void }) => {
  const icon = <HeartIcon filled className="size-[1.1em] animate-[like-pop_220ms_ease-out]" />;
  if (!onDrop)
    return (
      <span className="shrink-0 py-0.5 text-thread">
        {icon}
        <span className="sr-only">상대가 하트를 눌렀어요</span>
      </span>
    );
  return (
    <button type="button" aria-label="하트 빼기" onClick={onDrop} className={cx("shrink-0 px-1 py-0.5 text-thread active:opacity-60", TAP_AREA)}>
      {icon}
    </button>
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

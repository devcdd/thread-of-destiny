import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { navigate } from "@/app/router";
import { useIsScreenActive } from "@/app/screenStack";
import { hasBalanceNews } from "@/features/balance/balance";
import { readBalanceSeen } from "@/features/balance/deviceMemory";
import { useBalanceGames } from "@/features/balance/queries";
import { CHAT_MAX_LENGTH, type IChatMessage } from "@/features/chat/api";
import { setChatSheetOpen, sheetHeight } from "@/features/chat/chatSheet";
import { newMessageId, readSeqOf, unseenEffectOf } from "@/features/chat/chatState";
import { autoEffectOf, chatEffectOf, type TChatEffect } from "@/features/chat/effects/chatEffects";
import { EffectStage } from "@/features/chat/effects/EffectStage";
import { useDeleteChatMutation, useDropOutgoing, useLoadOlderMutation, useReadChatMutation, useSendChatMutation, useUpdateChatMutation } from "@/features/chat/mutations";
import { useChat, useOutbox } from "@/features/chat/queries";
import { chatLayoutOf, messageMetaOf } from "@/features/questions/chatLayout";
import { MessageEditDialog } from "@/features/questions/components/MessageEditDialog";
import { MessageText } from "@/features/questions/components/MessageText";
import { isSubmitEnter } from "@/features/questions/submitEnter";
import type { IMe, IUser } from "@/shared/api/types";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";
import { useFocusItem } from "@/shared/hooks/useFocusItem";
import { fillOf } from "@/shared/lib/colors";
import { formatDayLabel } from "@/shared/lib/dates";
import { useDraft } from "@/shared/lib/drafts";
import { haptic } from "@/shared/lib/haptics";
import { isTextField, useKeyboardOpen } from "@/shared/lib/keyboard";
import { HAS_NATIVE_TAB_BAR, IS_FINE_POINTER } from "@/shared/lib/shell";
import { AutoGrowTextarea } from "@/shared/ui/AutoGrowTextarea";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { LoadState } from "@/shared/ui/LoadState";
import { PageHeader } from "@/shared/ui/PageHeader";
import { Button, ChevronIcon, CloseIcon, cx, PencilIcon, smoothScroll, TAP_AREA, TAP_AREA_Y, useIsOverlayOpen, usePinnedScreen } from "@/shared/ui/ui";
import { GameCard, GoneCard, QuestionCard } from "./ChatCards";
import { EffectIcon, PaperPlaneIcon, PlusIcon } from "./ChatIcons";
import { ChatSheet } from "./ChatSheet";

// 창 대신 메시지 목록만 스크롤한다. 앱의 탭 첫 화면은 main에 최소 높이를 줘서(App의 tabSpace) 키보드만큼 줄지 못하게 막으니 되돌린다.
const PINNED_MAIN = "fixed inset-x-0 top-0 flex h-[calc(100dvh-var(--kb,0px))] min-h-0! flex-col bg-paper pt-[max(0.75rem,env(safe-area-inset-top))]";

// 입력 막대 아래에 비우는 높이. 하단 탭 자리이고, 키보드가 올라오면 탭바가 그 뒤로 숨어서 그만큼 줄인다.
// iOS 앱은 safe-area-inset-bottom에 탭바 높이까지 들어 있고, 웹과 Android 앱은 하단 앱바(4rem)를 따로 더한다.
const TAB_SPACE = HAS_NATIVE_TAB_BAR ? "max(0px, calc(env(safe-area-inset-bottom) - 0.625rem - var(--kb, 0px)))" : "max(0px, calc(4rem + env(safe-area-inset-bottom) - var(--kb, 0px)))";

const END_SLOP_PX = 24;
// 맨 위에 닿기 전에 미리 받아서 올리는 손이 멈추지 않게 한다.
const OLDER_AHEAD_PX = 600;
const SHEET_MS = 280;
// 시트를 연 채 입력칸을 눌렀는데 이만큼 기다려도 키보드가 오지 않으면 하드웨어 키보드로 보고 시트를 내린다.
const KEYBOARD_WAIT_MS = 700;

const messageElementId = (id: string) => `chat-${id}`;

const subscribeVisibility = (listener: () => void) => {
  document.addEventListener("visibilitychange", listener);
  return () => document.removeEventListener("visibilitychange", listener);
};
const usePageVisible = () => useSyncExternalStore(subscribeVisibility, () => document.visibilityState === "visible");

/** opening과 closing은 시트가 움직이는 동안이다. closing에도 내용을 그려 둬야 내려가는 모습이 보인다 */
type TSheetPhase = "closed" | "opening" | "open" | "closing";

const useSheet = () => {
  const [phase, setPhase] = useState<TSheetPhase>("closed");
  const [height, setHeight] = useState(0);
  const isActive = useIsScreenActive();
  const isKeyboardOpen = useKeyboardOpen();
  const isOpen = phase === "opening" || phase === "open";

  const waitRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const open = () => {
    clearTimeout(waitRef.current);
    setHeight(sheetHeight());
    // 키보드가 떠 있으면 시트는 이미 그 뒤에 있는 셈이라, 움직이지 않고 키보드가 내려가며 드러나게 한다.
    setPhase(isKeyboardOpen ? "open" : "opening");
    const active = document.activeElement;
    if (isTextField(active)) active.blur();
  };
  const close = useCallback(() => setPhase(current => (current === "closed" ? current : "closing")), []);

  const yieldToKeyboard = () => {
    if (!isOpen) return;
    clearTimeout(waitRef.current);
    waitRef.current = setTimeout(close, IS_FINE_POINTER ? 0 : KEYBOARD_WAIT_MS);
  };
  useEffect(() => () => clearTimeout(waitRef.current), []);

  useEffect(() => {
    if (phase !== "opening" && phase !== "closing") return;
    const timer = setTimeout(() => setPhase(phase === "opening" ? "open" : "closed"), SHEET_MS);
    return () => clearTimeout(timer);
  }, [phase]);
  const wasKeyboardOpenRef = useRef(isKeyboardOpen);
  // 입력칸을 눌러 키보드가 다 올라오면 그 뒤에 남은 시트를 치운다.
  useEffect(() => {
    if (isKeyboardOpen && !wasKeyboardOpenRef.current) setPhase("closed");
    wasKeyboardOpenRef.current = isKeyboardOpen;
  }, [isKeyboardOpen]);
  useEffect(() => {
    if (!isActive) setPhase("closed");
  }, [isActive]);
  useLayoutEffect(() => {
    setChatSheetOpen(isOpen && isActive);
    return () => setChatSheetOpen(false);
  }, [isOpen, isActive]);
  useEscapeKey(close, isOpen && isActive);

  return { phase, height, isOpen, open, close, yieldToKeyboard };
};

interface IPlaying {
  effect: TChatEffect;
  /** 같은 효과를 다시 봐도 처음부터 뜨게 한다 */
  key: number;
}

/** 소곤소곤 탭의 첫 화면. 둘이 이야기하고, 정하자와 밸런스게임과 효과는 + 시트에서 꺼낸다 */
export const ChatPage = ({ me, partner, colors, focusMessageId }: { me: IMe; partner: IUser; colors: { mine: string; partner: string }; focusMessageId?: string }) => {
  usePinnedScreen();
  const { user } = me;
  const isActive = useIsScreenActive();
  const isPageVisible = usePageVisible();
  const isCovered = useIsOverlayOpen();
  // 선물 팝업 같은 것이 덮고 있으면 닫을 때까지 읽지 않은 것으로 두고 효과도 기다린다.
  const isVisible = isPageVisible && isActive && !isCovered;
  const chatQuery = useChat();
  const chat = chatQuery.data;
  const outgoing = useOutbox();
  const sendMutation = useSendChatMutation();
  const dropOutgoing = useDropOutgoing();
  const olderMutation = useLoadOlderMutation();
  const { mutate: markRead } = useReadChatMutation();
  const games = useBalanceGames().data ?? [];
  const sheet = useSheet();
  const [text, setText] = useDraft("chat");
  const [picked, setPicked] = useState<TChatEffect>();
  const [isAutoOff, setIsAutoOff] = useState(false);
  const [playing, setPlaying] = useState<IPlaying>();
  const [editingId, setEditingId] = useState<string>();
  const [hasNewBelow, setHasNewBelow] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const isAtEndRef = useRef(true);
  const scrollTopRef = useRef(0);

  const effect = picked ?? (isAutoOff ? undefined : autoEffectOf(text));
  const play = useCallback((next: TChatEffect) => setPlaying({ effect: next, key: performance.now() }), []);
  const stopPlaying = useCallback(() => setPlaying(undefined), []);

  const scrollToEnd = (behavior: ScrollBehavior) => {
    const list = listRef.current;
    if (!list) return;
    isAtEndRef.current = true;
    list.scrollTo({ top: list.scrollHeight, behavior });
  };

  const messages = chat?.messages ?? [];
  // 보냈는데 답만 못 받은 것은 변경을 받을 때 먼저 들어와서 두 번 보이지 않게 뺀다.
  const outbox = (outgoing ?? []).filter(({ id }) => !messages.some(message => message.id === id));
  const hasOlder = chat?.hasOlder ?? false;
  const firstSeq = messages[0]?.seq;
  const loadOlder = () => {
    if (hasOlder && firstSeq !== undefined && !olderMutation.isPending) olderMutation.mutate(firstSeq);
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
    if (isFirst || isLastMine || isAtEndRef.current) scrollToEnd(isFirst ? "auto" : smoothScroll());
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

  const handleScroll = (list: HTMLDivElement) => {
    if (list.clientHeight === 0) return;
    const isNearEnd = list.scrollHeight - list.clientHeight - list.scrollTop < END_SLOP_PX;
    // 부드럽게 내려가는 동안은 아직 끝이 아니어도 끝을 보는 것으로 두고, 위로 올렸을 때만 푼다.
    isAtEndRef.current = isNearEnd || (isAtEndRef.current && list.scrollTop >= scrollTopRef.current);
    scrollTopRef.current = list.scrollTop;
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
    if (isWantedMissing && !chatQuery.isFetching && !olderMutation.isError) loadOlder();
  }, [isWantedMissing, chatQuery.isFetching, firstSeq, olderMutation.isPending, olderMutation.isError]);
  // 먼저 그 자리로 바로 옮겨 둔다. 부드럽게 올라가는 동안 지난 대화가 더 붙거나 카드가 채워지면 스크롤이 도중에 끊긴다.
  const isWantedShown = Boolean(wantedId && isActive && messages.some(message => message.id === wantedId));
  useLayoutEffect(() => {
    if (!isWantedShown || !wantedId) return;
    isAtEndRef.current = false;
    document.getElementById(messageElementId(wantedId))?.scrollIntoView({ block: "center" });
    setWantedId(undefined);
  }, [isWantedShown, wantedId]);
  useFocusItem({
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
  const send = () => {
    if (!text.trim()) return;
    haptic("light");
    sendMutation.mutate({ id: newMessageId(), body: text, ...(effect && { effect }) });
    if (effect) play(effect);
    setPicked(undefined);
    setIsAutoOff(false);
    setText("");
  };
  const pickEffect = (next: TChatEffect) => {
    haptic("selection");
    setPicked(next);
    if (!text.trim()) setText(chatEffectOf(next).phrase);
    sheet.close();
  };
  const dropEffect = () => {
    setPicked(undefined);
    setIsAutoOff(true);
  };

  const people = { mine: { name: user.nickname, color: colors.mine }, partner: { name: partner.nickname, color: colors.partner } };
  const entries = [
    ...messages.map(message => ({ message, outgoing: undefined, id: message.id, authorId: message.authorId, createdAt: message.createdAt })),
    ...outbox.map(outgoing => ({ message: undefined, outgoing, id: outgoing.id, authorId: user.id, createdAt: outgoing.createdAt })),
  ];
  const layout = chatLayoutOf(entries);
  const editing = messages.find(message => message.id === editingId);
  const isMoving = sheet.phase === "opening" || sheet.phase === "closing";

  const contentOf = (message: IChatMessage) => {
    if (message.kind === "question") return message.questionId && !message.deletedAt ? <QuestionCard id={message.questionId} partnerName={partner.nickname} /> : <GoneCard text="지운 질문이에요" />;
    if (message.deletedAt) return <GoneCard text="지운 메시지예요" />;
    if (message.kind === "game") return message.gameId && <GameCard id={message.gameId} me={people.mine} partner={people.partner} />;
    return <Bubble body={message.body} color={message.authorId === user.id ? colors.mine : colors.partner} />;
  };

  return (
    <main className={PINNED_MAIN}>
      <PageHeader hasActions>
        <h1 className="text-[1.3rem] font-bold whitespace-nowrap">소곤소곤</h1>
      </PageHeader>
      {me.waitingQuestions > 0 && (
        <div className="mx-auto w-full max-w-3xl shrink-0 px-3 pb-2 sm:px-6">
          <button
            type="button"
            onClick={() => navigate("/decide/questions")}
            className="flex h-11 w-full items-center justify-between gap-2 rounded-2xl bg-thread/10 pr-2.5 pl-4 text-[0.9rem] font-bold text-thread-strong active:opacity-60"
          >
            확인할 질문이 {me.waitingQuestions}개 있어요
            <ChevronIcon direction="right" />
          </button>
        </div>
      )}
      <div className="relative min-h-0 flex-1">
        <div
          ref={listRef}
          onScroll={({ currentTarget }) => handleScroll(currentTarget)}
          onClick={sheet.isOpen ? sheet.close : undefined}
          className="h-full overflow-y-auto overscroll-contain [overflow-anchor:none]"
        >
          <div ref={contentRef} className="mx-auto w-full max-w-3xl px-3 pb-3 sm:px-6">
            {!chat && <LoadState query={chatQuery} />}
            {olderMutation.isError && (
              <div className="flex justify-center py-3">
                <Button size="sm" onClick={() => firstSeq !== undefined && olderMutation.mutate(firstSeq)}>
                  지난 대화 다시 받기
                </Button>
              </div>
            )}
            {chat && entries.length === 0 && <p className="py-16 text-center break-keep text-muted">{partner.nickname}에게 먼저 말을 걸어 봐요.</p>}
            <ul className="mt-2 flex flex-col gap-1.5">
              {entries.map(({ id, authorId, message, outgoing }, index) => {
                const isMine = authorId === user.id;
                const { day, showTime } = layout[index]!;
                const meta = message && messageMetaOf(message, showTime);
                const isUnread = isMine && message && !message.deletedAt && message.seq > (chat?.partnerReadSeq ?? 0);
                const shownEffect = message && !message.deletedAt ? message.effect : undefined;
                return (
                  <Fragment key={id}>
                    {day && (
                      <li className="my-2 flex items-center gap-2 text-[0.8rem] text-muted">
                        <span aria-hidden className="h-px flex-1 bg-line" />
                        {formatDayLabel(day)}
                        <span aria-hidden className="h-px flex-1 bg-line" />
                      </li>
                    )}
                    <li id={messageElementId(id)} className={cx("flex flex-col", isMine ? "items-end" : "items-start")}>
                      <div className={cx("flex w-full items-end gap-1", isMine && "justify-end")}>
                        {isMine && message && !message.deletedAt && message.kind !== "question" && (
                          <button
                            type="button"
                            aria-label={message.kind === "game" ? "밸런스게임 카드 지우기" : "메시지 수정하거나 지우기"}
                            onClick={() => setEditingId(id)}
                            className={cx("flex size-7 shrink-0 items-center justify-center rounded-full text-muted/70 hover:bg-ink/5 hover:text-ink active:opacity-60", TAP_AREA)}
                          >
                            <PencilIcon className="size-3.5" />
                          </button>
                        )}
                        {isUnread && (
                          <span className="shrink-0 px-0.5 font-sans text-[0.75rem] font-bold text-thread">
                            <span aria-hidden>1</span>
                            <span className="sr-only">아직 읽지 않았어요</span>
                          </span>
                        )}
                        {message ? (
                          contentOf(message)
                        ) : outgoing.gameId ? (
                          <GameCard id={outgoing.gameId} me={people.mine} partner={people.partner} />
                        ) : (
                          <Bubble body={outgoing.body ?? ""} color={colors.mine} isDim={outgoing.status === "sending"} />
                        )}
                      </div>
                      {shownEffect && (
                        <button
                          type="button"
                          onClick={() => play(shownEffect)}
                          className={cx("mt-1 flex h-7 items-center gap-1 rounded-full border border-line bg-card pr-2.5 pl-1.5 text-[0.75rem] text-muted active:opacity-60", TAP_AREA_Y)}
                        >
                          <EffectIcon effect={shownEffect} className="size-4" />
                          다시 보기
                        </button>
                      )}
                      {meta && <span className="mt-0.5 px-1 text-[0.75rem] text-muted">{meta}</span>}
                      {outgoing?.status === "failed" && (
                        <span role="alert" className="mt-1 flex items-center gap-1 text-[0.8rem] text-thread">
                          보내지 못했어요
                          <Button size="sm" onClick={() => sendMutation.mutate({ id, body: outgoing.body, gameId: outgoing.gameId, effect: outgoing.effect })}>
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
        onSubmit={event => {
          event.preventDefault();
          send();
        }}
        className="shrink-0 border-t border-line bg-paper px-3 py-2.5 sm:px-0"
      >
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
        <div className="mx-auto flex max-w-3xl items-end gap-1.5 sm:px-6">
          <button
            type="button"
            aria-label={sheet.isOpen ? "닫기" : "정하자, 밸런스게임, 효과 꺼내기"}
            aria-expanded={sheet.isOpen}
            onClick={() => {
              haptic("light");
              if (sheet.isOpen) sheet.close();
              else sheet.open();
            }}
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-card hover:text-ink active:opacity-60"
          >
            <PlusIcon className={cx("size-6 transition-transform duration-200", sheet.isOpen && "rotate-45")} />
          </button>
          <AutoGrowTextarea
            value={text}
            maxRows={4}
            maxLength={CHAT_MAX_LENGTH}
            data-keeps-keyboard
            placeholder="메시지 보내기"
            aria-label="메시지"
            onChange={event => writeText(event.target.value)}
            onFocus={sheet.yieldToKeyboard}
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

      {/* 시트는 이 칸보다 길게 넘쳐서, 칸이 늘어나는 동안 아래에서 밀려 올라오고 키보드가 덮고 있으면 그 뒤에 숨는다. */}
      <div
        className={cx("shrink-0", isMoving && "transition-[height] ease-[cubic-bezier(0.32,0.72,0,1)]")}
        style={{ height: sheet.isOpen ? `max(0px, calc(${sheet.height}px - var(--kb, 0px)))` : TAB_SPACE, transitionDuration: isMoving ? `${SHEET_MS}ms` : undefined }}
      >
        {sheet.phase !== "closed" && (
          <div style={{ height: sheet.height }} inert={!sheet.isOpen}>
            <ChatSheet
              waiting={me.waitingQuestions}
              hasBalanceNews={hasBalanceNews(games, readBalanceSeen())}
              effect={effect}
              onOpen={navigate}
              onPickEffect={pickEffect}
            />
          </div>
        )}
      </div>

      {playing && isActive && <EffectStage key={playing.key} effect={playing.effect} onDone={stopPlaying} />}
      {editing && !editing.deletedAt && <EditMessage message={editing} partnerName={partner.nickname} onClose={() => setEditingId(undefined)} />}
    </main>
  );
};

const Bubble = ({ body, color, isDim = false }: { body: string; color: string; isDim?: boolean }) => (
  <p
    className={cx("max-w-[80%] min-w-0 rounded-2xl px-3.5 py-2 leading-snug break-keep wrap-break-word whitespace-pre-wrap transition-opacity select-text", isDim && "opacity-60")}
    style={fillOf(color)}
  >
    <MessageText body={body} />
  </p>
);

const EditMessage = ({ message, partnerName, onClose }: { message: IChatMessage; partnerName: string; onClose: () => void }) => {
  const update = useUpdateChatMutation();
  const remove = useDeleteChatMutation();
  if (message.kind === "game") {
    return (
      <ConfirmDialog
        title="카드를 지울까요?"
        description={`되돌릴 수 없고, ${partnerName}에게는 지운 메시지라고 보여요.`}
        confirmLabel="지우기"
        workingLabel="지우는 중"
        onConfirm={async () => void (await remove.mutateAsync(message.id))}
        onClose={onClose}
      />
    );
  }
  return (
    <MessageEditDialog
      body={message.body}
      maxLength={CHAT_MAX_LENGTH}
      partnerName={partnerName}
      updateMutation={{ ...update, mutate: (body, options) => update.mutate({ id: message.id, body }, options) }}
      deleteMutation={{ ...remove, mutate: (_, options) => remove.mutate(message.id, options) }}
      onClose={onClose}
    />
  );
};

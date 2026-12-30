import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useIsScreenActive } from "@/app/screenStack";
import { useSchedules } from "@/features/calendar/queries";
import { CHAT_MAX_LENGTH } from "@/features/chat/api";
import { BOTTOM_SPACE, END_SLOP_PX, FAR_FROM_END_PX, PINNED_MAIN } from "@/features/chat/chatFrame";
import type { IOutgoing } from "@/features/chat/chatState";
import { newId } from "@/shared/lib/newId";
import { useDropOutgoing, useSendChatMutation } from "@/features/chat/mutations";
import { useChat, useOutbox } from "@/features/chat/queries";
import { useMarkChatRead } from "@/features/chat/useMarkChatRead";
import { CAPTION_SIZES, workMemosOf, workRowsOf, workWeeksOf, type IWorkMemo, type IWorkMode, type IWorkRow } from "@/features/chat/workMode";
import { MessageText } from "@/features/questions/components/MessageText";
import { isSubmitEnter } from "@/features/questions/submitEnter";
import { queryKeys } from "@/shared/api/queryClient";
import type { IMe } from "@/shared/api/types";
import { usePageVisible } from "@/shared/hooks/usePageVisible";
import { formatMonthLabel, formatWrittenAt, monthOf, monthRange, WEEKDAY_LABELS, weekdayOf, weekdaysFrom } from "@/shared/lib/dates";
import { useDraft } from "@/shared/lib/drafts";
import { haptic } from "@/shared/lib/haptics";
import { useKeyboardOpen } from "@/shared/lib/keyboard";
import { useWeekStart } from "@/shared/lib/weekStart";
import { AutoGrowTextarea } from "@/shared/ui/AutoGrowTextarea";
import { LoadState } from "@/shared/ui/LoadState";
import { goBackOr } from "@/shared/ui/PageHeader";
import { useToast } from "@/shared/ui/Toast";
import { Button, ChevronIcon, cx, smoothScroll, useIsOverlayOpen, usePinnedScreen } from "@/shared/ui/ui";
import { EndButton } from "./EndButton";

const goBack = goBackOr("/");

const COLUMN = "mx-auto w-full max-w-3xl px-4 sm:px-6";

const dayNumberOf = (day: string) => Number(day.slice(8));

/** 업무모드의 채팅. 업무용 월 달력처럼 보이고, 오늘 일정 아래에 최근 메시지가 메모처럼 붙는다. 글을 주고받는 것만 된다 */
export const WorkChat = ({
  me,
  work: { events, isSyncOn, captionSize, isCaptionPicked },
  scale,
  isSettingsOpen,
  onOpenSettings,
}: {
  me: IMe;
  work: IWorkMode;
  /** 채팅 설정의 메시지 크기 */
  scale: number;
  /** 설정 시트나 일정 창이 열려 있는지 */
  isSettingsOpen: boolean;
  onOpenSettings: () => void;
}) => {
  usePinnedScreen();
  const { user, today } = me;
  const isActive = useIsScreenActive();
  const isPageVisible = usePageVisible();
  // 설정 시트와 일정 창은 가린 것으로 치지 않는다. 읽지 않은 채로 두면 서버가 보는 사람이 없다고 보고 푸시를 보낸다(chat_push.go의 workReadGrace).
  const isCovered = useIsOverlayOpen() && !isSettingsOpen;
  const chatQuery = useChat(isSyncOn);
  const chat = chatQuery.data;
  const outgoing = useOutbox();
  const sendMutation = useSendChatMutation();
  const dropOutgoing = useDropOutgoing();
  useMarkChatRead(chat, user.id, isPageVisible && isActive && !isCovered);
  const [text, setText] = useDraft("chat");
  const toast = useToast();
  const client = useQueryClient();
  const [isPulling, setIsPulling] = useState(false);
  const [openKey, setOpenKey] = useState<string>();
  const [hasNewBelow, setHasNewBelow] = useState(false);
  const [isFarFromEnd, setIsFarFromEnd] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const latestRef = useRef<HTMLElement>(null);
  const isAtEndRef = useRef(true);

  const memos = workMemosOf(chat?.messages ?? [], outgoing ?? [], user.id);
  const { older, latest } = workRowsOf(events, memos);
  const last = memos.at(-1);

  const readEnd = () => {
    const list = listRef.current;
    if (!list || list.clientHeight === 0) return;
    const distance = list.scrollHeight - list.clientHeight - list.scrollTop;
    isAtEndRef.current = distance < END_SLOP_PX;
    setIsFarFromEnd(distance > FAR_FROM_END_PX);
    if (isAtEndRef.current) setHasNewBelow(false);
  };
  const scrollToEnd = (behavior: ScrollBehavior) => {
    isAtEndRef.current = true;
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior });
  };

  // 동기화를 끈 동안 메시지를 보내면 캐시가 새것으로 표시돼서, 다시 켜거나 나갈 때 밀린 메시지를 받게 한다.
  useEffect(() => {
    if (isSyncOn) return;
    return () => void client.invalidateQueries({ queryKey: queryKeys.chat });
  }, [isSyncOn, client]);

  const pull = async () => {
    haptic("light");
    setIsPulling(true);
    scrollToEnd("auto");
    const { isError } = await chatQuery.refetch();
    setIsPulling(false);
    if (isError) toast("새 메모를 받지 못했어요", "error");
  };

  const lastIdRef = useRef<string>(undefined);
  useLayoutEffect(() => {
    if (!last || last.id === lastIdRef.current) return;
    const isFirst = lastIdRef.current === undefined;
    lastIdRef.current = last.id;
    if (isFirst || last.isMine || isAtEndRef.current) scrollToEnd("auto");
    else setHasNewBelow(true);
  }, [last?.id]);

  // 메시지 크기나 일정을 바꾸면 위에 쌓인 지난 메모의 높이가 달라져서, 맨 아래를 보던 중이면 다시 맞춘다.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (list && isAtEndRef.current) list.scrollTop = list.scrollHeight;
  }, [scale, events, captionSize, isCaptionPicked]);

  // 키보드가 올라와 달력이 접히고 입력칸이 늘어도 마지막 메시지가 가려지지 않게 한다.
  useEffect(() => {
    const [list, latest] = [listRef.current, latestRef.current];
    if (!list || !latest) return;
    const observer = new ResizeObserver(() => {
      if (isAtEndRef.current && list.clientHeight > 0) list.scrollTop = list.scrollHeight;
    });
    observer.observe(list);
    observer.observe(latest);
    return () => observer.disconnect();
  }, []);

  // 다른 화면에 가려진 동안에는 display: none이라 목록의 스크롤이 풀린다.
  useLayoutEffect(() => {
    if (isActive) scrollToEnd("auto");
  }, [isActive]);

  // 긴 메시지를 펼치면 끝이 아니라 첫 줄부터 보이게 한다.
  const openRowRef = useRef<HTMLLIElement>(null);
  useLayoutEffect(() => {
    if (!openKey) return;
    openRowRef.current?.scrollIntoView({ block: "nearest" });
    readEnd();
  }, [openKey]);

  const send = () => {
    if (!text.trim()) return;
    haptic("light");
    sendMutation.mutate({ id: newId(), body: text });
    setText("");
  };
  const resend = ({ createdAt: _createdAt, status: _status, ...input }: IOutgoing) => sendMutation.mutate(input);

  // block은 끝에서 몇 번째 벌인지다. 캡션을 골라 볼 때는 메시지가 아니라 일정 자리를 골라서, 새 메시지가 와도 고른 자리가 그대로다.
  const renderRow = (row: IWorkRow, block: number) => {
    const key = isCaptionPicked ? `${block}:${row.event.id}` : row.memo?.id;
    const isOpen = key !== undefined && key === openKey && row.memo !== undefined;
    return (
      <WorkRow
        key={key ?? row.event.id}
        ref={isOpen ? openRowRef : undefined}
        row={row}
        isOpen={isOpen}
        isCaptionPicked={isCaptionPicked}
        captionScale={captionScale}
        onToggle={() => setOpenKey(isOpen ? undefined : key)}
        onResend={resend}
        onDrop={dropOutgoing}
      />
    );
  };

  const captionScale = CAPTION_SIZES.find(({ id }) => id === captionSize)!.scale;
  const fontSize = `${scale}em`;
  const monthLabel = formatMonthLabel(monthOf(today));
  const hasUnread = (me.unreadChats ?? 0) > 0;
  return (
    <main className={cx(PINNED_MAIN, "text-[length:calc(15px*var(--text-scale,1))]")}>
      <header className="mx-auto flex h-14 w-full max-w-3xl shrink-0 items-center px-1.5 sm:px-3">
        <button type="button" aria-label="나가기" onClick={goBack} className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-card active:opacity-60">
          <ChevronIcon direction="left" />
        </button>
        <h1 className="min-w-0 flex-1 whitespace-nowrap text-[1.2em] font-bold">
          {isSyncOn ? (
            monthLabel
          ) : (
            <button
              type="button"
              aria-label={`${monthLabel}, ${hasUnread ? "새 메시지 있음, " : ""}새 메시지 받아 오기`}
              aria-busy={isPulling}
              disabled={isPulling}
              onClick={() => void pull()}
              className={cx("-my-2 min-h-11 pr-4 text-left transition-opacity active:opacity-60", isPulling && "animate-pulse")}
            >
              <span className="relative">
                {monthLabel}
                {/* 업무모드에서는 thread가 파란색이라 빨간색을 직접 적는다. */}
                {hasUnread && <span aria-hidden className="absolute top-0 -right-2 size-1.5 rounded-full bg-[#d6453d] dark:bg-[#e0675c]" />}
              </span>
            </button>
          )}
        </h1>
        <button
          type="button"
          aria-label="채팅 설정"
          aria-haspopup="dialog"
          onClick={onOpenSettings}
          className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-card active:opacity-60"
        >
          <span aria-hidden className="flex size-[1.75rem] items-center justify-center rounded-lg border-[1.7px] border-current text-[0.8em] leading-none font-bold tabular-nums">
            {dayNumberOf(today)}
          </span>
        </button>
      </header>
      <MonthGrid today={today} />
      <div className="relative min-h-0 flex-1">
        <div ref={listRef} onScroll={readEnd} className="h-full overflow-x-hidden overflow-y-auto overscroll-contain [overflow-anchor:none]">
          {older.map((rows, index) => (
            <ol key={index - older.length} aria-label="지난 메모" className={cx(COLUMN, "pt-4")} style={{ fontSize }}>
              {rows.map(row => renderRow(row, older.length - index))}
            </ol>
          ))}
          {/* 오늘 일정 한 벌이 칸을 다 채워서, 되풀이한 지난 일정은 위로 올려야만 보인다. */}
          <section ref={latestRef} className={cx(COLUMN, "min-h-full pt-3 pb-2")}>
            <h2 className="mb-0.5 text-[0.95em] font-bold">
              {dayNumberOf(today)}일 {WEEKDAY_LABELS[weekdayOf(today)]}요일
            </h2>
            {chat ? <ol style={{ fontSize }}>{latest.map(row => renderRow(row, 0))}</ol> : <LoadState query={chatQuery} />}
          </section>
        </div>
        <EndButton isFar={isFarFromEnd} hasNew={hasNewBelow} newLabel="새 메모 보기" onClick={() => scrollToEnd(smoothScroll())} />
      </div>

      <form
        onSubmit={event => {
          event.preventDefault();
          send();
        }}
        className="shrink-0 border-t border-line bg-paper px-4 py-2.5 sm:px-0"
      >
        <div className="mx-auto flex max-w-3xl items-end gap-2 sm:px-6">
          <AutoGrowTextarea
            value={text}
            maxRows={4}
            maxLength={CHAT_MAX_LENGTH}
            data-keeps-keyboard
            placeholder="일정 메모"
            aria-label="메시지"
            onChange={event => setText(event.target.value)}
            onKeyDown={event => {
              if (!isSubmitEnter(event)) return;
              event.preventDefault();
              send();
            }}
            className="min-h-11 min-w-0 flex-1 resize-none rounded-xl border border-line bg-card px-3 py-[0.55rem] leading-[1.5] outline-none placeholder:text-muted/70 focus:border-ink/40"
          />
          <button
            type="submit"
            disabled={!text.trim()}
            // 버튼으로 초점이 옮겨 가면 이어서 쓰는 중에 키보드가 내려간다.
            onMouseDown={event => event.preventDefault()}
            className="h-11 shrink-0 rounded-xl bg-thread px-4.5 font-bold text-paper transition-opacity enabled:active:opacity-60 disabled:cursor-not-allowed disabled:opacity-40"
          >
            저장
          </button>
        </div>
      </form>
      <div className="shrink-0" style={{ height: BOTTOM_SPACE }} />
    </main>
  );
};

/** 오늘이 든 달. 키보드가 올라오면 오늘이 든 주만 남겨서 메시지가 보일 자리를 낸다 */
const MonthGrid = ({ today }: { today: string }) => {
  const isTyping = useKeyboardOpen();
  const month = monthOf(today);
  const { from, to } = monthRange(month);
  const holidays = useSchedules(from, to).data?.holidays;
  const weekStart = useWeekStart();
  const weeks = workWeeksOf(today, weekStart);
  const redText = "text-[#b23b34] dark:text-[#e0675c]";
  return (
    <div aria-hidden className="shrink-0 border-b border-line pb-1">
      <div className="mx-auto grid w-full max-w-3xl grid-cols-7 justify-items-center px-2 sm:px-4">
        {weekdaysFrom(weekStart).map(weekday => (
          <span key={weekday} className={cx("text-[0.8em] leading-6", weekday === 0 ? redText : "text-muted")}>
            {WEEKDAY_LABELS[weekday]}
          </span>
        ))}
        {(isTyping ? weeks.filter(week => week.includes(today)) : weeks).flat().map(day => {
          const isOut = monthOf(day) !== month;
          const isToday = day === today;
          const isRed = !isOut && (weekdayOf(day) === 0 || holidays?.some(holiday => holiday.day === day));
          return (
            <span key={day} className="flex h-[3.1em] flex-col items-center gap-[0.2em] pt-[0.15em] [@media(max-height:700px)]:h-[2.7em]">
              <span
                className={cx(
                  "flex size-[1.95em] items-center justify-center rounded-full tabular-nums",
                  isToday && "bg-thread font-bold text-paper",
                  !isToday && isOut && "text-muted/60",
                  !isToday && isRed && redText,
                )}
              >
                {dayNumberOf(day)}
              </span>
              {!isOut && (
                <span className="flex gap-[0.2em]">
                  <span className="size-[0.27em] rounded-full bg-thread" />
                  <span className="size-[0.27em] rounded-full bg-thread/50" />
                  <span className="size-[0.27em] rounded-full bg-thread/50" />
                </span>
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
};

const dotOf = (memo: IWorkMemo | undefined) => {
  if (!memo) return "border-line bg-line";
  return memo.isMine ? "border-thread" : "border-thread bg-thread";
};

/** 일정 한 줄과 그 아래에 붙은 메시지. 채운 점은 상대가, 빈 점은 내가 보낸 것이다 */
const WorkRow = ({
  row: { event, memo },
  isOpen,
  isCaptionPicked,
  captionScale,
  onToggle,
  onResend,
  onDrop,
  ref,
}: {
  row: IWorkRow;
  isOpen: boolean;
  isCaptionPicked: boolean;
  /** 일정 이름에 견준 캡션의 글자 크기(em) */
  captionScale: number;
  onToggle: () => void;
  onResend: (outgoing: IOutgoing) => void;
  onDrop: (id: string) => void;
  ref?: React.Ref<HTMLLIElement>;
}) => {
  const captionStyle = { fontSize: `${captionScale}em` };
  const failed = memo?.outgoing?.status === "failed" ? memo.outgoing : undefined;
  return (
    <li ref={ref} className="border-b border-line">
      <button
        type="button"
        disabled={!memo}
        aria-expanded={memo && isOpen}
        onClick={onToggle}
        className="grid w-full grid-cols-[0.65em_minmax(0,1fr)_auto] items-center gap-x-[0.7em] py-[0.55em] text-left disabled:cursor-default"
      >
        <span
          role={memo && "img"}
          aria-label={memo && (memo.isMine ? "나" : "상대")}
          className={cx("size-[0.65em] rounded-full border-2", dotOf(memo))}
        />
        <span className="truncate leading-normal font-bold">{event.title}</span>
        <span className="text-[0.87em] text-muted tabular-nums">{event.time || "종일"}</span>
        {memo && !isOpen && !isCaptionPicked && (
          <span style={captionStyle} className={cx("col-start-2 col-end-4 truncate leading-normal text-ink/85", memo.outgoing && "opacity-60")}>
            {memo.text}
          </span>
        )}
      </button>
      {memo && isOpen && (
        <div className="-mt-[0.55em] pb-[0.55em] pl-[1.35em]">
          <p style={captionStyle} className="leading-normal break-keep wrap-break-word whitespace-pre-wrap text-ink/85 select-text">
            <MessageText body={memo.text} />
          </p>
          {!isCaptionPicked && <p className="mt-0.5 text-[0.8em] text-muted">{formatWrittenAt(memo.createdAt)}</p>}
        </div>
      )}
      {failed && (
        <span role="alert" className="flex items-center gap-1 pb-2 pl-[1.35em] text-thread">
          <span className="text-[0.85em]">저장하지 못했어요</span>
          <Button size="sm" onClick={() => onResend(failed)}>
            다시 저장
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onDrop(failed.id)}>
            지우기
          </Button>
        </span>
      )}
    </li>
  );
};

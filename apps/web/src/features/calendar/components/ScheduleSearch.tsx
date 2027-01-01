import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ISchedule } from "@/features/calendar/api";
import type { IFoodRecord } from "@/features/calendar/foodRecords";
import { withoutMoved, type IPhoneEvent } from "@/features/calendar/phoneEvents";
import { phoneReachNote } from "@/features/calendar/phoneYears";
import { usePhoneYears, useScheduleSearch } from "@/features/calendar/queries";
import { detailsOf, findFoods, foundKey, groupPhoneEvents, isFoundBy, isPastFound, joinPhoneGroups, matchPhoneEvents, mergeFound, spotOf, takeStill, type TFound } from "@/features/calendar/scheduleSearch";
import { upcomingTimeLabel } from "@/features/calendar/scheduleTime";
import { FoodBookIcon } from "@/features/foods/components/FoodBookIcon";
import { PlayBookIcon } from "@/features/plays/components/PlayBookIcon";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import { useSearchText } from "@/shared/hooks/useSearchText";
import { formatClock, formatDayLabel } from "@/shared/lib/dates";
import { blurTextField, isEnterToHandle } from "@/shared/lib/keyboard";
import { LoadMore } from "@/shared/ui/LoadMore";
import { LoadState } from "@/shared/ui/LoadState";
import { MarkedText } from "@/shared/ui/MarkedText";
import { BackIcon, Button, CloseIcon, HeartIcon, cx, useScrollLock } from "@/shared/ui/ui";
import { ColorDot, OwnerName, type IScheduleOwner } from "./DayDialog";
import { repeatLabel } from "./ScheduleDialog";

const SCROLL_REST_MS = 150;

const ICON_BUTTON = "flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink active:opacity-60";

interface IScheduleSearchProps {
  today: string;
  /** 달력에 보이는 먹은 음식 */
  foods: IFoodRecord[];
  /** 달력에 겹쳐 보기로 고른 휴대폰 캘린더 */
  phoneCalendarIds: string[];
  paintOf: (schedule: ISchedule) => { dot: string; owner: IScheduleOwner };
  /** 먹은 음식 줄에 쓰는 누구 것인지 */
  eaten: IScheduleOwner;
  /** id는 그날 일정 창에서 강조할 줄이다 */
  onPick: (day: string, id: string) => void;
  onClose: () => void;
}

/**
 * 일정 검색. 우리 일정과 기념일은 서버에서 모든 기간을 찾고, 폰 일정과 먹은 음식은 이 기기에 있는 것에서 찾아 날짜순으로 섞는다.
 * 폰 일정은 앞뒤 1년에서 찾은 것을 먼저 보여 주고 먼 해까지 차례로 넓힌다. 늦게 찾은 것이 보이는 줄을 밀어내게 되면 바로 넣지 않고 버튼으로 알린다.
 * 결과를 누르면 이 화면 위에 그날 일정 창이 떠서, 창을 닫으면 보던 결과로 돌아온다
 */
export const ScheduleSearch = ({ today, foods, phoneCalendarIds, paintOf, eaten, onPick, onClose }: IScheduleSearchProps) => {
  const overlay = useScrollLock("sheet");
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // autoFocus는 화면을 잠그기 전에 초점을 줘서, iOS가 키보드를 올리며 화면을 민다.
  useLayoutEffect(() => inputRef.current?.focus({ preventScroll: true }), []);
  // 닫기는 기록을 되돌려서 한 박자 뒤에 끝난다. 그사이 또 누르면 캘린더까지 나간다.
  const isClosingRef = useRef(false);
  const close = () => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    onClose();
  };
  useEscapeKey(close, true, overlay);

  const { text, setText, q, submit } = useSearchText();
  // scrollTo가 Promise를 돌려주는 브라우저가 있어서, 그 값을 effect의 정리 함수로 넘기지 않게 중괄호로 감싼다.
  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
  }, [q]);
  const query = useScheduleSearch(q);
  const phone = usePhoneYears(today, phoneCalendarIds, q !== "");
  const { data, isPlaceholderData, hasNextPage } = query;
  const matchesOf = useMemo(() => memoByList((events: IPhoneEvent[]) => matchPhoneEvents(events, q)), [q]);
  const matches = useMemo(() => phone.lists.map(events => (q && events ? matchesOf(events) : [])), [phone.lists, matchesOf, q]);
  /** 찾은 일정이 있는 구간 */
  const ready = useMemo(() => matches.flatMap((events, order) => (events.length > 0 ? [order] : [])), [matches]);
  // 자정을 넘기면 화면의 오늘과 서버가 지난 것을 가른 날이 잠깐 다를 수 있다.
  const splitOn = data?.pages[0]?.today ?? today;
  const fromServer = useMemo(() => {
    const hits = (data?.pages ?? []).flatMap(page => page.hits).flatMap(({ schedule, anniversary }): TFound[] => (schedule ? [{ kind: "schedule", schedule }] : anniversary ? [{ kind: "anniversary", anniversary }] : []));
    // 앞의 말로 찾은 결과가 남아 있는 동안에는 새 말에도 맞는 것만 보여 준다.
    return isPlaceholderData ? hits.filter(each => isFoundBy(each, q)) : hits;
  }, [data, isPlaceholderData, q]);
  const groupOf = useMemo(() => {
    const ours = fromServer.flatMap(each => (each.kind === "schedule" ? [each.schedule] : []));
    return memoByList((events: IPhoneEvent[]) => groupPhoneEvents(withoutMoved(events, ours), splitOn));
  }, [fromServer, splitOn]);
  const foundFoods = useMemo(() => findFoods(foods, q, splitOn), [foods, q, splitOn]);
  const foundWith = useCallback(
    (orders: readonly number[]) => {
      if (!data || !q) return [];
      const fromPhone = joinPhoneGroups(orders.map(order => groupOf(matches[order] ?? [])), splitOn);
      return mergeFound(fromServer, [...fromPhone, ...foundFoods], splitOn, hasNextPage || isPlaceholderData);
    },
    [data, q, fromServer, groupOf, matches, foundFoods, splitOn, hasNextPage, isPlaceholderData],
  );

  const isIdle = !q || !text.trim();
  const isSearching = !data || isPlaceholderData || phone.isLoading;
  const [taken, setTaken] = useState<{ q: string; orders: readonly number[] }>({ q: "", orders: [] });
  // 첫 결과가 나오기 전에는 밀릴 줄이 없어서 읽어 둔 구간을 모두 넣는다. 첫 구간(0)은 늘 넣는다.
  const isFresh = isSearching || taken.q !== q;
  const orders = useMemo(() => (isFresh ? ready : ready.filter(order => order === 0 || taken.orders.includes(order))), [isFresh, ready, taken]);
  const found = useMemo(() => foundWith(orders), [foundWith, orders]);
  /** 보이는 줄을 밀어내게 돼서 아직 넣지 않은 것 */
  const waiting = useMemo(() => {
    if (orders.length === ready.length) return [];
    const shown = new Set(found.map(foundKey));
    return foundWith(ready).filter(each => !shown.has(foundKey(each)));
  }, [foundWith, orders, ready, found]);
  const takeMore = () => {
    if (isFresh) return setTaken({ q, orders: ready });
    if (orders.length === ready.length) return;
    const next = takeStill(orders, ready, foundWith, countSeenRows(listRef.current));
    if (next !== orders) setTaken({ q, orders: next });
  };
  const takeMoreRef = useLatestRef(takeMore);
  // 읽은 해는 화면을 그리기 전에 넣어서 버튼이 잠깐 비치지 않게 한다.
  useLayoutEffect(() => takeMoreRef.current(), [isFresh, orders, ready, foundWith, takeMoreRef]);
  // 줄을 밀어낼 자리가 스크롤로 화면 아래로 벗어났으면 그때 넣는다.
  const restTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(restTimer.current), []);
  const onScroll = () => {
    clearTimeout(restTimer.current);
    restTimer.current = setTimeout(() => takeMoreRef.current(), SCROLL_REST_MS);
  };
  const jumpKeyRef = useRef<string>(undefined);
  useLayoutEffect(() => {
    const row = jumpKeyRef.current && rowsIn(listRef.current).find(each => each.dataset.found === jumpKeyRef.current);
    jumpKeyRef.current = undefined;
    if (!row) return;
    row.scrollIntoView({ block: "center" });
    row.querySelector("button")?.focus({ preventScroll: true });
  }, [found]);
  const showWaiting = () => {
    jumpKeyRef.current = waiting[0] && foundKey(waiting[0]);
    setTaken({ q, orders: ready });
  };

  const total = found.length + waiting.length;
  const count = !isIdle && !isSearching && total > 0 ? `일정 ${total}개${hasNextPage ? " 이상" : ""}를 찾았어요` : "";
  // 해마다 수를 다시 읽어 주지 않게, 넓히는 동안에는 처음 찾은 수를 두고 다 찾은 뒤에 바꾼다.
  const [spoken, setSpoken] = useState({ q, count });
  if (spoken.count !== count && (!phone.isWidening || !count || spoken.q !== q || !spoken.count)) setSpoken({ q, count });
  const sections = [
    { title: "오늘부터", items: found.filter(each => !isPastFound(each, splitOn)) },
    { title: "지난 일정", items: found.filter(each => isPastFound(each, splitOn)) },
  ].filter(({ items }) => items.length > 0);

  return (
    <div role="dialog" aria-modal aria-label="일정 검색" className="fixed inset-0 z-[45] flex flex-col bg-paper pt-[max(0.75rem,env(safe-area-inset-top))] pb-(--kb,0px)">
      <header className="mx-auto flex h-14 w-full max-w-3xl shrink-0 items-center px-3 sm:px-6">
        <button type="button" aria-label="검색 닫기" onClick={close} className={`${ICON_BUTTON} -ml-2`}>
          <BackIcon />
        </button>
        <div className="relative min-w-0 flex-1">
          <input
            ref={inputRef}
            type="search"
            value={text}
            maxLength={100}
            enterKeyHint="search"
            aria-label="찾을 말"
            placeholder="일정에서 찾기"
            onChange={event => setText(event.target.value)}
            onKeyDown={event => {
              if (!isEnterToHandle({ key: event.key, isComposing: event.nativeEvent.isComposing, keyCode: event.keyCode })) return;
              submit();
              event.currentTarget.blur();
            }}
            className="h-11 w-full rounded-full border border-line bg-card pr-11 pl-4 outline-none placeholder:text-muted/70 focus:border-ink/40 [&::-webkit-search-cancel-button]:hidden"
          />
          {text && (
            <button
              type="button"
              aria-label="찾을 말 지우기"
              onClick={() => {
                setText("");
                inputRef.current?.focus({ preventScroll: true });
              }}
              className={`${ICON_BUTTON} absolute inset-y-0 right-0 [&_svg]:size-4`}
            >
              <CloseIcon />
            </button>
          )}
        </div>
      </header>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div ref={listRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className={cx("mx-auto max-w-3xl px-4 pt-2 sm:px-7", waiting.length > 0 ? "pb-[calc(max(0.75rem,env(safe-area-inset-bottom))+4rem)]" : "pb-[max(1.5rem,env(safe-area-inset-bottom))]")}>
            <p role="status" className="sr-only">
              {spoken.count}
            </p>
            {isIdle ? (
              <p className="py-10 text-center text-[0.9rem] break-keep text-muted">
                지난 일정까지 제목, 장소, 메모로 찾아요
                <span className="mt-0.5 block text-[0.8rem]">{foods.length > 0 ? "기념일과 먹도감의 먹은 음식도 이름으로 찾을 수 있어요" : "기념일도 이름으로 찾을 수 있어요"}</span>
              </p>
            ) : sections.length > 0 ? (
              sections.map(({ title, items }) => (
                <section key={title} className="mb-4">
                  <h2 className="text-[0.8rem] text-muted">{title}</h2>
                  <ul className="divide-y divide-line/70">
                    {items.map(each => (
                      <FoundRow key={foundKey(each)} found={each} q={q} today={today} paintOf={paintOf} eaten={eaten} onPick={onPick} />
                    ))}
                  </ul>
                </section>
              ))
            ) : isSearching ? (
              <LoadState query={query} />
            ) : phone.isWidening ? (
              <p className="py-10 text-center break-keep text-muted">폰 일정을 더 먼 해까지 찾고 있어요</p>
            ) : (
              <p className="py-10 text-center text-muted">찾은 일정이 없어요</p>
            )}
            {!isIdle && !isPlaceholderData && <LoadMore query={query} />}
            {phone.isOn && (isIdle || (!isSearching && !hasNextPage)) && (
              <p className="pt-2 text-center text-[0.8rem] break-keep text-muted">
                {phone.isError ? "내 폰 캘린더를 읽지 못해서 폰 일정은 찾지 못했어요" : phoneReachNote({ isIdle, ...phone })}
              </p>
            )}
          </div>
        </div>
        {!isIdle && waiting.length > 0 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] flex justify-center px-3">
            <Button variant="primary" className="pointer-events-auto shadow-lg" onClick={showWaiting}>
              새로 찾은 일정 {waiting.length}개 보기
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

/** 먼 해를 읽을 때마다 앞서 읽은 해까지 다시 셈하지 않게, 목록마다 답을 기억한다 */
const memoByList = <T extends object, R>(make: (list: T) => R) => {
  const made = new WeakMap<T, R>();
  return (list: T) => {
    const answer = made.get(list) ?? make(list);
    made.set(list, answer);
    return answer;
  };
};

const rowsIn = (list: HTMLElement | null) => [...(list?.querySelectorAll<HTMLElement>("[data-found]") ?? [])];

/** 첫 줄부터 마지막으로 보이는 줄까지의 수 */
const countSeenRows = (list: HTMLElement | null) => {
  const bottom = list?.getBoundingClientRect().bottom ?? 0;
  return rowsIn(list).filter(row => row.getBoundingClientRect().top < bottom).length;
};

type TRowLook = Pick<IScheduleSearchProps, "today" | "paintOf" | "eaten">;

/** 줄 앞의 표시와 누구 것인지, 언제인지. note는 반복 주기처럼 덧붙이는 말이다 */
const lookOf = (found: TFound, { today, paintOf, eaten }: TRowLook) => {
  if (found.kind === "anniversary") return { mark: <HeartIcon filled className="size-4 text-thread" />, when: formatDayLabel(found.anniversary.day, today) };
  if (found.kind === "food") {
    const { day, time } = found.food;
    return { mark: <FoodBookIcon className="size-5" />, owner: eaten, when: `${formatDayLabel(day, today)}${time && ` ${formatClock(time)}`}`, note: found.times > 1 ? `모두 ${found.times}번` : undefined };
  }
  if (found.kind === "phone") {
    const { calendarTitle, color, isRepeating } = found.event;
    const owner: IScheduleOwner = { name: calendarTitle, label: `내 폰 캘린더 ${calendarTitle}`, ink: "var(--color-muted)", isTogether: false };
    return { mark: <ColorDot color={color} />, owner, when: upcomingTimeLabel(found.event, today), note: isRepeating ? "반복" : undefined };
  }
  const { schedule } = found;
  const { dot, owner } = paintOf(schedule);
  return {
    mark: schedule.fromSeen ? <PlayBookIcon className="size-5" /> : <ColorDot color={dot} />,
    owner,
    when: schedule.fromSeen && !schedule.startTime ? formatDayLabel(schedule.startsOn, today) : upcomingTimeLabel(schedule, today),
    note: schedule.repeat ? repeatLabel(schedule.repeat, schedule.repeat.startsOn) : undefined,
  };
};

// 해마다 줄이 붙을 때 이미 있는 줄을 다시 그리지 않는다.
const FoundRow = memo(({ found, q, onPick, ...look }: { found: TFound; q: string; onPick: IScheduleSearchProps["onPick"] } & TRowLook) => {
  const { id, title, startsOn } = spotOf(found);
  const { mark, owner, when, note } = lookOf(found, look);
  return (
    <li data-found={foundKey(found)}>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          // 입력칸에 초점이 남아 있으면 그날 일정 창을 닫을 때 키보드가 다시 올라온다.
          blurTextField();
          onPick(startsOn, id);
        }}
        className="flex w-full gap-2.5 py-2.5 text-left leading-snug active:opacity-60"
      >
        <span aria-hidden className="flex h-[1.375em] w-5 shrink-0 items-center justify-center">
          {mark}
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 font-bold wrap-break-word">
            <MarkedText text={title} q={q} />
          </span>
          <span className="mt-0.5 block text-[0.85rem] break-keep">
            {when}
            <span className="text-muted">
              {owner && (
                <>
                  {" · "}
                  <span className="sr-only">{owner.label}</span>
                  <OwnerName owner={owner} />
                </>
              )}
              {note && ` · ${note}`}
            </span>
          </span>
          {detailsOf(found, q).map(detail => (
            <span key={detail.label} className="mt-0.5 line-clamp-2 text-[0.85rem] wrap-break-word text-muted">
              {detail.label} <MarkedText text={detail.text} q={q} />
            </span>
          ))}
        </span>
      </button>
    </li>
  );
});

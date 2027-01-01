import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import type { ISchedule } from "@/features/calendar/api";
import type { IFoodRecord } from "@/features/calendar/foodRecords";
import { withoutMoved } from "@/features/calendar/phoneEvents";
import { usePhoneEventList, useScheduleSearch } from "@/features/calendar/queries";
import { detailsOf, findFoods, findPhoneEvents, isFoundBy, isPastFound, mergeFound, spotOf, type TFound } from "@/features/calendar/scheduleSearch";
import { upcomingTimeLabel } from "@/features/calendar/scheduleTime";
import { FoodBookIcon } from "@/features/foods/components/FoodBookIcon";
import { PlayBookIcon } from "@/features/plays/components/PlayBookIcon";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";
import { useSearchText } from "@/shared/hooks/useSearchText";
import { addDays, formatClock, formatDayLabel } from "@/shared/lib/dates";
import { blurTextField, isEnterToHandle } from "@/shared/lib/keyboard";
import { LoadMore } from "@/shared/ui/LoadMore";
import { LoadState } from "@/shared/ui/LoadState";
import { MarkedText } from "@/shared/ui/MarkedText";
import { BackIcon, CloseIcon, HeartIcon, useScrollLock } from "@/shared/ui/ui";
import { ColorDot, OwnerName, type IScheduleOwner } from "./DayDialog";
import { repeatLabel } from "./ScheduleDialog";

// 폰 일정은 회차와 메모까지 모두 앱에서 넘어와서, iOS가 한 번에 읽어 주는 4년보다 짧게 잡는다.
const PHONE_DAYS = 365;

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
  const phone = usePhoneEventList(addDays(today, -PHONE_DAYS), addDays(today, PHONE_DAYS), phoneCalendarIds);
  const { data, isPlaceholderData, hasNextPage } = query;
  const phoneEvents = phone.events;
  const { found, splitOn } = useMemo(() => {
    // 자정을 넘기면 화면의 오늘과 서버가 지난 것을 가른 날이 잠깐 다를 수 있다.
    const splitOn = data?.pages[0]?.today ?? today;
    if (!data || !q) return { found: [], splitOn };
    const hits = data.pages.flatMap(page => page.hits).flatMap(({ schedule, anniversary }): TFound[] => (schedule ? [{ kind: "schedule", schedule }] : anniversary ? [{ kind: "anniversary", anniversary }] : []));
    // 앞의 말로 찾은 결과가 남아 있는 동안에는 새 말에도 맞는 것만 보여 준다.
    const fromServer = isPlaceholderData ? hits.filter(each => isFoundBy(each, q)) : hits;
    const ours = fromServer.flatMap(each => (each.kind === "schedule" ? [each.schedule] : []));
    const fromDevice = [...findPhoneEvents(withoutMoved(phoneEvents, ours), q, splitOn), ...findFoods(foods, q, splitOn)];
    return { found: mergeFound(fromServer, fromDevice, splitOn, hasNextPage || isPlaceholderData), splitOn };
  }, [data, isPlaceholderData, hasNextPage, phoneEvents, foods, q, today]);

  const isIdle = !q || !text.trim();
  const isSearching = !data || isPlaceholderData || phone.isLoading;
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
      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto max-w-3xl px-4 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-7">
          <p role="status" className="sr-only">
            {!isIdle && !isSearching && found.length > 0 && `일정 ${found.length}개${hasNextPage ? " 이상" : ""}를 찾았어요`}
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
                    <FoundRow key={`${each.kind}:${spotOf(each).id}`} found={each} q={q} today={today} paintOf={paintOf} eaten={eaten} onPick={onPick} />
                  ))}
                </ul>
              </section>
            ))
          ) : isSearching ? (
            <LoadState query={query} />
          ) : (
            <p className="py-10 text-center text-muted">찾은 일정이 없어요</p>
          )}
          {!isIdle && !isPlaceholderData && <LoadMore query={query} />}
          {phone.isOn && (isIdle || (!isSearching && !hasNextPage)) && (
            <p className="pt-2 text-center text-[0.8rem] break-keep text-muted">
              {phone.isError ? "내 폰 캘린더를 읽지 못해서 폰 일정은 찾지 못했어요" : "내 폰 캘린더의 일정은 1년 전부터 1년 뒤까지만 찾아요"}
            </p>
          )}
        </div>
      </div>
    </div>
  );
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

const FoundRow = ({ found, q, onPick, ...look }: { found: TFound; q: string; onPick: IScheduleSearchProps["onPick"] } & TRowLook) => {
  const { id, title, startsOn } = spotOf(found);
  const { mark, owner, when, note } = lookOf(found, look);
  return (
    <li>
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
};

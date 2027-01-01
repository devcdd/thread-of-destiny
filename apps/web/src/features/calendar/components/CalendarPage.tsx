import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { ISchedule, TDecoKind } from "@/features/calendar/api";
import type { IMe } from "@/shared/api/types";
import { inkOf } from "@/shared/lib/colors";
import { addDays, addMonths, formatClock, formatDayRange, formatMonthLabel, isAwayFromKorea, monthGrid, monthOf, monthRange, WEEKDAY_LABELS, weekdayOf, weekdaysFrom } from "@/shared/lib/dates";
import { haptic } from "@/shared/lib/haptics";
import { queryKeys } from "@/shared/api/queryClient";
import { useDecos, useFindNextSchedule, useFindSchedule, usePhoneCalendarStatus, usePhoneEvents, useSchedules } from "@/features/calendar/queries";
import { useCalendar as useDiaryCalendar } from "@/features/diary/queries";
import { FoodBookIcon } from "@/features/foods/components/FoodBookIcon";
import { useFoods } from "@/features/foods/queries";
import { numberFoods } from "@/features/foods/foods";
import { FoodEditor } from "@/features/foods/components/FoodDex";
import type { TEatenAt } from "@/features/foods/eatenDayRows";
import { PlayBookIcon } from "@/features/plays/components/PlayBookIcon";
import { PlayEditor } from "@/features/plays/components/PlayDex";
import { isEditedInPlay } from "@/features/plays/plays";
import { usePlays } from "@/features/plays/queries";
import { hasPremiumLevel } from "@/shared/lib/premium";
import { HAS_NATIVE_TAB_BAR } from "@/shared/lib/shell";
import { useFocusItem } from "@/shared/hooks/useFocusItem";
import { canGoBack, dropQueryParam, navigate } from "@/app/router";
import { useCalendarMarks, usePhoneCalendarPicks } from "@/shared/lib/settings";
import { useWeekStart } from "@/shared/lib/weekStart";
import { GiftArt } from "@/features/gifts/components/GiftArt";
import { PageHeader } from "@/shared/ui/PageHeader";
import { useToast } from "@/shared/ui/Toast";
import { Button, ChevronIcon, cx, GearIcon, SearchIcon, TAP_AREA_Y } from "@/shared/ui/ui";
import { useHorizontalSwipe } from "@/shared/hooks/useHorizontalSwipe";
import { useArrowKeys } from "@/shared/hooks/useArrowKeys";
import { setBarMinimized, useIsBarMinimized } from "@/app/barMinimize";
import { goBack, useIsScreenActive } from "@/app/screenStack";
import { CalendarSettingsDialog } from "./CalendarSettingsDialog";
import { decoLabel, DecoPiece, DecorateScreen, GHOST_ID, TapeIcon, type IDecorating } from "./DecorateScreen";
import { downloadICS } from "@/features/calendar/download";
import { DayDialog, scheduleElementId, type IScheduleOwner } from "./DayDialog";
import { ScheduleDialog } from "./ScheduleDialog";
import { ScheduleScanDialog } from "./ScheduleScanDialog";
import { ScheduleLegend } from "./ScheduleLegend";
import { ScheduleSearch } from "./ScheduleSearch";
import { dayCellLabel } from "@/features/calendar/dayCellLabel";
import { decoPieceKey, decoPiecesOf } from "@/features/calendar/decos";
import { byCellOrder, dayRowsOf } from "@/features/calendar/dayRows";
import { foodRecordsOf } from "@/features/calendar/foodRecords";
import { useLabelSize } from "@/features/calendar/useLabelSize";
import { cellRank, coversDay, isMultiDay, lateTimeLanes, layoutWeek, TIME_ROW, type ISpanPiece } from "@/features/calendar/spanLayout";
import { linesIn } from "@/features/calendar/monthRows";
import { useMonthRows } from "@/features/calendar/useMonthRows";
import { SubscribeDialog } from "./SubscribeDialog";
import { useDayRangeDrag, type TDayRange } from "@/features/calendar/useDayRangeDrag";
import { useWeekPinch } from "@/features/calendar/useWeekPinch";
import { onCalendarFocus, rememberViewedDay, viewedDay } from "@/features/calendar/viewedDay";
import { MonthPickerDialog } from "./MonthPickerDialog";
import { PhoneCalendarPicker } from "./PhoneCalendarPicker";
import { PhoneEventDialog } from "./PhoneEventDialog";
import { holdPhoneEvent, withoutMoved, type IPhoneEvent } from "@/features/calendar/phoneEvents";
import { markPhonePriority, usePhonePriorities } from "@/features/calendar/phonePriority";
import { MOVED_DRAFT_KEY } from "@/features/calendar/scheduleForm";
import { clearDraft } from "@/shared/lib/drafts";
import { splitEmoji } from "@/shared/lib/emoji";
import { errorText } from "@/shared/lib/errorText";
import { LoadState } from "@/shared/ui/LoadState";

// 꾸미기 화면은 여섯 주가 스크롤 없이 들어가야 세로로도 그을 수 있어서 한 줄만 넣는다.
const DECORATING_CELL_ITEMS = 1;

// 글자 크기와 줄 높이는 고른 글꼴에 맞춰 index.css에서 정한다.
const LABEL_TEXT = "text-(length:--calendar-label-size) leading-(--calendar-label-leading)";
const LABEL_CLASS = `rounded-[0.3rem] px-0.5 whitespace-nowrap ${LABEL_TEXT}`;

// 고른 날과 기념일 이름표처럼 배경이 깔린 곳에서도 작은 빨간 글자의 명암비가 4.5를 넘게 글자색을 섞는다.
const RED_INK = "color-mix(in srgb, var(--color-thread) 80%, var(--color-ink))";

// 칸이 좁아 "…"도 자리를 차지해서, 넘치는 글자는 끝을 흐리게 지운다. 라벨 배경까지 흐려지지 않게 글자를 감싼 안쪽 요소에 건다.
const FADE_CLASS = "block overflow-hidden [mask-image:linear-gradient(to_right,black_calc(100%-0.75rem),transparent)]";

// 이름표의 글자 앞에 붙는 도감 그림. 그림 둘레의 빈 곳만큼 다 당기면 FADE_CLASS가 왼쪽 테두리를 잘라서 1px만 당긴다.
const LABEL_ICON =
  "-ml-px mr-px inline-block size-[calc(0.75rem*var(--calendar-label-scale,1))] align-[-0.125rem] sm:size-[calc(0.875rem*var(--calendar-label-scale,1))]";

// 달력 아래에 비워 둘 높이. 앱바가 덮는 만큼이다. iOS 앱은 탭바를 내리면 safe area가 줄어들어서, 그동안에도 칸이 밀리지 않게 가장 작은 값을 둔다.
const BELOW = HAS_NATIVE_TAB_BAR ? "max(5.25rem, env(safe-area-inset-bottom))" : "(4rem + env(safe-area-inset-bottom))";

// 버튼끼리 붙어 있어서 TAP_AREA만큼 넓히면 누르는 자리가 겹친다.
const HEADER_ICON_BUTTON = "relative rounded-full p-2.5 text-muted after:absolute after:-inset-1 hover:bg-paper hover:text-ink active:opacity-60";

/** 달력 칸 이름표의 색. 막대 조각끼리 겹쳐도 같은 색이 되게 배경은 불투명한 색을 쓴다 */
interface IChipPaint {
  color: string;
  background: string;
}

/** 달력 칸의 하루짜리 이름표. optional이면 자리가 남을 때만 넣는다 */
interface ICellLabel extends IChipPaint {
  key: string;
  text: string;
  /** 시작하는 시각. 자리가 남으면 이름 아랫줄에 쓴다 */
  time?: string;
  optional?: boolean;
  rank?: number;
  /** 우선순위로 올린 일정이면 막대보다도 윗줄에 놓는다 */
  isPriority?: boolean;
  /** 먹도감이나 놀도감에서 온 것이면 이름 앞에 붙이는 그림 */
  Icon?: typeof FoodBookIcon;
}

// 반복하는 일정은 회차마다 같은 id로 와서 시작하는 날을 붙여 가른다.
const keyOf = (s: ISchedule) => `${s.id}:${s.startsOn}`;

// 이름이 먼저 읽히게 시각은 회색으로 낮춘다. 회색 그대로는 이름표 배경 위에서 명암비가 4.5를 넘지 못해 글자색을 섞는다.
const TIME_INK = "color-mix(in srgb, var(--color-muted) 50%, var(--color-ink))";

const timeOf = (clock: string | null) => (clock ? formatClock(clock) : undefined);

/** day에 시작하는 시각. 전날부터 이어진 날에는 없다 */
const timeOn = (day: string, { startsOn, startTime }: Pick<ISchedule, "startsOn" | "startTime">) => (startsOn === day ? timeOf(startTime) : undefined);

/** day의 칸에서 스크린 리더에 읽어 줄 이름. 시각은 이름 앞에 붙인다 */
const spokenTitle = (day: string, item: Pick<ISchedule, "title" | "startsOn" | "startTime">) => [timeOn(day, item), item.title].filter(Boolean).join(" ");

const chipOf = (color: string): IChipPaint => ({ color: inkOf(color), background: mixWithCard(color, 14) });

type TDialog =
  | { kind: "view"; schedule: ISchedule }
  | { kind: "food"; id: string; eatenAt?: TEatenAt }
  | { kind: "play"; id: string }
  | { kind: "new"; day: string; endsOn?: string } | { kind: "subscribe" } | { kind: "settings" }
  | { kind: "phone"; event: IPhoneEvent } | { kind: "phoneCalendars" } | { kind: "month" } | { kind: "scan" };

interface ICalendarPageProps {
  me: IMe;
  initialDay?: string;
  /** 주소의 ?schedule=. 일정 알림으로 들어오면 initialDay의 일정 창을 열고 그 일정을 잠깐 강조한다 */
  focusScheduleId?: string;
  /** 주소의 ?subscribe=1. 구독 주소가 바뀌었다는 알림으로 들어오면 구독 창을 바로 연다 */
  initialSubscribe?: boolean;
  /** 주소의 ?search=1. 일정 검색이 열려 있다 */
  isSearching?: boolean;
  colors: { mine: string; partner: string };
}

// 이 폭에서는 팝업이 화면을 거의 다 덮어서 새 일정을 화면으로 연다. Tailwind의 sm 미만이다.
const PHONE_WIDTH = "(max-width: 639px)";

/** 우리 캘린더. 두 사람의 일정과 사귄 날, 100일 단위 기념일, n주년, 생일, 주고받은 선물, 먹은 음식을 한 달력에 보여 준다 */
export const CalendarPage = ({ me, initialDay, focusScheduleId, initialSubscribe = false, isSearching = false, colors }: ICalendarPageProps) => {
  const { today, user, partner } = me;
  const [selected, setSelected] = useState(() => initialDay ?? viewedDay() ?? today);
  const [month, setMonth] = useState(() => monthOf(selected));
  /** 고른 날의 일정을 모두 보여 주는 창. 여기서 연 일정 창을 닫으면 이 창으로 돌아온다 */
  const [isDayOpen, setIsDayOpen] = useState(false);
  /** 그 창에서 강조할 줄. 알림으로 들어왔거나 검색에서 골랐을 때만 있다 */
  const [flashId, setFlashId] = useState<string>();
  const closeDay = () => {
    setIsDayOpen(false);
    setFlashId(undefined);
  };
  /** 달력 칸을 누르지 않고 고른 날을 옮긴다 */
  const moveTo = (day: string) => {
    setMonth(monthOf(day));
    setSelected(day);
  };
  useEffect(() => rememberViewedDay(selected), [selected]);
  useEffect(() => onCalendarFocus(moveTo), []);
  const [dialog, setDialog] = useState<TDialog>();
  useEffect(() => {
    if (!initialSubscribe) return;
    setDialog({ kind: "subscribe" });
    dropQueryParam("subscribe");
  }, [initialSubscribe]);
  const queryClient = useQueryClient();
  const isPhone = window.matchMedia(PHONE_WIDTH).matches;
  const [pagePath, setPagePath] = useState<string>();
  // 팝업이 화면을 잠근 동안에는 창 스크롤이 0으로 읽혀서, 팝업이 닫혀 잠금이 풀린 뒤에 옮긴다. 그래야 돌아왔을 때 보던 자리가 그대로다.
  useEffect(() => {
    if (!pagePath) return;
    setPagePath(undefined);
    navigate(pagePath);
  }, [pagePath]);
  /** 창을 모두 닫고 다른 화면으로 간다 */
  const leaveTo = (path: string) => {
    setDialog(undefined);
    closeDay();
    setPagePath(path);
  };
  // 뒤로 가면 검색만 닫히게 같은 화면에서 기록을 하나 쌓는다.
  const openSearch = () => {
    const params = new URLSearchParams(location.search);
    params.set("search", "1");
    navigate(`${location.pathname}?${params}`);
  };
  const closeSearch = () => (canGoBack() ? goBack() : dropQueryParam("search"));
  const openNew = () => (isPhone ? leaveTo(`/calendar/new?day=${selected}`) : setDialog({ kind: "new", day: selected }));
  const rangeDrag = useDayRangeDrag(({ startsOn, endsOn }) => {
    moveTo(startsOn);
    if (isPhone) navigate(`/calendar/new?day=${startsOn}&until=${endsOn}`);
    else setDialog({ kind: "new", day: startsOn, endsOn });
  });
  const editInPage = (schedule: ISchedule) => {
    // 고치기 화면이 다시 받아 오기 전에 바로 그릴 수 있게 넣어 둔다.
    queryClient.setQueryData(queryKeys.schedule(schedule.id), schedule);
    // 고치기 화면은 첫 회차의 날짜로 채워서, 반복하는 일정은 어느 회차에서 열었는지 같이 넘긴다.
    leaveTo(`/calendar/${schedule.id}/edit${schedule.repeat ? `?day=${schedule.startsOn}` : ""}`);
  };
  const openPhoneEvent = (kind: "move" | "edit", event: IPhoneEvent) => {
    // 앱이 꺼져서 남은 다른 일정의 초안이 이 일정을 가리지 않게 한다.
    clearDraft(MOVED_DRAFT_KEY);
    holdPhoneEvent({ kind, event });
    leaveTo(`/calendar/new?day=${event.startsOn}&from=phone`);
  };
  const [isDownloading, setIsDownloading] = useState(false);
  const [marks, setMarks] = useCalendarMarks();
  const [labelSize, setLabelSize] = useLabelSize();
  const weekStart = useWeekStart();
  const calendarRef = useRef<HTMLElement>(null);
  const toast = useToast();

  const range = monthRange(month);
  const monthQuery = useSchedules(range.from, range.to);
  // 달이 바뀌는 곳에서도 같은 무늬가 이어지는지 알 수 있게 앞뒤로 하루씩 더 받는다.
  const decos = useDecos(addDays(range.from, -1), addDays(range.to, 1)).data ?? [];
  const [isDecorating, setIsDecorating] = useState(false);
  const schedules = monthQuery.data?.schedules ?? [];
  const canReadPhone = Boolean(usePhoneCalendarStatus().data);
  const [phoneCalendarIds, setPhoneCalendarIds] = usePhoneCalendarPicks(user.id);
  const phonePriorities = usePhonePriorities(user.id);
  const phoneEvents = markPhonePriority(withoutMoved(usePhoneEvents(range.from, range.to, phoneCalendarIds), schedules), phonePriorities.raised);
  const anniversaries = monthQuery.data?.anniversaries ?? [];
  const gifts = marks.gifts ? (monthQuery.data?.gifts ?? []) : [];
  const foodItems = useFoods().data?.items;
  const playItems = usePlays().data?.items;
  const foods = useMemo(() => (marks.foods ? foodRecordsOf(foodItems ?? []) : []), [foodItems, marks.foods]);
  const holidays = monthQuery.data?.holidays ?? [];
  const specialDays = marks.specialDays ? (monthQuery.data?.specialDays ?? []) : [];

  // 오늘 쓴 글은 끄적끄적 탭을 열면 바로 보여서, 지난 날짜를 골랐을 때만 그날 글로 가는 줄을 둔다.
  const isPastDay = partner !== null && selected < today;
  const written = useDiaryCalendar(monthOf(selected), isPastDay).data?.[selected];
  const hasDiary = isPastDay && Boolean(written?.mine || written?.partner);

  const authorOf = (userId: string) =>
    userId === user.id ? { name: user.nickname, color: colors.mine } : { name: partner?.nickname ?? "상대", color: colors.partner };

  // 색 점은 작아서 두 색을 이으면 섞여 보인다. 반씩 나눠 칠한다.
  const togetherDot = `linear-gradient(90deg, ${colors.mine} 50%, ${colors.partner} 50%)`;
  const togetherText = `linear-gradient(90deg, ${inkOf(colors.mine)}, ${inkOf(colors.partner)})`;
  // 함께하는 일정은 한 사람의 일정과 바로 가려지게 더 진하게 칠한다.
  const chips: Record<"together" | "mine" | "partner", IChipPaint> = {
    together: { color: "var(--color-ink)", background: `linear-gradient(90deg, ${mixWithCard(colors.mine, 36)}, ${mixWithCard(colors.partner, 36)})` },
    mine: chipOf(colors.mine),
    partner: chipOf(colors.partner),
  };
  /** 함께하는 일정은 두 사람 색을 잇고, 아니면 일정 주인의 색으로 칠한다 */
  const paintOf = (s: ISchedule): { dot: string; chip: IChipPaint } => {
    if (s.together) return { dot: togetherDot, chip: chips.together };
    return { dot: authorOf(s.authorId).color, chip: s.authorId === user.id ? chips.mine : chips.partner };
  };

  const eatenTogether: IScheduleOwner = { name: "같이 먹음", label: "같이 먹은 음식", ink: togetherText, isTogether: true };
  /** 두 사람이 비슷한 색을 고르면 색 점만으로는 누구 일정인지 가를 수 없어서, 행에 글로도 쓴다 */
  const ownerOf = (s: ISchedule): IScheduleOwner => {
    if (s.fromSeen) return { name: "같이 봄", label: "같이 본 작품", ink: togetherText, isTogether: true };
    if (s.together) return { name: "함께", label: "함께하는 일정", ink: togetherText, isTogether: true };
    const author = authorOf(s.authorId);
    return { name: author.name, label: `${author.name}의 일정`, ink: inkOf(author.color), isTogether: false };
  };

  /** 반복하는 일정은 연 회차를 다시 찾는다. 고쳐서 그 회차가 없어졌으면 남은 회차 중 하나를 보여 준다 */
  const latestOf = (opened: ISchedule) => {
    const same = schedules.filter(each => each.id === opened.id);
    return same.find(each => each.startsOn === opened.startsOn) ?? same[0] ?? opened;
  };

  const playOf = (schedule: ISchedule) => playItems?.find(each => each.id === schedule.playId);
  /** 놀도감에서 온 일정은 작품의 수정 창을 열고, 나머지는 일정 보기 창을 연다 */
  const openSchedule = (schedule: ISchedule) => {
    const play = playOf(schedule);
    setDialog(play && isEditedInPlay(play, schedule.id, today) ? { kind: "play", id: play.id } : { kind: "view", schedule });
  };
  const editingFood = dialog?.kind === "food" ? foodItems?.find(each => each.id === dialog.id) : undefined;
  const editingPlay = dialog?.kind === "play" ? playItems?.find(each => each.id === dialog.id) : undefined;

  const itemsOf = (day: string) => ({
    holidays: holidays.filter(h => h.day === day),
    specialDays: specialDays.filter(h => h.day === day),
    anniversaries: anniversaries.filter(a => a.day === day),
    schedules: schedules.filter(s => coversDay(s, day)),
    foods: foods.filter(f => f.day === day),
    gifts: gifts.filter(g => g.day === day),
    phoneEvents: phoneEvents.filter(event => coversDay(event, day)),
  });
  const selectedItems = itemsOf(selected);
  const dayRows = dayRowsOf(selectedItems.schedules, selectedItems.foods, selectedItems.phoneEvents);
  const findSchedule = useFindSchedule();
  const findNext = useFindNextSchedule();
  /** 알림이 가리킨 날에 그 일정이 없으면 옮긴 날로 간다 */
  const followMoved = async (id: string) => {
    try {
      const found = await findSchedule(id);
      // 찾는 사이 다른 화면으로 옮겼으면 그대로 둔다.
      if (location.pathname !== "/calendar") return;
      if (!found) return toast("지워진 일정이에요", "light");
      // 반복하는 일정은 첫 회차 대신 앞으로 올 회차로 간다.
      const next = found.repeat ? await findNext(id, today, initialDay) : undefined;
      if (location.pathname !== "/calendar") return;
      const day = (next ?? found).startsOn;
      if (day === initialDay) return;
      navigate(`/calendar?day=${day}&schedule=${id}`, { replace: true });
      toast("다른 날로 옮긴 일정이에요", "light");
    } catch (reason) {
      toast(errorText(reason), "error");
    }
  };
  useFocusItem({
    id: initialDay && focusScheduleId,
    param: "schedule",
    query: monthQuery,
    stateOf: id => {
      // 같은 날의 알림을 다시 누르면 화면이 새로 그려지지 않아서, 그사이 다른 날로 옮겨 가 있을 수 있다.
      if (selected !== initialDay || month !== monthOf(selected)) return "hidden";
      if (!monthQuery.data || monthQuery.isPlaceholderData) return "loading";
      return selectedItems.schedules.some(s => s.id === id) ? "shown" : "missing";
    },
    reveal: () => initialDay && moveTo(initialDay),
    onMissing: id => void followMoved(id),
    onShown: id => {
      setFlashId(id);
      setIsDayOpen(true);
    },
    elementId: scheduleElementId,
  });
  const selectedMarks = [
    ...(marks.holidays ? selectedItems.holidays.map(h => ({ name: h.name, isHoliday: true })) : []),
    ...selectedItems.specialDays.map(h => ({ name: h.name, isHoliday: false })),
  ];

  // 선택한 날도 넘긴 달로 옮겨서, 고른 날이 보이지 않는 달에 남지 않게 한다.
  const showMonth = (next: string) => moveTo(next === monthOf(today) ? today : `${next}-01`);
  const moveMonth = (delta: number) => {
    haptic("selection");
    showMonth(addMonths(month, delta));
  };
  const isActive = useIsScreenActive();
  const isBarMinimized = useIsBarMinimized();
  useArrowKeys(isPrev => moveMonth(isPrev ? -1 : 1), isActive);
  const weekLinesRef = useRef<number[]>([]);
  const monthRows = useMonthRows({ gridRef: rangeDrag.gridProps.ref, weekCount: monthGrid(month, weekStart).length, below: BELOW });
  const weekPinch = useWeekPinch({
    areaRef: calendarRef,
    gridRef: rangeDrag.gridProps.ref,
    month,
    labelSize,
    base: monthRows.height,
    metrics: monthRows.metrics,
    heightOf: monthRows.cellHeightOf,
    linesOf: index => weekLinesRef.current[index] ?? 0,
    onStart: rangeDrag.cancel,
  });
  const swipeMonth = useHorizontalSwipe(isPrev => !rangeDrag.wasDragging() && !weekPinch.wasPinching() && moveMonth(isPrev ? -1 : 1));
  const goToday = () => {
    haptic("selection");
    moveTo(today);
  };
  const download = () => {
    setIsDownloading(true);
    downloadICS()
      .catch(reason => toast(errorText(reason), "error"))
      .finally(() => setIsDownloading(false));
  };

  /** 그날 칸에 넣을 하루짜리 이름표. 줄이 모자라면 기념일, 일정, 먹은 음식 순으로 남긴다. 우리 일정이 +n으로 밀리지 않게 ours가 폰 일정보다 먼저 줄을 차지한다. 우선순위로 올린 일정은 폰 일정이어도 기념일보다 위에 놓인다 */
  const labelsOf = (day: string): { ours: ICellLabel[]; others: ICellLabel[] } => {
    const items = itemsOf(day);
    return {
      ours: [
        ...items.anniversaries.map(a => ({ key: a.key, text: a.title, color: RED_INK, background: mixWithCard("var(--color-thread)", 14) })),
        ...items.schedules
          .filter(s => !isMultiDay(s))
          .sort(byCellOrder)
          .map(s => ({ key: keyOf(s), text: s.title, time: timeOf(s.startTime), rank: 1 + cellRank(s), isPriority: s.priority, ...paintOf(s).chip, Icon: s.playId ? PlayBookIcon : undefined })),
        ...items.foods.map(f => ({ key: `food:${f.id}`, text: f.name, time: timeOf(f.time), color: "var(--color-ink)", background: "transparent", rank: Number.MAX_SAFE_INTEGER, Icon: FoodBookIcon })),
      ],
      others: [
        ...items.phoneEvents
          .filter(event => !isMultiDay(event))
          .sort((a, b) => Number(Boolean(b.isPriority)) - Number(Boolean(a.isPriority)))
          .map(event => ({ key: `phone:${event.id}`, text: event.title, time: timeOf(event.startTime), isPriority: event.isPriority, ...chipOf(event.color) })),
        // 공휴일과 챙기는 날은 일정과 헷갈리지 않게 배경 없이 글자로만 쓴다. 공휴일은 날짜 숫자가 이미 빨개서 이름은 자리가 남을 때만 넣는다.
        ...(marks.holidays ? items.holidays : []).map(h => ({ key: `holiday:${h.name}`, text: h.name, color: RED_INK, background: "transparent", optional: true })),
        ...items.specialDays.map(h => ({ key: `special:${h.name}`, text: h.name, color: "var(--color-muted)", background: "transparent", optional: true })),
      ],
    };
  };

  /** 달력의 요일 줄과 날짜 칸. decorating을 넘기면 꾸미기 화면에서 쓰는 칸이라, 눌러도 날을 고르지 않고 긋는 동작을 받는다 */
  const monthCells = (decorating?: IDecorating) => {
    const shownDecos = decorating?.decos ?? decos;
    const weeks = monthGrid(month, weekStart);
    return (
      <>
        <div className="grid shrink-0 grid-cols-7 text-center text-[0.75rem] text-muted">
          {weekdaysFrom(weekStart).map(weekday => (
            <span key={weekday} className={cx("py-1", weekday === 0 && "text-thread")}>
              {WEEKDAY_LABELS[weekday]}
            </span>
          ))}
        </div>
        <div
          className={cx("grid grid-cols-7 border-t border-line select-none [-webkit-touch-callout:none]", decorating && "auto-rows-[minmax(3.1rem,4rem)] sm:auto-rows-[minmax(3.1rem,5rem)]")}
          {...(decorating ? decorating.handlers : rangeDrag.gridProps)}
          style={decorating && { ...decorating.handlers.style, minHeight: `${weeks.length * 3.1}rem` }}
        >
          {weeks.flatMap((week, weekIndex) => {
            const lines = decorating ? DECORATING_CELL_ITEMS : linesIn(monthRows.height, monthRows.metrics);
            const layoutTo = (limit: number) => layoutWeek(week, { schedules, phoneEvents, labelsOf }, limit);
            const roomy = layoutTo(lines);
            // 넘치는 주만 마지막 줄을 +n에 내준다.
            const limit = !decorating && [...roomy.values()].some(cell => cell.hiddenCount > 0) ? lines - 1 : lines;
            const layout = limit === lines ? roomy : layoutTo(limit);
            const pieces = decoPiecesOf(week, shownDecos);
            const row = weekIndex + 1;
            if (!decorating) weekLinesRef.current[weekIndex] = Math.max(0, ...[...layout.values()].map(({ rows }) => rows.length + lateTimeLanes(rows).length));
            const stretch = decorating ? undefined : weekPinch.stretchOf(weekIndex, limit);
            const cells = week.map((day, weekday) => {
              const index = weekIndex * 7 + weekday;
              if (!day) return <span key={`blank-${index}`} data-week={decorating ? undefined : weekIndex} style={{ gridRow: row, gridColumn: weekday + 1 }} />;
              const items = itemsOf(day);
              const isSelected = decorating ? decorating.isMarked(day) : day === selected;
              const { rows, hiddenCount } = layout.get(day) ?? { rows: [], hiddenCount: 0 };
              const lateTimes = stretch ? lateTimeLanes(rows) : [];
              const gift = items.gifts[0];
              return (
                <button
                  key={day}
                  type="button"
                  aria-label={dayCellLabel(day, {
                    marks: [
                      ...items.anniversaries.map(a => a.title),
                      ...[...(marks.holidays ? items.holidays : []), ...items.specialDays].map(h => h.name),
                      ...(decorating ? pieces.filter(({ from, to }) => from <= weekday && weekday <= to).map(piece => decoLabel(piece.deco)) : []),
                    ],
                    schedules: items.schedules.map(s => ({ owner: ownerOf(s).label, title: spokenTitle(day, s) })),
                    foods: items.foods.map(f => f.name),
                    phoneEvents: items.phoneEvents.map(event => spokenTitle(day, event)),
                    giftCount: items.gifts.length,
                  })}
                  aria-current={day === today ? "date" : undefined}
                  aria-pressed={isSelected}
                  data-day={day}
                  data-week={decorating ? undefined : weekIndex}
                  aria-haspopup={!decorating && isSelected ? "dialog" : undefined}
                  style={{ gridRow: row, gridColumn: weekday + 1, height: decorating ? undefined : (stretch?.height ?? monthRows.height) }}
                  onClick={event => {
                    // 손가락과 마우스는 pointer 이벤트로 받는다. 키보드로 누른 클릭만 detail이 0이다.
                    if (decorating) return event.detail === 0 && decorating.onKeyPick(day);
                    haptic("selection");
                    if (isSelected) setIsDayOpen(true);
                    else setSelected(day);
                  }}
                  className={cx(
                    "relative flex min-w-0 flex-col items-stretch gap-0.5 px-0.5 py-1 text-left",
                    // 줄이 칸보다 많은 동안 날짜 숫자가 눌리지 않게 한다.
                    stretch && "*:shrink-0",
                    // 위와 왼쪽 경계선은 옆 칸의 것이라 1px 넓혀서, 테두리가 네 면의 경계선에 겹치게 한다.
                    isSelected
                      ? "bg-ink/[0.06] after:pointer-events-none after:absolute after:-top-px after:right-0 after:bottom-0 after:-left-px after:border after:border-ink/40"
                      : "hover:bg-ink/[0.03]",
                  )}
                >
                  {items.anniversaries.length > 0 ? (
                    // 기념일은 날짜에 손으로 그린 하트를 두른다. 칸 높이가 바뀌지 않게 숫자 자리는 그대로 두고 하트만 겹친다.
                    <span className="relative mx-auto flex size-6 items-center justify-center text-[0.8rem]" style={{ color: RED_INK }}>
                      <HandHeart isToday={day === today} />
                      {/* 칸 가운데에 두면 하트 몸통보다 아래로 처져 보여서 1px 올린다. 더 올리면 하트 가운데 오목한 곳에 닿는다. */}
                      <span className={cx("relative -top-px", day === today && "font-bold")}>{Number(day.slice(8))}</span>
                    </span>
                  ) : (
                    <span
                      className={cx(
                        "mx-auto flex size-6 items-center justify-center rounded-full text-[0.85rem]",
                        day === today && "bg-thread font-bold text-paper",
                      )}
                      style={day !== today && (weekdayOf(day) === 0 || items.holidays.length > 0) ? { color: RED_INK } : undefined}
                    >
                      {Number(day.slice(8))}
                    </span>
                  )}
                  {/* 선물은 여럿이어도 그림 하나만 날짜 옆에 둔다. 줄을 차지하면 일정 이름이 그만큼 덜 보인다. */}
                  {gift && (
                    <span className="absolute top-2 right-0 sm:right-1">
                      <GiftArt kind={gift.kind} still accent={gift.fromMe ? colors.mine : colors.partner} className="size-3.5 sm:size-5" />
                    </span>
                  )}
                  {(stretch ? rows : rows.slice(0, limit)).map((entry, lane) => {
                    if (entry === TIME_ROW) return null;
                    const line = !entry ? (
                      <span key={`lane-${lane}`} aria-hidden className={cx(LABEL_CLASS, "invisible")}>
                        {"\u00a0"}
                      </span>
                    ) : "schedule" in entry ? (
                      <SpanLabel key={keyOf(entry.schedule)} slot={entry} title={entry.schedule.title} time={timeOn(day, entry.schedule)} paint={paintOf(entry.schedule).chip} Icon={entry.schedule.playId ? PlayBookIcon : undefined} />
                    ) : "event" in entry ? (
                      <SpanLabel key={`phone:${entry.event.id}`} slot={entry} title={entry.event.title} time={timeOn(day, entry.event)} paint={chipOf(entry.event.color)} />
                    ) : (
                      <span key={entry.key} className={LABEL_CLASS} style={{ color: entry.color, background: entry.background }}>
                        <span className={FADE_CLASS}>
                          {entry.Icon && <entry.Icon className={LABEL_ICON} />}
                          <LabelTitle text={entry.text} />
                        </span>
                        {rows[lane + 1] === TIME_ROW ? <LabelTime text={entry.time} /> : lateTimes.includes(lane) && <LabelTime text={entry.time} style={stretch?.lateTime} />}
                      </span>
                    );
                    const piece = entry && "length" in entry ? entry : undefined;
                    if (!stretch || (lane < limit && !piece?.isExcerpt)) return line;
                    return (
                      // limit줄 안의 조각은 아래에 통째로 이은 막대가 나타나는 동안 +n과 같이 사라진다.
                      // 펼치는 동안 흐려져도 막대의 이름이 옆 칸 막대에 가리지 않게 첫 칸을 위에 둔다.
                      <span
                        key={`more-${lane}`}
                        className={cx("pointer-events-none relative flex flex-col", piece?.index === 0 && "z-[1]")}
                        style={{ opacity: lane < limit ? stretch.moreOpacity : stretch.lineOpacity(lane + lateTimes.filter(late => late <= lane).length + (rows[lane + 1] === TIME_ROW ? 1 : 0)) }}
                      >
                        {line}
                      </span>
                    );
                  })}
                  {!decorating && hiddenCount > 0 && (
                    <span
                      className={cx("px-0.5 text-muted", LABEL_TEXT, stretch && "pointer-events-none absolute left-0.5")}
                      style={stretch && { top: stretch.moreTop, opacity: stretch.moreOpacity }}
                    >
                      +{hiddenCount}
                    </span>
                  )}
                </button>
              );
            });
            const drawPieces = (kind: TDecoKind) =>
              pieces
                .filter(piece => piece.deco.kind === kind)
                .map(piece => <DecoPiece key={decoPieceKey(piece, weekIndex)} piece={piece} row={row} isGhost={piece.deco.id === GHOST_ID} />);
            // 배경 위에서도 날짜가 나뉘어 보이고 테이프는 끊기지 않게, 칸 경계선을 배경과 테이프 사이에 긋는다.
            const borders = week.map((_, weekday) => (
              <span
                key={`line-${weekIndex * 7 + weekday}`}
                aria-hidden
                className={cx("pointer-events-none border-b border-line", weekday < 6 && "border-r")}
                style={{ gridRow: row, gridColumn: weekday + 1 }}
              />
            ));
            const preview = !decorating && rangeDrag.range && <RangePreview key={`range-${weekIndex}`} week={week} range={rangeDrag.range} row={row} />;
            return [...drawPieces("fill"), ...borders, ...drawPieces("tape"), ...cells, preview];
          })}
        </div>
      </>
    );
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6">
      <PageHeader
        center={
          rangeDrag.range ? (
            // 끄는 손가락에 날짜가 가려져서 고른 기간을 달 이름 자리에 적는다. 한 줄에 들어가게 연도는 빼고, 양옆 버튼 자리까지 쓴다.
            <p role="status" className="text-[0.95rem] font-bold whitespace-nowrap">
              {formatDayRange(rangeDrag.range.startsOn, rangeDrag.range.endsOn, rangeDrag.range.startsOn)}
            </p>
          ) : (
            <h1>
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={`${formatMonthLabel(month)}, 달 고르기`}
                onClick={() => setDialog({ kind: "month" })}
                className={cx("flex h-10 items-center justify-center gap-0.5 rounded-full pr-2 pl-3 text-[1.2rem] font-bold whitespace-nowrap hover:bg-card active:opacity-60", TAP_AREA_Y)}
              >
                {formatMonthLabel(month)}
                <span aria-hidden className="rotate-90 text-muted [&_svg]:size-4">
                  <ChevronIcon direction="right" />
                </span>
              </button>
            </h1>
          )
        }
        end={
          <div className={cx("-mr-2 flex items-center", rangeDrag.range && "invisible")}>
            <button type="button" aria-label="달력 꾸미기" aria-haspopup="dialog" onClick={() => setIsDecorating(true)} className={HEADER_ICON_BUTTON}>
              <TapeIcon />
            </button>
            <button type="button" aria-label="캘린더 설정" aria-haspopup="dialog" onClick={() => setDialog({ kind: "settings" })} className={HEADER_ICON_BUTTON}>
              <GearIcon />
            </button>
          </div>
        }
      >
        <button type="button" aria-label="일정 검색" aria-haspopup="dialog" onClick={openSearch} className={cx(HEADER_ICON_BUTTON, "-ml-2", rangeDrag.range && "invisible")}>
          <SearchIcon />
        </button>
        {(month !== monthOf(today) || selected !== today) && (
          // 폭이 320px이면 가운데의 달 이름과 닿아서 왼쪽으로 당긴다.
          <Button size="sm" className={cx("max-[359px]:-ml-1.5", rangeDrag.range && "invisible")} onClick={goToday}>
            오늘
          </Button>
        )}
      </PageHeader>

      {/* 달력을 좌우로 밀면 이전 달과 다음 달로 넘긴다. 좁은 화면에서는 페이지 여백과 카드 여백이 겹쳐 칸이 좁아져서, 카드를 화면 끝까지 펼친다. */}
      <section
        ref={calendarRef}
        aria-label="달력"
        className="relative -mx-3 touch-pan-x touch-pan-y border-t border-line bg-card px-1 sm:mx-0 sm:rounded-3xl sm:border sm:p-3"
        {...swipeMonth}
        onPointerDownCapture={() => setBarMinimized(true)}
      >
        {monthCells()}
      </section>
      {/* 앱바가 줄어들면 드러나는 자리. 왼쪽에는 줄어든 앱바가 뜬다. */}
      <div className="relative flex-1" style={{ minHeight: `calc(${BELOW})` }}>
        {isBarMinimized && (
          <div className="absolute inset-x-0 bottom-(--mini-bar-bottom) flex h-12 flex-col justify-center gap-1 pl-14 text-right">
            {partner && <ScheduleLegend colors={colors} myName={user.nickname} partnerName={partner.nickname} />}
            {isAwayFromKorea() && <p className="text-[0.7rem] text-muted">날짜와 시각은 모두 한국 시간이에요</p>}
          </div>
        )}
      </div>

      {isSearching && (
        <ScheduleSearch
          today={today}
          foods={foods}
          phoneCalendarIds={phoneCalendarIds}
          paintOf={schedule => ({ dot: paintOf(schedule).dot, owner: ownerOf(schedule) })}
          eaten={eatenTogether}
          onPick={(day, id) => {
            moveTo(day);
            setFlashId(id);
            setIsDayOpen(true);
          }}
          onClose={closeSearch}
        />
      )}
      {isDayOpen && (
        <DayDialog
          key={selected}
          day={selected}
          marks={selectedMarks}
          anniversaries={selectedItems.anniversaries}
          rows={dayRows}
          gifts={selectedItems.gifts}
          partnerName={partner?.nickname ?? "상대"}
          colors={colors}
          paintOf={schedule => ({ dot: paintOf(schedule).dot, owner: ownerOf(schedule), posterUrl: playOf(schedule)?.poster?.thumbUrl })}
          eaten={eatenTogether}
          // 달을 넘긴 직후에는 앞 달 목록이 잠깐 남아 있어서, 새 달을 받기 전에는 비었다고 하지 않는다.
          pending={!monthQuery.data || monthQuery.isPlaceholderData ? <LoadState query={monthQuery} className="py-6" /> : undefined}
          flashId={flashId}
          onOpenSchedule={openSchedule}
          onOpenPhoneEvent={event => setDialog({ kind: "phone", event })}
          onSetPhonePriority={(event, isOn) => phonePriorities.set([event.id], isOn)}
          onOpenFood={id => setDialog({ kind: "food", id })}
          onLeave={leaveTo}
          hasDiary={hasDiary}
          onAdd={openNew}
          onScan={hasPremiumLevel(user, "super") ? () => setDialog({ kind: "scan" }) : undefined}
          onClose={closeDay}
        />
      )}
      {isDecorating && <DecorateScreen userId={user.id} month={month} saved={decos} onMoveMonth={moveMonth} renderMonth={monthCells} onClose={() => setIsDecorating(false)} />}
      {dialog?.kind === "view" && (
        <ScheduleDialog
          key={dialog.schedule.id}
          // 연 사이 상대가 고친 내용이 보이게 받은 목록에서 최신 일정을 찾는다.
          schedule={latestOf(dialog.schedule)}
          viewerId={user.id}
          togetherColor={togetherText}
          authorOf={authorOf}
          onEditInPage={isPhone ? editInPage : undefined}
          onClose={() => setDialog(undefined)}
        />
      )}
      {dialog?.kind === "food" && editingFood && (
        <FoodEditor
          key={dialog.id}
          item={editingFood}
          added={dialog.eatenAt}
          items={numberFoods(foodItems ?? [])}
          me={me}
          isSuper={hasPremiumLevel(user, "super")}
          onOpen={(food, eatenAt) => setDialog({ kind: "food", id: food.id, eatenAt })}
          onClose={() => setDialog(undefined)}
        />
      )}
      {editingPlay && (
        <PlayEditor
          key={editingPlay.id}
          item={editingPlay}
          me={me}
          canSearchMovies={hasPremiumLevel(user, "super")}
          onShowSchedule={shown => {
            const schedule = schedules.find(each => each.id === shown.id);
            if (schedule) return setDialog({ kind: "view", schedule });
            closeDay();
            navigate(`/calendar?day=${shown.startsOn}&schedule=${shown.id}`);
          }}
          onClose={() => setDialog(undefined)}
        />
      )}
      {dialog?.kind === "new" && (
        <ScheduleDialog newDay={dialog.day} newEndsOn={dialog.endsOn} viewerId={user.id} togetherColor={togetherText} authorOf={authorOf} onClose={() => setDialog(undefined)} />
      )}
      {dialog?.kind === "scan" && <ScheduleScanDialog me={me} onRaisePhoneEvents={ids => phonePriorities.set(ids, true)} onClose={() => setDialog(undefined)} />}
      {dialog?.kind === "subscribe" && <SubscribeDialog partnerName={partner?.nickname} onClose={() => setDialog(undefined)} />}
      {dialog?.kind === "settings" && (
        <CalendarSettingsDialog
          marks={marks}
          onChange={setMarks}
          labelSize={labelSize}
          onLabelSizeChange={setLabelSize}
          isDownloading={isDownloading}
          onDownload={download}
          onSubscribe={() => setDialog({ kind: "subscribe" })}
          onPickPhoneCalendars={canReadPhone ? () => setDialog({ kind: "phoneCalendars" }) : undefined}
          onClose={() => setDialog(undefined)}
        />
      )}
      {dialog?.kind === "phoneCalendars" && (
        <PhoneCalendarPicker picked={phoneCalendarIds} onChange={setPhoneCalendarIds} onClose={() => setDialog(undefined)} />
      )}
      {dialog?.kind === "phone" && (
        <PhoneEventDialog
          event={dialog.event}
          onEdit={() => openPhoneEvent("edit", dialog.event)}
          onMove={() => openPhoneEvent("move", dialog.event)}
          onClose={() => setDialog(undefined)}
        />
      )}
      {dialog?.kind === "month" && (
        <MonthPickerDialog
          month={month}
          thisMonth={monthOf(today)}
          onPick={next => {
            haptic("selection");
            showMonth(next);
            setDialog(undefined);
          }}
          onClose={() => setDialog(undefined)}
        />
      )}
    </main>
  );
};

/**
 * 달력 기념일 날짜에 두르는 하트. 손으로 그린 것처럼 좌우가 조금 다르고 끝선이 시작점을 살짝 넘는다.
 * 숫자가 가운데 오목한 곳에 걸리지 않게 오목한 곳을 얕게 그리고, 하트를 숫자보다 위로 올려 둔다.
 */
const HandHeart = ({ isToday }: { isToday: boolean }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    stroke="currentColor"
    strokeWidth={isToday ? 2 : 1.5}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={cx("pointer-events-none absolute -top-[0.4375rem] left-1/2 size-[2.25rem] -translate-x-1/2", !isToday && "opacity-70")}
    aria-hidden
  >
    <path d="M16.3 9.4C14.5 5.7 10.9 4.4 8 5.5 4.7 6.8 3.5 10.8 5.1 14.6c1.9 4.4 6.3 9 10.7 13 4.8-3.7 9.6-8.2 11.3-12.8 1.5-4.2.1-8.2-3.4-9.3-2.8-.9-6.1.6-8.1 4.3" />
  </svg>
);

const mixWithCard = (color: string, percent: number) => `color-mix(in srgb, ${color} ${percent}%, var(--color-card))`;

/** 이름표의 글. 손글씨 글꼴에서는 이모지가 글자보다 키가 커서 이름표 위로 잘려 조금 작게 그린다 */
const LabelTitle = ({ text }: { text: string }) =>
  splitEmoji(text).map((part, index) =>
    part.isEmoji ? (
      <span key={index} className="text-(length:--calendar-label-emoji) leading-[0]">
        {part.text}
      </span>
    ) : (
      part.text
    ),
  );

/** 이름 아랫줄의 시각. 옆 칸의 막대와 줄이 맞게 줄 사이 간격(gap-0.5)까지 더한 높이를 차지한다 */
const LabelTime = ({ text, style }: { text?: string; style?: CSSProperties }) => (
  <span className="block h-[calc(var(--calendar-label-leading)+0.125rem)] overflow-hidden" style={style}>
    <span className="text-[0.92em]" style={{ color: TIME_INK }}>{text}</span>
  </span>
);

// 달력 칸의 좌우 안쪽 여백(px-0.5)
const CELL_PADDING = 2;

/** 끌어서 고르는 중인 기간을 한 주에 띠 한 조각으로 미리 보여 준다. 앞뒤 주로 이어지는 쪽은 끝을 막지 않는다 */
const RangePreview = ({ week, range, row }: { week: (string | null)[]; range: TDayRange; row: number }) => {
  const days = week.filter(day => day !== null && range.startsOn <= day && day <= range.endsOn);
  const first = days[0];
  if (!first) return null;
  const from = week.indexOf(first) + 1;
  return (
    <span
      aria-hidden
      className={cx(
        "pointer-events-none z-[2] my-0.5 border-y-2 border-thread bg-thread/15",
        days.includes(range.startsOn) && "ml-0.5 rounded-l-xl border-l-2",
        days.includes(range.endsOn) && "mr-0.5 rounded-r-xl border-r-2",
      )}
      style={{ gridRow: row, gridColumn: `${from} / ${from + days.length}` }}
    />
  );
};

/**
 * 여러 날 일정을 칸끼리 이어진 막대 한 조각으로 그린다. 오른쪽 칸으로 이어지면 여백을 덮어 옆 조각에 붙인다.
 * 이름은 막대의 첫 조각에만 쓰고, 그 주에서 막대가 끝나는 곳까지 넘쳐 보이게 둔다. 시작하는 시각은 시작하는 날에만 이름 뒤에 잇는다.
 */
const SpanLabel = ({ slot, title, time, paint, Icon }: { slot: ISpanPiece; title: string; time?: string; paint: IChipPaint; Icon?: ICellLabel["Icon"] }) => {
  const isStart = !slot.joinsPrev && !slot.continuesBefore;
  const isEnd = !slot.joinsNext && !slot.continuesAfter;
  // 칸 너비가 소수점 픽셀이라 딱 맞대면 틈이 비쳐서 1px 겹친다.
  const reachRight = slot.joinsNext ? CELL_PADDING + 1 : 0;
  const reachLeft = slot.joinsPrev ? CELL_PADDING : 0;
  // 첫 조각 너비(100%)에서 막대 전체 너비를 구한다. 양쪽 px-0.5만큼 글자 자리를 줄인다.
  const textWidth = `calc(${slot.length} * (100% - ${reachRight}px) + ${(slot.length - 1) * CELL_PADDING * 2 - 4}px)`;
  return (
    <span
      className={cx(LABEL_CLASS, "relative")}
      style={{
        background: paint.background,
        // 함께하는 일정의 두 색이 조각마다 되풀이되지 않고 막대 전체에 한 번 이어지게 한다.
        backgroundSize: `${slot.length * 100}% 100%`,
        backgroundPositionX: slot.length > 1 ? `${(slot.index / (slot.length - 1)) * 100}%` : undefined,
        marginLeft: -reachLeft,
        marginRight: -reachRight,
        // 앞뒤 달이나 앞뒤 주에서 이어지는 쪽은 모서리를 각지게 둬서 끊긴 게 아니라 이어진다는 걸 보인다.
        borderTopLeftRadius: isStart ? undefined : 0,
        borderBottomLeftRadius: isStart ? undefined : 0,
        borderTopRightRadius: isEnd ? undefined : 0,
        borderBottomRightRadius: isEnd ? undefined : 0,
      }}
    >
      {"\u00a0"}
      {slot.index === 0 && (
        // 넘친 글자를 누르면 첫 칸이 눌리지 않고 그 아래 칸이 눌리게 한다.
        <span className={cx("pointer-events-none absolute top-0 left-0.5 z-[1]", FADE_CLASS)} style={{ width: textWidth, color: paint.color }}>
          {Icon && <Icon className={LABEL_ICON} />}
          <LabelTitle text={title} />
          {time && <span className="ml-1 text-[0.92em]" style={{ color: TIME_INK }}>{time}</span>}
        </span>
      )}
    </span>
  );
};

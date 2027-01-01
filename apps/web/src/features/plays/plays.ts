import type { IScheduleInput } from "@/features/calendar/api";
import { defaultRemindOf, isSameSpot, moveStartsOn, moveStartTime } from "@/features/calendar/scheduleForm";
import { compareBySort, compareText, type TDexSort } from "@/shared/lib/dexSort";
import { ownKeyOf } from "@/shared/lib/ownKey";
import { storage } from "@/shared/lib/storage";
import type { IPlayItem, IPlaySchedule, TPlayCategory } from "./api";

/** 편집 화면과 위쪽 태그에 보이는 순서. server/internal/play/play.go의 PlayCategories와 같다 */
export const PLAY_CATEGORIES: { id: TPlayCategory; label: string; color: string }[] = [
  { id: "movie", label: "영화", color: "#c48a94" },
  { id: "series", label: "시리즈", color: "#c9a25e" },
  { id: "show", label: "공연", color: "#8d97c4" },
  { id: "exhibition", label: "전시회", color: "#8fae86" },
];

export const playCategoryOf = (id: TPlayCategory) => PLAY_CATEGORIES.find(each => each.id === id) ?? PLAY_CATEGORIES[0]!;

/** 태그마다 붙는 개수의 키. all은 전체다 */
export type TPlayFilter = "all" | TPlayCategory;

export interface INumberedPlay extends IPlayItem {
  no: number;
}

/** 서버가 번호를 보내지 않으면 추가한 순서로 붙인다. 걸러 보는 중에도 바뀌지 않게, 거르기 전의 전체 목록을 넘긴다 */
export const numberPlays = (items: IPlayItem[]): INumberedPlay[] => items.map((item, index) => ({ ...item, no: item.no ?? index + 1 }));

/** 위쪽 태그로 고른 카테고리 중 하나에 맞는 것만 남긴다. 아무것도 안 골랐으면 모두 둔다 */
export const filterPlays = <T extends IPlayItem>(items: T[], filter: readonly TPlayCategory[]) =>
  filter.length === 0 ? items : items.filter(item => filter.includes(item.category));

/** 체크를 바꾸면 달라지는 값. 상태와 기본순의 자리가 이 값으로 정해진다 */
export type TPlayProgress = Pick<IPlayItem, "seenOn" | "seenTime" | "schedules">;

type TPlayOrder = TPlayProgress & Pick<INumberedPlay, "no">;

const compareSeen = (a: TPlayOrder, b: TPlayOrder) => {
  if (a.seenOn === null || b.seenOn === null) return Number(a.seenOn !== null) - Number(b.seenOn !== null) || b.no - a.no;
  return compareText(b.seenOn, a.seenOn) || compareText(b.seenTime ?? "", a.seenTime ?? "") || b.no - a.no;
};

/** 볼 것을 앞에 두고, 본 것은 최근에 본 것부터 둔다. 본 날과 시각이 같거나 둘 다 안 봤으면 나중에 남긴 것이 앞이다 */
export const sortPlays = <T extends INumberedPlay>(items: T[]) => [...items].sort(compareSeen);

/** 놀도감에서 거르는 상태. 기본순도 이 순서로 묶는다. planned는 다가오는 일정이 있는 볼 것, unplanned는 없는 볼 것이다 */
export const PLAY_STATUSES = ["planned", "unplanned", "seen"] as const;

export type TPlayStatus = (typeof PLAY_STATUSES)[number];

export const PLAY_STATUS_LABELS: Record<TPlayStatus, string> = { planned: "날 잡은 것", unplanned: "날 안 잡은 것", seen: "본 것" };

export const playStatusOf = (play: TPlayProgress, today: string): TPlayStatus => (play.seenOn !== null ? "seen" : nextScheduleOf(play, today) ? "planned" : "unplanned");

/** 상태마다 붙일 개수 */
export const countPlayStatuses = (items: TPlayProgress[], today: string) => {
  const counts: Record<TPlayStatus, number> = { planned: 0, unplanned: 0, seen: 0 };
  for (const item of items) counts[playStatusOf(item, today)]++;
  return counts;
};

/** 반복하는 일정은 startsOn이 첫 회차라 다음에 갈 날을 몰라서, 날이 정해진 것 뒤에 둔다 */
const comparePlanned = (a: TPlayOrder, b: TPlayOrder, today: string) => {
  const [first, second] = [nextScheduleOf(a, today), nextScheduleOf(b, today)];
  if (!first || !second) return 0;
  if (first.repeats || second.repeats) return Number(first.repeats) - Number(second.repeats);
  return compareText(first.startsOn, second.startsOn) || compareText(first.startTime ?? "", second.startTime ?? "");
};

/** 기본순. 날 잡은 것은 가까운 날부터, 날 안 잡은 것은 나중에 남긴 것부터, 본 것은 최근에 본 것부터 둔다 */
const compareDefault = (a: TPlayOrder, b: TPlayOrder, today: string) => {
  const [first, second] = [playStatusOf(a, today), playStatusOf(b, today)];
  if (first !== second) return PLAY_STATUSES.indexOf(first) - PLAY_STATUSES.indexOf(second);
  return (first === "planned" && comparePlanned(a, b, today)) || compareSeen(a, b);
};

export interface IArrangedPlay<T> {
  play: T;
  /** 상태 거르기에 더는 맞지 않는데, 이 화면에서 방금 체크를 바꿔서 흐리게 남겨 둔 카드 */
  isStale: boolean;
}

/**
 * 상태 거르기와 정렬을 함께 한다. held는 이 화면에서 체크를 바꾼 카드의 id와 바꾸기 전 값이다.
 * 그 카드는 바꾸기 전 값으로 자리를 잡아서 누르자마자 손가락 밑에서 다른 자리로 가지 않고, 거르기에 안 맞게 돼도 빠지지 않는다
 */
export const arrangePlays = <T extends INumberedPlay>(
  items: T[],
  { statuses, sort, held, today }: { statuses: readonly TPlayStatus[]; sort: TDexSort; held: ReadonlyMap<string, TPlayProgress>; today: string },
): IArrangedPlay<T>[] => {
  const matches = (item: TPlayProgress) => statuses.length === 0 || statuses.includes(playStatusOf(item, today));
  const compare = compareBySort<TPlayOrder>(sort, (a, b) => compareDefault(a, b, today));
  return items
    .map(play => {
      const before = held.get(play.id);
      return { play, order: before ? { ...before, no: play.no } : play };
    })
    .filter(each => matches(each.play) || matches(each.order))
    .sort((a, b) => compare(a.order, b.order))
    .map(each => ({ play: each.play, isStale: !matches(each.play) }));
};

/** 제목과 메모, 장소에서 찾는다. 공백과 영문 대소문자는 가리지 않는다 */
export const searchPlays = <T extends IPlayItem>(items: T[], query: string) => {
  const key = query.replace(/\s+/g, "").toLowerCase();
  if (key === "") return items;
  return items.filter(item => `${item.title}${item.memo}${item.place?.label ?? ""}`.replace(/\s+/g, "").toLowerCase().includes(key));
};

/** 태그마다 붙일 개수 */
export const countPlays = (items: IPlayItem[]): Record<TPlayFilter, number> => {
  const counts: Record<TPlayFilter, number> = { all: items.length, movie: 0, series: 0, show: 0, exhibition: 0 };
  for (const item of items) counts[item.category]++;
  return counts;
};

/** today와 같은 해에 본 것의 수 */
export const countThisYear = (items: IPlayItem[], today: string) => items.filter(item => item.seenOn?.slice(0, 4) === today.slice(0, 4)).length;

/** 지도에서 거르는 기준. seen은 본 것, unseen은 볼 것이다 */
export const PLAY_SEEN_FILTERS = ["seen", "unseen"] as const;

export type TPlaySeenFilter = (typeof PLAY_SEEN_FILTERS)[number];

export const PLAY_SEEN_LABELS: Record<TPlaySeenFilter, string> = { seen: "본 것", unseen: "볼 것" };

/** 고른 기준 중 하나에 맞는 것만 남긴다. 아무것도 안 골랐으면 모두 둔다 */
export const filterPlaysBySeen = <T extends Pick<IPlayItem, "seenOn">>(items: T[], filter: readonly TPlaySeenFilter[]) =>
  filter.length === 0 ? items : items.filter(item => filter.includes(item.seenOn === null ? "unseen" : "seen"));

const statusPhraseOf = (statuses: readonly TPlayStatus[]) => {
  const [isPlanned, isUnplanned, isSeen] = PLAY_STATUSES.map(each => statuses.includes(each));
  if (isPlanned === isUnplanned) return isPlanned === isSeen ? "" : isSeen ? "본" : "볼";
  return `날 ${isPlanned ? "" : "안 "}${isSeen ? "잡았거나 본" : "잡은"}`;
};

/** 걸러 보는 칸의 이름. "볼 것", "날 잡은 영화, 공연", "전시회"처럼 읽힌다 */
export const playFilterLabel = (statuses: readonly TPlayStatus[], categories: readonly TPlayCategory[]) =>
  [statusPhraseOf(statuses), categories.map(id => playCategoryOf(id).label).join(", ") || "것"].filter(Boolean).join(" ");

/** 지도에서 작품 하나가 거르기에 맞는지 */
export const matchesPlaySeenFilter = (item: Pick<IPlayItem, "seenOn">, filter: readonly TPlaySeenFilter[]) => filterPlaysBySeen([item], filter).length > 0;

const isUpcoming = ({ endsOn }: IPlaySchedule, today: string) => endsOn === null || endsOn >= today;

/** 카드에 보일 보러 갈 일정. 날이 정해진 것 가운데 가장 가까운 것이 먼저고, 없으면 반복하는 일정이다 */
export const nextScheduleOf = ({ schedules = [] }: Pick<IPlayItem, "schedules">, today: string) => {
  const upcoming = schedules.filter(schedule => isUpcoming(schedule, today));
  return upcoming.find(schedule => !schedule.repeats) ?? upcoming[0];
};

/** 수정 창의 보러 갈 날 칸에서 바로 고치는 일정. 다가오는 하루짜리 일정이 하나뿐일 때만 있고, 반복하거나 여러 날이거나 여러 개면 일정마다 따로 연다 */
export const editableWatchOf = ({ schedules = [] }: Pick<IPlayItem, "schedules">, today: string) => {
  const [only, another] = schedules.filter(schedule => !schedule.fromSeen && isUpcoming(schedule, today));
  return only && !another && !only.repeats && only.startsOn === only.endsOn ? only : undefined;
};

/** 본 날에 이어진 일정. 본 날로 저절로 생겼거나 사람이 이은 일정이다. 반복하는 일정은 어느 회차인지 몰라서 뺀다 */
const seenScheduleOf = ({ seenOn, schedules = [] }: Pick<IPlayItem, "seenOn" | "schedules">) =>
  seenOn === null ? undefined : schedules.find(({ repeats, startsOn, endsOn }) => !repeats && startsOn <= seenOn && endsOn !== null && endsOn >= seenOn);

/** 수정 창에 보일 이은 일정. 다가오는 것을 모두 보이고, 없으면 마지막으로 지난 것 하나만 보인다 */
export const shownSchedulesOf = ({ schedules = [] }: Pick<IPlayItem, "schedules">, today: string) => {
  const upcoming = schedules.filter(schedule => isUpcoming(schedule, today));
  return upcoming.length > 0 ? upcoming : schedules.slice(-1);
};

/** 수정 창에서 날짜 칸이 보여 주는 일정(main)과 그 밖에 한 줄씩 보일 일정(others). isSeen은 창에서 고른 상태다. 볼 것으로 바꾸면 본 날로 생긴 일정은 지워져서 뺀다 */
export const editorSchedulesOf = (play: Pick<IPlayItem, "seenOn" | "schedules">, isSeen: boolean, today: string) => {
  const main = isSeen ? seenScheduleOf(play) : editableWatchOf(play, today);
  return { main, others: shownSchedulesOf(play, today).filter(schedule => schedule.id !== main?.id && (isSeen || !schedule.fromSeen)) };
};

/** 이 일정을 작품의 수정 창에서 고칠 수 있는지. 본 날로 저절로 생긴 일정이거나 수정 창에 보이는 일정이다 */
export const isEditedInPlay = (play: Pick<IPlayItem, "schedules">, scheduleId: string, today: string) =>
  [...(play.schedules ?? []).filter(schedule => schedule.fromSeen), ...shownSchedulesOf(play, today)].some(schedule => schedule.id === scheduleId);

/** 본 날과 시각을 적을 때 채워 둘 값. 이은 일정이 오늘이나 그 전에 있었으면 가장 최근 것을 따르고, 없으면 오늘이고 시각은 비운다 */
export const defaultSeenOf = ({ schedules = [] }: Pick<IPlayItem, "schedules">, today: string) => {
  const last = schedules.findLast(schedule => !schedule.repeats && schedule.startsOn <= today);
  return { day: last?.startsOn ?? today, time: last?.startTime ?? "" };
};

/** 볼 것에 보러 갈 날을 정하면 같이 등록하는 일정. time이 비어 있으면 종일 일정이다 */
export const watchScheduleOf = ({ id, title, place = null }: Pick<IPlayItem, "id" | "title" | "place">, day: string, time: string): IScheduleInput => ({
  title,
  startsOn: day,
  endsOn: day,
  startTime: time,
  endTime: "",
  places: place ? [place] : [],
  memo: "",
  together: true,
  remindMinutes: null,
  repeat: null,
  playId: id,
});

/** 보러 갈 일정이 따라가는 작품의 값과 수정 창에 적은 보러 갈 날. time이 비어 있으면 종일이다 */
interface IWatchPlan extends Pick<IPlayItem, "title" | "place"> {
  day: string;
  time: string;
}

/**
 * 수정 창에서 바꾼 것(before와 after가 다른 것)만 이은 일정에 옮긴다. 옮길 것이 없으면 undefined다.
 * 일정 이름과 장소는 고치기 전 작품과 같을 때만 따라 바꿔서, 캘린더에서 따로 고친 이름과 장소는 그대로 둔다
 */
export const movedWatchOf = (schedule: IScheduleInput, before: IWatchPlan, after: IWatchPlan): IScheduleInput | undefined => {
  let next = schedule;
  if (after.day !== before.day) next = { ...next, ...moveStartsOn(next, after.day) };
  if (after.time !== before.time) {
    const isAllDay = after.time === "";
    const wasAllDay = next.startTime === "";
    const clocks = isAllDay || wasAllDay ? { startTime: after.time, endTime: "" } : moveStartTime(next, after.time).patch;
    // 종일과 시간 일정은 고를 수 있는 알림이 달라서, 오갈 때는 알림을 새로 채운다.
    const remindMinutes = next.remindMinutes === null || isAllDay === wasAllDay ? next.remindMinutes : defaultRemindOf({ ...next, ...clocks }, isAllDay);
    next = { ...next, ...clocks, remindMinutes };
  }
  if (after.title !== before.title && schedule.title === before.title) next = { ...next, title: after.title };
  const [placeBefore, placeAfter] = [before, after].map(({ place }) => (place ? [place] : [])) as [IScheduleInput["places"], IScheduleInput["places"]];
  const isSameList = (a: IScheduleInput["places"], b: IScheduleInput["places"]) => a.length === b.length && a.every((place, index) => isSameSpot(place, b[index]!));
  if (!isSameList(placeBefore, placeAfter) && isSameList(schedule.places, placeBefore)) next = { ...next, places: placeAfter };
  return next === schedule ? undefined : next;
};

export const countSeen = (items: IPlayItem[]) => items.filter(item => item.seenOn !== null).length;

/** 위쪽 카드에 적는 한 줄. 새해 첫날처럼 올해 본 것이 아직 없으면 0개라고 적지 않고 뺀다 */
export const playsCaption = (items: IPlayItem[], today: string) => {
  const left = items.length - countSeen(items);
  const thisYear = countThisYear(items, today);
  if (left === 0) return thisYear === 0 ? "볼 것을 모두 봤어요. 새로 추가해 볼까요?" : `올해는 ${thisYear}개를 같이 봤어요.`;
  return `${thisYear === 0 ? "" : `올해는 ${thisYear}개를 같이 봤고, `}볼 것이 ${left}개 남았어요.`;
};

const NEW_PLAY_SEEN_KEY = "tod.newPlaySeen";

/** 새 항목을 "본 것"으로 열지. 이 기기에서 마지막으로 추가한 항목을 따르고, 아직 추가한 적이 없으면 "본 것"으로 연다 */
export const lastNewPlaySeen = (userId: string) => storage.get(ownKeyOf(NEW_PLAY_SEEN_KEY, userId)) !== "false";

export const rememberNewPlaySeen = (userId: string, seen: boolean) => storage.set(ownKeyOf(NEW_PLAY_SEEN_KEY, userId), String(seen));

/** 서버의 cleanPlayTitle처럼 앞뒤와 사이의 공백을 한 칸으로 줄인다 */
export const cleanPlayTitle = (title: string) => title.trim().split(/\s+/).join(" ");

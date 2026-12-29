import { addDays, reminderAt, weekdayOf } from "@/shared/lib/dates";
import type { ISchedule, ISchedulePlace, IScheduleInput } from "./api";

// 서버 schedule_places.go의 schedulePlacesMax, core.LocationLabelMaxRunes와 같아야 한다.
export const PLACES_MAX = 10;
export const PLACE_LABEL_MAX = 100;

/** 서버에서 받은 일정을 폼에서 고칠 값으로 바꾼다. 반복하는 일정은 회차의 날짜가 아니라 첫 회차의 날짜로 고친다 */
export const toScheduleInput = (s: ISchedule): IScheduleInput => ({
  title: s.title,
  startsOn: s.repeat?.startsOn ?? s.startsOn,
  endsOn: s.repeat?.endsOn ?? s.endsOn,
  startTime: s.startTime ?? "",
  endTime: s.endTime ?? "",
  places: s.places ?? [],
  memo: s.memo,
  together: s.together,
  ownerId: s.authorId,
  remindMinutes: s.remindMinutes,
  repeat: s.repeat ? { unit: s.repeat.unit, weekdays: s.repeat.weekdays, until: s.repeat.until } : null,
  playId: s.playId ?? "",
});

const DAY_MINUTES = 24 * 60;
const minutesOf = (clock: string) => {
  const [h = 0, m = 0] = clock.split(":").map(Number);
  return h * 60 + m;
};
const clockOf = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

const DAY_MS = 86_400_000;

/** from에서 to까지 며칠인지. to가 앞이면 음수다 */
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

/** 매주 반복은 첫 회차의 요일을 늘 넣고 일요일부터 순서대로 둔다 */
export const weekdaysWith = (weekdays: number[], startsOn: string) =>
  [...new Set(startsOn ? [...weekdays, weekdayOf(startsOn)] : weekdays)].sort((a, b) => a - b);

/** 하루 종일을 끌 때 채워 두는 시각. 오늘이면 다음 정시부터, 아니면 저녁 7시부터 한 시간이다. 끝이 자정을 넘기면 끝 시각은 비운다 */
export const defaultClocksOf = (startsOn: string, { today, clock }: { today: string; clock: string }) => {
  const hour = startsOn === today ? Math.min(Number(clock.slice(0, 2)) + 1, 23) : 19;
  return { startTime: clockOf(hour * 60), endTime: hour < 23 ? clockOf((hour + 1) * 60) : "" };
};

/**
 * 하루 안의 일정이면 시작 시각을 옮길 때 길이를 지켜 끝 시각도 옮긴다. 자정을 넘기면 끝 시각을 비우고 그 길이를 lostMinutes로 돌려준다.
 * 다음에 옮길 때 다시 넘기면 끝 시각을 원래 길이로 되살린다. 시각 휠을 돌리다 밤 11시를 잠깐 지나도 끝 시각이 사라지지 않게 한다
 */
export const moveStartTime = (form: IScheduleInput, next: string, lostMinutes?: number): { patch: Partial<IScheduleInput>; lostMinutes?: number } => {
  if (!next || !form.startTime || form.startsOn !== form.endsOn) return { patch: { startTime: next }, lostMinutes };
  const length = form.endTime ? minutesOf(form.endTime) - minutesOf(form.startTime) : lostMinutes;
  if (length === undefined) return { patch: { startTime: next } };
  if (length <= 0) return { patch: { startTime: next, endTime: "" } };
  const end = minutesOf(next) + length;
  return end < DAY_MINUTES ? { patch: { startTime: next, endTime: clockOf(end) } } : { patch: { startTime: next, endTime: "" }, lostMinutes: length };
};

/**
 * 시작하는 날을 옮기면 끝나는 날도 같은 날수만큼 옮겨 일정 길이를 지킨다. 반복 규칙도 맞춰서 매주 반복은 첫 회차의 요일을 새 요일로 바꾸고,
 * 반복이 끝나는 날이 새 시작보다 앞서면 시작 날로 당긴다
 */
export const moveStartsOn = (form: IScheduleInput, next: string): Partial<IScheduleInput> => {
  if (!next) return { startsOn: next };
  // 시작 날을 지웠다가 다시 고른 때처럼 옮긴 거리를 모르면 끝 날이 앞서지 않게만 맞춘다.
  const endsOn = form.startsOn && form.endsOn ? addDays(form.endsOn, daysBetween(form.startsOn, next)) : form.endsOn < next ? next : form.endsOn;
  const patch: Partial<IScheduleInput> = { startsOn: next, endsOn };
  if (!form.repeat) return patch;
  const kept = form.startsOn ? form.repeat.weekdays.filter(weekday => weekday !== weekdayOf(form.startsOn)) : form.repeat.weekdays;
  return {
    ...patch,
    repeat: {
      ...form.repeat,
      weekdays: form.repeat.unit === "week" ? weekdaysWith(kept, next) : [],
      until: form.repeat.until !== null && form.repeat.until < next ? next : form.repeat.until,
    },
  };
};

// 새로 반복할 때 반복이 끝나는 날에 채워 두는 날짜. 첫 회차에서 한 해 뒤다.
const NEW_REPEAT_DAYS = 365;

const laterOf = (a: string, b: string) => (a > b ? a : b);

/**
 * 반복 끝에서 "날짜 정하기"를 고르면 채워 두는 날. openedOn은 이미 반복하던 일정을 고칠 때 지금 연 회차의 날짜다.
 * 이어 온 반복을 그만두려는 사람이 그대로 저장해도 지난 회차가 사라지지 않게 오늘보다 앞선 날은 채우지 않는다
 */
export const defaultUntilOf = ({ startsOn, openedOn, today }: { startsOn: string; openedOn?: string; today: string }) =>
  laterOf(today, openedOn ? laterOf(openedOn, startsOn) : addDays(startsOn, NEW_REPEAT_DAYS));

/** 지난 회차를 남기고 오늘부터 그만둘 수 있는 반복인지. 지난 회차가 없으면 지우는 것과 같고, 이미 끝난 반복은 그만둘 것이 없다 */
export const canStopRepeat = ({ startsOn, until }: Pick<NonNullable<ISchedule["repeat"]>, "startsOn" | "until">, today: string) =>
  startsOn < today && (until === null || until >= today);

/** 반복을 오늘부터 그만두게 고친 일정. 어제까지 시작한 회차는 남는다 */
export const stoppedToday = (input: IScheduleInput, today: string): IScheduleInput => ({
  ...input,
  repeat: input.repeat && { ...input.repeat, until: addDays(today, -1) },
});

/** 종일 일정을 언제 알릴지. 시작하는 날이나 그 전날의 시각("HH:MM")이다 */
export interface IAllDayRemind {
  isDayBefore: boolean;
  clock: string;
}

/** 종일 일정의 remindMinutes(시작하는 날 0시보다 몇 분 먼저. 0 이하면 그날 안의 시각)를 고르는 칸의 값으로 바꾼다 */
export const allDayRemindOf = (remindMinutes: number): IAllDayRemind => {
  const isDayBefore = remindMinutes > 0;
  return { isDayBefore, clock: clockOf((isDayBefore ? DAY_MINUTES : 0) - remindMinutes) };
};

export const allDayRemindMinutes = ({ isDayBefore, clock }: IAllDayRemind) => (isDayBefore ? DAY_MINUTES : 0) - minutesOf(clock);

// 종일 일정 알림을 처음 켤 때의 시각. 0시로 두면 자는 동안 알림이 가고, 오늘 일정은 저장하자마자 지난 알림이 된다.
export const ALL_DAY_REMIND_DEFAULT = -9 * 60;

// 시각이 있는 일정 알림을 처음 켤 때는 만나러 나갈 준비를 할 수 있게 한 시간 전으로 둔다.
const TIMED_REMIND_DEFAULT = 60;

/** 알림을 처음 켜거나 종일과 시간 일정을 오갈 때의 알림. 둘은 고를 수 있는 알림이 다르다. 한 시간 전이 이미 지난 일정은 정각으로 둔다 */
export const defaultRemindOf = (when: Pick<IScheduleInput, "startsOn" | "startTime" | "repeat">, isAllDay: boolean, now = Date.now()) => {
  if (isAllDay) return ALL_DAY_REMIND_DEFAULT;
  const remindAt = reminderAt(when.startsOn, when.startTime, TIMED_REMIND_DEFAULT);
  return when.repeat || (remindAt !== undefined && remindAt > now) ? TIMED_REMIND_DEFAULT : 0;
};

/** 날짜와 시각이 앞뒤가 맞지 않으면 그 이유. 서버 cleanSchedule과 같은 규칙이라, 등록 버튼을 막고 시각 칸 아래에 보여 준다 */
export const whenProblemOf = (form: Pick<IScheduleInput, "startsOn" | "endsOn" | "startTime" | "endTime">, isAllDay: boolean) => {
  if (form.startsOn && form.endsOn && form.endsOn < form.startsOn) return "끝나는 날이 시작하는 날보다 앞서요.";
  if (isAllDay || !form.startTime || !form.endTime || form.startsOn !== form.endsOn) return undefined;
  if (minutesOf(form.endTime) <= minutesOf(form.startTime)) return "끝나는 시각이 시작하는 시각보다 늦어야 해요. 밤을 넘기면 끝나는 날을 다음 날로 바꿔 주세요.";
  return undefined;
};

export const isSameSpot = (a: ISchedulePlace, b: ISchedulePlace) => a.label === b.label && a.lat === b.lat && a.lng === b.lng;

/** 찾지 못해 글로만 적은 장소 */
export const writtenPlace = (text: string): ISchedulePlace => ({ label: text.trim().slice(0, PLACE_LABEL_MAX), address: "", lat: null, lng: null });

/**
 * 장소 검색칸에 적어 두고 고르지 않은 글이 있으면 글로 적은 장소로 붙인다. 찾기를 누르지 않고 등록해도 적은 장소가 빠지지 않게 한다.
 * 같은 이름을 이미 글로 적었거나 장소가 꽉 찼으면 그대로 둔다
 */
export const withPendingPlace = (places: ISchedulePlace[], pending: string) => {
  const place = writtenPlace(pending);
  if (!place.label || places.length >= PLACES_MAX || places.some(each => each.label === place.label && each.lat === null)) return places;
  return [...places, place];
};

/**
 * 저장한 뒤 캘린더가 옮겨 갈 날. 새 일정이거나 반복하지 않는 일정의 시작 날을 바꿨을 때만 옮긴다.
 * 반복하는 일정은 저장한 값이 첫 회차라서, 옮기면 보던 회차에서 멀리 떨어진 날로 가 버린다
 */
export const dayAfterSave = (initial: { id?: string; startsOn: string }, saved: Pick<ISchedule, "startsOn" | "repeat">) => {
  if (!initial.id) return saved.startsOn;
  return !saved.repeat && saved.startsOn !== initial.startsOn ? saved.startsOn : undefined;
};

/** 일정 폼 초안. 새 일정은 하나만 두고 고치는 일정은 일정마다 둔다 */
/** 휴대폰 캘린더에서 옮기는 일정의 초안. 쓰다 만 새 일정이 옮길 일정을 가리지 않게 나눠 둔다 */
export const MOVED_DRAFT_KEY = "schedule-moved";

export const scheduleDraftKey = (id?: string) => (id ? `schedule-edit.${id}` : "schedule-new");

export interface IScheduleDraft {
  form: IScheduleInput;
  isAllDay: boolean;
  /** 고치는 일정이면 고치기 시작한 때의 값. 다시 열었을 때 그 사이 일정이 바뀌었는지와 내가 손댄 칸을 이 값으로 가린다. 예전 초안에는 없다 */
  base?: IScheduleInput & { updatedAt?: string };
}

/** 깨졌거나 예전 모양인 초안은 없는 것으로 본다 */
export const parseScheduleDraft = (raw: string): IScheduleDraft | undefined => {
  try {
    const value = JSON.parse(raw) as Partial<IScheduleDraft> | null;
    const form = value?.form;
    if (!form || typeof value.isAllDay !== "boolean" || typeof form.title !== "string" || typeof form.startsOn !== "string" || !Array.isArray(form.places)) {
      return undefined;
    }
    return { form, isAllDay: value.isAllDay, ...(typeof value.base?.updatedAt === "string" && { base: value.base }) };
  } catch {
    return undefined;
  }
};

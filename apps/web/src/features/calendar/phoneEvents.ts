import { addDays, koreanClock, koreanDayOf } from "@/shared/lib/dates";
import type { INativeCalendarEvent, IPhoneCalendar, TNativeEventWhen } from "@/shared/lib/nativeApp";
import type { ISchedule, IScheduleInput } from "./api";
import { PLACE_LABEL_MAX } from "./scheduleForm";

/** 휴대폰 캘린더에서 읽어 겹쳐 보이는 일정. 이 화면에만 있고 서버로 보내지 않는다. 반복하는 일정은 회차마다 한 건이다 */
export interface IPhoneEvent {
  id: string;
  title: string;
  location: string;
  /** 메모와 URL을 읽지 못하는 예전 앱에서는 undefined다 */
  memo?: string;
  url?: string;
  startsOn: string;
  endsOn: string;
  /** 종일이면 null이다. 한국 시간이다 */
  startTime: string | null;
  endTime: string | null;
  calendarTitle: string;
  color: string;
  /** 여기서 고치고 지울 수 있는지. 읽기 전용 캘린더와 초대받은 일정은 false다 */
  isEditable: boolean;
  isRepeating: boolean;
  /** 일정의 길이(밀리초). 종일이면 0이다 */
  lengthMs: number;
  /** 이 기기에서 우선순위로 올린 일정인지. 읽을 때는 비어 있고 markPhonePriority가 붙인다 */
  isPriority?: boolean;
}

// 서버 schedules.go가 .ics와 구독에 넣는 UID의 끝. 우리 일정을 구독하는 휴대폰에서 같은 일정이 두 번 보이지 않게 거른다.
const OWN_UID = "@thread-of-destiny";

// 일정 폼의 제목 칸과 같다.
const TITLE_MAX = 50;

const spanOf = (event: INativeCalendarEvent): Pick<IPhoneEvent, "startsOn" | "endsOn" | "startTime" | "endTime"> => {
  if (event.isAllDay) return { startsOn: event.startsOn, endsOn: event.endsOn, startTime: null, endTime: null };
  const start = new Date(event.startAt);
  const end = new Date(event.endAt);
  const startsOn = koreanDayOf(start.toISOString());
  const startTime = koreanClock(start);
  if (end <= start) return { startsOn, endsOn: startsOn, startTime, endTime: null };
  const endDay = koreanDayOf(end.toISOString());
  const endTime = koreanClock(end);
  // 자정에 끝나는 일정이 다음 날 칸에도 보이지 않게 전날까지로 본다.
  return endTime === "00:00" ? { startsOn, endsOn: addDays(endDay, -1), startTime, endTime: null } : { startsOn, endsOn: endDay, startTime, endTime };
};

/** 앱이 준 일정을 한국 날짜로 바꾸고, 기간 밖의 것과 우리 앱에서 내보낸 일정을 뺀다 */
export const phoneEventsOf = (
  events: readonly INativeCalendarEvent[],
  calendars: readonly IPhoneCalendar[],
  { from, to }: { from: string; to: string },
): IPhoneEvent[] => {
  const calendarOf = new Map(calendars.map(calendar => [calendar.id, calendar]));
  return events
    .filter(event => !event.uid.endsWith(OWN_UID))
    .map(event => {
      const calendar = calendarOf.get(event.calendarId);
      return {
        id: event.id,
        title: event.title.trim() || "제목 없는 일정",
        location: event.location.replace(/\s+/g, " ").trim(),
        // 입력칸이 줄바꿈을 \n으로 맞춰서, 다른 앱이 넣은 \r\n을 고친 것으로 보지 않게 먼저 맞춘다.
        memo: event.memo?.replace(/\r\n?/g, "\n").trim(),
        url: event.url?.trim(),
        calendarTitle: calendar?.title ?? "",
        color: calendar?.color ?? "var(--color-muted)",
        isEditable: event.isEditable ?? false,
        isRepeating: event.isRepeating ?? false,
        lengthMs: event.isAllDay ? 0 : Math.max(0, event.endAt - event.startAt),
        ...spanOf(event),
      };
    })
    .filter(event => event.startsOn <= to && from <= event.endsOn)
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn) || (a.startTime ?? "").localeCompare(b.startTime ?? ""));
};

type TNewPhoneEvent = Pick<INativeCalendarEvent, "calendarId" | "title"> & TNativeEventWhen;

const startsTogether = (a: TNativeEventWhen, b: TNativeEventWhen) => {
  if (a.isAllDay || b.isAllDay) return a.isAllDay && b.isAllDay && a.startsOn === b.startsOn;
  // 휴대폰 캘린더는 초 아래를 버리기도 한다.
  return Math.abs(a.startAt - b.startAt) < 1000;
};

/** 휴대폰 캘린더에서 읽은 일정 가운데 방금 추가한 것의 id. 앱이 추가한 일정의 id를 돌려주지 않아서 캘린더와 제목, 시작하는 때가 같은 것으로 찾는다 */
export const idsOfCreated = (listed: readonly INativeCalendarEvent[], created: readonly TNewPhoneEvent[]) =>
  listed
    .filter(event => created.some(made => made.calendarId === event.calendarId && made.title.trim() === event.title.trim() && startsTogether(made, event)))
    .map(event => event.id);

/** 추가한 일정을 다시 읽을 기간. 하나도 없으면 undefined다 */
export const daysOfCreated = (created: readonly TNewPhoneEvent[]) => {
  const days = created.map(event => (event.isAllDay ? event.startsOn : koreanDayOf(new Date(event.startAt).toISOString()))).sort();
  const [from, to] = [days[0], days.at(-1)];
  return from && to ? { from, to } : undefined;
};

const titleOf = (title: string) => Array.from(title.trim()).slice(0, TITLE_MAX).join("").trim();

/** 우리 일정으로 옮긴 것은 빼서 두 번 보이지 않게 한다. 어디에도 옮겼다고 적어 두지 않고 제목과 때가 같은 우리 일정이 있는지로 가린다 */
export const withoutMoved = (events: readonly IPhoneEvent[], schedules: readonly ISchedule[]) => {
  const keyOf = (s: Pick<ISchedule, "title" | "startsOn" | "startTime">) => `${s.startsOn} ${s.startTime ?? ""} ${titleOf(s.title)}`;
  const ours = new Set(schedules.map(keyOf));
  return events.filter(event => !ours.has(keyOf(event)));
};

/** 새 일정 폼에 채울 값. 상대에게도 보이게 되는 것이라 메모와 URL, 장소에 적힌 회의 링크는 옮기지 않고, 내 일정으로 시작한다 */
export const toMovedInput = (event: IPhoneEvent): Partial<IScheduleInput> => ({
  title: titleOf(event.title),
  startsOn: event.startsOn,
  endsOn: event.endsOn,
  startTime: event.startTime ?? "",
  endTime: event.endTime ?? "",
  places:
    event.location && !/https?:\/\//i.test(event.location)
      ? [{ label: Array.from(event.location).slice(0, PLACE_LABEL_MAX).join(""), address: "", lat: null, lng: null }]
      : [],
  together: false,
});

/** 폰 일정을 일정 폼에 채울 값. 장소와 URL은 폼이 글로 따로 적는다 */
export const toPhoneInput = (event: IPhoneEvent): IScheduleInput => ({
  title: event.title,
  startsOn: event.startsOn,
  endsOn: event.endsOn,
  startTime: event.startTime ?? "",
  endTime: event.endTime ?? "",
  places: [],
  memo: event.memo ?? "",
  together: false,
  remindMinutes: null,
  repeat: null,
  playId: "",
});

const HOUR_MS = 3_600_000;

const koreanTimeOf = (day: string, clock: string) => Date.parse(`${day}T${clock}:00+09:00`);

type TFormWhen = Pick<IScheduleInput, "startsOn" | "endsOn" | "startTime" | "endTime">;

/** 폼에 적은 때를 휴대폰 캘린더에 저장할 값으로 바꾼다. 하루 일정에서 끝 시각을 비우면 lengthMs만큼, 여러 날이면 마지막 날이 끝날 때까지로 본다 */
export const toNativeWhen = (form: TFormWhen, isAllDay: boolean, lengthMs = HOUR_MS): TNativeEventWhen => {
  const endsOn = form.endsOn || form.startsOn;
  if (isAllDay) return { isAllDay, startsOn: form.startsOn, endsOn };
  const startAt = koreanTimeOf(form.startsOn, form.startTime);
  if (form.endTime) return { isAllDay, startAt, endAt: koreanTimeOf(endsOn, form.endTime) };
  return { isAllDay, startAt, endAt: endsOn === form.startsOn ? startAt + lengthMs : koreanTimeOf(addDays(endsOn, 1), "00:00") };
};

/** 적은 주소를 저장할 URL로 바꾼다. 앞의 https://는 빼고 적어도 되고, 주소가 아니면 undefined다 */
export const toEventUrl = (text: string) => {
  const typed = text.trim();
  if (!typed) return "";
  const url = /^([a-z][a-z\d+.-]*:\/\/|mailto:|tel:)/i.test(typed) ? typed : `https://${typed}`;
  return !/\s/.test(url) && URL.canParse(url) ? url : undefined;
};

/** 고친 칸만 고른다. 손대지 않은 장소를 다시 저장하면 휴대폰 캘린더가 붙여 둔 지도 위치가 지워진다 */
export const phoneEventPatch = (event: IPhoneEvent, form: TFormWhen & Pick<IScheduleInput, "title" | "memo">, isAllDay: boolean, { location, url }: { location: string; url: string }) => {
  const isWhenChanged =
    isAllDay !== (event.startTime === null) ||
    form.startsOn !== event.startsOn ||
    (form.endsOn || form.startsOn) !== event.endsOn ||
    (!isAllDay && (form.startTime !== event.startTime || form.endTime !== (event.endTime ?? "")));
  return {
    ...(form.title.trim() !== event.title && { title: form.title.trim() }),
    ...(location.trim() !== event.location && { location: location.trim() }),
    ...(event.memo !== undefined && form.memo.trim() !== event.memo && { memo: form.memo.trim() }),
    ...(event.url !== undefined && url.trim() !== event.url && { url: toEventUrl(url) }),
    ...(isWhenChanged && toNativeWhen(form, isAllDay, event.startTime === null ? undefined : event.lengthMs)),
  };
};

type THeldEvent = { kind: "move" | "edit"; event: IPhoneEvent };

let held: THeldEvent | undefined;

/** 옮기거나 고칠 폰 일정을 일정 화면에 넘긴다. 일정의 내용이 주소나 저장소에 남지 않게 메모리에만 둔다 */
export const holdPhoneEvent = (next: THeldEvent) => {
  held = next;
};

export const heldPhoneEvent = () => held;

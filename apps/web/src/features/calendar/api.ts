import { request } from "@/shared/api/client";
import type { IGift } from "@/features/gifts/api";
import type { IPlace } from "@/shared/api/types";

export type TRepeatUnit = "day" | "week" | "month" | "year";

/** 일정의 반복 규칙. 회차를 따로 고치거나 지울 수는 없어서, 고치고 지우면 모든 회차가 함께 바뀐다 */
export interface IScheduleRepeat {
  unit: TRepeatUnit;
  /** 매주일 때 반복하는 요일. 0이 일요일이고 첫 회차의 요일은 늘 들어 있다. 다른 주기에서는 비어 있다 */
  weekdays: number[];
  /** 이날까지 시작하는 회차만 있다(YYYY-MM-DD). null이면 끝없이 반복한다 */
  until: string | null;
}

export interface IScheduleInput {
  title: string;
  startsOn: string;
  /** 비우면 시작일과 같은 날 */
  endsOn: string;
  /** HH:MM. 둘 다 비우면 종일 일정이다 */
  startTime: string;
  endTime: string;
  location: string;
  /** 장소 칸에서 장소 검색으로 고른 곳. 글로만 적었으면 null이고, 지도가 이 자리에 일정을 띄운다 */
  place: IPlace | null;
  memo: string;
  /** 둘이 만나는 일정처럼 두 사람 모두의 일정이면 true. 아니면 등록한 사람의 일정이다 */
  together: boolean;
  /**
   * 시작보다 몇 분 먼저 일정 주인에게 알릴지. null이면 알리지 않는다.
   * 종일 일정은 그날 0시 기준이라 0 이하로 그날 안의 시각을 뜻한다(-540은 오전 9시)
   */
  remindMinutes: number | null;
  /** null이면 한 번뿐인 일정이다. 반복하면 startsOn과 endsOn이 첫 회차의 날짜다 */
  repeat: IScheduleRepeat | null;
}

export interface ISchedule {
  id: string;
  authorId: string;
  title: string;
  startsOn: string;
  endsOn: string;
  startTime: string | null;
  endTime: string | null;
  location: string;
  /** 예전 서버는 보내지 않는다 */
  place?: IPlace | null;
  /** 지도에서 뽑은 일정. 장소는 남아 있고 지도에만 안 보인다. 예전 서버는 보내지 않는다 */
  mapHidden?: boolean;
  memo: string;
  together: boolean;
  remindMinutes: number | null;
  /**
   * 반복하는 일정이면 목록에 회차마다 한 건씩 같은 id로 오고, startsOn과 endsOn은 그 회차의 날짜다.
   * 첫 회차의 날짜는 repeat.startsOn, repeat.endsOn에 있다. 예전 서버는 보내지 않는다
   */
  repeat?: (IScheduleRepeat & { startsOn: string; endsOn: string }) | null;
  createdAt: string;
  updatedAt: string;
}

/** 사귄 날에서 계산한 100일 단위 기념일과 n주년, 등록한 생일 */
export interface IAnniversary {
  day: string;
  title: string;
  key: string;
}

/** 공휴일이나 어드민이 고른 기념일, 잡절. 캘린더 화면에만 보이고 ics 내려받기와 구독에는 들어가지 않는다. 하루에 둘이 겹치면 두 건으로 온다 */
export interface IHoliday {
  day: string;
  name: string;
}

/** from과 to 사이에 걸친 일정과 기념일. 둘 다 포함한다. holidays와 specialDays는 예전 서버가 보내지 않는다 */
export const listSchedules = (from: string, to: string) =>
  request<{ schedules: ISchedule[]; anniversaries: IAnniversary[]; gifts?: IGift[]; holidays?: IHoliday[]; specialDays?: IHoliday[] }>(
    `/api/schedules?from=${from}&to=${to}`,
  );

/** 장소 검색으로 장소를 고른 일정 전부. 반복하는 일정도 한 건이고 날짜는 첫 회차다 */
export const listSchedulePlaces = () => request<{ schedules: ISchedule[] }>("/api/schedules/places");

export const createSchedule = (input: IScheduleInput) => request<ISchedule>("/api/schedules", { method: "POST", body: JSON.stringify(input) });

/** baseUpdatedAt은 고치기 시작할 때의 값이다. 그 사이 상대가 고쳤으면 서버가 409로 막는다 */
export const updateSchedule = (id: string, input: IScheduleInput, baseUpdatedAt?: string) =>
  request<ISchedule>(`/api/schedules/${id}`, { method: "PUT", body: JSON.stringify({ ...input, baseUpdatedAt }) });

/** 지도에서 뽑은 일정을 다시 띄운다 */
export const showScheduleOnMap = (id: string) => request<void>(`/api/schedules/${id}/shown`, { method: "PUT" });

export const deleteSchedule = (id: string) => request<void>(`/api/schedules/${id}`, { method: "DELETE" });

/** 몇 분만 열리는 ics 내려받기 주소. scheduleId를 빼면 일정 전체와 기념일이다 */
export const getScheduleDownloadLink = (scheduleId?: string) =>
  request<{ url: string }>("/api/schedules/download-link", { method: "POST", body: JSON.stringify({ scheduleId: scheduleId ?? "" }) });

/** 캘린더 앱 구독 주소. 만들지 않았으면 null */
export const getCalendarFeed = () => request<{ url: string | null }>("/api/schedules/feed");

/** 새로 만들면 앞의 주소는 막힌다 */
export const renewCalendarFeed = () => request<{ url: string }>("/api/schedules/feed", { method: "POST" });

export const deleteCalendarFeed = () => request<{ url: null }>("/api/schedules/feed", { method: "DELETE" });

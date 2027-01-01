import { request } from "@/shared/api/client";
import type { IGift } from "@/features/gifts/api";

export type TRepeatUnit = "day" | "week" | "month" | "year";

/** 일정의 반복 규칙. 회차를 따로 고치거나 지울 수는 없어서, 고치고 지우면 모든 회차가 함께 바뀐다 */
export interface IScheduleRepeat {
  unit: TRepeatUnit;
  /** 매주일 때 반복하는 요일. 0이 일요일이고 첫 회차의 요일은 늘 들어 있다. 다른 주기에서는 비어 있다 */
  weekdays: number[];
  /** 이날까지 시작하는 회차만 있다(YYYY-MM-DD). null이면 끝없이 반복한다 */
  until: string | null;
}

/** 일정의 장소 하나. 장소 검색으로 고른 곳이면 좌표가 있고, 찾지 못해 글로만 적은 곳이면 lat과 lng이 null이라 지도에 띄우지 않는다 */
export interface ISchedulePlace {
  /** 저장한 장소에만 있다 */
  id?: string;
  label: string;
  address: string;
  lat: number | null;
  lng: number | null;
  /** 지도에서 뽑은 장소. 장소는 남아 있고 지도에만 안 보인다 */
  mapHidden?: boolean;
}

/** 누구의 일정인지. together는 두 사람 모두의 일정이다 */
export type TScheduleOwner = "together" | "mine" | "partner";

export interface IScheduleInput {
  title: string;
  startsOn: string;
  /** 비우면 시작일과 같은 날 */
  endsOn: string;
  /** HH:MM. 둘 다 비우면 종일 일정이다 */
  startTime: string;
  endTime: string;
  /** 장소 칸에 적은 순서대로다. 지도가 좌표 있는 장소마다 일정을 띄운다 */
  places: ISchedulePlace[];
  memo: string;
  /** 둘이 만나는 일정처럼 두 사람 모두의 일정이면 true. 아니면 ownerId의 일정이다 */
  together: boolean;
  /** 누구의 일정인지. 비우면 새 일정은 등록하는 사람, 고칠 때는 원래 주인이다. 함께하는 일정이면 서버가 보지 않는다 */
  ownerId?: string;
  /**
   * 시작보다 몇 분 먼저 일정 주인에게 알릴지. null이면 알리지 않는다.
   * 종일 일정은 그날 0시 기준이라 0 이하로 그날 안의 시각을 뜻한다(-540은 오전 9시)
   */
  remindMinutes: number | null;
  /** null이면 한 번뿐인 일정이다. 반복하면 startsOn과 endsOn이 첫 회차의 날짜다 */
  repeat: IScheduleRepeat | null;
  /** 보러 갈 놀도감 작품. 빈 문자열이면 이은 것을 풀고, 안 보내면 고칠 때 이은 것을 그대로 둔다 */
  playId?: string;
  /** 우선순위로 올릴지. 안 보내면 새 일정은 올리지 않고, 고칠 때는 그대로 둔다 */
  priority?: boolean;
}

export interface ISchedule {
  id: string;
  /** 일정 주인. 함께하는 일정이면 주인을 따로 보지 않는다 */
  authorId: string;
  /** 등록한 사람이 authorId와 다를 때만 있다 */
  registeredBy?: string | null;
  title: string;
  startsOn: string;
  endsOn: string;
  startTime: string | null;
  endTime: string | null;
  /** places의 이름을 이어 쓴 글 */
  location: string;
  places: ISchedulePlace[];
  memo: string;
  together: boolean;
  remindMinutes: number | null;
  /**
   * 반복하는 일정이면 목록에 회차마다 한 건씩 같은 id로 오고, startsOn과 endsOn은 그 회차의 날짜다.
   * 첫 회차의 날짜는 repeat.startsOn, repeat.endsOn에 있다. 예전 서버는 보내지 않는다
   */
  repeat?: (IScheduleRepeat & { startsOn: string; endsOn: string }) | null;
  /** 보러 갈 놀도감 작품. 예전 서버는 보내지 않는다 */
  playId?: string | null;
  /** 놀도감에 본 날을 적어서 저절로 생긴 일정. 앞으로 할 일이 아니라 이미 본 기록이다. 예전 서버는 보내지 않는다 */
  fromSeen?: boolean;
  /** 우선순위로 올린 일정. 달력 칸에서 다른 일정보다 윗줄에 놓는다. 두 사람이 같이 보는 값이고, 예전 서버는 보내지 않는다 */
  priority?: boolean;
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

/** 장소 검색으로 고른 장소가 하나라도 있는 일정 전부. 반복하는 일정도 한 건이고 날짜는 첫 회차다 */
export const listSchedulePlaces = () => request<{ schedules: ISchedule[] }>("/api/schedules/places");

/** 서버가 찾은 것 한 줄. 일정과 기념일 가운데 하나만 있다 */
export interface IScheduleHit {
  /** 반복하는 일정도 한 건이고, startsOn과 endsOn은 오늘에서 가장 가까운 회차의 날짜다 */
  schedule?: ISchedule;
  anniversary?: IAnniversary;
}

export interface IScheduleHitPage {
  hits: IScheduleHit[];
  /** 이어 받을 자리. 더 없으면 null이다 */
  nextOffset: number | null;
  /** 지난 것을 가른 날(YYYY-MM-DD) */
  today: string;
}

/** 지난 것까지 모든 일정을 이름, 장소, 메모로, 기념일을 이름으로 찾는다. 오늘부터 가까운 순으로 오고 그 뒤에 지난 것이 최근 순으로 온다 */
export const searchSchedules = (q: string, offset: number, signal?: AbortSignal) =>
  request<IScheduleHitPage>(`/api/schedules/search?q=${encodeURIComponent(q)}&offset=${offset}`, { signal });

/** 반복하는 일정이면 startsOn과 endsOn이 첫 회차의 날짜다 */
export const getSchedule = (id: string) => request<ISchedule>(`/api/schedules/${id}`);

export const createSchedule = (input: IScheduleInput) => request<ISchedule>("/api/schedules", { method: "POST", body: JSON.stringify(input) });

/** baseUpdatedAt은 고치기 시작할 때의 값이다. 그 사이 상대가 고쳤으면 서버가 409로 막는다 */
export const updateSchedule = (id: string, input: IScheduleInput, baseUpdatedAt?: string) =>
  request<ISchedule>(`/api/schedules/${id}`, { method: "PUT", body: JSON.stringify({ ...input, baseUpdatedAt }) });

/** 지도에서 뽑은 일정 장소를 다시 띄운다. id는 일정이 아니라 장소의 id다 */
export const showSchedulePlaceOnMap = (placeId: string) => request<void>(`/api/schedule-places/${placeId}/shown`, { method: "PUT" });

/** 일정을 우선순위로 올리거나 내린다. 반복하는 일정은 모든 회차가 함께 바뀐다 */
export const setSchedulePriority = (id: string, priority: boolean) => request<void>(`/api/schedules/${id}/priority`, { method: "PUT", body: JSON.stringify({ priority }) });

export const deleteSchedule = (id: string) => request<void>(`/api/schedules/${id}`, { method: "DELETE" });

/** 사진으로 일정 등록에서 AI가 되묻는 것 하나 */
export interface IScanQuestion {
  text: string;
  /** 사진에서 읽은 선택지. 화면은 여기에 직접 적는 칸을 더한다 */
  options: string[];
}

export interface IScanAnswer {
  question: string;
  answer: string;
}

/** 사진에서 읽은 일정 하나. 종일이면 startTime과 endTime이 빈 문자열이다 */
export type TScanDraft = Pick<IScheduleInput, "title" | "startsOn" | "endsOn" | "startTime" | "endTime" | "memo" | "repeat">;

export interface IScanResult {
  /** questions면 답을 받아 다시 보내야 하고, drafts면 미리 보여 줄 초안이 있고, none이면 넣을 일정이 없다 */
  kind: "questions" | "drafts" | "none";
  /** AI가 무엇을 읽었는지, 왜 묻는지 적은 한두 문장 */
  message: string;
  questions: IScanQuestion[];
  /** AI가 짐작한 주인. 캘린더를 미리 골라 두는 데만 쓴다 */
  owner: TScheduleOwner;
  /** 날짜순이다 */
  drafts: TScanDraft[];
  /** 날짜나 시각이 일정 규칙에 맞지 않아 서버가 뺀 초안의 수 */
  dropped: number;
}

/** 슈퍼 프리미엄만 쓴다. 서버는 묻고 답한 것을 기억하지 않아서 사진과 지금까지의 답을 매번 다시 보낸다. image는 base64로 적은 사진이다 */
export const scanSchedules = (input: { image: string; script: string; answers: IScanAnswer[] }) =>
  request<IScanResult>("/api/schedules/scan", { method: "POST", body: JSON.stringify(input) });

/** 슈퍼 프리미엄만 쓴다. 한꺼번에 넣고 상대에게는 알림이 하나만 간다. 하나라도 규칙에 맞지 않으면 아무것도 넣지 않는다 */
export const createSchedules = (schedules: IScheduleInput[]) =>
  request<{ schedules: ISchedule[] }>("/api/schedules/batch", { method: "POST", body: JSON.stringify({ schedules }) }).then(({ schedules: saved }) => saved);

/** 몇 분만 열리는 ics 내려받기 주소. scheduleId를 빼면 일정 전체와 기념일이다 */
export const getScheduleDownloadLink = (scheduleId?: string) =>
  request<{ url: string }>("/api/schedules/download-link", { method: "POST", body: JSON.stringify({ scheduleId: scheduleId ?? "" }) });

/** 캘린더 구독 주소. 만들지 않았으면 url과 feeds가 null이다 */
export interface ICalendarFeeds {
  url: string | null;
  /** 내 일정, 상대 일정, 함께하는 일정을 캘린더 셋으로 나눠 구독하는 주소. 기념일과 생일은 함께하는 쪽에 들어간다. 상대가 없으면 partner가 null이다 */
  feeds: { mine: string; partner: string | null; together: string } | null;
}

export const getCalendarFeed = () => request<ICalendarFeeds>("/api/schedules/feed");

/** 새로 만들면 앞의 주소는 막힌다 */
export const renewCalendarFeed = () => request<ICalendarFeeds>("/api/schedules/feed", { method: "POST" });

export const deleteCalendarFeed = () => request<ICalendarFeeds>("/api/schedules/feed", { method: "DELETE" });

/** tape는 날짜 위에 붙는 마스킹 테이프, fill은 칸 전체에 까는 배경이다 */
export type TDecoKind = "tape" | "fill";

export interface ICalendarDeco {
  id: string;
  kind: TDecoKind;
  /** 무늬 이름. decos.ts의 findDecoStyle이 찾는다 */
  style: string;
  startsOn: string;
  endsOn: string;
  /** 고른 색(#rrggbb)과 불투명도(%). 불투명도는 배경에만 있다. 색이 있으면 style은 무늬 모양이고, 없으면 색까지 정해진 기본 무늬다 */
  color?: string | null;
  opacity?: number | null;
  /** 개인 것이면 주인의 id고 주인에게만 보인다. null이면 두 사람의 공용이다 */
  ownerId: string | null;
}

/** from과 to 사이에 걸친 꾸미기. 붙인 순서대로 온다 */
export const listDecos = (from: string, to: string) => request<{ decos: ICalendarDeco[] }>(`/api/calendar-decos?from=${from}&to=${to}`).then(({ decos }) => decos);

/** 꾸미기 하나를 지우고 남은 조각. 조각이 없으면 통째로 지워진 것이다 */
export interface IDecoCut {
  from: ICalendarDeco;
  pieces: ICalendarDeco[];
}

/** 붙인 것과 자른 것을 한꺼번에 저장한다. 하나라도 실패하면 아무것도 저장되지 않고, 같은 것을 다시 보내도 결과가 같다 */
export const saveDecoChanges = ({ added, cuts }: { added: ICalendarDeco[]; cuts: IDecoCut[] }) =>
  request<void>("/api/calendar-decos/changes", {
    method: "POST",
    body: JSON.stringify({
      added: added.map(({ id, kind, style, startsOn, endsOn, color, opacity, ownerId }) => ({ id, kind, style, startsOn, endsOn, color, opacity, isPrivate: ownerId !== null })),
      cuts: cuts.map(({ from, pieces }) => ({ id: from.id, pieces: pieces.map(({ id, startsOn, endsOn }) => ({ id, startsOn, endsOn })) })),
    }),
  });

export type TFillPattern = "solid" | "grid" | "dot" | "hatch";

/** 배경 하나를 그리는 값. opacity는 불투명도(%)다 */
export interface IFillPaint {
  style: TFillPattern;
  color: string;
  opacity: number;
}

/** 저장해 둔 배경. 두 사람이 같이 쓴다 */
export interface IDecoPreset extends IFillPaint {
  id: string;
  ownerId: string | null;
}

export const listDecoPresets = () => request<{ presets: IDecoPreset[] }>("/api/calendar-deco-presets").then(({ presets }) => presets);

/** 없는 id면 새로 저장한다 */
export const putDecoPreset = (id: string, { style, color, opacity }: IFillPaint) =>
  request<void>(`/api/calendar-deco-presets/${id}`, { method: "PUT", body: JSON.stringify({ style, color, opacity }) });

export const deleteDecoPreset = (id: string) => request<void>(`/api/calendar-deco-presets/${id}`, { method: "DELETE" });

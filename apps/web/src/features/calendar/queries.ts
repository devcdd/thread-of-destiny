import { useEffect, useMemo, useState } from "react";
import { keepPreviousData, queryOptions, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryClient";
import { addDays } from "@/shared/lib/dates";
import { UPCOMING_DAYS } from "@/shared/lib/dday";
import { nativeApp, onNativeEvent } from "@/shared/lib/nativeApp";
import { getCalendarFeed, getSchedule, listDecoPresets, listDecos, listSchedulePlaces, listSchedules, searchSchedules, type ISchedule } from "./api";
import { phoneEventsOf } from "./phoneEvents";

const scheduleOptions = (id: string) =>
  queryOptions({
    queryKey: queryKeys.schedule(id),
    queryFn: () =>
      getSchedule(id).catch((reason: unknown) => {
        if (reason instanceof ApiError && reason.status === 404) return null;
        throw reason;
      }),
  });

/** 일정 하나. 상대가 다른 날로 옮겨도 id로 찾는다. 지워졌으면 null이다 */
export const useSchedule = (id: string) => useQuery(scheduleOptions(id));

/**
 * 고치는 동안 따라가는 최신 일정. 목록에는 보이는 달만 있어서, 상대가 더 먼 날로 옮긴 것도 알 수 있게 id로 받는다.
 * 상대가 지우면 폼이 내려가 쓰던 내용이 사라지지 않게 마지막으로 받은 일정을 남기고 isDeleted를 켠다. opened는 아직 받기 전에 쓸 일정이다
 */
export const useEditedSchedule = (id: string, opened?: ISchedule) => {
  const query = useSchedule(id);
  const [kept, setKept] = useState(query.data ?? opened);
  if (query.data && query.data !== kept) setKept(query.data);
  return { query, schedule: query.data ?? kept, isDeleted: query.data === null };
};

/** 지금 서버에 있는 일정을 한 번 찾는 함수를 준다. 지워졌으면 null이다 */
export const useFindSchedule = () => {
  const client = useQueryClient();
  return (id: string) => client.fetchQuery({ ...scheduleOptions(id), staleTime: 0 });
};

/** 반복하는 일정에서 from부터 except를 뺀 가장 가까운 회차를 찾는 함수를 준다. 서버가 날짜순으로 줘서 처음 나온 것이 가장 가깝다 */
export const useFindNextSchedule = () => {
  const client = useQueryClient();
  return async (id: string, from: string, except?: string) => {
    const to = addDays(from, UPCOMING_DAYS);
    const { schedules } = await client.fetchQuery({ queryKey: queryKeys.schedules(from, to), queryFn: () => listSchedules(from, to) });
    return schedules.find(each => each.id === id && each.startsOn !== except);
  };
};

export const useSchedules = (from: string, to: string, enabled = true) =>
  useQuery({ queryKey: queryKeys.schedules(from, to), queryFn: () => listSchedules(from, to), placeholderData: keepPreviousData, enabled });

/** q가 비어 있으면 찾지 않는다. 찾는 말이 바뀌면 앞의 요청은 끊고, 새 답이 올 때까지 앞의 결과를 isPlaceholderData로 준다 */
export const useScheduleSearch = (q: string) =>
  useInfiniteQuery({
    queryKey: queryKeys.scheduleSearch(q),
    queryFn: ({ pageParam, signal }) => searchSchedules(q, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: page => page.nextOffset ?? undefined,
    placeholderData: keepPreviousData,
    enabled: q !== "",
  });

export const useDecos = (from: string, to: string) => useQuery({ queryKey: queryKeys.decosBetween(from, to), queryFn: () => listDecos(from, to) });

export const useDecoPresets = () => useQuery({ queryKey: queryKeys.decoPresets, queryFn: listDecoPresets });

export const useCalendarFeed = (enabled: boolean) => useQuery({ queryKey: queryKeys.calendarFeed, queryFn: getCalendarFeed, enabled });

/** 지도에 띄울 장소가 붙은 일정 */
export const useSchedulePlaces = (enabled: boolean) =>
  useQuery({ queryKey: queryKeys.schedulePlaces, queryFn: () => listSchedulePlaces().then(({ schedules }) => schedules), enabled });

// 휴대폰 안에서 읽는 것이라 인터넷이 끊겨도 받는다.
const PHONE_OPTIONS = { networkMode: "always" } as const;

/** 휴대폰 캘린더를 읽을 수 있는지. 캘린더를 모르는 앱과 브라우저에서는 null이다. 권한은 휴대폰 설정에서도 바뀌어서 화면으로 돌아올 때마다 다시 묻는다 */
export const usePhoneCalendarStatus = () =>
  useQuery({
    ...PHONE_OPTIONS,
    queryKey: queryKeys.phoneCalendarStatus,
    queryFn: async () => (await nativeApp.phoneCalendarStatus()) ?? null,
    staleTime: 0,
  });

export const usePhoneCalendars = (enabled: boolean) =>
  useQuery({ ...PHONE_OPTIONS, queryKey: queryKeys.phoneCalendars, queryFn: async () => (await nativeApp.listPhoneCalendars()) ?? [], enabled });

/** 새 일정을 추가할 수 있는 휴대폰 캘린더. 달력에 겹쳐 보기로 고른 것 가운데 쓸 수 있는 것만이다 */
export const useWritablePhoneCalendars = (calendarIds: string[]) => {
  const isOn = usePhoneCalendarStatus().data === "granted" && calendarIds.length > 0;
  const calendars = usePhoneCalendars(isOn).data;
  return isOn && calendars ? calendars.filter(({ id, isWritable }) => isWritable && calendarIds.includes(id)) : [];
};

/** 고른 휴대폰 캘린더의 일정. 고른 것이 없거나 권한이 없으면 isOn이 false고 비어 있다 */
export const usePhoneEventList = (from: string, to: string, calendarIds: string[]) => {
  const client = useQueryClient();
  const isOn = usePhoneCalendarStatus().data === "granted" && calendarIds.length > 0;
  useEffect(() => onNativeEvent("calendar", () => void client.invalidateQueries({ queryKey: queryKeys.phoneCalendar })), [client]);
  const calendarsQuery = usePhoneCalendars(isOn);
  const eventsQuery = useQuery({
    ...PHONE_OPTIONS,
    queryKey: queryKeys.phoneEvents(from, to, calendarIds),
    queryFn: async () => (await nativeApp.listPhoneEvents(from, to, calendarIds)) ?? [],
    enabled: isOn,
  });
  const [calendars, listed] = [calendarsQuery.data, eventsQuery.data];
  const events = useMemo(() => (isOn && calendars && listed ? phoneEventsOf(listed, calendars, { from, to }) : []), [isOn, calendars, listed, from, to]);
  return { events, isOn, isLoading: calendarsQuery.isLoading || eventsQuery.isLoading, isError: calendarsQuery.isLoadingError || eventsQuery.isLoadingError };
};

export const usePhoneEvents = (from: string, to: string, calendarIds: string[]) => usePhoneEventList(from, to, calendarIds).events;

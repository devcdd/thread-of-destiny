import { keepPreviousData, queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryClient";
import { getCalendarFeed, getSchedule, listSchedulePlaces, listSchedules } from "./api";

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

/** 지금 서버에 있는 일정을 한 번 찾는 함수를 준다. 지워졌으면 null이다 */
export const useFindSchedule = () => {
  const client = useQueryClient();
  return (id: string) => client.fetchQuery({ ...scheduleOptions(id), staleTime: 0 });
};

export const useSchedules = (from: string, to: string) =>
  useQuery({ queryKey: queryKeys.schedules(from, to), queryFn: () => listSchedules(from, to), placeholderData: keepPreviousData });

export const useCalendarFeed = (enabled: boolean) => useQuery({ queryKey: queryKeys.calendarFeed, queryFn: getCalendarFeed, enabled });

/** 지도에 띄울 장소가 붙은 일정 */
export const useSchedulePlaces = (enabled: boolean) =>
  useQuery({ queryKey: queryKeys.schedulePlaces, queryFn: () => listSchedulePlaces().then(({ schedules }) => schedules), enabled });

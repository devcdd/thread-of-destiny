import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { getCalendarFeed, listSchedulePlaces, listSchedules } from "./api";

/** 일정 하나. 서버에 하나만 받는 주소가 없어서 그 일정이 걸친 날 하루를 받아 id로 찾는다. 지워졌으면 null이다 */
export const useSchedule = (id: string, day: string) =>
  useQuery({
    queryKey: queryKeys.schedule(id, day),
    queryFn: () => listSchedules(day, day).then(({ schedules }) => schedules.find(each => each.id === id) ?? null),
  });

export const useSchedules = (from: string, to: string) =>
  useQuery({ queryKey: queryKeys.schedules(from, to), queryFn: () => listSchedules(from, to), placeholderData: keepPreviousData });

export const useCalendarFeed = (enabled: boolean) => useQuery({ queryKey: queryKeys.calendarFeed, queryFn: getCalendarFeed, enabled });

/** 지도에 띄울 장소가 붙은 일정 */
export const useSchedulePlaces = (enabled: boolean) =>
  useQuery({ queryKey: queryKeys.schedulePlaces, queryFn: () => listSchedulePlaces().then(({ schedules }) => schedules), enabled });

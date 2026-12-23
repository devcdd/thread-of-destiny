import { keepPreviousData, queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { queryKeys } from "@/shared/api/queryClient";
import { getCalendar, getDay } from "./api";

const dayQuery = (day: string) => queryOptions({ queryKey: queryKeys.day(day), queryFn: () => getDay(day) });

export const useDay = (day: string, { enabled = true } = {}) => useQuery({ ...dayQuery(day), enabled });

/** 날짜를 넘길 때 칸이 비지 않게 앞뒤 날을 미리 받는다. 보는 날을 먼저 받도록 enabled가 켜진 뒤에 받는다 */
export const usePrefetchDays = (days: readonly string[], enabled: boolean) => {
  const client = useQueryClient();
  const key = days.join(",");
  useEffect(() => {
    if (!enabled) return;
    for (const day of days) void client.prefetchQuery(dayQuery(day));
  }, [client, key, enabled]);
};

export const useCalendar = (month: string, enabled = true) =>
  useQuery({
    enabled,
    queryKey: queryKeys.calendar(month),
    queryFn: async () => Object.fromEntries((await getCalendar(month)).map(each => [each.day, each])),
    placeholderData: keepPreviousData,
  });

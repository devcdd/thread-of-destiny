import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { getCalendar, getDay } from "./api";

export const useDay = (day: string) => useQuery({ queryKey: queryKeys.day(day), queryFn: () => getDay(day) });

export const useCalendar = (month: string) =>
  useQuery({
    queryKey: queryKeys.calendar(month),
    queryFn: async () => Object.fromEntries((await getCalendar(month)).map(each => [each.day, each])),
    placeholderData: keepPreviousData,
  });

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/shared/api/client";
import { createSchedule, deleteCalendarFeed, deleteSchedule, renewCalendarFeed, showSchedulePlaceOnMap, updateSchedule, type ICalendarFeeds, type IScheduleInput } from "./api";
import { queryKeys, useInvalidate } from "@/shared/api/queryClient";

/** id가 있으면 고치고, 없으면 새로 등록한다 */
export const useSaveScheduleMutation = () => {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, input, baseUpdatedAt }: { id?: string; input: IScheduleInput; baseUpdatedAt?: string }) =>
      id ? updateSchedule(id, input, baseUpdatedAt) : createSchedule(input),
    onSuccess: () => void invalidate.schedules(),
    onError: reason => {
      // 상대가 먼저 고쳤거나 지웠으면 최신 내용을 받아 둔다. 취소하면 상세에 바뀐 내용이 보인다.
      if (reason instanceof ApiError && (reason.status === 409 || reason.status === 404)) void invalidate.schedules();
    },
  });
};

export const useDeleteScheduleMutation = () => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => deleteSchedule(id), onSuccess: () => void invalidate.schedules() });
};

export const useShowSchedulePlaceOnMapMutation = () => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: showSchedulePlaceOnMap, onSettled: () => void invalidate.schedules() });
};

const useCalendarFeedMutation = (mutationFn: () => Promise<ICalendarFeeds>) => {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn, onSuccess: next => queryClient.setQueryData(queryKeys.calendarFeed, next) });
};

/** 새로 만들면 앞의 주소는 막힌다 */
export const useRenewCalendarFeedMutation = () => useCalendarFeedMutation(renewCalendarFeed);

export const useDeleteCalendarFeedMutation = () => useCalendarFeedMutation(deleteCalendarFeed);

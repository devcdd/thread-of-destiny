import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/shared/api/client";
import { createDeco, createSchedule, deleteCalendarFeed, deleteDeco, deleteDecoPreset, deleteSchedule, putDecoPreset, renewCalendarFeed, showSchedulePlaceOnMap, updateSchedule, type ICalendarDeco, type ICalendarFeeds, type IFillPaint, type IScheduleInput } from "./api";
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

/** 상대가 먼저 지운 일정이면 서버가 404로 답한다. 지우려던 일정이 없어진 것은 같아서 실패로 보지 않고 "gone"을 돌려준다 */
export const useDeleteScheduleMutation = () => {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) =>
      deleteSchedule(id).then(
        () => "deleted" as const,
        reason => {
          if (reason instanceof ApiError && reason.status === 404) return "gone" as const;
          throw reason;
        },
      ),
    onSuccess: () => void invalidate.schedules(),
  });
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

/**
 * 꾸미기 화면에서 붙이고 지운 것을 한꺼번에 저장한다. 중간에 실패하면 같은 것을 그대로 다시 보내면 된다.
 * 이미 붙은 id는 서버가 새로 붙이지 않고, 이미 지워진 것은 실패로 보지 않는다
 */
export const useSaveDecosMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ added, removed }: { added: ICalendarDeco[]; removed: ICalendarDeco[] }) => {
      for (const { id } of removed) {
        await deleteDeco(id).catch((reason: unknown) => {
          if (!(reason instanceof ApiError && reason.status === 404)) throw reason;
        });
      }
      // 붙인 순서가 겹치는 순서라 하나씩 보낸다.
      for (const deco of added) await createDeco(deco);
    },
    // 화면을 닫았을 때 저장한 것이 잠깐 사라져 보이지 않게 새 목록이 올 때까지 기다린다.
    onSettled: () => client.invalidateQueries({ queryKey: queryKeys.decos }),
  });
};

export const useSaveDecoPresetMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, paint }: { id: string; paint: IFillPaint }) => putDecoPreset(id, paint),
    // 저장하고 창을 닫자마자 고를 수 있게 새 목록이 올 때까지 기다린다.
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.decoPresets }),
  });
};

export const useDeleteDecoPresetMutation = () => {
  const client = useQueryClient();
  return useMutation({ mutationFn: deleteDecoPreset, onSettled: () => client.invalidateQueries({ queryKey: queryKeys.decoPresets }) });
};

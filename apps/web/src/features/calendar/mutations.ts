import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/shared/api/client";
import { createSchedule, deleteCalendarFeed, deleteDecoPreset, deleteSchedule, putDecoPreset, renewCalendarFeed, saveDecoChanges, showSchedulePlaceOnMap, updateSchedule, type ICalendarFeeds, type IFillPaint, type IScheduleInput } from "./api";
import { queryKeys, useInvalidate } from "@/shared/api/queryClient";
import { nativeApp } from "@/shared/lib/nativeApp";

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

export const useSaveDecosMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: saveDecoChanges,
    // 화면을 닫았을 때 저장한 것이 잠깐 사라져 보이지 않게 새 목록이 올 때까지 기다린다.
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.decos }),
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

type TPhoneEventSave =
  | { kind: "create"; event: Parameters<typeof nativeApp.createPhoneEvent>[0] }
  | { kind: "update"; event: Parameters<typeof nativeApp.updatePhoneEvent>[0] };

/** 휴대폰 캘린더에 일정을 추가하거나 고친다. 서버를 거치지 않아서 인터넷이 끊겨도 된다 */
export const useSavePhoneEventMutation = () => {
  const client = useQueryClient();
  return useMutation({
    networkMode: "always",
    mutationFn: (save: TPhoneEventSave) => (save.kind === "create" ? nativeApp.createPhoneEvent(save.event) : nativeApp.updatePhoneEvent(save.event)),
    onSettled: () => client.invalidateQueries({ queryKey: queryKeys.phoneCalendar }),
  });
};

/** 휴대폰 캘린더를 읽어도 되는지 묻는다. 거절해도 실패가 아니라 상태로 돌아온다 */
export const useRequestPhoneCalendarMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: nativeApp.requestPhoneCalendar,
    onSuccess: status => client.setQueryData(queryKeys.phoneCalendarStatus, status ?? null),
  });
};

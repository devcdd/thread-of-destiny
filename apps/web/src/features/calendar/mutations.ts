import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/shared/api/client";
import {
  createSchedule,
  createSchedules,
  deleteCalendarFeed,
  deleteDecoPreset,
  deleteSchedule,
  putDecoPreset,
  renewCalendarFeed,
  saveDecoChanges,
  scanSchedules,
  setSchedulePriority,
  showSchedulePlaceOnMap,
  updateSchedule,
  type ICalendarFeeds,
  type IFillPaint,
  type IScheduleInput,
} from "./api";
import { queryKeys, useInvalidate } from "@/shared/api/queryClient";
import { nativeApp } from "@/shared/lib/nativeApp";
import { daysOfCreated, idsOfCreated } from "./phoneEvents";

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

/** 사진과 요청 글에서 일정 초안을 읽어 낸다. 서버에 남는 것이 없어서 캐시는 건드리지 않는다 */
export const useScanSchedulesMutation = () => useMutation({ mutationFn: scanSchedules });

/** 사진에서 읽은 일정들을 한꺼번에 등록한다 */
export const useCreateSchedulesMutation = () => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: createSchedules, onSuccess: () => void invalidate.schedules() });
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

/** 일정을 우선순위로 올리거나 내린다. 상대가 먼저 지웠어도 목록을 다시 받아 지워진 것이 보이게 한다 */
export const useSetSchedulePriorityMutation = () => {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, priority }: { id: string; priority: boolean }) => setSchedulePriority(id, priority),
    onSettled: () => void invalidate.schedules(),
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

/** 휴대폰 캘린더에서 일정을 지운다 */
export const useDeletePhoneEventMutation = () => {
  const client = useQueryClient();
  return useMutation({
    networkMode: "always",
    mutationFn: nativeApp.deletePhoneEvent,
    onSettled: () => client.invalidateQueries({ queryKey: queryKeys.phoneCalendar }),
  });
};

type TNewPhoneEvent = Parameters<typeof nativeApp.createPhoneEvent>[0];

/** 방금 추가한 일정의 id. 찾지 못하면 빈 배열이다 */
const findCreatedPhoneEvents = async (created: TNewPhoneEvent[]) => {
  const days = daysOfCreated(created);
  if (!days) return [];
  try {
    const listed = await nativeApp.listPhoneEvents(days.from, days.to, [...new Set(created.map(event => event.calendarId))]);
    return idsOfCreated(listed ?? [], created);
  } catch {
    return [];
  }
};

/**
 * 휴대폰 캘린더에 일정 여러 개를 차례로 추가하고 추가한 수를 돌려준다. 하나가 실패하면 거기서 멈춘다.
 * 앞의 것은 이미 들어가서 되돌릴 수 없으니, 실패로 끝내지 않고 몇 개까지 들어갔는지 알려 화면이 남은 것만 다시 보내게 한다.
 * findsIds를 켜면 추가한 일정을 다시 읽어 그 id도 돌려준다
 */
export const useCreatePhoneEventsMutation = () => {
  const client = useQueryClient();
  return useMutation({
    networkMode: "always",
    mutationFn: async ({ events, findsIds }: { events: TNewPhoneEvent[]; findsIds: boolean }) => {
      let saved = 0;
      try {
        for (const event of events) {
          await nativeApp.createPhoneEvent(event);
          saved += 1;
        }
      } catch {
        // 아래에서 들어간 것까지만 돌려준다.
      }
      return { saved, ids: findsIds ? await findCreatedPhoneEvents(events.slice(0, saved)) : [] };
    },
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

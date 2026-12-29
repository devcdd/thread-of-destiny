import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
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

/** 받아 둔 달마다 꾸미기 목록을 바꾼다. from과 to는 그 목록이 담은 기간이다 */
const patchDecos = async (client: QueryClient, patch: (list: ICalendarDeco[], from: string, to: string) => ICalendarDeco[]) => {
  await client.cancelQueries({ queryKey: queryKeys.decos });
  for (const [key, list] of client.getQueriesData<ICalendarDeco[]>({ queryKey: queryKeys.decos })) {
    if (list) client.setQueryData(key, patch(list, key[1] as string, key[2] as string));
  }
};

/** 연달아 그어도 바로 보이게 화면을 먼저 바꾼다. 붙이자마자 되돌려도 순서가 뒤집히지 않게 요청은 한 줄로 세운다 */
const useDecoMutation = (send: (decos: ICalendarDeco[]) => Promise<unknown>, patch: (list: ICalendarDeco[], decos: ICalendarDeco[], from: string, to: string) => ICalendarDeco[]) => {
  const client = useQueryClient();
  return useMutation({
    mutationKey: queryKeys.decos,
    scope: { id: "calendar-decos" },
    mutationFn: send,
    onMutate: decos => patchDecos(client, (list, from, to) => patch(list, decos, from, to)),
    onSettled: () => {
      // 뒤에 남은 요청이 있을 때 다시 받으면 아직 저장하지 않은 것이 화면에서 잠깐 사라진다.
      if (client.isMutating({ mutationKey: queryKeys.decos }) === 1) void client.invalidateQueries({ queryKey: queryKeys.decos });
    },
  });
};

export const useAddDecosMutation = () =>
  useDecoMutation(
    async decos => {
      for (const deco of decos) await createDeco(deco);
    },
    (list, decos, from, to) => [...list, ...decos.filter(deco => deco.startsOn <= to && deco.endsOn >= from)],
  );

/** 상대가 먼저 지운 것은 실패로 보지 않는다 */
export const useRemoveDecosMutation = () =>
  useDecoMutation(
    async decos => {
      for (const { id } of decos) {
        await deleteDeco(id).catch((reason: unknown) => {
          if (!(reason instanceof ApiError && reason.status === 404)) throw reason;
        });
      }
    },
    (list, decos) => list.filter(each => !decos.some(deco => deco.id === each.id)),
  );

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

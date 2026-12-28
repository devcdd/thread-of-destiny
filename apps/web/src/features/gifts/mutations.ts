import { useMutation, useQueryClient } from "@tanstack/react-query";
import { claimPetLevelReward } from "@/features/pet/api";
import { applyGift, buyPasses, claimAttendance, markGiftsSeen, sendGift, type IAttendance, type IGifts, type TGiftKind } from "./api";
import { ApiError } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryClient";

export const useSendGiftMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ kind, note }: { kind: TGiftKind; note: string }) => sendGift(kind, note),
    onSuccess: result => {
      client.setQueryData<IGifts>(queryKeys.gifts, previous =>
        previous ? { ...previous, points: result.points, gifts: [result.gift, ...previous.gifts] } : previous,
      );
      // 채팅에 선물 카드가 올라간다.
      void client.invalidateQueries({ queryKey: queryKeys.chat });
      // 캘린더 칸에도 오늘 보낸 선물 그림이 들어간다.
      void client.invalidateQueries({ queryKey: ["schedules"] });
    },
    onError: () => void client.invalidateQueries({ queryKey: queryKeys.gifts }),
  });
};

/** 선물함 목록과 주고받은 기록, 연인 키우기의 애정 레벨을 다시 받을 때까지 끝나지 않는다 */
export const useApplyGiftMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => applyGift(id),
    onSuccess: () => Promise.all([client.invalidateQueries({ queryKey: queryKeys.gifts }), client.invalidateQueries({ queryKey: queryKeys.pet })]),
    onError: () => void client.invalidateQueries({ queryKey: queryKeys.gifts }),
  });
};

/** 선물을 써서 오른 애정 레벨의 보상을 모두 받는다. 연인 키우기에 가지 않고 토스트에서 바로 받을 때 쓴다 */
export const useClaimLevelRewardsMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => claimPetLevelReward(),
    onSuccess: ({ points }) => client.setQueryData<IGifts>(queryKeys.gifts, previous => (previous ? { ...previous, points } : previous)),
    onSettled: () => void client.invalidateQueries({ queryKey: queryKeys.pet }),
  });
};

/** 이용권 수는 내 정보에 있어서, 내 정보를 다시 받을 때까지 끝나지 않는다 */
export const useBuyPassesMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (count: number) => buyPasses(count),
    onSuccess: result => {
      client.setQueryData<IGifts>(queryKeys.gifts, previous => (previous ? { ...previous, points: result.points } : previous));
      return client.invalidateQueries({ queryKey: queryKeys.me });
    },
  });
};

export const useClaimAttendanceMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: claimAttendance,
    onSuccess: result => {
      client.setQueryData<IAttendance>(queryKeys.attendance, result.attendance);
      client.setQueryData<IGifts>(queryKeys.gifts, previous => (previous ? { ...previous, points: result.points } : previous));
    },
    // 다른 기기에서 먼저 받았을 때만 다시 받는다. 다른 실패까지 다시 받으면 AttendanceWatcher가 쉬지 않고 되풀이한다.
    onError: error => {
      if (error instanceof ApiError && error.status === 409) void client.invalidateQueries({ queryKey: queryKeys.attendance });
    },
  });
};

export const useMarkGiftsSeenMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: markGiftsSeen,
    onMutate: ({ petGiftIds }) => {
      if (petGiftIds.length > 0) void client.invalidateQueries({ queryKey: queryKeys.pet });
    },
    // 선물 화면, 선물함, 캘린더가 모두 gifts나 schedules 키 아래에 있다. 적지 못했어도 다시 받는다.
    onSettled: () => {
      void client.invalidateQueries({ queryKey: queryKeys.gifts });
      void client.invalidateQueries({ queryKey: ["schedules"] });
    },
  });
};

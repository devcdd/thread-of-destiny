import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { askPartnerLocation, claimTrip, deletePulledFlag, plantFlag, pullPlace, removeFlag, renameFlag, showFlag, setFlagColor, setFlagMarks, setFlagMemo, setFlagRuleColor, startTrip, type IMapState, type IPlaceIds, type TFlagColorRule, type TFlagMark } from "./api";
import { showSchedulePlaceOnMap } from "@/features/calendar/api";
import { showFoodOnMap } from "@/features/foods/api";
import { showPlayOnMap } from "@/features/plays/api";
import { type IGifts } from "@/features/gifts/api";
import { queryKeys } from "@/shared/api/queryClient";

const saveMapState = (client: QueryClient, next: IMapState) => client.setQueryData(queryKeys.map, next);
const refetchMap = (client: QueryClient) => void client.invalidateQueries({ queryKey: queryKeys.map });

export const useAskPartnerLocationMutation = () => useMutation({ mutationFn: askPartnerLocation });

export const useStartTripMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: startTrip,
    onSuccess: next => saveMapState(client, next),
    onError: () => refetchMap(client),
  });
};

export const useClaimTripMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: claimTrip,
    onSuccess: result => {
      saveMapState(client, result.map);
      client.setQueryData<IGifts>(queryKeys.gifts, previous => (previous ? { ...previous, points: result.points } : previous));
    },
    onError: () => refetchMap(client),
  });
};

/** 뽑아 둔 깃발을 다시 띄우면 이름이 바뀌어서 그 깃발과 이은 버킷리스트의 갈 곳도 다시 받는다 */
export const usePlantFlagMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: plantFlag,
    onSuccess: ({ flagId: _, ...next }) => {
      saveMapState(client, next);
      void client.invalidateQueries({ queryKey: queryKeys.bucket });
    },
  });
};

// 실패하면 상대가 먼저 뽑았을 수 있어서 지도를 새로 받는다.
const useFlagChangeMutation = <TVariables>(mutationFn: (variables: TVariables) => Promise<IMapState>) => {
  const client = useQueryClient();
  return useMutation({ mutationFn, onSuccess: next => saveMapState(client, next), onError: () => refetchMap(client) });
};

export const useSetFlagRuleColorMutation = () => useFlagChangeMutation(({ rule, color }: { rule: TFlagColorRule; color: string }) => setFlagRuleColor(rule, color));

export const useSetFlagColorMutation = () => useFlagChangeMutation(({ id, color }: { id: string; color: string }) => setFlagColor(id, color));

export const useSetFlagMarksMutation = () => useFlagChangeMutation(({ id, marks }: { id: string; marks: TFlagMark[] }) => setFlagMarks(id, marks));

export const useSetFlagMemoMutation = () => useFlagChangeMutation(({ id, memo }: { id: string; memo: string }) => setFlagMemo(id, memo));

export const useRenameFlagMutation = () => useFlagChangeMutation(({ id, name }: { id: string; name: string }) => renameFlag(id, name));

export const useRemoveFlagMutation = () => useFlagChangeMutation(removeFlag);

export const useDeletePulledFlagMutation = () => useFlagChangeMutation(deletePulledFlag);

/** 뽑은 자리의 음식과 놀도감 작품, 일정, 버킷리스트도 지도에서 빠져서 같이 다시 받는다 */
export const usePullPlaceMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: pullPlace,
    onSuccess: next => saveMapState(client, next),
    onSettled: () => {
      refetchMap(client);
      void client.invalidateQueries({ queryKey: queryKeys.foods });
      void client.invalidateQueries({ queryKey: queryKeys.plays });
      void client.invalidateQueries({ queryKey: ["schedules"] });
      void client.invalidateQueries({ queryKey: queryKeys.bucket });
    },
  });
};

/** 뽑아 둔 자리의 깃발과 음식, 놀도감 작품, 일정 장소를 지도에 다시 띄운다. 먹도감, 놀도감, 일정, 버킷리스트의 편집 창에서 하나씩 다시 꽂는 것과 같은 요청을 한꺼번에 보낸다 */
export const useReplantPlaceMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ flagId, foodIds, playIds, schedulePlaceIds }: IPlaceIds) =>
      Promise.all([
        ...(flagId ? [showFlag(flagId)] : []),
        ...foodIds.map(id => showFoodOnMap(id)),
        ...playIds.map(id => showPlayOnMap(id)),
        ...schedulePlaceIds.map(id => showSchedulePlaceOnMap(id)),
      ]),
    // 하나가 실패해도 나머지는 다시 띄웠을 수 있어서 늘 다시 받는다. 다 받은 뒤에 끝내야 부른 화면이 다시 띄운 자리의 카드를 바로 연다.
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: queryKeys.map }),
        client.invalidateQueries({ queryKey: queryKeys.foods }),
        client.invalidateQueries({ queryKey: queryKeys.plays }),
        client.invalidateQueries({ queryKey: ["schedules"] }),
        client.invalidateQueries({ queryKey: queryKeys.bucket }),
      ]),
  });
};

export const useShowFlagMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: showFlag,
    onSettled: () => {
      refetchMap(client);
      void client.invalidateQueries({ queryKey: queryKeys.bucket });
    },
  });
};

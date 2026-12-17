import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { claimTrip, plantFlag, removeFlag, renameFlag, setFlagColor, setFlagMarks, setFlagMemo, startTrip, type IMapState, type TFlagMark } from "./api";
import { type IGifts } from "@/features/gifts/api";
import { queryKeys } from "@/shared/api/queryClient";

const saveMapState = (client: QueryClient, next: IMapState) => client.setQueryData(queryKeys.map, next);
const refetchMap = (client: QueryClient) => void client.invalidateQueries({ queryKey: queryKeys.map });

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

export const usePlantFlagMutation = () => {
  const client = useQueryClient();
  return useMutation({ mutationFn: plantFlag, onSuccess: next => saveMapState(client, next) });
};

// 실패하면 상대가 먼저 뽑았을 수 있어서 지도를 새로 받는다.
const useFlagChangeMutation = <TVariables>(mutationFn: (variables: TVariables) => Promise<IMapState>) => {
  const client = useQueryClient();
  return useMutation({ mutationFn, onSuccess: next => saveMapState(client, next), onError: () => refetchMap(client) });
};

export const useSetFlagColorMutation = () => useFlagChangeMutation(({ id, color }: { id: string; color: string }) => setFlagColor(id, color));

export const useSetFlagMarksMutation = () => useFlagChangeMutation(({ id, marks }: { id: string; marks: TFlagMark[] }) => setFlagMarks(id, marks));

export const useSetFlagMemoMutation = () => useFlagChangeMutation(({ id, memo }: { id: string; memo: string }) => setFlagMemo(id, memo));

export const useRenameFlagMutation = () => useFlagChangeMutation(({ id, name }: { id: string; name: string }) => renameFlag(id, name));

export const useRemoveFlagMutation = () => useFlagChangeMutation(removeFlag);

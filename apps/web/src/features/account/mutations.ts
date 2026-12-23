import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { agreeUnlink, cancelUnlink, clearMyLocation, deleteAvatar, requestUnlink, restoreAccount, setMyLocation, setNightQuiet, setPushMuted, setQuietMode, updateBirthday, updateMe, updateStartedOn, uploadAvatar } from "./api";
import { type IMe, type IPlace, type TPushKind } from "@/shared/api/types";
import { queryKeys } from "@/shared/api/queryClient";
import { avatarUploadBody } from "./resizeAvatar";

const reloadMe = (client: QueryClient) => client.invalidateQueries({ queryKey: queryKeys.me });

// 기념일이 사귄 날과 생일에서 계산돼서 일정도 같이 다시 받는다. 내 정보를 다시 받을 때까지만 기다린다.
const reloadMeAndSchedules = (client: QueryClient) => {
  void client.invalidateQueries({ queryKey: ["schedules"] });
  return reloadMe(client);
};

/** file이 null이면 프로필 사진을 지운다 */
export type TProfileChange = { kind: "nickname"; nickname: string } | { kind: "color"; color: string } | { kind: "avatar"; file: File | null };

const saveProfile = async (change: TProfileChange) => {
  if (change.kind === "nickname") return updateMe({ nickname: change.nickname });
  if (change.kind === "color") return updateMe({ color: change.color });
  return change.file ? uploadAvatar(await avatarUploadBody(change.file)) : deleteAvatar();
};

/** 내 정보를 다시 받을 때까지 끝나지 않아서, 끝난 뒤 화면에는 바뀐 값이 보인다 */
export const useSaveProfileMutation = () => {
  const client = useQueryClient();
  return useMutation({ mutationFn: saveProfile, onSuccess: () => reloadMe(client) });
};

export const useUpdateBirthdayMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, birthday }: { userId: string; birthday: string }) => updateBirthday(userId, birthday),
    onSuccess: () => reloadMeAndSchedules(client),
  });
};

export const useUpdateStartedOnMutation = () => {
  const client = useQueryClient();
  return useMutation({ mutationFn: updateStartedOn, onSuccess: () => reloadMeAndSchedules(client) });
};

export interface ILocationChange {
  /** 없으면 등록한 위치를 지운다 */
  place?: IPlace;
  /** 가는 중인 찾아가기가 끝나도 된다고 확인받았는지 */
  endsTrips?: boolean;
}

export const useChangeMyLocationMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ place, endsTrips = false }: ILocationChange) => {
      if (place) await setMyLocation(place, endsTrips);
      else await clearMyLocation(endsTrips);
    },
    onSuccess: () => {
      void reloadMe(client);
      // 실이 바뀌어서 찾아가기와 완주 보상도 달라진다.
      void client.invalidateQueries({ queryKey: queryKeys.map });
    },
  });
};

/** 스위치를 바로 바꿔 보여 주고, 실패하면 이전 값으로 되돌린다 */
const useOptimisticMeMutation = <TVars>(mutationFn: (vars: TVars) => Promise<unknown>, apply: (me: IMe, vars: TVars) => IMe) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onMutate: vars => {
      const previous = client.getQueryData<IMe>(queryKeys.me);
      if (previous) client.setQueryData<IMe>(queryKeys.me, apply(previous, vars));
      return { previous };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) client.setQueryData(queryKeys.me, context.previous);
    },
  });
};

export const useSetPushMutedMutation = () => useOptimisticMeMutation((muted: TPushKind[]) => setPushMuted(muted), (me, pushMuted) => ({ ...me, pushMuted }));

export const useSetQuietModeMutation = () => useOptimisticMeMutation((on: boolean) => setQuietMode(on), (me, quietMode) => ({ ...me, quietMode }));

export const useSetNightQuietMutation = () => useOptimisticMeMutation((on: boolean) => setNightQuiet(on), (me, nightQuiet) => ({ ...me, nightQuiet }));

/** 상대가 그새 취소하거나 신청해서 실패했을 때도 화면이 지금 상태를 따라가게 내 정보를 다시 받는다 */
const useUnlinkMutation = (mutationFn: () => Promise<void>) => {
  const client = useQueryClient();
  return useMutation({ mutationFn, onSettled: () => reloadMe(client) });
};

export const useRequestUnlinkMutation = () => useUnlinkMutation(requestUnlink);

export const useCancelUnlinkMutation = () => useUnlinkMutation(cancelUnlink);

export const useAgreeUnlinkMutation = () => useUnlinkMutation(agreeUnlink);

/** 내 정보를 다시 받아 탈퇴 안내 화면이 사라질 때까지 끝나지 않는다 */
export const useRestoreAccountMutation = () => {
  const client = useQueryClient();
  return useMutation({ mutationFn: restoreAccount, onSuccess: () => reloadMe(client) });
};

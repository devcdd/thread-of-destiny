import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { adminCreateSpecialDay, adminDeletePatchNote, adminDeleteSpecialDay, adminIssueChatKey, adminPurgeUser, adminRestoreUser, adminRevokeChatKey, adminSavePatchNote, adminSetUserPremium, adminSignOutUser, adminUnlinkCouple, adminUpdateSpecialDay, adminWithdrawUser, grantCouplePasses, grantUserPoints, type TSpecialDayInput } from "./api";
import type { TPremiumLevel } from "@/shared/api/types";
import { queryKeys } from "@/shared/api/queryClient";

/** 어드민 쿼리와 함께 바뀐 쿼리를 다시 받을 때까지 끝나지 않는다 */
const useAdminMutation = <TVars, TResult>(mutationFn: (vars: TVars) => Promise<TResult>, alsoChanged: QueryKey[] = []) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => Promise.all([queryKeys.admin, ...alsoChanged].map(queryKey => client.invalidateQueries({ queryKey }))),
  });
};

export const useAdminUnlinkCoupleMutation = () => useAdminMutation((coupleId: string) => adminUnlinkCouple(coupleId));

export const useAdminWithdrawUserMutation = () => useAdminMutation((userId: string) => adminWithdrawUser(userId));

export const useAdminRestoreUserMutation = () => useAdminMutation((userId: string) => adminRestoreUser(userId));

export const useAdminPurgeUserMutation = () => useAdminMutation((userId: string) => adminPurgeUser(userId));

export const useAdminSignOutUserMutation = () => useAdminMutation((userId: string) => adminSignOutUser(userId));

/** 등급은 내 정보에 있다 */
export const useAdminSetUserPremiumMutation = () =>
  useAdminMutation(({ userId, level }: { userId: string; level: TPremiumLevel }) => adminSetUserPremium(userId, level), [queryKeys.me]);

/** 이용권 수는 내 정보에 있다 */
export const useGrantCouplePassesMutation = () =>
  useAdminMutation(({ coupleId, amount, reason }: { coupleId: string; amount: number; reason: string }) => grantCouplePasses(coupleId, amount, reason), [queryKeys.me]);

export const useGrantUserPointsMutation = () =>
  useAdminMutation(({ userId, amount, reason }: { userId: string; amount: number; reason: string }) => grantUserPoints(userId, amount, reason), [queryKeys.gifts]);

/** movedFrom을 넘기면 그 날짜의 묶음을 지워서 날짜를 옮긴 것처럼 만든다 */
export const useSavePatchNoteMutation = () =>
  useAdminMutation(
    async ({ day, items, movedFrom }: { day: string; items: string[]; movedFrom?: string }) => {
      await adminSavePatchNote(day, items);
      if (movedFrom !== undefined && movedFrom !== day) await adminDeletePatchNote(movedFrom);
    },
    [queryKeys.patchNotes],
  );

export const useDeletePatchNoteMutation = () => useAdminMutation((day: string) => adminDeletePatchNote(day), [queryKeys.patchNotes]);

// 사용자 캘린더도 바로 바뀌게 일정 목록을 다시 받는다.
const SPECIAL_DAY_CHANGED: QueryKey[] = [["schedules"]];

/** id가 있으면 고치고, 없으면 새로 만든다 */
export const useSaveSpecialDayMutation = () =>
  useAdminMutation(
    ({ id, input }: { id?: string; input: TSpecialDayInput }) => (id ? adminUpdateSpecialDay(id, input) : adminCreateSpecialDay(input)),
    SPECIAL_DAY_CHANGED,
  );

export const useDeleteSpecialDayMutation = () => useAdminMutation((id: string) => adminDeleteSpecialDay(id), SPECIAL_DAY_CHANGED);

export const useAdminIssueChatKeyMutation = () => useAdminMutation(() => adminIssueChatKey());

export const useAdminRevokeChatKeyMutation = () => useAdminMutation(() => adminRevokeChatKey());

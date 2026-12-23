import { useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import type { IMe } from "@/shared/api/types";
import { createInvite, seeLink } from "./api";

export const useCreateInviteMutation = () => useMutation({ mutationFn: (startedOn: string) => createInvite(startedOn) });

/** 실패해도 화면은 닫는다. 봤다고 남지 않아서 다음에 앱을 열 때 한 번 더 보인다 */
export const useSeeLinkMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: seeLink,
    onSettled: async () => {
      // 먼저 보내 둔 내 정보 요청의 답이 늦게 와서 닫은 화면을 다시 띄우지 않게 한다.
      await client.cancelQueries({ queryKey: queryKeys.me });
      client.setQueryData<IMe | null>(queryKeys.me, me => (me?.couple ? { ...me, couple: { ...me.couple, justLinked: false } } : me));
    },
  });
};

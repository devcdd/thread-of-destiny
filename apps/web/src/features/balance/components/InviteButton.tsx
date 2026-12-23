import { useQuietNote } from "@/features/account/useQuietNote";
import { useInviteToBalanceMutation } from "@/features/balance/mutations";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { useToast } from "@/shared/ui/Toast";
import { Button } from "@/shared/ui/ui";

/** 상대가 아직 고르지 않은 게임을 같이 하자고 알린다 */
export const InviteButton = ({ partnerName }: { partnerName: string }) => {
  const invite = useInviteToBalanceMutation();
  const withQuietNote = useQuietNote();
  const toast = useToast();
  return (
    <Button
      disabled={invite.isPending}
      onClick={() =>
        invite.mutate(undefined, {
          onSuccess: () => {
            haptic("success");
            toast(withQuietNote(`${partnerName}에게 같이 하자고 했어요`));
          },
          onError: reason => {
            haptic("error");
            toast(errorText(reason), "error");
          },
        })
      }
    >
      같이 하자고 하기
    </Button>
  );
};

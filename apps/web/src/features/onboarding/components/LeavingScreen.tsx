import { type IUser } from "@/shared/api/types";
import { formatDayLabel } from "@/shared/lib/dates";
import { haptic } from "@/shared/lib/haptics";
import { useRestoreAccountMutation } from "@/features/account/mutations";
import { Button } from "@/shared/ui/ui";
import { Centered } from "./Centered";

/** 탈퇴를 신청한 계정으로 다시 들어왔을 때. 지워지는 날 전까지는 되돌릴 수 있다 */
export const LeavingScreen = ({
  user,
  leavingOn,
  hasPartner,
  unlinkOn,
  onSignOut,
}: {
  user: IUser;
  leavingOn: string;
  hasPartner: boolean;
  /** 연결 끊기도 신청해 두었으면 끊기는 날. leavingOn보다 늦지 않다 */
  unlinkOn?: string;
  onSignOut: () => Promise<void>;
}) => {
  const restoreAccount = useRestoreAccountMutation();
  // 성공하면 내 정보를 다시 받아 이 화면이 사라질 때까지 버튼을 막아 둔다.
  const isRestoring = restoreAccount.isPending || restoreAccount.isSuccess;
  const restore = () =>
    restoreAccount.mutate(undefined, {
      onSuccess: () => haptic("success"),
      onError: () => haptic("error"),
    });
  return (
    <Centered onSignOut={onSignOut}>
      <h1 className="text-center text-[1.3rem] font-bold break-keep">
        {/* 닉네임을 정하기 전에 탈퇴를 신청한 계정은 부를 이름이 없다. */}
        {user.nickname.trim() ? `${user.nickname}님은 탈퇴를 신청했어요` : "탈퇴를 신청한 계정이에요"}
      </h1>
      <p className="mt-3 text-center text-[0.95rem] break-keep text-muted">
        {formatDayLabel(leavingOn)}에 {hasPartner && !unlinkOn ? "계정과 우리 둘의 기록이 모두" : "계정이"} 사라져요. 그 전에는 되돌릴 수 있어요.
        {unlinkOn && ` 우리 둘의 기록은 신청해 둔 연결 끊기로 ${formatDayLabel(unlinkOn)}에 먼저 지워져요.`}
      </p>
      <Button variant="primary" className="mt-8 h-12 w-full" disabled={isRestoring} onClick={restore}>
        {isRestoring ? "되돌리는 중" : "탈퇴 취소하고 돌아가기"}
      </Button>
      {restoreAccount.error && <p className="mt-3 text-center text-[0.85rem] text-thread">{restoreAccount.error.message}</p>}
    </Centered>
  );
};

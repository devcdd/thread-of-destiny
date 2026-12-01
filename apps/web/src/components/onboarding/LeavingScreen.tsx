import { useState } from "react";
import { restoreAccount, type IUser } from "../../api";
import { formatDayLabel } from "../../dates";
import { haptic } from "../../haptics";
import { Button } from "../ui";
import { Centered } from "./Centered";

/** 탈퇴를 신청한 계정으로 다시 들어왔을 때. 지워지는 날 전까지는 되돌릴 수 있다 */
export const LeavingScreen = ({ user, leavingOn, onRestored, onSignOut }: { user: IUser; leavingOn: string; onRestored: () => void; onSignOut: () => void }) => {
  const [isRestoring, setIsRestoring] = useState(false);
  const [error, setError] = useState<string>();
  const restore = () => {
    setIsRestoring(true);
    setError(undefined);
    restoreAccount()
      .then(() => {
        haptic("success");
        onRestored();
      })
      .catch(reason => {
        haptic("error");
        setError(reason instanceof Error ? reason.message : String(reason));
        setIsRestoring(false);
      });
  };
  return (
    <Centered onSignOut={onSignOut}>
      <h1 className="text-center text-[1.3rem] font-bold">{user.nickname}님은 탈퇴를 신청했어요</h1>
      <p className="mt-3 text-center text-[0.95rem] break-keep text-muted">
        {formatDayLabel(leavingOn)}에 계정과 우리 둘의 기록이 모두 사라져요. 그 전에는 되돌릴 수 있어요.
      </p>
      <Button variant="primary" className="mt-8 h-12 w-full" disabled={isRestoring} onClick={restore}>
        {isRestoring ? "되돌리는 중" : "탈퇴 취소하고 돌아가기"}
      </Button>
      {error && <p className="mt-3 text-center text-[0.85rem] text-thread">{error}</p>}
    </Centered>
  );
};

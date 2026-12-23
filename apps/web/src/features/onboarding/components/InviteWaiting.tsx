import { useState } from "react";
import { registerPush } from "@/features/account/push";
import { canAskPush } from "@/features/account/pushTiming";
import { useAppInfo } from "@/shared/hooks/useAppInfo";
import { haptic } from "@/shared/lib/haptics";
import { IS_NATIVE_SHELL } from "@/shared/lib/shell";
import { Button } from "@/shared/ui/ui";

/** 초대 링크를 만든 뒤 상대를 기다리는 동안의 안내. 앱에서 알림 권한을 아직 정하지 않았으면 상대가 받을 때 알려 줄지 여기서 묻는다 */
export const InviteWaiting = () => {
  const { info, refresh } = useAppInfo();
  const [isAsking, setIsAsking] = useState(false);
  const permission = info?.pushPermission;
  const willNotify = permission === "authorized" || permission === "provisional" || permission === "ephemeral";

  const ask = () => {
    haptic("selection");
    setIsAsking(true);
    void registerPush()
      .then(refresh)
      .finally(() => setIsAsking(false));
  };

  return (
    <>
      <p className="text-[0.85rem] break-keep text-muted">
        상대가 받으면 {willNotify && "알림으로 알려 드리고 "}이 화면이 저절로 넘어가요. {IS_NATIVE_SHELL ? "앱을" : "이 창을"} 닫아도 괜찮아요. 다시 열면 이어져
        있어요.
      </p>
      {canAskPush(info) && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-card py-2.5 pr-2.5 pl-4">
          <p className="min-w-0 text-[0.9rem] break-keep">상대가 초대를 받으면 알려 드릴까요?</p>
          <Button disabled={isAsking} onClick={ask}>
            알림 받기
          </Button>
        </div>
      )}
    </>
  );
};

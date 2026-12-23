import { useEffect, useState } from "react";
import { useIsScreenActive } from "@/app/screenStack";
import { isLiveShareAllowed, rememberLiveShareAllowed } from "@/features/map/liveSharePermission";
import type { IUser } from "@/shared/api/types";
import { haptic } from "@/shared/lib/haptics";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { Toggle } from "@/shared/ui/Toggle";

/** 지도에서 고르는 '지도를 열 때마다 허용'을 지도를 열지 않고도 보고 끄게 하는 스위치. 켤 때는 지도에서처럼 먼저 묻는다 */
export const LiveShareSetting = ({ partner }: { partner: Pick<IUser, "id" | "nickname"> }) => {
  const isActive = useIsScreenActive();
  const [isAllowed, setAllowed] = useState(() => isLiveShareAllowed(partner.id));
  const [isAsking, setAsking] = useState(false);
  // 설정에서 지도를 열었다가 돌아오면 이 화면이 그대로 남아 있어서, 지도에서 바꾼 것을 다시 읽는다.
  useEffect(() => {
    if (isActive) setAllowed(isLiveShareAllowed(partner.id));
  }, [isActive, partner.id]);

  const save = (allowed: boolean) => {
    haptic("selection");
    rememberLiveShareAllowed(partner.id, allowed);
    setAllowed(allowed);
  };

  return (
    <div className="mt-3 border-t border-line pt-2">
      <Toggle label="지도를 열면 지금 위치 보여 주기" checked={isAllowed} onChange={() => (isAllowed ? save(false) : setAsking(true))} />
      <p className="mt-1 text-[0.85rem] break-keep text-muted">
        {isAllowed ? `지도를 보는 동안 ${partner.nickname}님에게 지금 있는 곳이 보여요.` : "꺼 두면 지도에서 눈 버튼을 눌러 켰을 때만 보여 줘요."} 이 기기에만 적용돼요.
      </p>
      {isAsking && (
        <ConfirmDialog
          title="상대방이 내 위치를 볼 수 있어요"
          description={`이 기기에서 지도를 열 때마다 묻지 않고, 지금 있는 곳과 바라보는 방향을 ${partner.nickname}님 지도에 실시간으로 보여 줘요. 지도를 나가면 멈춰요.`}
          confirmLabel="켜기"
          onConfirm={() => save(true)}
          onClose={() => setAsking(false)}
        />
      )}
    </div>
  );
};

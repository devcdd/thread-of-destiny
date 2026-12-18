import { useEffect, useState } from "react";
import { setLeaveGuard } from "@/app/router";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";

/**
 * 쓰던 내용이 있으면 화면을 떠나기 전에 버릴지 묻는다. ask(leave)는 내용이 없으면 바로 leave를 부르고,
 * 탭이나 다른 화면으로 옮기는 것도 같은 창으로 묻는다. 돌려준 dialog를 화면에 그려야 한다
 */
export const useLeaveConfirm = (isDirty: boolean) => {
  const [pending, setPending] = useState<() => void>();
  useEffect(() => {
    if (!isDirty) return;
    setLeaveGuard(leave => setPending(() => leave));
    return () => setLeaveGuard(undefined);
  }, [isDirty]);
  const [confirmed, setConfirmed] = useState<() => void>();
  // 확인 창이 화면을 잠근 동안에는 창 스크롤이 0으로 읽혀서, 창이 닫혀 잠금이 풀린 뒤에 떠난다.
  useEffect(() => {
    if (!confirmed || pending) return;
    // 비우지 않으면 화면이 남아 있을 때 다음 확인 창을 취소해도 이 leave가 다시 불린다.
    setConfirmed(undefined);
    setLeaveGuard(undefined);
    confirmed();
  }, [confirmed, pending]);
  const ask = (leave: () => void) => (isDirty ? setPending(() => leave) : leave());
  const dialog = pending && (
    <ConfirmDialog
      title="쓰던 내용을 버릴까요?"
      description="이 화면을 나가면 쓰던 내용이 사라져요."
      confirmLabel="버리기"
      onConfirm={() => setConfirmed(() => pending)}
      onClose={() => setPending(undefined)}
    />
  );
  return [ask, dialog] as const;
};

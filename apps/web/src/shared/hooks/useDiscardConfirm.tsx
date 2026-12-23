import { useState } from "react";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";

/**
 * 입력 창을 닫고 다른 화면으로 넘어가기 전에, 쓰던 내용이 있으면 버릴지 묻는다. ask(leave)는 쓰던 내용이 없으면 바로 leave를 부른다.
 * 돌려준 dialog를 창 안에 그려야 한다. 화면을 떠나는 것까지 막는 useLeaveConfirm과 달리 창 안의 버튼에만 쓴다
 */
export const useDiscardConfirm = (isDirty: boolean) => {
  const [leave, setLeave] = useState<() => void>();
  const ask = (next: () => void) => (isDirty ? setLeave(() => next) : next());
  const dialog = leave && (
    <ConfirmDialog
      title="쓰던 내용을 버릴까요?"
      description="다른 화면으로 가면 이 창에 쓰던 내용이 사라져요."
      confirmLabel="버리고 가기"
      onConfirm={leave}
      onClose={() => setLeave(undefined)}
    />
  );
  return [ask, dialog] as const;
};

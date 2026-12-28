import { useEffect, useState } from "react";
import { setLeaveGuard } from "@/app/router";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";

interface IUnsaved {
  title: string;
  description?: string;
  confirmLabel?: string;
  workingLabel?: string;
  /** 저장이 끝나면 떠난다. 실패하면 reject해서 창에 이유를 보여 주고 남는다 */
  onSave: () => Promise<void>;
  /** 저장하지 않고 떠난다. 쌓아 둔 화면은 남아 있어서 고치던 값을 여기서 버린다 */
  onDiscard: () => void;
}

const DISCARD_TEXT = { title: "쓰던 내용을 버릴까요?", description: "이 화면을 나가면 쓰던 내용이 사라져요." };

/**
 * 쓰던 내용이 있으면 화면을 떠나기 전에 버릴지 묻는다. ask(leave)는 내용이 없으면 바로 leave를 부르고,
 * 탭이나 다른 화면으로 옮기는 것도 같은 창으로 묻는다. 돌려준 dialog를 화면에 그려야 한다.
 * unsaved를 주면 버릴지 대신 저장하고 떠날지 묻는다. 쓰는 글이 아닌 화면은 discard로 버릴지 묻는 말을 바꾸고, 버리기를 누를 때 onDiscard를 부른다
 */
export const useLeaveConfirm = (isDirty: boolean, unsaved?: IUnsaved, discard: { title: string; description: string; onDiscard?: () => void } = DISCARD_TEXT) => {
  // 저장하는 동안 고친 칸이 하나씩 빠지면서 title이 바뀌어서, 물을 때의 것을 들고 있는다.
  const title = unsaved?.title;
  const [pending, setPending] = useState<{ leave: () => void; title?: string }>();
  useEffect(() => {
    if (!isDirty) return;
    setLeaveGuard(leave => setPending({ leave, title }));
    return () => setLeaveGuard(undefined);
  }, [isDirty, title]);
  const [confirmed, setConfirmed] = useState<() => void>();
  // 확인 창이 화면을 잠근 동안에는 창 스크롤이 0으로 읽혀서, 창이 닫혀 잠금이 풀린 뒤에 떠난다.
  useEffect(() => {
    if (!confirmed || pending) return;
    // 비우지 않으면 화면이 남아 있을 때 다음 확인 창을 취소해도 이 leave가 다시 불린다.
    setConfirmed(undefined);
    setLeaveGuard(undefined);
    confirmed();
  }, [confirmed, pending]);
  const ask = (leave: () => void) => (isDirty ? setPending({ leave, title }) : leave());
  const close = () => setPending(undefined);
  if (!pending) return [ask, undefined] as const;
  const leaveNow = () => setConfirmed(() => pending.leave);
  const dialog = unsaved ? (
    <ConfirmDialog
      title={pending.title ?? unsaved.title}
      description={unsaved.description ?? "지금 저장할까요?"}
      confirmLabel={unsaved.confirmLabel ?? "저장하기"}
      workingLabel={unsaved.workingLabel ?? "저장하는 중"}
      cancelLabel="저장하지 않기"
      tone="neutral"
      onConfirm={() => unsaved.onSave().then(leaveNow)}
      onCancel={() => {
        unsaved.onDiscard();
        leaveNow();
        close();
      }}
      onClose={close}
    />
  ) : (
    <ConfirmDialog
      title={discard.title}
      description={discard.description}
      confirmLabel="버리기"
      onConfirm={() => {
        discard.onDiscard?.();
        leaveNow();
      }}
      onClose={close}
    />
  );
  return [ask, dialog] as const;
};

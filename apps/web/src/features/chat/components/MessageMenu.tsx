import { useRef, type ReactNode } from "react";
import type { IChatMessage } from "@/features/chat/api";
import { messageActionsOf } from "@/features/chat/messageMenu";
import { copyText } from "@/shared/lib/nativeApp";
import { haptic } from "@/shared/lib/haptics";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { useToast } from "@/shared/ui/Toast";
import { cx } from "@/shared/ui/ui";

const HOLD_MS = 420;
const HOLD_SLOP_PX = 10;

/** 길게 누르거나 PC에서 오른쪽 버튼을 누르면 onHold를 부른다. 뗄 때 오는 클릭은 삼켜서 카드나 사진이 같이 열리지 않는다 */
export const HoldArea = ({ onHold, children }: { onHold: () => void; children: ReactNode }) => {
  const holdRef = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number }>(undefined);
  const isHeldRef = useRef(false);
  const cancel = () => clearTimeout(holdRef.current?.timer);
  const hold = () => {
    if (isHeldRef.current) return;
    cancel();
    isHeldRef.current = true;
    haptic("medium");
    onHold();
  };
  return (
    <div
      className="contents [-webkit-touch-callout:none] [@media(hover:none)]:select-none [@media(hover:none)]:**:select-none"
      onPointerDown={event => {
        isHeldRef.current = false;
        // 파형은 끌어서 들을 자리를 고르는 곳이라 길게 눌러도 메뉴를 열지 않는다.
        if (event.pointerType === "mouse" || (event.target as Element).closest("[role=slider]")) return;
        holdRef.current = { timer: setTimeout(hold, HOLD_MS), x: event.clientX, y: event.clientY };
      }}
      onPointerMove={event => {
        const from = holdRef.current;
        if (from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > HOLD_SLOP_PX) cancel();
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onContextMenu={event => {
        event.preventDefault();
        hold();
      }}
      onClickCapture={event => {
        if (!isHeldRef.current) return;
        isHeldRef.current = false;
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      {children}
    </div>
  );
};

/** 메시지 하나에 할 수 있는 일을 고르는 시트 */
export const MessageMenu = ({
  message,
  myId,
  onEdit,
  onDelete,
  onShare,
  onClose,
}: {
  message: IChatMessage;
  myId: string;
  onEdit: () => void;
  onDelete: () => void;
  onShare: () => void;
  onClose: () => void;
}) => {
  const toast = useToast();
  const { canEdit, canCopy, canDelete, canShare } = messageActionsOf(message, myId);
  const copy = () =>
    void copyText(message.body).then(
      () => toast("메시지를 복사했어요"),
      () => toast("복사하지 못했어요"),
    );
  const items = [
    canShare && { label: "다시 공유하기", act: onShare },
    canEdit && { label: "수정하기", act: onEdit },
    canCopy && { label: "복사하기", act: copy },
    canDelete && { label: "지우기", act: onDelete, isDanger: true },
  ].filter(item => item !== false);
  return (
    <BottomSheet label="메시지 메뉴" onClose={onClose}>
      {close => (
        <ul className="mx-auto flex max-w-md flex-col divide-y divide-line">
          {items.map(({ label, act, isDanger }) => (
            <li key={label}>
              <button
                type="button"
                onClick={() => {
                  close();
                  act();
                }}
                className={cx("h-13 w-full text-center active:opacity-60", isDanger && "font-bold text-thread")}
              >
                {label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </BottomSheet>
  );
};

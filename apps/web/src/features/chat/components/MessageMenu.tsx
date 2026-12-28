import type { IChatMessage } from "@/features/chat/api";
import { messageActionsOf } from "@/features/chat/messageMenu";
import { copyText } from "@/shared/lib/nativeApp";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { useToast } from "@/shared/ui/Toast";
import { cx } from "@/shared/ui/ui";

/** 메시지 하나에 할 수 있는 일을 고르는 시트 */
export const MessageMenu = ({
  message,
  myId,
  onReply,
  onLike,
  onEdit,
  onDelete,
  onShare,
  onClose,
}: {
  message: IChatMessage;
  myId: string;
  onReply: () => void;
  onLike: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onShare: () => void;
  onClose: () => void;
}) => {
  const toast = useToast();
  const { canReply, canLike, canEdit, canCopy, canDelete, canShare } = messageActionsOf(message, myId);
  const copy = () =>
    void copyText(message.body).then(
      () => toast("메시지를 복사했어요"),
      () => toast("복사하지 못했어요"),
    );
  const items = [
    canReply && { label: "답장하기", act: onReply },
    canLike && { label: message.liked ? "하트 빼기" : "하트 누르기", act: onLike },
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

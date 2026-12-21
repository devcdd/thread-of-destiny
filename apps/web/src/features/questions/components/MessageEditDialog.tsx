import { useState } from "react";
import { MESSAGE_MAX_LENGTH, type IQuestionMessage } from "@/features/questions/api";
import { useUpdateQuestionMessageMutation } from "@/features/questions/mutations";
import { haptic } from "@/shared/lib/haptics";
import { IS_FINE_POINTER } from "@/shared/lib/shell";
import { CountedTextarea } from "@/shared/ui/CountedTextarea";
import { useToast } from "@/shared/ui/Toast";
import { Button, Modal } from "@/shared/ui/ui";

/** 내가 보낸 대화 메시지를 수정한다. 상대에게 다시 알리지 않고, 수정한 메시지에는 표시가 남는다 */
export const MessageEditDialog = ({ questionId, message, onClose }: { questionId: string; message: IQuestionMessage; onClose: () => void }) => {
  const toast = useToast();
  const [draft, setDraft] = useState(message.body);
  const updateMutation = useUpdateQuestionMessageMutation();
  const isSaving = updateMutation.isPending;
  const save = () => {
    if (!draft.trim() || isSaving) return;
    if (draft.trim() === message.body) {
      onClose();
      return;
    }
    updateMutation.mutate(
      { id: questionId, messageId: message.id, body: draft },
      {
        onSuccess: () => {
          toast("메시지를 수정했어요");
          onClose();
        },
        onError: () => haptic("error"),
      },
    );
  };
  return (
    <Modal label="메시지 수정하기" title="메시지 수정하기" isDirty={draft !== message.body} onClose={onClose}>
      <form
        className="flex flex-col gap-3"
        onSubmit={event => {
          event.preventDefault();
          save();
        }}
      >
        <CountedTextarea
          aria-label="메시지"
          autoFocus
          value={draft}
          rows={3}
          maxLength={MESSAGE_MAX_LENGTH}
          onChange={event => setDraft(event.target.value)}
          onKeyDown={event => {
            // PC는 Enter로 저장하고 Shift+Enter로 줄을 바꾼다. 한글 조합 중의 Enter까지 받으면 마지막 글자가 한 번 더 들어간다.
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || !IS_FINE_POINTER) return;
            event.preventDefault();
            save();
          }}
          className="w-full resize-none rounded-2xl border border-line bg-paper/60 px-3 py-2.5 leading-relaxed outline-none placeholder:text-muted/70 focus:border-ink/40"
        />
        {updateMutation.error && <p className="text-[0.85rem] text-thread">{updateMutation.error.message}</p>}
        <div className="flex justify-end gap-1">
          <Button variant="ghost" onClick={onClose}>
            취소
          </Button>
          <Button type="submit" variant="primary" disabled={isSaving || !draft.trim()}>
            {isSaving ? "수정하는 중" : "수정하기"}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

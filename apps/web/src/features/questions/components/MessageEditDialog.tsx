import { useState } from "react";
import { isSubmitEnter } from "@/features/questions/submitEnter";
import { haptic } from "@/shared/lib/haptics";
import { CountedTextarea } from "@/shared/ui/CountedTextarea";
import { useToast } from "@/shared/ui/Toast";
import { Button, Modal } from "@/shared/ui/ui";

interface IUpdate {
  isPending: boolean;
  error: Error | null;
  mutate: (body: string, options: { onSuccess: () => void; onError: () => void }) => void;
}

/** 내가 보낸 메시지를 수정한다. 상대에게 다시 알리지 않고, 수정한 자리에는 표시가 남는다 */
export const MessageEditDialog = ({
  body,
  maxLength,
  updateMutation,
  onClose,
}: {
  body: string;
  maxLength: number;
  updateMutation: IUpdate;
  onClose: () => void;
}) => {
  const toast = useToast();
  const [draft, setDraft] = useState(body);
  const isBusy = updateMutation.isPending;
  const error = updateMutation.error?.message;
  const save = () => {
    if (!draft.trim() || isBusy) return;
    if (draft.trim() === body) {
      onClose();
      return;
    }
    updateMutation.mutate(
      draft,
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
    <Modal label="메시지 수정하기" title="메시지 수정하기" isDirty={draft !== body} onClose={onClose}>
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
          maxLength={maxLength}
          onChange={event => setDraft(event.target.value)}
          onKeyDown={event => {
            if (!isSubmitEnter(event)) return;
            event.preventDefault();
            save();
          }}
          className="w-full resize-none rounded-2xl border border-line bg-paper/60 px-3 py-2.5 leading-relaxed outline-none placeholder:text-muted/70 focus:border-ink/40"
        />
        {error && <p className="text-[0.85rem] text-thread">{error}</p>}
        <div className="flex justify-end gap-1">
          <Button variant="ghost" onClick={onClose}>
            취소
          </Button>
          <Button type="submit" variant="primary" disabled={isBusy || !draft.trim()}>
            {isBusy ? "수정하는 중" : "수정하기"}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

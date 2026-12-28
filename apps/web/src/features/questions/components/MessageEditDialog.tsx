import { useState } from "react";
import { isSubmitEnter } from "@/features/questions/submitEnter";
import { haptic } from "@/shared/lib/haptics";
import { CountedTextarea } from "@/shared/ui/CountedTextarea";
import { useToast } from "@/shared/ui/Toast";
import { Button, Modal } from "@/shared/ui/ui";

interface IAction<T> {
  isPending: boolean;
  error: Error | null;
  reset: () => void;
  mutate: (variables: T, options: { onSuccess: () => void; onError: () => void }) => void;
}

/** 내가 보낸 대화 메시지를 수정하거나 지운다. 질문 안의 대화와 채팅이 저마다의 요청을 넘겨서 같이 쓴다. 상대에게 다시 알리지 않고, 수정하거나 지운 자리에는 표시가 남는다 */
export const MessageEditDialog = ({
  body,
  maxLength,
  updateMutation,
  deleteMutation,
  partnerName,
  onClose,
}: {
  body: string;
  maxLength: number;
  updateMutation: IAction<string>;
  /** 지우는 버튼이 따로 있는 채팅은 주지 않는다 */
  deleteMutation?: IAction<void>;
  partnerName: string;
  onClose: () => void;
}) => {
  const toast = useToast();
  const [draft, setDraft] = useState(body);
  const [isConfirming, setIsConfirming] = useState(false);
  const isBusy = updateMutation.isPending || deleteMutation?.isPending;
  const error = (updateMutation.error ?? deleteMutation?.error)?.message;
  const save = () => {
    if (!draft.trim() || isBusy) return;
    if (draft.trim() === body) {
      onClose();
      return;
    }
    deleteMutation?.reset();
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
  const remove = () => {
    updateMutation.reset();
    deleteMutation?.mutate(
      undefined,
      {
        onSuccess: () => {
          toast("메시지를 지웠어요");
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
        {isConfirming ? (
          <>
            <p className="text-[0.9rem] break-keep">
              이 메시지를 지울까요? 되돌릴 수 없고, {partnerName}에게는 지운 메시지라고 보여요.
            </p>
            <div className="flex justify-end gap-1">
              <Button variant="ghost" onClick={() => setIsConfirming(false)}>
                취소
              </Button>
              <Button variant="thread" disabled={isBusy} onClick={remove}>
                {deleteMutation?.isPending ? "지우는 중" : "지우기"}
              </Button>
            </div>
          </>
        ) : (
          <div className="flex justify-end gap-1">
            {deleteMutation && (
              <Button variant="ghost" className="mr-auto" onClick={() => setIsConfirming(true)}>
                지우기
              </Button>
            )}
            <Button variant="ghost" onClick={onClose}>
              취소
            </Button>
            <Button type="submit" variant="primary" disabled={isBusy || !draft.trim()}>
              {updateMutation.isPending ? "수정하는 중" : "수정하기"}
            </Button>
          </div>
        )}
      </form>
    </Modal>
  );
};

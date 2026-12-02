import { useState, type ReactNode } from "react";
import { Button, Modal } from "../ui";

/**
 * 되돌릴 수 없는 일은 confirmWord를 넘겨서, 그 낱말을 직접 입력해야 버튼이 눌리게 한다.
 * onConfirm이 reject하면 창을 닫지 않고 이유를 보여 준다
 */
export const ConfirmModal = ({
  title,
  children,
  confirmLabel,
  confirmWord,
  onConfirm,
  onClose,
}: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  confirmWord?: string;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) => {
  const [typed, setTyped] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string>();
  const isTyped = confirmWord === undefined || typed.trim() === confirmWord;

  const run = async () => {
    setIsRunning(true);
    setError(undefined);
    try {
      await onConfirm();
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <Modal label={title} title={title} onClose={onClose} dismissible={!isRunning}>
      <div className="text-[0.9rem] break-keep text-muted">{children}</div>
      {confirmWord !== undefined && (
        <label className="mt-4 block text-[0.85rem] text-muted">
          계속하려면 <span className="font-bold text-ink">{confirmWord}</span>를 입력하세요
          <input
            value={typed}
            onChange={event => setTyped(event.target.value)}
            autoComplete="off"
            className="mt-1 block h-12 w-full rounded-xl border border-line bg-card px-4 text-ink outline-none focus:border-ink/40"
          />
        </label>
      )}
      {error && <p className="mt-3 text-[0.85rem] text-thread">{error}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose} disabled={isRunning}>
          취소
        </Button>
        <Button variant="primary" disabled={!isTyped || isRunning} onClick={() => void run()}>
          {isRunning ? "하는 중" : confirmLabel}
        </Button>
      </div>
    </Modal>
  );
};

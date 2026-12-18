import { useState } from "react";
import { haptic } from "@/shared/lib/haptics";
import { Button, Modal } from "./ui";
import { errorText } from "@/shared/lib/errorText";

/**
 * 한 번 더 묻는 창. 앱 웹뷰는 window.confirm 창을 띄우지 못해서 직접 그린다.
 * 지우기처럼 되돌릴 수 없는 일은 기본인 danger로 확인 버튼을 빨갛게 칠하고, 위험하지 않은 확인은 neutral로 기본 버튼 색을 쓴다
 */
export const ConfirmDialog = ({
  title,
  description,
  confirmLabel,
  workingLabel = confirmLabel,
  tone = "danger",
  onConfirm,
  onClose,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  /** onConfirm을 기다리는 동안 버튼에 보일 말 */
  workingLabel?: string;
  tone?: "danger" | "neutral";
  /** 실패하면 창을 닫지 않고 그 이유를 보여 준다 */
  onConfirm: () => Promise<void> | void;
  onClose: () => void;
}) => {
  const [isWorking, setIsWorking] = useState(false);
  const [error, setError] = useState<string>();
  const confirm = () => {
    setIsWorking(true);
    setError(undefined);
    Promise.resolve()
      .then(onConfirm)
      .then(onClose)
      .catch(reason => {
        haptic("error");
        setError(errorText(reason));
      })
      .finally(() => setIsWorking(false));
  };
  return (
    <Modal label={title} onClose={onClose}>
      <h2 className="text-[1.1rem] font-bold">{title}</h2>
      <p className="mt-1 text-[0.9rem] break-keep text-muted">{description}</p>
      {error && <p className="mt-2 text-[0.85rem] text-thread">{error}</p>}
      <div className="mt-4 flex justify-end gap-1">
        <Button variant="ghost" onClick={onClose}>
          취소
        </Button>
        <Button
          variant="primary"
          disabled={isWorking}
          onClick={confirm}
          className={tone === "danger" ? "bg-thread hover:bg-thread/85 disabled:bg-thread/40" : undefined}
        >
          {isWorking ? workingLabel : confirmLabel}
        </Button>
      </div>
    </Modal>
  );
};

import { useState, type ReactNode } from "react";
import { haptic } from "@/shared/lib/haptics";
import { ConfirmPrompt, type TConfirmTone } from "./ui";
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
  cancelLabel,
  tone = "danger",
  isAboveViewer,
  children,
  onConfirm,
  onCancel,
  onClose,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  /** onConfirm을 기다리는 동안 버튼에 보일 말 */
  workingLabel?: string;
  /** "취소"가 무엇을 그만두는지 헷갈릴 때만 준다 */
  cancelLabel?: string;
  tone?: TConfirmTone;
  /** 크게 보기를 연 채로 물을 때 켠다. 끄면 크게 보기 밑에 깔린다 */
  isAboveViewer?: boolean;
  /** description 아래에 더 보여 줄 것. 무엇이 지워지는지 목록으로 적을 때 쓴다 */
  children?: ReactNode;
  /** 실패하면 창을 닫지 않고 그 이유를 보여 준다 */
  onConfirm: () => Promise<void> | void;
  /** 취소 버튼이 창을 닫는 것 말고 다른 일을 할 때 준다. 바깥을 누르거나 Esc를 누르면 onClose만 부른다 */
  onCancel?: () => void;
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
    <ConfirmPrompt
      title={title}
      description={description}
      confirmLabel={isWorking ? workingLabel : confirmLabel}
      cancelLabel={cancelLabel}
      tone={tone}
      isWorking={isWorking}
      isAboveViewer={isAboveViewer}
      error={error}
      onConfirm={confirm}
      onCancel={onCancel}
      onClose={onClose}
    >
      {children}
    </ConfirmPrompt>
  );
};

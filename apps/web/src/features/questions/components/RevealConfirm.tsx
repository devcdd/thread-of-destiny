import { Button } from "@/shared/ui/ui";

/** 보내는 순간 서로의 답이 열리고 잠기는 답은 한 번 더 묻는다 */
export const RevealConfirm = ({
  submitLabel,
  isBusy,
  onCancel,
  onSubmit,
}: {
  submitLabel: string;
  isBusy: boolean;
  onCancel: () => void;
  onSubmit: () => void;
}) => (
  <div className="flex flex-col gap-2">
    <p className="text-[0.85rem] break-keep text-muted">답하면 서로의 답이 열리고, 그 뒤에는 바꿀 수 없어요.</p>
    <div className="flex justify-end gap-1">
      <Button variant="ghost" onClick={onCancel}>
        취소
      </Button>
      <Button variant="primary" disabled={isBusy} onClick={onSubmit}>
        {submitLabel}
      </Button>
    </div>
  </div>
);

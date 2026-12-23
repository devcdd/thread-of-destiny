import type { TMergeField, TMergePicks, TMergeSide } from "@/features/calendar/scheduleMerge";
import { Button, CheckIcon, cx, Modal } from "@/shared/ui/ui";

const SIDES: { id: TMergeSide; label: string }[] = [
  { id: "mine", label: "내가 쓴 것" },
  { id: "latest", label: "먼저 저장된 것" },
];

export interface IMergeConflict {
  field: TMergeField;
  label: string;
  /** 어느 쪽에 무엇이 적혀 있는지 */
  values: Record<TMergeSide, string>;
}

/** 같은 칸을 서로 다르게 고쳤을 때 어느 쪽을 쓸지 고르는 창 */
export const ScheduleMergeDialog = ({
  conflicts,
  picks,
  onPick,
  onConfirm,
  onClose,
}: {
  conflicts: IMergeConflict[];
  picks: TMergePicks;
  onPick: (field: TMergeField, side: TMergeSide) => void;
  onConfirm: () => void;
  onClose: () => void;
}) => (
  <Modal label="어느 쪽을 쓸까요?" title="어느 쪽을 쓸까요?" onClose={onClose}>
    <p className="text-[0.9rem] break-keep text-muted">같은 칸을 서로 다르게 고쳤어요. 고르지 않은 쪽은 수정하기를 누르면 사라져요.</p>
    <div className="mt-4 flex flex-col gap-4">
      {conflicts.map(({ field, label, values }) => (
        <div key={field} role="group" aria-label={label} className="flex flex-col gap-1.5">
          <span aria-hidden className="text-[0.9rem] font-bold">
            {label}
          </span>
          {SIDES.map(({ id, label: sideLabel }) => {
            const isPicked = picks[field] === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={isPicked}
                onClick={() => onPick(field, id)}
                className={cx(
                  "flex items-center gap-3 rounded-xl border px-4 py-2.5 text-left transition-colors",
                  isPicked ? "border-ink bg-ink/6" : "border-line bg-card hover:border-ink/40",
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-[0.8rem] text-muted">{sideLabel}</span>
                  <span className="mt-0.5 block text-[0.9rem] break-words whitespace-pre-wrap">{values[id]}</span>
                </span>
                <span
                  aria-hidden
                  className={cx("flex size-6 shrink-0 items-center justify-center rounded-full border-2", isPicked ? "border-ink bg-ink text-paper" : "border-line")}
                >
                  {isPicked && <CheckIcon className="size-3.5" />}
                </span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
    <div className="mt-5 flex justify-end gap-1">
      <Button variant="ghost" onClick={onClose}>
        취소
      </Button>
      <Button variant="primary" disabled={conflicts.some(({ field }) => !picks[field])} onClick={onConfirm}>
        이대로 가져오기
      </Button>
    </div>
  </Modal>
);

import { Button, cx, TAP_AREA } from "@/shared/ui/ui";
import type { useDraftHistory } from "@/features/pet/draftHistory";
import { FloatingBar } from "./FloatingBar";
import { UndoIcon } from "./PetIcons";

/** 외형과 집 꾸미기에서 고치는 동안 뜨는 막대. 고친 것도 되돌릴 것도 없으면 숨겨서 게이지 줄이 보이게 한다 */
export const DraftBar = <T,>({ history, isSaving, saveLabel, onSave }: { history: ReturnType<typeof useDraftHistory<T>>; isSaving: boolean; saveLabel: string; onSave: () => void }) => {
  if (!history.isDirty && !history.canUndo) return null;
  return (
    <FloatingBar>
      <button
        type="button"
        aria-label="되돌리기"
        disabled={!history.canUndo || isSaving}
        onClick={history.undo}
        className={cx("flex size-11 shrink-0 items-center justify-center rounded-full border border-line bg-card hover:border-ink/40 enabled:active:opacity-60 disabled:cursor-not-allowed disabled:text-muted/50", TAP_AREA)}
      >
        <UndoIcon className="size-7" />
      </button>
      <Button onClick={history.revert} disabled={!history.isDirty || isSaving} className="h-11">
        처음으로
      </Button>
      <Button variant="primary" onClick={onSave} disabled={!history.isDirty || isSaving} className="h-11 flex-1">
        {isSaving ? "저장하는 중" : saveLabel}
      </Button>
    </FloatingBar>
  );
};

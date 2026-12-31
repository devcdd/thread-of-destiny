import { Button, cx, TAP_AREA } from "@/shared/ui/ui";
import type { useDraftHistory } from "@/features/pet/draftHistory";
import { FloatingBar, PRICED_BUTTON } from "./FloatingBar";
import { UndoIcon } from "./PetIcons";
import { YarnCount } from "./shop/YarnCount";

/** 외형과 집 꾸미기에서 고치는 동안 뜨는 막대. 고친 것도 되돌릴 것도 없으면 숨긴다. cost는 저장할 때 드는 실타래다 */
export const DraftBar = <T,>({
  history,
  edge,
  isSaving,
  saveLabel,
  cost = 0,
  onSave,
}: {
  history: ReturnType<typeof useDraftHistory<T>>;
  edge?: "top" | "bottom";
  isSaving: boolean;
  saveLabel: string;
  cost?: number;
  onSave: () => void;
}) => {
  if (!history.isDirty && !history.canUndo) return null;
  return (
    <FloatingBar edge={edge}>
      <button
        type="button"
        aria-label="되돌리기"
        disabled={!history.canUndo || isSaving}
        onClick={history.undo}
        className={cx("flex size-11 shrink-0 items-center justify-center game-key rounded-full disabled:cursor-not-allowed disabled:opacity-45", TAP_AREA)}
      >
        <UndoIcon className="size-7" />
      </button>
      <Button onClick={history.revert} disabled={!history.isDirty || isSaving} className="h-11">
        처음으로
      </Button>
      <Button variant="primary" onClick={onSave} disabled={!history.isDirty || isSaving} className={cost > 0 ? PRICED_BUTTON : "h-11 flex-1"}>
        {isSaving ? "저장하는 중" : saveLabel}
        {!isSaving && cost > 0 && <YarnCount value={cost} />}
      </Button>
    </FloatingBar>
  );
};

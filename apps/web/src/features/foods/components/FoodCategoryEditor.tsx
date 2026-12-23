import { useState } from "react";
import type { IFoodCategory } from "@/features/foods/api";
import { cleanFoodName, hasFoodCategoryNamed } from "@/features/foods/foods";
import { useDeleteFoodCategoryMutation, useSaveFoodCategoryMutation } from "@/features/foods/mutations";
import { useFoodCategoryOptions, useFoods } from "@/features/foods/queries";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { FIELD, FORM_STACK } from "@/shared/ui/form";
import { useToast } from "@/shared/ui/Toast";
import { Button, cx, Modal } from "@/shared/ui/ui";

// 서버의 categoryNameMaxRunes와 맞춘다.
const NAME_MAX = 10;

/** 먹도감 카테고리를 직접 추가하거나, 추가한 카테고리의 이름을 고치고 지우는 창. category가 null이면 새로 추가한다 */
export const FoodCategoryEditor = ({
  category,
  onSaved,
  onClose,
}: {
  category: IFoodCategory | null;
  onSaved?: (saved: IFoodCategory) => void;
  onClose: () => void;
}) => {
  const toast = useToast();
  const options = useFoodCategoryOptions();
  const foodCount = useFoods().data?.items.filter(item => category && item.categories.includes(category.id)).length ?? 0;
  const [name, setName] = useState(category?.name ?? "");
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string>();
  const saveMutation = useSaveFoodCategoryMutation();
  const deleteMutation = useDeleteFoodCategoryMutation();
  const cleaned = cleanFoodName(name);
  const isDuplicate = hasFoodCategoryNamed(options, cleaned, category?.id);
  const canSave = cleaned !== "" && cleaned !== category?.name && !isDuplicate && !saveMutation.isPending;
  const title = category ? "카테고리 수정하기" : "카테고리 추가";

  const save = async () => {
    if (!canSave) return;
    setError(undefined);
    try {
      const saved = await saveMutation.mutateAsync({ id: category?.id, name: cleaned });
      toast(category ? "수정했어요" : "카테고리를 추가했어요");
      onSaved?.(saved);
      onClose();
    } catch (reason) {
      haptic("error");
      setError(errorText(reason));
    }
  };

  return (
    <Modal label={title} title={title} isDirty={cleaned !== (category?.name ?? "")} onClose={onClose}>
      <form
        className={FORM_STACK}
        onSubmit={event => {
          event.preventDefault();
          void save();
        }}
      >
        <div>
          <label className="relative block">
            <span className="sr-only">카테고리 이름</span>
            <input
              autoFocus
              value={name}
              maxLength={NAME_MAX}
              enterKeyHint="done"
              placeholder="예: 분식"
              autoComplete="off"
              onChange={event => setName(event.target.value)}
              className={cx(FIELD, "h-12 pr-16 font-bold")}
            />
            {name !== "" && (
              <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-[0.75rem] text-muted tabular-nums">
                {[...name].length}/{NAME_MAX}
              </span>
            )}
          </label>
          <p aria-live="polite" className={cx("mt-1.5 text-[0.8rem] break-keep", isDuplicate ? "text-thread" : "text-muted")}>
            {isDuplicate ? "이미 있는 카테고리예요." : "두 사람의 먹도감에 같이 보여요."}
          </p>
        </div>
        {error && <p className="text-[0.85rem] break-keep text-thread">{error}</p>}
        <div className="flex items-center justify-end gap-1">
          {category && (
            <Button variant="ghost" className="mr-auto" onClick={() => setIsDeleting(true)}>
              지우기
            </Button>
          )}
          <Button type="submit" variant="primary" disabled={!canSave}>
            {saveMutation.isPending ? (category ? "수정하는 중" : "추가하는 중") : category ? "수정하기" : "추가"}
          </Button>
        </div>
      </form>
      {isDeleting && category && (
        <ConfirmDialog
          title={`“${category.name}” 카테고리를 지울까요?`}
          description={`두 사람의 먹도감에서 사라져요.${foodCount > 0 ? ` 이 카테고리를 단 음식 ${foodCount}개는 그대로 남아요.` : ""}`}
          confirmLabel="지우기"
          workingLabel="지우는 중"
          onConfirm={async () => {
            await deleteMutation.mutateAsync(category.id);
            toast("지웠어요");
            onClose();
          }}
          onClose={() => setIsDeleting(false)}
        />
      )}
    </Modal>
  );
};

import { useEffect, useState, type ReactNode } from "react";
import { closeWithParent, goUpTo } from "@/app/router";
import { useIsScreenActive } from "@/app/screenStack";
import { eatenDaysCaption, eatenDaysOf, eatenDaysText, foodPostPath, foodRemovalText } from "@/features/foods/foods";
import { useChangeFoodDaysMutation, useDeleteFoodMutation } from "@/features/foods/mutations";
import { photosOf } from "@/features/foods/photos";
import { useFoodCategoryOptions, useFoods } from "@/features/foods/queries";
import type { IMe } from "@/shared/api/types";
import { FormCard } from "@/shared/ui/form";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { LoadState } from "@/shared/ui/LoadState";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { useToast } from "@/shared/ui/Toast";
import { Button, ChevronIcon, cx } from "@/shared/ui/ui";
import { FOOD_FIELD_LABELS, FoodFieldDialog, type TFoodField } from "./FoodFieldDialog";

const LIST_PATH = "/gifts/foods";

/** 항목 이름과 지금 값을 보여 주고, 누르면 그 항목만 고치는 창을 여는 줄 */
const FieldRow = ({ label, value, empty, onClick }: { label: string; value: ReactNode; /** 값이 없을 때 흐리게 적을 말 */ empty?: string; onClick: () => void }) => (
  <button type="button" onClick={onClick} className="flex min-h-13 w-full items-center gap-3 px-4 py-2.5 text-left first:rounded-t-xl last:rounded-b-xl hover:bg-ink/4 active:opacity-60">
    <span className="w-18 shrink-0 text-muted">{label}</span>
    <span className={cx("min-w-0 flex-1 leading-snug break-keep wrap-break-word", !value && "text-muted")}>{value || empty}</span>
    <span className="-mr-1 shrink-0 text-muted [&_svg]:size-4">
      <ChevronIcon direction="right" />
    </span>
  </button>
);

/** 먹은 음식의 항목을 하나씩 골라 고치는 화면. 항목마다 바로 저장된다 */
export const FoodEdit = ({ id, me }: { id: string; me: IMe }) => {
  const query = useFoods();
  const items = query.data?.items;
  const food = items?.find(each => each.id === id);
  const categoryOptions = useFoodCategoryOptions();
  const [field, setField] = useState<TFoodField>();
  const [asking, setAsking] = useState<"uneat" | "delete">();
  const daysMutation = useChangeFoodDaysMutation();
  const deleteMutation = useDeleteFoodMutation();
  const isActive = useIsScreenActive();
  const toast = useToast();
  // 내가 지우거나 바꿨으면 그 자리에서 화면을 닫는다. 여기서는 상대가 지웠거나 먹을 음식으로 바꾼 것만 본다.
  const isMyDoing = !deleteMutation.isIdle || !daysMutation.isIdle;
  const isGone = items !== undefined && !food?.eatenOn && !query.isFetching && !query.isError && !isMyDoing;
  useEffect(() => {
    if (isActive && isGone) goUpTo(foodPostPath(id));
  }, [isActive, isGone, id]);

  const photos = food ? photosOf(food) : [];
  const leave = () => closeWithParent(foodPostPath(id), LIST_PATH);
  const uneat = async () => {
    if (!food) return;
    await daysMutation.mutateAsync({ id, change: { kind: "clear", days: eatenDaysOf(food).map(each => each.day) } });
    toast("먹을 음식으로 바꿨어요");
    leave();
  };
  const remove = async () => {
    await deleteMutation.mutateAsync(id);
    toast("지웠어요");
    leave();
  };

  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader>
        <BackTitle title={food ? `${food.name} 수정하기` : "수정하기"} onBack={goBackOr(foodPostPath(id))} />
      </PageHeader>
      {!food && <LoadState query={query} />}
      {food?.eatenOn && (
        <>
          <p className="px-1 pt-1 pb-3 text-[0.85rem] break-keep text-muted">고칠 항목을 누르세요. 항목마다 바로 저장돼요.</p>
          <FormCard>
            <FieldRow
              label={FOOD_FIELD_LABELS.photos}
              value={
                photos.length > 0 && (
                  <span className="flex items-center gap-1.5">
                    {photos.slice(0, 4).map(photo => (
                      <img key={photo.id} src={photo.thumbUrl} alt="" className="size-10 rounded-lg bg-line object-cover" />
                    ))}
                    <span className="text-[0.85rem] whitespace-nowrap text-muted tabular-nums">{photos.length}장</span>
                  </span>
                )
              }
              empty="사진 넣기"
              onClick={() => setField("photos")}
            />
            <FieldRow label={FOOD_FIELD_LABELS.name} value={food.name} onClick={() => setField("name")} />
            <FieldRow label="메모" value={food.memo} empty="한 줄 메모 적기" onClick={() => setField("memo")} />
            <FieldRow
              label={FOOD_FIELD_LABELS.categories}
              value={categoryOptions
                .filter(each => food.categories.includes(each.id))
                .map(each => each.label)
                .join(", ")}
              empty="고르기"
              onClick={() => setField("categories")}
            />
            <FieldRow label="먹었는지" value="먹은 음식" onClick={() => setAsking("uneat")} />
            <FieldRow label={FOOD_FIELD_LABELS.days} value={eatenDaysCaption(food, me.today)} onClick={() => setField("days")} />
            <FieldRow label={FOOD_FIELD_LABELS.place} value={food.place?.label} empty="장소 고르기" onClick={() => setField("place")} />
          </FormCard>
          <div className="flex justify-center pt-5">
            <Button variant="ghost" className="text-thread hover:text-thread" onClick={() => setAsking("delete")}>
              지우기
            </Button>
          </div>
        </>
      )}
      {food && field && <FoodFieldDialog field={field} food={food} items={items ?? []} me={me} onClose={() => setField(undefined)} />}
      {food && asking === "uneat" && (
        <ConfirmDialog
          title="먹을 음식으로 바꿀까요?"
          description={`먹은 날 ${eatenDaysText(food, me.today)} 지워져요. 사진과 댓글은 남아 있다가 다시 먹은 음식으로 바꾸면 보여요.`}
          confirmLabel="바꾸기"
          cancelLabel="그대로 두기"
          workingLabel="바꾸는 중"
          onConfirm={uneat}
          onClose={() => setAsking(undefined)}
        />
      )}
      {food && asking === "delete" && (
        <ConfirmDialog
          title="이 음식을 먹도감에서 지울까요?"
          description={foodRemovalText(food)}
          confirmLabel="지우기"
          workingLabel="지우는 중"
          onConfirm={remove}
          onClose={() => setAsking(undefined)}
        />
      )}
    </main>
  );
};

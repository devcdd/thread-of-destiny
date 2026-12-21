import { useRef } from "react";
import type { IBucketFood } from "@/features/bucket/api";
import { useSetFoodEatenMutation } from "@/features/foods/mutations";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";

/**
 * 버킷리스트를 체크한 뒤에 이은 먹도감 음식도 오늘 먹은 음식으로 바꿀지 묻는다. 취소해도 버킷리스트 체크는 그대로다.
 * 창이 닫힐 때 onClose에 먹은 음식으로 바꿨는지를 넘긴다
 */
export const LinkedFoodEat = ({ food, today, onClose }: { food: IBucketFood; today: string; onClose: (isEaten: boolean) => void }) => {
  const eatenMutation = useSetFoodEatenMutation();
  const isEatenRef = useRef(false);
  return (
    <ConfirmDialog
      title="먹도감도 먹은 음식으로 바꿀까요?"
      description={`먹도감의 “${food.name}”도 오늘 먹은 음식으로 바꿔요. 취소해도 버킷리스트 체크는 그대로예요.`}
      confirmLabel="바꾸기"
      workingLabel="바꾸는 중"
      tone="neutral"
      onConfirm={async () => {
        await eatenMutation.mutateAsync({ id: food.id, eatenOn: today });
        isEatenRef.current = true;
      }}
      onClose={() => onClose(isEatenRef.current)}
    />
  );
};

import { useRef } from "react";
import type { IBucketFood } from "@/features/bucket/api";
import { formatDayInSentence } from "@/features/foods/foods";
import { useChangeFoodDaysMutation } from "@/features/foods/mutations";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";

/**
 * 버킷리스트를 체크한 뒤에 이은 먹도감 음식도 이룬 날에 먹은 음식으로 바꿀지 묻는다. 안 바꿔도 버킷리스트 체크는 그대로다.
 * 창이 닫힐 때 onClose에 먹은 음식으로 바꿨는지를 넘긴다
 */
export const LinkedFoodEat = ({ food, day, today, onClose }: { food: IBucketFood; day: string; today: string; onClose: (isEaten: boolean) => void }) => {
  const daysMutation = useChangeFoodDaysMutation();
  const isEatenRef = useRef(false);
  return (
    <ConfirmDialog
      title="먹도감도 먹은 음식으로 바꿀까요?"
      description={`먹도감의 “${food.name}”도 ${formatDayInSentence(day, today)} 먹은 음식으로 바꿔요. 안 바꿔도 버킷리스트 체크는 그대로예요.`}
      confirmLabel="바꾸기"
      cancelLabel="버킷리스트만"
      workingLabel="바꾸는 중"
      tone="neutral"
      onConfirm={async () => {
        await daysMutation.mutateAsync({ id: food.id, change: { kind: "add", day } });
        isEatenRef.current = true;
      }}
      onClose={() => onClose(isEatenRef.current)}
    />
  );
};

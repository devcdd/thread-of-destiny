import { useRef } from "react";
import type { IBucketItem, IBucketLink } from "@/features/bucket/api";
import { useSetBucketDoneMutation } from "@/features/bucket/mutations";
import { formatDayInSentence } from "@/features/foods/foods";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";

/**
 * 음식을 먹은 음식으로 바꾼 뒤에 이은 버킷리스트도 먹은 날에 이룬 것으로 체크할지 묻는다. 안 해도 음식은 먹은 음식으로 남는다.
 * 창이 닫힐 때 체크했으면 그 버킷리스트를, 안 했으면 undefined를 onClose에 넘긴다
 */
export const LinkedBucketCheck = ({
  bucket,
  day,
  today,
  onClose,
}: {
  bucket: IBucketLink;
  day: string;
  today: string;
  onClose: (checked: IBucketItem | undefined) => void;
}) => {
  const doneMutation = useSetBucketDoneMutation();
  const checkedRef = useRef<IBucketItem>(undefined);
  return (
    <ConfirmDialog
      title="이은 버킷리스트도 체크할까요?"
      description={`버킷리스트 “${bucket.title}”도 ${formatDayInSentence(day, today)} 이뤘다고 체크해요. 안 해도 음식은 먹은 음식으로 남아요.`}
      confirmLabel="체크하기"
      cancelLabel="먹도감만"
      workingLabel="체크하는 중"
      tone="neutral"
      onConfirm={async () => {
        checkedRef.current = await doneMutation.mutateAsync({ id: bucket.id, done: true, doneOn: day });
      }}
      onClose={() => onClose(checkedRef.current)}
    />
  );
};

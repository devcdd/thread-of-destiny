import { useRef } from "react";
import type { IBucketLink } from "@/features/bucket/api";
import { useSetBucketDoneMutation } from "@/features/bucket/mutations";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";

/**
 * 음식을 먹은 음식으로 바꾼 뒤에 이은 버킷리스트도 체크할지 묻는다. 취소해도 음식은 먹은 음식으로 남는다.
 * 창이 닫힐 때 onClose에 버킷리스트를 체크했는지를 넘긴다
 */
export const LinkedBucketCheck = ({ bucket, onClose }: { bucket: IBucketLink; onClose: (isChecked: boolean) => void }) => {
  const doneMutation = useSetBucketDoneMutation();
  const isCheckedRef = useRef(false);
  return (
    <ConfirmDialog
      title="이은 버킷리스트도 체크할까요?"
      description={`버킷리스트 “${bucket.title}”도 이뤘다고 체크해요. 취소해도 음식은 먹은 음식으로 남아요.`}
      confirmLabel="체크하기"
      workingLabel="체크하는 중"
      tone="neutral"
      onConfirm={async () => {
        await doneMutation.mutateAsync({ id: bucket.id, done: true });
        isCheckedRef.current = true;
      }}
      onClose={() => onClose(isCheckedRef.current)}
    />
  );
};

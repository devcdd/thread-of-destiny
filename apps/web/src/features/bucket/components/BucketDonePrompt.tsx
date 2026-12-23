import { useRef, useState } from "react";
import type { IBucketItem } from "@/features/bucket/api";
import { useDeleteBucketPhotoMutation, useSetBucketDoneMutation, useUploadBucketPhotoMutation } from "@/features/bucket/mutations";
import { usePickedPhoto } from "@/shared/hooks/usePickedPhoto";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { FOOD_PHOTO_SIDE } from "@/shared/lib/resizePhoto";
import { DayPrompt } from "@/shared/ui/DayPrompt";
import { ImageViewer } from "@/shared/ui/ImageViewer";
import { PhotoField } from "@/shared/ui/PhotoField";
import { BucketMemoField } from "./BucketMemoField";

/** 버킷리스트를 체크하면 이룬 날을 묻고, 사진 한 장과 한 줄 메모를 같이 받는다 */
export const BucketDonePrompt = ({
  item,
  today,
  onClose,
  onDone,
}: {
  item: IBucketItem;
  today: string;
  onClose: () => void;
  /** 사진까지 다 저장하고 체크한 뒤에 부른다. hasNewPhoto는 이 창에서 사진을 넣었는지다 */
  onDone: (done: IBucketItem, picked: { day: string; hasNewPhoto: boolean }) => void;
}) => {
  const [memo, setMemo] = useState(item.memo ?? "");
  const [error, setError] = useState<string>();
  const [isViewing, setIsViewing] = useState(false);
  const { picked, isConverting, pick, unpick } = usePickedPhoto({ side: FOOD_PHOTO_SIDE, onError: setError });
  // 사진은 올라갔는데 체크가 실패했을 때, 다시 누르면 같은 사진을 또 올리지 않고 그사이 뺐으면 지운다.
  const uploadedRef = useRef<File>(undefined);
  const doneMutation = useSetBucketDoneMutation();
  const uploadPhotoMutation = useUploadBucketPhotoMutation();
  const deletePhotoMutation = useDeleteBucketPhotoMutation();

  const check = async (day: string) => {
    setError(undefined);
    const file = picked?.file;
    try {
      // 사진부터 올려서, 못 올리면 체크하지 않은 채 이 창에서 다시 해 보게 한다.
      if (file !== uploadedRef.current) {
        if (file) await uploadPhotoMutation.mutateAsync({ id: item.id, file });
        else await deletePhotoMutation.mutateAsync(item.id);
        uploadedRef.current = file;
      }
      const done = await doneMutation.mutateAsync({ id: item.id, done: true, doneOn: day, memo: memo.trim() });
      haptic("success");
      onDone(done, { day, hasNewPhoto: file !== undefined });
    } catch (reason) {
      haptic("error");
      setError(errorText(reason));
    }
  };

  return (
    <>
      <DayPrompt
        title="언제 이뤘어요?"
        name={item.title}
        dayLabel="이룬 날"
        confirmLabel="이뤘어요"
        today={today}
        isDirty={memo !== (item.memo ?? "") || picked !== undefined}
        workingLabel={
          isConverting ? "사진 바꾸는 중" : uploadPhotoMutation.isPending || deletePhotoMutation.isPending || doneMutation.isPending ? "저장하는 중" : undefined
        }
        error={error}
        onClose={onClose}
        onPick={day => void check(day)}
      >
        {!item.photo && (
          <PhotoField url={picked?.url} isConverting={isConverting} onPick={file => void pick(file)} onRemove={unpick} onView={() => setIsViewing(true)} />
        )}
        <BucketMemoField value={memo} hint="안 적어도 돼요" onChange={setMemo} />
      </DayPrompt>
      {isViewing && picked && (
        <ImageViewer images={[{ id: "picked", url: picked.url, fileName: `운명의실-${item.title}.jpg` }]} index={0} title={item.title} onClose={() => setIsViewing(false)} />
      )}
    </>
  );
};

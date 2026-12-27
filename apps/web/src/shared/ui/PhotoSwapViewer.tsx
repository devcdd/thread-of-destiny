import { useRef, useState } from "react";
import { PHOTO_ACCEPT, PHOTO_MAX_BYTES } from "@/features/diary/components/Photos";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { heicToJpeg, isHeicFile } from "@/shared/lib/heic";
import { shrinkPhoto } from "@/shared/lib/resizePhoto";
import { ImageViewer, type IViewerImage } from "./ImageViewer";
import { useToast } from "./Toast";

/**
 * 사진 한 장을 크게 보면서 그 사진만 바꾼다. 고른 사진을 side에 맞게 줄여 onUpload에 넘긴다.
 * 바꾼 뒤에도 닫지 않아서, 올린 뒤에는 image로 새 사진을 넘겨야 한다
 */
export const PhotoSwapViewer = ({
  image,
  title,
  side,
  doneText,
  tooBigText,
  isUploading,
  onUpload,
  onClose,
}: {
  image: IViewerImage;
  title: string;
  /** 올리기 전에 줄일 긴 변 */
  side: number;
  doneText: string;
  tooBigText: string;
  isUploading: boolean;
  onUpload: (file: File) => Promise<unknown>;
  onClose: () => void;
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [isConverting, setIsConverting] = useState(false);
  const toast = useToast();
  const isBusy = isConverting || isUploading;
  const swap = async (file: File | undefined) => {
    if (!file) return;
    setIsConverting(true);
    try {
      const ready = await shrinkPhoto(isHeicFile(file) ? await heicToJpeg(file) : file, side);
      if (ready.size > PHOTO_MAX_BYTES) throw new Error(tooBigText);
      setIsConverting(false);
      await onUpload(ready);
      haptic("soft");
      toast(doneText);
    } catch (reason) {
      haptic("error");
      toast(errorText(reason), "error");
    } finally {
      setIsConverting(false);
    }
  };
  return (
    <>
      <ImageViewer
        images={[image]}
        index={0}
        title={title}
        actions={[
          {
            label: isBusy ? "바꾸는 중" : "바꾸기",
            onClick: () => {
              if (!isBusy) fileRef.current?.click();
            },
          },
        ]}
        onClose={onClose}
      />
      <input
        ref={fileRef}
        type="file"
        accept={PHOTO_ACCEPT}
        hidden
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          void swap(file);
        }}
      />
    </>
  );
};

import { useEffect, useState } from "react";
import { PHOTO_MAX_BYTES } from "@/features/diary/components/Photos";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { heicToJpeg, isHeicFile } from "@/shared/lib/heic";
import { shrinkPhoto } from "@/shared/lib/resizePhoto";

/**
 * 저장을 누르기 전까지 들고 있는 사진 한 장. pick은 고른 사진의 긴 변을 side로 줄여 picked에 둔다.
 * 못 읽거나 너무 크면 onError에 그 까닭을 넘기고, 다시 고르기 시작하면 undefined를 넘긴다
 */
export const usePickedPhoto = ({ side, onError }: { side: number; onError: (text: string | undefined) => void }) => {
  const [picked, setPicked] = useState<{ file: File; url: string }>();
  const [isConverting, setIsConverting] = useState(false);
  useEffect(() => {
    if (!picked) return;
    return () => URL.revokeObjectURL(picked.url);
  }, [picked]);
  const pick = async (file: File) => {
    setIsConverting(true);
    onError(undefined);
    try {
      const ready = await shrinkPhoto(isHeicFile(file) ? await heicToJpeg(file) : file, side);
      if (ready.size > PHOTO_MAX_BYTES) throw new Error("사진은 한 장에 20MB까지 올릴 수 있어요.");
      setPicked({ file: ready, url: URL.createObjectURL(ready) });
      haptic("soft");
    } catch (reason) {
      haptic("warning");
      onError(errorText(reason));
    } finally {
      setIsConverting(false);
    }
  };
  return { picked, isConverting, pick, unpick: () => setPicked(undefined) };
};

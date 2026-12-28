import { useState } from "react";
import { useMe } from "@/features/account/queries";
import { PHOTO_MAX_BYTES } from "@/features/diary/components/Photos";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { heicToJpeg, isHeicFile } from "@/shared/lib/heic";
import { hasPremiumLevel } from "@/shared/lib/premium";
import { shrinkPhoto, SUPER_PHOTO } from "@/shared/lib/resizePhoto";
import { useToast } from "@/shared/ui/Toast";
import type { IChatInput } from "./api";
import { newMessageId } from "./chatState";
import { useSendChatMutation } from "./mutations";

/** 고른 사진을 줄여서 한 장씩 보낸다. 한꺼번에 줄이면 휴대폰 메모리가 모자랄 수 있어서 차례로 한다. 답장이면 첫 장에만 붙인다 */
export const useSendPhotos = () => {
  const isSuper = hasPremiumLevel(useMe().data?.user, "super");
  const { mutate } = useSendChatMutation();
  const toast = useToast();
  const [isPreparing, setIsPreparing] = useState(false);
  const sendPhotos = async (files: File[], { questionId, replyToId }: Pick<IChatInput, "questionId" | "replyToId">) => {
    let replyTo = replyToId;
    setIsPreparing(true);
    for (const file of files) {
      try {
        const jpeg = isHeicFile(file) ? await heicToJpeg(file) : file;
        const photo = isSuper ? await shrinkPhoto(jpeg, SUPER_PHOTO.side, SUPER_PHOTO.quality) : await shrinkPhoto(jpeg);
        if (photo.size > PHOTO_MAX_BYTES) throw new Error("사진은 한 장에 20MB까지 보낼 수 있어요");
        mutate({ id: newMessageId(), photo, questionId, ...(replyTo && { replyToId: replyTo }) });
        replyTo = undefined;
      } catch (reason) {
        haptic("warning");
        toast(errorText(reason));
      }
    }
    setIsPreparing(false);
  };
  return { sendPhotos, isPreparing };
};

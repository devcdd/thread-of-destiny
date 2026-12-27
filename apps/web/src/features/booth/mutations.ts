import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createBoothSheet, deleteBoothSheet, type IBoothSheet } from "./api";
import type { IBoothRecipe } from "./recipe";
import { uploadDraftPhoto } from "@/features/diary/api";
import { queryKeys } from "@/shared/api/queryClient";
import { nativeApp, supports } from "@/shared/lib/nativeApp";
import { PHOTO_SIDE, SUPER_PHOTO, shrinkPhoto } from "@/shared/lib/resizePhoto";
import { HAS_NATIVE_BRIDGE, IS_ANDROID_SHELL } from "@/shared/lib/shell";

const FILE_NAME = "운명의실-네컷.jpg";

const isTouchDevice = () => window.matchMedia("(pointer: coarse)").matches;

/**
 * 앱이면 사진 보관함에, 휴대폰 브라우저면 공유 창에서 사진으로 저장하게, PC면 파일로 내려받는다.
 * 앱은 주소로 내려받아야 저장해서 보관함에 넣은 네컷의 주소를 받아 온다. 돌려준 문구를 토스트로 띄우고, 공유 창을 닫으면 undefined다
 */
const saveBoothImage = async ({ blob, keep }: { blob: Blob; keep: () => Promise<IBoothSheet> }) => {
  if (HAS_NATIVE_BRIDGE && (await supports("saveImage"))) {
    const { url } = await keep();
    await nativeApp.saveImage(url);
    return IS_ANDROID_SHELL ? "갤러리에 저장했어요" : "사진 보관함에 저장했어요";
  }
  const file = new File([blob], FILE_NAME, { type: "image/jpeg" });
  if (isTouchDevice() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return undefined;
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === "AbortError") return undefined;
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = FILE_NAME;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "사진을 내려받았어요";
};

export const useSaveBoothImageMutation = () => useMutation({ mutationFn: saveBoothImage });

/** 오늘 끄적끄적에 쓰던 글의 사진으로 올린다. 서버가 끄적끄적 사진 크기로 다시 줄이니 여기서 먼저 맞춰 두 번 깎이지 않게 한다 */
export const usePostBoothToDiaryMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ blob, day, isSuper }: { blob: Blob; day: string; isSuper: boolean }) => {
      const file = new File([blob], FILE_NAME, { type: "image/jpeg" });
      const ready = isSuper ? await shrinkPhoto(file, SUPER_PHOTO.side, SUPER_PHOTO.quality) : await shrinkPhoto(file, PHOTO_SIDE);
      return uploadDraftPhoto(day, ready);
    },
    onSuccess: (_, { day }) => client.invalidateQueries({ queryKey: queryKeys.day(day) }),
  });
};

const useRefreshSheets = () => {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: queryKeys.boothSheets });
};

/** 완성한 네컷을 보관함에 넣는다. 보관함을 열었을 때 다시 받기를 기다리지 않게 목록 맨 앞에 바로 넣고, 바꾼 것은 뺀다 */
export const useKeepBoothSheetMutation = () => {
  const client = useQueryClient();
  const refresh = useRefreshSheets();
  return useMutation({
    mutationFn: ({ blob, replaces, recipe }: { blob: Blob; replaces?: string; recipe?: IBoothRecipe }) => createBoothSheet(blob, replaces, recipe),
    onSuccess: (sheet, { replaces }) =>
      client.setQueryData<IBoothSheet[]>(queryKeys.boothSheets, sheets => sheets && [sheet, ...sheets.filter(each => each.id !== replaces)]),
    onSettled: refresh,
  });
};

export const useDeleteBoothSheetMutation = () => {
  const client = useQueryClient();
  const refresh = useRefreshSheets();
  return useMutation({
    mutationFn: deleteBoothSheet,
    onSuccess: (_, id) => client.setQueryData<IBoothSheet[]>(queryKeys.boothSheets, sheets => sheets?.filter(each => each.id !== id)),
    onSettled: refresh,
  });
};

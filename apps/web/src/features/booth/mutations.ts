import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  addBoothJamPhoto,
  createBoothJam,
  createBoothPreset,
  createBoothSheet,
  deleteBoothJam,
  deleteBoothJamSlot,
  deleteBoothPreset,
  deleteBoothSheet,
  putBoothJamDraft,
  putBoothJamSlot,
  type IBoothJam,
  type IBoothPreset,
  type IBoothSheet,
} from "./api";
import { deleteSavedDraft, saveDraftForLater, type IBoothDraftState } from "./draft";
import type { TLayoutId } from "./frames";
import { toJamDraft } from "./jam";
import { fromServerPhoto, type IBoothPhoto } from "./photos";
import type { IBoothRecipe, IBoothStyle } from "./recipe";
import { uploadDraftPhoto } from "@/features/diary/api";
import { queryKeys } from "@/shared/api/queryClient";
import { nativeApp, supports } from "@/shared/lib/nativeApp";
import { PHOTO_SIDE, SUPER_PHOTO, shrinkPhoto } from "@/shared/lib/resizePhoto";
import { HAS_NATIVE_BRIDGE, IS_ANDROID_SHELL } from "@/shared/lib/shell";

const FILE_NAME = "운명의실-네컷.jpg";

const isTouchDevice = () => window.matchMedia("(pointer: coarse)").matches;

/**
 * 앱이면 사진 보관함에, 휴대폰 브라우저면 공유 창에서 사진으로 저장하게, PC면 파일로 내려받는다.
 * 실타래를 내고 보관함에 넣은 네컷만 저장하게 먼저 keep을 기다린다. 앱은 주소로 내려받아야 저장해서 그 네컷의 주소를 쓴다.
 * 돌려준 문구를 토스트로 띄우고, 공유 창을 닫으면 undefined다
 */
const saveBoothImage = async ({ blob, keep }: { blob: Blob; keep: () => Promise<IBoothSheet> }) => {
  const sheet = await keep();
  if (HAS_NATIVE_BRIDGE && (await supports("saveImage"))) {
    await nativeApp.saveImage(sheet.url);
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

/**
 * 오늘 끄적끄적에 쓰던 글의 사진으로 올린다. 저장하기처럼 보관함에 넣은 네컷만 올리게 먼저 keep을 기다린다.
 * 서버가 끄적끄적 사진 크기로 다시 줄이니 여기서 먼저 맞춰 두 번 깎이지 않게 한다
 */
export const usePostBoothToDiaryMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ blob, day, isSuper, keep }: { blob: Blob; day: string; isSuper: boolean; keep: () => Promise<IBoothSheet> }) => {
      await keep();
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

/**
 * 완성한 네컷을 보관함에 넣는다. 보관함을 열었을 때 다시 받기를 기다리지 않게 목록 맨 앞에 바로 넣고, 바꾼 것은 뺀다. 같이 찍기로 꾸민 것이면 그 같이 찍기도 목록에서 뺀다.
 * 새로 넣었으면 실타래가 줄어서 실타래 수와 내역을 다시 받는다
 */
export const useKeepBoothSheetMutation = () => {
  const client = useQueryClient();
  const refresh = useRefreshSheets();
  return useMutation({
    mutationFn: ({ blob, ...options }: { blob: Blob; replaces?: string; recipe?: IBoothRecipe; jam?: string }) => createBoothSheet(blob, options),
    onSuccess: (sheet, { replaces, jam }) => {
      client.setQueryData<IBoothSheet[]>(queryKeys.boothSheets, sheets => sheets && [sheet, ...sheets.filter(each => each.id !== replaces)]);
      if (jam) client.setQueryData<IBoothJam[]>(queryKeys.boothJams, jams => jams?.filter(each => each.id !== jam));
    },
    onSettled: (_, __, { jam }) => {
      void refresh();
      // 앞부분이 같은 실타래 내역도 같이 다시 받는다.
      void client.invalidateQueries({ queryKey: queryKeys.gifts });
      if (jam) void client.invalidateQueries({ queryKey: queryKeys.boothJams });
    },
  });
};

const usePutJam = () => {
  const client = useQueryClient();
  return (jam: IBoothJam) => client.setQueryData<IBoothJam[]>(queryKeys.boothJams, jams => jams && (jams.some(each => each.id === jam.id) ? jams.map(each => (each.id === jam.id ? jam : each)) : [jam, ...jams]));
};

const useRefreshJams = () => {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: queryKeys.boothJams });
};

export const useCreateBoothJamMutation = () => {
  const put = usePutJam();
  const refresh = useRefreshJams();
  return useMutation({ mutationFn: (layout: TLayoutId) => createBoothJam(layout), onSuccess: put, onSettled: refresh });
};

/** 같이 찍기의 내 칸에 사진을 넣는다. 서버가 저장본 칸보다 크게 받아 그대로 두니 기기에서 이미 줄인 사진을 준다 */
export const useFillJamSlotMutation = () => {
  const put = usePutJam();
  const refresh = useRefreshJams();
  return useMutation({ mutationFn: ({ jam, slot, blob }: { jam: string; slot: number; blob: Blob }) => putBoothJamSlot(jam, slot, blob), onSuccess: put, onSettled: refresh });
};

export const useClearJamSlotMutation = () => {
  const put = usePutJam();
  const refresh = useRefreshJams();
  return useMutation({ mutationFn: ({ jam, slot }: { jam: string; slot: number }) => deleteBoothJamSlot(jam, slot), onSuccess: put, onSettled: refresh });
};

export const useDeleteBoothJamMutation = () => {
  const client = useQueryClient();
  const refresh = useRefreshJams();
  return useMutation({
    mutationFn: deleteBoothJam,
    onSuccess: (_, id) => client.setQueryData<IBoothJam[]>(queryKeys.boothJams, jams => jams?.filter(each => each.id !== id)),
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

/** 세팅을 저장한다. 같은 세팅이 이미 있으면 서버가 있던 것을 줘서, 목록에 없던 것일 때만 맨 앞에 더한다 */
export const useSaveBoothPresetMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (style: IBoothStyle) => createBoothPreset(style),
    onSuccess: preset => client.setQueryData<IBoothPreset[]>(queryKeys.boothPresets, presets => (presets && !presets.some(each => each.id === preset.id) ? [preset, ...presets] : presets)),
    onSettled: () => client.invalidateQueries({ queryKey: queryKeys.boothPresets }),
  });
};

export const useDeleteBoothPresetMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: deleteBoothPreset,
    onSuccess: (_, id) => client.setQueryData<IBoothPreset[]>(queryKeys.boothPresets, presets => presets?.filter(each => each.id !== id)),
    onSettled: () => client.invalidateQueries({ queryKey: queryKeys.boothPresets }),
  });
};

/** 만들던 네컷을 이 기기에 임시 저장한다 */
export const useSaveBoothDraftMutation = (userId: string) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (state: IBoothDraftState) => saveDraftForLater(userId, state),
    onSettled: () => client.invalidateQueries({ queryKey: queryKeys.boothDrafts(userId) }),
  });
};

export const useDeleteBoothDraftMutation = (userId: string) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteSavedDraft(userId, id),
    onSettled: () => client.invalidateQueries({ queryKey: queryKeys.boothDrafts(userId) }),
  });
};

interface IJamDraftSave {
  jam: string;
  state: IBoothDraftState;
  /** 꾸미기 시작할 때 칸에 들어 있던 사진 */
  slots: string[];
  base?: string;
  force: boolean;
  /** 이미 올린 사진. 실패해서 다시 저장할 때 또 올리지 않게 부르는 쪽이 들고 있는다 */
  uploaded: Map<string, IBoothPhoto>;
}

/** 같이 찍기를 꾸미던 것을 서버에 임시 저장해 두 사람이 이어서 꾸민다. 기기에서 더 담은 사진은 먼저 올린다 */
export const useSaveJamDraftMutation = () => {
  const put = usePutJam();
  const refresh = useRefreshJams();
  return useMutation({
    mutationFn: async ({ jam, state, slots, base, force, uploaded }: IJamDraftSave) => {
      for (const photo of [...state.picks, ...state.cells]) {
        if (photo?.blob && !uploaded.has(photo.key)) uploaded.set(photo.key, fromServerPhoto(await addBoothJamPhoto(jam, photo.blob)));
      }
      const onServer = (photo: IBoothPhoto) => uploaded.get(photo.key) ?? photo;
      const shared = { ...state, picks: state.picks.map(onServer), cells: state.cells.map(cell => cell && onServer(cell)) };
      return putBoothJamDraft(jam, { state: toJamDraft(shared, slots), base, force });
    },
    onSuccess: put,
    onSettled: refresh,
  });
};

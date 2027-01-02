import { useEffect, useRef, useState } from "react";
import type { IPhoto } from "@/features/diary/api";
import { PHOTO_MAX_BYTES } from "@/features/diary/components/Photos";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { heicToJpeg, isHeicFile } from "@/shared/lib/heic";
import { moveItem } from "@/shared/lib/reorder";
import { FOOD_PHOTO_SIDE, shrinkPhoto } from "@/shared/lib/resizePhoto";
import type { IFoodItem } from "./api";
import { useSaveFoodPhotosMutation } from "./mutations";
import { FOOD_PHOTOS_MAX, tileOf, type IFoodPhotoTile } from "./photos";

/**
 * 저장을 누르기 전까지 들고 있는 음식 사진들. saved는 창을 열 때 이미 있던 사진이다.
 * 고르거나 빼거나 차례를 바꾼 것은 save를 불러야 서버에 남는다
 */
export const useFoodPhotos = (saved: IPhoto[], onError: (text: string | undefined) => void) => {
  const [initial] = useState(saved);
  const [tiles, setTiles] = useState<IFoodPhotoTile[]>(() => initial.map(tileOf));
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [isConverting, setIsConverting] = useState(false);
  const mutation = useSaveFoodPhotosMutation();
  const sequenceRef = useRef(0);
  const urlsRef = useRef(new Set<string>());
  useEffect(() => {
    const urls = urlsRef.current;
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, []);

  const add = async (files: File[]) => {
    const room = FOOD_PHOTOS_MAX - tiles.length;
    onError(undefined);
    setIsConverting(true);
    try {
      // 여러 장을 한꺼번에 디코딩하면 휴대폰 메모리가 모자랄 수 있어서 한 장씩 줄인다.
      for (const file of files.slice(0, room)) {
        const ready = await shrinkPhoto(isHeicFile(file) ? await heicToJpeg(file) : file, FOOD_PHOTO_SIDE);
        if (ready.size > PHOTO_MAX_BYTES) throw new Error("사진은 한 장에 20MB까지 올릴 수 있어요.");
        const url = URL.createObjectURL(ready);
        urlsRef.current.add(url);
        const key = `local-${++sequenceRef.current}`;
        setTiles(current => [...current, { key, url, thumbUrl: url, file: ready }]);
      }
      if (files.length > room) {
        haptic("warning");
        onError(`사진은 ${FOOD_PHOTOS_MAX}장까지라서 ${room}장만 담았어요.`);
      } else haptic("soft");
    } catch (reason) {
      haptic("warning");
      onError(errorText(reason));
    } finally {
      setIsConverting(false);
    }
  };

  const remove = (key: string) => {
    const tile = tiles.find(each => each.key === key);
    onError(undefined);
    setTiles(current => current.filter(each => each.key !== key));
    if (tile?.photo) setRemovedIds(current => [...current, tile.photo!.id]);
  };

  return {
    tiles,
    isConverting,
    isSaving: mutation.isPending,
    isDirty: tiles.map(tile => tile.key).join() !== initial.map(photo => photo.id).join(),
    hasNew: tiles.some(tile => !tile.photo),
    add,
    remove,
    move: (from: number, to: number) => setTiles(current => moveItem(current, from, to)),
    /** 바꿀 것이 없었으면 undefined를 돌려준다 */
    save: (food: IFoodItem) =>
      mutation.mutateAsync({
        food,
        tiles,
        removedIds,
        onUploaded: (key, photo) => setTiles(current => current.map(tile => (tile.key === key ? { ...tile, photo } : tile))),
      }),
    removeSaved: (food: IFoodItem) => mutation.mutateAsync({ food, tiles: [], removedIds: initial.map(photo => photo.id), onUploaded: () => undefined }),
  };
};

export type TFoodPhotos = ReturnType<typeof useFoodPhotos>;

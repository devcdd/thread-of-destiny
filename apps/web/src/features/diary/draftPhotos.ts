import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { ApiError } from "@/shared/api/client";
import { deleteDraftPhoto, uploadDraftPhoto, type IDay, type IPhoto } from "./api";
import { queryKeys } from "@/shared/api/queryClient";
import { errorText } from "@/shared/lib/errorText";
import { useLatestRef } from "@/shared/hooks/useLatestRef";

/** 글쓰기에서 고르자마자 미리 올리는 사진 한 장 */
export interface IDraftPhotoTile {
  /** 화면에서만 쓰는 이름. 다 올라가기 전에는 사진 id가 없다 */
  key: string;
  previewUrl: string;
  /** 크게 볼 때 쓰는 주소. 이 화면에서 고른 사진은 올린 뒤에도 기기에 있는 것을 써서 다시 받지 않는다 */
  fullUrl: string;
  status: "uploading" | "done" | "failed";
  /** 다 올라간 사진. 글을 남길 때 이 id를 보낸다 */
  photo?: IPhoto;
}

interface ITile extends IDraftPhotoTile {
  /** 올리다 실패하면 다시 올리려고 둔다 */
  file?: File;
}

const tileOf = (photo: IPhoto): ITile => ({ key: photo.id, previewUrl: photo.thumbUrl, fullUrl: photo.url, status: "done", photo });

/**
 * 그날 글에 붙일 사진을 고르는 대로 서버에 올려 둔다. 남길 때는 올려 둔 사진 id만 보내면 돼서 사진을 기다리지 않는다.
 * saved는 서버가 알려 준 이미 올려 둔 사진이다. 화면을 나갔다 와도 그대로 보인다
 */
export const useDraftPhotos = (day: string, saved: IPhoto[], onError: (message: string | undefined) => void) => {
  const queryClient = useQueryClient();
  const [tiles, setTiles] = useState<ITile[]>(() => saved.map(tileOf));
  // 이 화면에서 뺀 사진 id. 지우는 요청이 끝나기 전에 받은 목록에 남아 있어도 되살리지 않는다.
  const removedRef = useRef(new Set<string>());
  // 올리는 중에 뺀 사진의 key. 다 올라오면 서버에서도 지운다.
  const droppedRef = useRef(new Set<string>());
  const queueRef = useRef(Promise.resolve());
  const sequenceRef = useRef(0);
  const urlsRef = useRef(new Set<string>());
  const onErrorRef = useLatestRef(onError);

  useEffect(() => {
    const urls = urlsRef.current;
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, []);

  // 화면을 나갔다 와도 올려 둔 사진이 바로 보이게 그날 캐시에도 적는다.
  const setCached = (update: (photos: IPhoto[]) => IPhoto[]) =>
    queryClient.setQueryData<IDay>(queryKeys.day(day), old => (old ? { ...old, myDraftPhotos: update(old.myDraftPhotos ?? []) } : old));

  // 다른 기기에서 올렸거나 이 화면을 열기 전에 올라간 사진이 뒤늦게 오면 받는다. 목록에서 빠진 사진은 빼지 않는다.
  // 방금 올린 사진이 그 전에 보낸 조회 결과에는 없을 수 있어서다.
  useEffect(() => {
    setTiles(current => {
      const known = new Set(current.flatMap(tile => (tile.photo ? [tile.photo.id] : [])));
      const fresh = saved.filter(photo => !known.has(photo.id) && !removedRef.current.has(photo.id));
      return fresh.length > 0 ? [...current, ...fresh.map(tileOf)] : current;
    });
  }, [saved]);

  const release = (tile: ITile) => {
    if (!urlsRef.current.delete(tile.previewUrl)) return;
    URL.revokeObjectURL(tile.previewUrl);
  };

  const upload = (key: string, file: File) => {
    // 화면을 나갔다 와도 고른 차례대로 보이게 한 장씩 올린다. 서버는 올라온 차례대로 목록을 준다.
    queueRef.current = queueRef.current.then(async () => {
      if (droppedRef.current.delete(key)) return;
      try {
        const photo = await uploadDraftPhoto(day, file);
        if (droppedRef.current.delete(key)) {
          removedRef.current.add(photo.id);
          await deleteDraftPhoto(day, photo.id).catch(() => undefined);
          return;
        }
        setTiles(current => current.map(tile => (tile.key === key ? { ...tile, status: "done", photo } : tile)));
        setCached(photos => [...photos, photo]);
      } catch (reason) {
        if (droppedRef.current.delete(key)) return;
        setTiles(current => current.map(tile => (tile.key === key ? { ...tile, status: "failed" } : tile)));
        onErrorRef.current(`사진을 올리지 못했어요. ${errorText(reason)}`);
      }
    });
  };

  const add = (files: File[]) => {
    const added = files.map(file => {
      const previewUrl = URL.createObjectURL(file);
      urlsRef.current.add(previewUrl);
      return { key: `local-${++sequenceRef.current}`, previewUrl, fullUrl: previewUrl, status: "uploading" as const, file };
    });
    setTiles(current => [...current, ...added]);
    for (const tile of added) upload(tile.key, tile.file);
  };

  const drop = (tile: ITile) => {
    release(tile);
    if (tile.status === "uploading") droppedRef.current.add(tile.key);
    if (tile.photo) removedRef.current.add(tile.photo.id);
  };

  const remove = (key: string) => {
    const tile = tiles.find(item => item.key === key);
    if (!tile) return;
    onErrorRef.current(undefined);
    setTiles(current => current.filter(item => item.key !== key));
    drop(tile);
    const { photo } = tile;
    if (!photo) return;
    setCached(photos => photos.filter(item => item.id !== photo.id));
    deleteDraftPhoto(day, photo.id).catch((reason: unknown) => {
      // 이미 없는 사진이면 뺀 것과 같다.
      if (reason instanceof ApiError && reason.status === 404) return;
      // 서버에 남은 사진을 화면에서만 지우면 다음에 다시 나타나서, 못 지웠으면 도로 보여 준다.
      removedRef.current.delete(photo.id);
      setCached(photos => [...photos, photo]);
      onErrorRef.current(`사진을 빼지 못했어요. ${errorText(reason)}`);
    });
  };

  const retry = (key: string) => {
    const tile = tiles.find(item => item.key === key);
    if (!tile?.file || tile.status !== "failed") return;
    const { file } = tile;
    onErrorRef.current(undefined);
    setTiles(current => current.map(item => (item.key === key ? { ...item, status: "uploading" } : item)));
    upload(key, file);
  };

  /** 서버에서 그날 올려 둔 사진을 한꺼번에 지운 뒤에 화면을 비운다. 올리는 중인 사진은 다 올라오면 지운다 */
  const forget = () => {
    tiles.forEach(drop);
    setTiles([]);
    setCached(() => []);
  };

  return { tiles: tiles as IDraftPhotoTile[], add, remove, retry, forget };
};

export type TDraftPhotos = ReturnType<typeof useDraftPhotos>;

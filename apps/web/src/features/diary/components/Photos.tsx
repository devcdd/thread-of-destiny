import { useEffect, useRef, useState } from "react";
import type { IPhoto } from "@/features/diary/api";
import type { TDraftPhotos } from "@/features/diary/draftPhotos";
import { haptic } from "@/shared/lib/haptics";
import { HEIC_ACCEPT, heicToJpeg, isHeicFile } from "@/shared/lib/heic";
import { hasPremiumLevel } from "@/shared/lib/premium";
import { shrinkPhoto, SUPER_PHOTO } from "@/shared/lib/resizePhoto";
import { useMe } from "@/features/account/queries";
import { ImageViewer, type IViewerImage } from "@/shared/ui/ImageViewer";
import { CloseIcon, cx } from "@/shared/ui/ui";

/** 사람마다 하루(글 하나)에 올릴 수 있는 사진 수와 슈퍼 프리미엄의 수. 서버 diary/photos.go의 PhotosPerEntry, SuperPhotosPerEntry와 맞춘다 */
const PHOTOS_PER_ENTRY = 2;
const SUPER_PHOTOS_PER_ENTRY = 10;
/** 한 장의 최대 크기. 서버의 photoMaxBytes와 맞춘다. 브라우저에서 줄인 뒤의 크기로 본다 */
export const PHOTO_MAX_BYTES = 20 * 1024 * 1024;
// 아이폰 사진(HEIC)은 고를 수 있는 형식을 이렇게 좁혀 두면 기기가 JPEG로 바꿔서 넘긴다. PC는 HEIC를 골라 브라우저에서 바꾼다.
export const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp" + HEIC_ACCEPT;

/** 한 장이면 원래 비율로, 두 장이면 정사각형 두 칸으로, 더 많으면 세 칸씩 보여 준다. 누르면 크게 연다 */
export const PhotoGrid = ({ photos }: { photos: IPhoto[] }) => {
  const [openedIndex, setOpenedIndex] = useState<number>();
  if (photos.length === 0) return null;
  return (
    <>
      <div className={cx("mt-3 grid gap-1.5", photos.length === 2 && "grid-cols-2", photos.length > 2 && "grid-cols-3")}>
        {photos.map((photo, index) => (
          <button
            key={photo.id}
            type="button"
            aria-label={photos.length > 1 ? `사진 ${index + 1} 크게 보기` : "사진 크게 보기"}
            onClick={() => setOpenedIndex(index)}
            className="overflow-hidden rounded-2xl bg-line"
          >
            <img
              src={photo.thumbUrl}
              alt=""
              loading="lazy"
              className={cx("w-full object-cover", photos.length > 1 ? "aspect-square" : "max-h-80")}
              style={photos.length > 1 ? undefined : { aspectRatio: `${photo.width} / ${photo.height}` }}
            />
          </button>
        ))}
      </div>
      {openedIndex !== undefined && (
        <ImageViewer images={photos.map(toViewerImage)} index={openedIndex} onIndexChange={setOpenedIndex} onClose={() => setOpenedIndex(undefined)} />
      )}
    </>
  );
};

/** 끄적끄적 사진을 큰 이미지 보기에 넘길 모양으로 바꾼다 */
export const toViewerImage = (photo: IPhoto): IViewerImage => ({ id: photo.id, url: photo.url, fileName: `운명의실-${photo.id}.jpg` });

/** 글쓰기 칸 아래에서 사진을 고르고 빼는 줄. 고른 사진은 바로 올라가고, 글에 붙이는 일은 부모가 남길 때 한다 */
export const PhotoPicker = ({
  existing,
  removedIds,
  onRemoveExisting,
  drafts,
  onError,
}: {
  /** 고치는 글에 이미 붙은 사진 */
  existing: IPhoto[];
  /** existing 가운데 빼기로 한 사진. 글을 고쳐야 실제로 빠진다 */
  removedIds: string[];
  onRemoveExisting: (photoId: string) => void;
  drafts: TDraftPhotos;
  onError: (message: string) => void;
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [converting, setConverting] = useState(false);
  const isSuper = hasPremiumLevel(useMe().data?.user, "super");
  const max = isSuper ? SUPER_PHOTOS_PER_ENTRY : PHOTOS_PER_ENTRY;
  const kept = existing.filter(photo => !removedIds.includes(photo.id));
  const count = kept.length + drafts.tiles.length;
  const rowRef = useRef<HTMLDivElement>(null);
  // 사진이 늘어 줄이 넘치면 방금 고른 사진과 더하기 버튼이 보이게 끝으로 넘긴다.
  useEffect(() => {
    rowRef.current?.scrollTo({ left: rowRef.current.scrollWidth });
  }, [count]);
  // 여러 장이면 스크린 리더가 버튼마다 같은 이름을 읽지 않게 순서를 붙인다.
  const photoName = (order: number) => (count > 1 ? `사진 ${order}` : "사진");

  // 빼기 버튼의 누르는 자리가 칸 밖으로 넓어지므로 둥글게 자르는 것은 칸이 아니라 안쪽 그림과 덮개에 건다.
  const tile = "relative size-16 shrink-0";
  const cover = "absolute inset-0 rounded-xl";
  // TAP_AREA는 relative를 같이 걸어서 absolute인 이 버튼을 사진 아래로 밀어낸다. 누르는 자리만 따로 넓힌다.
  const removeButton =
    "absolute top-0.5 right-0.5 flex size-7 items-center justify-center rounded-full bg-black/60 text-white active:opacity-60 after:absolute after:-inset-2 [&_svg]:size-4";
  return (
    <div className="flex items-end gap-2">
      {/* 슈퍼 프리미엄은 열 장까지라 줄을 늘리지 않고 옆으로 넘긴다. 빼기 버튼의 누르는 자리가 위에서 잘리지 않게 그만큼 안쪽을 띄운다. */}
      <div ref={rowRef} className="-mt-2 flex min-w-0 flex-1 items-center gap-2 overflow-x-auto pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {kept.map((photo, index) => (
          <div key={photo.id} className={tile}>
            <img src={photo.thumbUrl} alt="" className="size-full rounded-xl bg-line object-cover" />
            <button type="button" aria-label={`${photoName(index + 1)} 빼기`} className={removeButton} onClick={() => onRemoveExisting(photo.id)}>
              <CloseIcon />
            </button>
          </div>
        ))}
        {drafts.tiles.map(({ key, previewUrl, status }, index) => (
          <div key={key} className={tile}>
            <img src={previewUrl} alt="" className="size-full rounded-xl bg-line object-cover" />
            {status === "uploading" && (
              <span role="status" aria-label={`${photoName(kept.length + index + 1)} 올리는 중`} className={cx(cover, "flex items-center justify-center bg-black/35")}>
                <span className="size-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              </span>
            )}
            {status === "failed" && (
              <button
                type="button"
                onClick={() => drafts.retry(key)}
                className={cx(cover, "flex items-end justify-center bg-black/55 pb-1.5 font-sans text-[11px] font-bold text-white active:opacity-60")}
              >
                다시 올리기
              </button>
            )}
            <button type="button" aria-label={`${photoName(kept.length + index + 1)} 빼기`} className={removeButton} onClick={() => drafts.remove(key)}>
              <CloseIcon />
            </button>
          </div>
        ))}
        {count < max && (
          <button
            type="button"
            disabled={converting}
            onClick={() => fileRef.current?.click()}
            className="flex size-16 shrink-0 flex-col items-center justify-center rounded-xl border border-dashed border-line text-[0.75rem] text-muted hover:border-ink/40 hover:text-ink disabled:opacity-60"
          >
            {converting ? (
              "바꾸는 중"
            ) : (
              <>
                <span className="text-[1.2rem] leading-none">+</span>
                사진
              </>
            )}
          </button>
        )}
      </div>
      <span className="shrink-0 font-sans text-[11px] text-muted tabular-nums">
        사진 {count} / {max}
      </span>
      <input
        ref={fileRef}
        type="file"
        accept={PHOTO_ACCEPT}
        multiple
        hidden
        onChange={async event => {
          const picked = [...(event.target.files ?? [])];
          event.target.value = "";
          const room = max - count;
          let ready = picked.slice(0, room);
          if (ready.length > 0) {
            setConverting(true);
            try {
              // 여러 장을 한꺼번에 디코딩하면 휴대폰 메모리가 모자랄 수 있어서 한 장씩 줄인다.
              const shrunk: File[] = [];
              for (const file of ready) {
                const jpeg = isHeicFile(file) ? await heicToJpeg(file) : file;
                shrunk.push(isSuper ? await shrinkPhoto(jpeg, SUPER_PHOTO.side, SUPER_PHOTO.quality) : await shrinkPhoto(jpeg));
              }
              ready = shrunk;
            } catch (reason) {
              haptic("warning");
              onError(reason instanceof Error ? reason.message : "HEIC 사진을 읽지 못했어요.");
              return;
            } finally {
              setConverting(false);
            }
          }
          if (ready.some(file => file.size > PHOTO_MAX_BYTES)) {
            haptic("warning");
            onError("사진은 한 장에 20MB까지 올릴 수 있어요.");
            return;
          }
          if (picked.length > room) haptic("warning");
          else if (picked.length > 0) haptic("soft");
          if (picked.length > room) onError(`사진은 하루에 ${max}장까지라서 ${room}장만 담았어요.`);
          drafts.add(ready);
        }}
      />
    </div>
  );
};

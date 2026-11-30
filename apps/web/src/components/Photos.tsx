import { useEffect, useRef, useState } from "react";
import type { IPhoto } from "../api";
import { haptic } from "../haptics";
import { ChevronIcon, cx, useScrollLock } from "./ui";

/** 사람마다 하루(글 하나)에 올릴 수 있는 사진 수. 서버의 photosPerEntry와 맞춘다 */
export const PHOTOS_PER_ENTRY = 2;
/** 원본 한 장의 최대 크기. 서버의 photoMaxBytes와 맞춘다 */
export const PHOTO_MAX_BYTES = 20 * 1024 * 1024;
// 아이폰 사진(HEIC)은 고를 수 있는 형식을 이렇게 좁혀 두면 기기가 JPEG로 바꿔서 넘긴다.
export const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp";

/** 한 장이면 원래 비율로, 두 장이면 정사각형 두 칸으로 보여 준다. 누르면 크게 연다 */
export const PhotoGrid = ({ photos }: { photos: IPhoto[] }) => {
  const [openedIndex, setOpenedIndex] = useState<number>();
  if (photos.length === 0) return null;
  return (
    <>
      <div className={cx("mt-3 grid gap-1.5", photos.length > 1 && "grid-cols-2")}>
        {photos.map((photo, index) => (
          <button
            key={photo.id}
            type="button"
            aria-label="사진 크게 보기"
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
        <PhotoViewer photos={photos} index={openedIndex} onIndexChange={setOpenedIndex} onClose={() => setOpenedIndex(undefined)} />
      )}
    </>
  );
};

const ARROW =
  "absolute top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur hover:bg-black/65";

/** 큰 사진 보기. 화살표 버튼, 키보드 좌우, 스와이프로 넘기고 끝에서는 처음으로 돌아간다 */
const PhotoViewer = ({
  photos,
  index,
  onIndexChange,
  onClose,
}: {
  photos: IPhoto[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}) => {
  const hasMany = photos.length > 1;
  const touchRef = useRef<{ x: number; y: number }>(undefined);
  const go = (step: number) => {
    haptic("selection");
    onIndexChange((index + step + photos.length) % photos.length);
  };
  const goRef = useRef(go);
  goRef.current = go;
  useScrollLock();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") goRef.current(1);
      if (event.key === "ArrowLeft") goRef.current(-1);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const photo = photos[index]!;
  return (
    <div
      role="dialog"
      aria-modal
      aria-label={`사진 ${index + 1} / ${photos.length}`}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-3 select-none"
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
      // 뷰어는 글 칸 안에 그려져서 터치가 일기 화면의 좌우 넘기기까지 올라간다.
      onTouchStart={event => {
        event.stopPropagation();
        const touch = event.touches[0];
        touchRef.current = touch ? { x: touch.clientX, y: touch.clientY } : undefined;
      }}
      onTouchEnd={event => {
        event.stopPropagation();
        const start = touchRef.current;
        const touch = event.changedTouches[0];
        touchRef.current = undefined;
        if (!hasMany || !start || !touch) return;
        const dx = touch.clientX - start.x;
        if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(touch.clientY - start.y) * 1.5) return;
        go(dx < 0 ? 1 : -1);
      }}
    >
      <img key={photo.id} src={photo.url} alt="" className="max-h-full max-w-full rounded-xl object-contain" />
      <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 pt-[max(0.75rem,env(safe-area-inset-top))] font-sans text-white">
        <span className="text-[13px] tabular-nums opacity-80">{hasMany ? `${index + 1} / ${photos.length}` : ""}</span>
        <button type="button" aria-label="닫기" onClick={onClose} className="flex size-10 items-center justify-center rounded-full text-[22px] hover:bg-white/15">
          ×
        </button>
      </div>
      {hasMany && (
        <>
          <button type="button" aria-label="이전 사진" onClick={() => go(-1)} className={cx(ARROW, "left-3")}>
            <ChevronIcon direction="left" />
          </button>
          <button type="button" aria-label="다음 사진" onClick={() => go(1)} className={cx(ARROW, "right-3")}>
            <ChevronIcon direction="right" />
          </button>
        </>
      )}
    </div>
  );
};

export interface IPhotoDraft {
  /** 새로 고른 사진 */
  add: File[];
  /** 지우기로 한 기존 사진 id */
  remove: string[];
}

/** 글쓰기 칸 아래에서 사진을 고르고 빼는 줄. 저장은 부모가 한다 */
export const PhotoPicker = ({
  existing,
  draft,
  onChange,
  onError,
}: {
  existing: IPhoto[];
  draft: IPhotoDraft;
  onChange: (draft: IPhotoDraft) => void;
  onError: (message: string) => void;
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const kept = existing.filter(photo => !draft.remove.includes(photo.id));
  const count = kept.length + draft.add.length;
  const [previews, setPreviews] = useState<string[]>([]);
  useEffect(() => {
    const urls = draft.add.map(file => URL.createObjectURL(file));
    setPreviews(urls);
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, [draft.add]);

  const tile = "relative size-16 shrink-0 overflow-hidden rounded-xl bg-line";
  const removeButton =
    "absolute top-0.5 right-0.5 flex size-5 items-center justify-center rounded-full bg-black/60 font-sans text-[12px] text-white";
  return (
    <div className="flex items-center gap-2">
      {kept.map(photo => (
        <div key={photo.id} className={tile}>
          <img src={photo.thumbUrl} alt="" className="size-full object-cover" />
          <button type="button" aria-label="사진 빼기" className={removeButton} onClick={() => onChange({ ...draft, remove: [...draft.remove, photo.id] })}>
            ×
          </button>
        </div>
      ))}
      {previews.map((url, index) => (
        <div key={url} className={tile}>
          <img src={url} alt="" className="size-full object-cover" />
          <button
            type="button"
            aria-label="사진 빼기"
            className={removeButton}
            onClick={() => onChange({ ...draft, add: draft.add.filter((_, i) => i !== index) })}
          >
            ×
          </button>
        </div>
      ))}
      {count < PHOTOS_PER_ENTRY && (
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="flex size-16 shrink-0 flex-col items-center justify-center rounded-xl border border-dashed border-line text-[0.75rem] text-muted hover:border-ink/40 hover:text-ink"
        >
          <span className="text-[1.2rem] leading-none">+</span>
          사진
        </button>
      )}
      <span className="ml-auto self-end font-sans text-[11px] text-muted tabular-nums">
        사진 {count} / {PHOTOS_PER_ENTRY}
      </span>
      <input
        ref={fileRef}
        type="file"
        accept={PHOTO_ACCEPT}
        multiple
        hidden
        onChange={event => {
          const picked = [...(event.target.files ?? [])];
          event.target.value = "";
          const tooBig = picked.find(file => file.size > PHOTO_MAX_BYTES);
          if (tooBig) {
            haptic("warning");
            onError("사진은 한 장에 20MB까지 올릴 수 있어요.");
            return;
          }
          const room = PHOTOS_PER_ENTRY - count;
          if (picked.length > room) haptic("warning");
          else if (picked.length > 0) haptic("soft");
          if (picked.length > room) onError(`사진은 하루에 ${PHOTOS_PER_ENTRY}장까지라서 ${room}장만 담았어요.`);
          onChange({ ...draft, add: [...draft.add, ...picked.slice(0, room)] });
        }}
      />
    </div>
  );
};

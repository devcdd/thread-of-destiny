import { useEffect, useRef, useState, type RefObject } from "react";
import type { IPhoto } from "@/features/diary/api";
import type { IDraftPhotoTile, TDraftPhotos } from "@/features/diary/draftPhotos";
import { useDragReorder } from "@/shared/hooks/useDragReorder";
import { haptic } from "@/shared/lib/haptics";
import { HEIC_ACCEPT, heicToJpeg, isHeicFile } from "@/shared/lib/heic";
import { hasPremiumLevel } from "@/shared/lib/premium";
import { shrinkPhoto, SUPER_PHOTO } from "@/shared/lib/resizePhoto";
import { useMe } from "@/features/account/queries";
import { ImageViewer, type IViewerImage } from "@/shared/ui/ImageViewer";
import { ChevronIcon, CloseIcon, cx, smoothScroll } from "@/shared/ui/ui";

/** 사람마다 하루(글 하나)에 올릴 수 있는 사진 수와 슈퍼 프리미엄의 수. 서버 diary/photos.go의 PhotosPerEntry, SuperPhotosPerEntry와 맞춘다 */
const PHOTOS_PER_ENTRY = 2;
const SUPER_PHOTOS_PER_ENTRY = 10;
/** 한 장의 최대 크기. 서버의 photoMaxBytes와 맞춘다. 브라우저에서 줄인 뒤의 크기로 본다 */
export const PHOTO_MAX_BYTES = 20 * 1024 * 1024;
// 아이폰 사진(HEIC)은 고를 수 있는 형식을 이렇게 좁혀 두면 기기가 JPEG로 바꿔서 넘긴다. PC는 HEIC를 골라 브라우저에서 바꾼다.
export const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp" + HEIC_ACCEPT;

// 썸네일의 긴 변. 서버 imaging의 썸네일 크기와 맞춘다.
const THUMB_SIDE = 480;

/** 폭을 꽉 채우면 썸네일이 흐린 화면이 있어서, 화면 밀도에 맞춰 브라우저가 큰 사진을 고를 수 있게 한다 */
export const srcSetOf = ({ url, thumbUrl, width, height }: IPhoto) => {
  const thumbWidth = Math.round((width * Math.min(THUMB_SIDE, Math.max(width, height))) / Math.max(width, height));
  return `${thumbUrl} ${thumbWidth}w, ${url} ${width}w`;
};

const SWIPER_ARROW =
  "absolute top-1/2 hidden size-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white after:absolute after:-inset-1 hover:bg-black/65 active:opacity-60 [@media(hover:hover)]:flex";

const PHOTOS_PER_PAGE = 2;

// 사진 사이 간격(px). 아래 줄의 gap-1.5와 맞춘다.
const PHOTO_GAP = 6;

/** order번째 사진이 든 쪽까지 넘긴다. 마지막 쪽이 한 장뿐이면 줄 끝까지만 가서 앞 사진과 나란히 보인다 */
const scrollToPhoto = (scroller: HTMLElement | null, order: number, behavior?: ScrollBehavior) =>
  scroller?.scrollTo({ left: Math.floor(order / PHOTOS_PER_PAGE) * (scroller.clientWidth + PHOTO_GAP), behavior });

/** 두 장 이상을 두 장씩 나란히 놓고 옆으로 넘겨 본다. 칸 높이는 첫 사진 비율을 따르고, 너무 길거나 납작하지 않게 묶는다 */
const PhotoSwiper = ({ photos, onOpen, scrollerRef }: { photos: IPhoto[]; onOpen: (index: number) => void; scrollerRef: RefObject<HTMLDivElement | null> }) => {
  const [scrolledPage, setScrolledPage] = useState(0);
  const pageCount = Math.ceil(photos.length / PHOTOS_PER_PAGE);
  const page = Math.min(scrolledPage, pageCount - 1);
  const firstShown = Math.min(page * PHOTOS_PER_PAGE, photos.length - PHOTOS_PER_PAGE);
  const first = photos[0]!;
  const ratio = Math.min(1, Math.max(3 / 4, first.width / first.height));
  const go = (to: number) => scrollToPhoto(scrollerRef.current, to * PHOTOS_PER_PAGE, smoothScroll());
  return (
    <div role="group" aria-label={`사진 ${photos.length}장`} data-swiper className="mt-3">
      <div className="relative overflow-hidden rounded-2xl">
        <div
          ref={scrollerRef}
          onScroll={({ currentTarget: { scrollLeft, clientWidth, scrollWidth } }) =>
            // 사진이 홀수면 마지막 쪽은 반만 넘어가서, 줄 끝에 닿았는지로 가린다.
            setScrolledPage(scrollLeft + clientWidth >= scrollWidth - 1 ? pageCount - 1 : Math.round(scrollLeft / (clientWidth + PHOTO_GAP)))
          }
          className="flex snap-x snap-mandatory gap-1.5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {photos.map((photo, order) => (
            <button
              key={photo.id}
              type="button"
              aria-label={`사진 ${order + 1} 크게 보기`}
              onClick={() => onOpen(order)}
              className={cx("w-[calc((100%-0.375rem)/2)] shrink-0 bg-line", order % PHOTOS_PER_PAGE === 0 && "snap-start snap-always")}
              style={{ aspectRatio: ratio }}
            >
              <img src={photo.thumbUrl} srcSet={srcSetOf(photo)} sizes="(min-width: 640px) 11rem, 45vw" alt="" loading="lazy" draggable={false} className="size-full object-cover" />
            </button>
          ))}
        </div>
        {pageCount > 1 && (
          <span aria-hidden className="pointer-events-none absolute top-2 right-2 rounded-full bg-black/45 px-2 py-0.5 font-sans text-[11px] text-white tabular-nums">
            {firstShown + 1}-{firstShown + PHOTOS_PER_PAGE} / {photos.length}
          </span>
        )}
        {page > 0 && (
          <button type="button" aria-label="이전 사진" onClick={() => go(page - 1)} className={cx(SWIPER_ARROW, "left-2")}>
            <ChevronIcon direction="left" />
          </button>
        )}
        {page < pageCount - 1 && (
          <button type="button" aria-label="다음 사진" onClick={() => go(page + 1)} className={cx(SWIPER_ARROW, "right-2")}>
            <ChevronIcon direction="right" />
          </button>
        )}
      </div>
      {pageCount > 1 && (
        <div aria-hidden className="mt-2 flex justify-center gap-1.5">
          {Array.from({ length: pageCount }, (_, order) => (
            <span key={order} className={cx("size-1.5 rounded-full transition-colors", order === page ? "bg-ink/70" : "bg-ink/20")} />
          ))}
        </div>
      )}
    </div>
  );
};

/** 한 장이면 원래 비율로, 여러 장이면 두 장씩 옆으로 넘기는 줄로 보여 준다. 누르면 크게 연다 */
export const EntryPhotos = ({ photos }: { photos: IPhoto[] }) => {
  const [openedIndex, setOpenedIndex] = useState<number>();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [only] = photos;
  if (!only) return null;
  return (
    <>
      {photos.length > 1 ? (
        <PhotoSwiper photos={photos} onOpen={setOpenedIndex} scrollerRef={scrollerRef} />
      ) : (
        <button type="button" aria-label="사진 크게 보기" onClick={() => setOpenedIndex(0)} className="mt-3 block w-full overflow-hidden rounded-2xl bg-line">
          <img src={only.thumbUrl} alt="" loading="lazy" className="max-h-80 w-full object-cover" style={{ aspectRatio: `${only.width} / ${only.height}` }} />
        </button>
      )}
      {openedIndex !== undefined && (
        <ImageViewer
          images={photos.map(toViewerImage)}
          index={openedIndex}
          onIndexChange={next => {
            setOpenedIndex(next);
            // 닫았을 때 크게 보던 사진이 그대로 보이게 뒤의 줄도 넘겨 둔다.
            scrollToPhoto(scrollerRef.current, next);
          }}
          onClose={() => setOpenedIndex(undefined)}
        />
      )}
    </>
  );
};

/** 끄적끄적 사진을 큰 이미지 보기에 넘길 모양으로 바꾼다 */
export const toViewerImage = (photo: IPhoto): IViewerImage => ({ id: photo.id, url: photo.url, fileName: `운명의실-${photo.id}.jpg` });

/** 글쓰기 줄에 놓인 사진 한 장. 고치는 글에 이미 붙은 사진이면 tile이 없다 */
export interface IPickedPhoto {
  key: string;
  photo?: IPhoto;
  tile?: IDraftPhotoTile;
}

/** 글쓰기 칸 아래에서 사진을 고르고 빼고 순서를 바꾸는 줄. 고른 사진은 바로 올라가고, 글에 붙이는 일은 부모가 남길 때 한다 */
export const PhotoPicker = ({
  items,
  onMove,
  onRemoveExisting,
  drafts,
  onError,
}: {
  /** 글에 붙을 차례대로 늘어놓은 사진 */
  items: IPickedPhoto[];
  onMove: (from: number, to: number) => void;
  /** 고치는 글에 이미 붙은 사진을 뺀다. 글을 고쳐야 실제로 빠진다 */
  onRemoveExisting: (photoId: string) => void;
  drafts: TDraftPhotos;
  onError: (message: string) => void;
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [converting, setConverting] = useState(false);
  // 보는 사이 사진이 빠지거나 차례가 바뀌어도 같은 사진을 보게 순서가 아니라 key로 든다.
  const [viewingKey, setViewingKey] = useState<string>();
  const viewingIndex = items.findIndex(({ key }) => key === viewingKey);
  const isSuper = hasPremiumLevel(useMe().data?.user, "super");
  const max = isSuper ? SUPER_PHOTOS_PER_ENTRY : PHOTOS_PER_ENTRY;
  const count = items.length;
  const { rowRef, tileProps } = useDragReorder(count, onMove);
  // 사진이 늘어 줄이 넘치면 방금 고른 사진과 더하기 버튼이 보이게 끝으로 넘긴다.
  useEffect(() => {
    rowRef.current?.scrollTo({ left: rowRef.current.scrollWidth });
  }, [count, rowRef]);
  // 여러 장이면 스크린 리더가 버튼마다 같은 이름을 읽지 않게 순서를 붙인다.
  const photoName = (order: number) => (count > 1 ? `사진 ${order}` : "사진");
  const removeItem = ({ key, tile }: IPickedPhoto) => (tile ? drafts.remove(key) : onRemoveExisting(key));

  // 빼기 버튼의 누르는 자리가 칸 밖으로 넓어지므로 둥글게 자르는 것은 칸이 아니라 안쪽 그림과 덮개에 건다.
  // 길게 눌러 끌 때 iOS가 사진 메뉴나 글자 고르기를 띄우지 않게 막는다.
  const tileClass = cx("relative size-20 shrink-0 rounded-xl select-none [-webkit-touch-callout:none]", count > 1 && "cursor-grab active:cursor-grabbing");
  const cover = "absolute inset-0 rounded-xl";
  // TAP_AREA는 relative를 같이 걸어서 absolute인 이 버튼을 사진 아래로 밀어낸다. 누르는 자리만 따로 넓힌다.
  // 크게 보려고 사진 가운데를 눌렀을 때 빠지지 않게 44px를 바깥 모서리 쪽으로 치우쳐 잡는다.
  const removeButton =
    "absolute top-0.5 right-0.5 flex size-7 items-center justify-center rounded-full bg-black/60 text-white active:opacity-60 after:absolute after:-top-2.5 after:-right-2.5 after:-bottom-1.5 after:-left-1.5 [&_svg]:size-4";
  return (
    <div>
      <div className="flex items-end gap-2">
        {/* 슈퍼 프리미엄은 열 장까지라 줄을 늘리지 않고 옆으로 넘긴다. 빼기 버튼의 누르는 자리가 위에서 잘리지 않게 그만큼 안쪽을 띄운다. */}
        <div
          ref={rowRef}
          data-swiper
          className="-mt-2 -mb-1 flex min-w-0 flex-1 items-center gap-2 overflow-x-auto pt-2 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {items.map(({ key, photo, tile }, index) => (
            <div key={key} role="group" aria-label={count > 1 ? `${photoName(index + 1)}, 좌우 방향키로 옮기기` : photoName(1)} className={tileClass} {...tileProps(index)}>
              <button type="button" aria-label={`${photoName(index + 1)} 크게 보기`} onClick={() => setViewingKey(key)} className="block size-full rounded-xl active:opacity-60">
                <img src={tile?.previewUrl ?? photo?.thumbUrl} alt="" draggable={false} className="pointer-events-none size-full rounded-xl bg-line object-cover" />
              </button>
              {tile?.status === "uploading" && (
                <span role="status" aria-label={`${photoName(index + 1)} 올리는 중`} className={cx(cover, "pointer-events-none flex items-center justify-center bg-black/35")}>
                  <span className="size-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                </span>
              )}
              {tile?.status === "failed" && (
                <button
                  type="button"
                  onClick={() => drafts.retry(key)}
                  className={cx(cover, "flex items-end justify-center bg-black/55 pb-1.5 font-sans text-[11px] font-bold text-white active:opacity-60")}
                >
                  다시 올리기
                </button>
              )}
              <button type="button" aria-label={`${photoName(index + 1)} 빼기`} className={removeButton} onClick={() => removeItem({ key, tile })}>
                <CloseIcon />
              </button>
            </div>
          ))}
          {count < max && (
            <button
              type="button"
              disabled={converting}
              onClick={() => fileRef.current?.click()}
              className="flex size-20 shrink-0 flex-col items-center justify-center rounded-xl border border-dashed border-line text-[0.75rem] text-muted hover:border-ink/40 hover:text-ink disabled:opacity-60"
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
      {count > 0 && <p className="mt-1.5 text-[0.75rem] text-muted">{count > 1 ? "누르면 크게 보이고, 길게 눌러 끌면 순서가 바뀌어요" : "누르면 크게 보여요"}</p>}
      {viewingIndex >= 0 && (
        <ImageViewer
          images={items.map(({ key, photo, tile }) => ({ id: key, url: tile?.fullUrl ?? photo?.url ?? "", fileName: `운명의실-${key}.jpg` }))}
          index={viewingIndex}
          actions={[
            {
              label: "빼기",
              onClick: index => {
                removeItem(items[index]!);
                setViewingKey((items[index + 1] ?? items[index - 1])?.key);
              },
            },
          ]}
          onIndexChange={index => setViewingKey(items[index]!.key)}
          onClose={() => setViewingKey(undefined)}
        />
      )}
    </div>
  );
};

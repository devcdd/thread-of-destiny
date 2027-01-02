import { useEffect, useRef, useState } from "react";
import { PHOTO_ACCEPT } from "@/features/diary/components/Photos";
import { FOOD_PHOTOS_MAX } from "@/features/foods/photos";
import type { TFoodPhotos } from "@/features/foods/useFoodPhotos";
import { useDragReorder } from "@/shared/hooks/useDragReorder";
import { ImageViewer } from "@/shared/ui/ImageViewer";
import { CloseIcon, cx } from "@/shared/ui/ui";

// 크게 보려고 사진 가운데를 눌렀을 때 빠지지 않게 누르는 자리를 바깥 모서리 쪽으로 치우쳐 넓힌다.
const REMOVE_BUTTON =
  "absolute top-0.5 right-0.5 flex size-7 items-center justify-center rounded-full bg-black/60 text-white active:opacity-60 after:absolute after:-top-2.5 after:-right-2.5 after:-bottom-1.5 after:-left-1.5 [&_svg]:size-4";

/** 음식 사진을 여러 장 고르고 빼고 차례를 바꾸는 줄. 맨 앞이 카드에 보이는 대표 사진이다 */
export const FoodPhotoPicker = ({ photos, name, onViewingChange }: { photos: TFoodPhotos; name: string; /** 크게 보는 동안 바깥 창이 Esc를 받지 않게 알린다 */ onViewingChange: (isViewing: boolean) => void }) => {
  const { tiles, isConverting } = photos;
  const count = tiles.length;
  const fileRef = useRef<HTMLInputElement>(null);
  const [viewingKey, setViewingKey] = useState<string>();
  const viewingIndex = tiles.findIndex(({ key }) => key === viewingKey);
  const { rowRef, tileProps } = useDragReorder(count, photos.move);
  const view = (key: string | undefined) => {
    setViewingKey(key);
    onViewingChange(key !== undefined);
  };
  // 사진이 늘어 줄이 넘치면 방금 고른 사진과 더하기 버튼이 보이게 끝으로 넘긴다. 창을 열 때는 대표 사진이 보이게 그대로 둔다.
  const lastCountRef = useRef(count);
  useEffect(() => {
    if (count > lastCountRef.current) rowRef.current?.scrollTo({ left: rowRef.current.scrollWidth });
    lastCountRef.current = count;
  }, [count, rowRef]);
  return (
    <div role="group" aria-label="사진">
      <div className="mb-1.5 flex items-center justify-between text-[0.9rem]">
        <span aria-hidden className="font-bold">
          사진
        </span>
        <span className="font-sans text-[11px] text-muted tabular-nums">
          {count} / {FOOD_PHOTOS_MAX}
        </span>
      </div>
      {/* 빼기 버튼의 누르는 자리가 위에서 잘리지 않게 그만큼 안쪽을 띄운다. */}
      <div ref={rowRef} data-swiper className="-mt-2 -mb-1 flex items-center gap-2 overflow-x-auto pt-2 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tiles.map(({ key, thumbUrl }, index) => (
          <div
            key={key}
            role="group"
            aria-label={count > 1 ? `사진 ${index + 1}, 좌우 방향키로 옮기기` : "사진"}
            className={cx("relative size-22 shrink-0 rounded-xl select-none [-webkit-touch-callout:none]", count > 1 && "cursor-grab active:cursor-grabbing")}
            {...tileProps(index)}
          >
            <button type="button" aria-label={`사진 ${index + 1} 크게 보기`} onClick={() => view(key)} className="block size-full rounded-xl active:opacity-60">
              <img src={thumbUrl} alt="" draggable={false} className="pointer-events-none size-full rounded-xl bg-line object-cover" />
            </button>
            {index === 0 && count > 1 && (
              <span className="pointer-events-none absolute bottom-1 left-1 rounded-full bg-black/60 px-1.5 text-[0.7rem] leading-normal font-bold text-white">대표</span>
            )}
            <button type="button" aria-label={`사진 ${index + 1} 빼기`} onClick={() => photos.remove(key)} className={REMOVE_BUTTON}>
              <CloseIcon />
            </button>
          </div>
        ))}
        {count < FOOD_PHOTOS_MAX && (
          <button
            type="button"
            disabled={isConverting}
            onClick={() => fileRef.current?.click()}
            className={cx(
              "flex shrink-0 items-center justify-center rounded-xl border border-dashed border-line text-muted hover:border-ink/40 hover:text-ink disabled:opacity-60",
              count === 0 ? "h-12 w-full gap-1 text-[0.9rem]" : "size-22 flex-col text-[0.75rem]",
            )}
          >
            {isConverting ? (
              "바꾸는 중"
            ) : (
              <>
                <span aria-hidden className={count === 0 ? "text-[1.05rem] leading-none" : "text-[1.2rem] leading-none"}>
                  +
                </span>
                사진{count === 0 && " 넣기"}
              </>
            )}
          </button>
        )}
      </div>
      {count > 1 && <p className="mt-1.5 text-[0.8rem] break-keep text-muted">맨 앞 사진이 카드에 보여요. 길게 눌러 끌면 순서가 바뀌어요.</p>}
      <input
        ref={fileRef}
        type="file"
        accept={PHOTO_ACCEPT}
        multiple
        hidden
        onChange={event => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (files.length > 0) void photos.add(files);
        }}
      />
      {viewingIndex >= 0 && (
        <ImageViewer
          images={tiles.map(({ key, url }) => ({ id: key, url, fileName: `운명의실-${name || "먹도감"}.jpg` }))}
          index={viewingIndex}
          title={name}
          onIndexChange={index => setViewingKey(tiles[index]!.key)}
          onClose={() => view(undefined)}
        />
      )}
    </div>
  );
};

import { useRef, useState, type ReactNode } from "react";
import type { IPhoto } from "@/features/diary/api";
import { srcSetOf } from "@/features/diary/components/Photos";
import { ImageViewer } from "@/shared/ui/ImageViewer";
import { ChevronIcon, cx, smoothScroll } from "@/shared/ui/ui";

const ARROW =
  "absolute top-1/2 hidden size-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white after:absolute after:-inset-1 hover:bg-black/65 active:opacity-60 [@media(hover:hover)]:flex";

/** 게시글 맨 위의 큰 사진. 여러 장이면 옆으로 넘기고, 누르면 크게 연다. 칸은 첫 사진의 비율을 따르되 너무 길거나 납작하지 않게 묶는다 */
export const FoodPhotoSwiper = ({ photos, name, badge }: { photos: IPhoto[]; name: string; badge?: ReactNode }) => {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [scrolledIndex, setScrolledIndex] = useState(0);
  const [openedIndex, setOpenedIndex] = useState<number>();
  const first = photos[0];
  if (!first) return null;
  const count = photos.length;
  const index = Math.min(scrolledIndex, count - 1);
  const ratio = Math.min(4 / 3, Math.max(4 / 5, first.width / first.height));
  const scrollTo = (to: number, behavior?: ScrollBehavior) => scrollerRef.current?.scrollTo({ left: to * scrollerRef.current.clientWidth, behavior });
  return (
    <div role="group" aria-label={`사진 ${count}장`} data-swiper>
      <div className="relative overflow-hidden rounded-2xl bg-line">
        <div
          ref={scrollerRef}
          onScroll={({ currentTarget: { scrollLeft, clientWidth } }) => setScrolledIndex(Math.round(scrollLeft / Math.max(1, clientWidth)))}
          className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {photos.map((photo, order) => (
            <button
              key={photo.id}
              type="button"
              aria-label={count > 1 ? `사진 ${order + 1} 크게 보기` : "사진 크게 보기"}
              onClick={() => setOpenedIndex(order)}
              className="w-full shrink-0 snap-start snap-always"
              style={{ aspectRatio: ratio }}
            >
              <img
                src={photo.thumbUrl}
                srcSet={srcSetOf(photo)}
                sizes="(min-width: 768px) 45rem, 94vw"
                alt=""
                loading={order === 0 ? "eager" : "lazy"}
                draggable={false}
                className="size-full object-cover"
              />
            </button>
          ))}
        </div>
        {badge && <span className="pointer-events-none absolute bottom-2.5 left-2.5">{badge}</span>}
        {count > 1 && (
          <span aria-hidden className="pointer-events-none absolute top-2.5 right-2.5 rounded-full bg-black/45 px-2 py-0.5 font-sans text-[11px] text-white tabular-nums">
            {index + 1} / {count}
          </span>
        )}
        {index > 0 && (
          <button type="button" aria-label="이전 사진" onClick={() => scrollTo(index - 1, smoothScroll())} className={cx(ARROW, "left-2")}>
            <ChevronIcon direction="left" />
          </button>
        )}
        {index < count - 1 && (
          <button type="button" aria-label="다음 사진" onClick={() => scrollTo(index + 1, smoothScroll())} className={cx(ARROW, "right-2")}>
            <ChevronIcon direction="right" />
          </button>
        )}
      </div>
      {count > 1 && (
        <div aria-hidden className="mt-2 flex justify-center gap-1.5">
          {photos.map((photo, order) => (
            <span key={photo.id} className={cx("size-1.5 rounded-full transition-colors", order === index ? "bg-ink/70" : "bg-ink/20")} />
          ))}
        </div>
      )}
      {openedIndex !== undefined && (
        <ImageViewer
          images={photos.map(({ id, url }) => ({ id, url, fileName: `운명의실-${name}.jpg` }))}
          index={Math.min(openedIndex, count - 1)}
          title={name}
          onIndexChange={next => {
            setOpenedIndex(next);
            // 닫았을 때 크게 보던 사진이 그대로 보이게 뒤의 줄도 넘겨 둔다.
            scrollTo(next);
          }}
          onClose={() => setOpenedIndex(undefined)}
        />
      )}
    </div>
  );
};

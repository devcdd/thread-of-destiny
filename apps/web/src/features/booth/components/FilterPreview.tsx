import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent as TReactKeyboardEvent, type PointerEvent as TReactPointerEvent } from "react";
import type { IFrameSlot } from "@/features/booth/frames";
import type { IBoothPhoto } from "@/features/booth/photos";
import { coverRect, type IPlacement } from "@/features/booth/placement";
import { usePreviewZoom } from "@/features/booth/usePreviewZoom";
import { useArrowKeys } from "@/shared/hooks/useArrowKeys";
import type { ISize, IZoom } from "@/shared/lib/zoom";
import { cx, TAP_AREA } from "@/shared/ui/ui";
import { GRAY_MATRIX } from "./Sheet";

/** 크게 볼 칸 하나. index는 네컷에서 몇 번째 칸인지다 */
export interface IPreviewPage {
  index: number;
  photo: IBoothPhoto;
  slot: IFrameSlot;
  place: IPlacement;
}

/** 넘기려고 댄 손가락에 원본이 번쩍이지 않게, 이만큼 누르고 있어야 원본으로 바꾼다(ms) */
const HOLD_DELAY = 150;
/** 사진 둘레에 그림자가 잘리지 않게 비워 두는 폭(px) */
const SIDE_GAP = 24;
const END_GAP = 16;
/** 화살표 버튼의 폭과 사진에서 띄우는 거리(px) */
const ARROW_SIZE = 44;
const ARROW_GAP = 16;

/** 확대하지 않은 사진 한 장의 크기(px) */
const cardOf = ({ slot }: IPreviewPage, box: { w: number; h: number }): ISize => {
  const width = Math.max(0, Math.min(box.w - SIDE_GAP * 2, ((box.h - END_GAP * 2) * slot.w) / slot.h));
  return { width, height: (width * slot.h) / slot.w };
};

const ArrowButton = ({ direction, inset, disabled, onClick }: { direction: "left" | "right"; inset: number; disabled: boolean; onClick: () => void }) => (
  <button
    type="button"
    aria-label={direction === "left" ? "이전 사진" : "다음 사진"}
    disabled={disabled}
    onClick={onClick}
    style={{ [direction]: inset, width: ARROW_SIZE, height: ARROW_SIZE }}
    // 터치 화면에서는 손가락으로 넘기고 화살표가 사진을 가려서, 스크린 리더만 읽게 남긴다.
    className="absolute inset-y-0 my-auto flex items-center justify-center rounded-full bg-card/90 shadow-[0_0_0_1px_var(--color-line)] hover:bg-card active:opacity-60 disabled:invisible [@media(hover:none)]:sr-only"
  >
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="size-6" aria-hidden>
      <path d={direction === "left" ? "M14.5 5l-6 7 6 7" : "M9.5 5l6 7-6 7"} />
    </svg>
  </button>
);

const Slide = ({
  page,
  box,
  src,
  isGray,
  zoom,
  isSettling,
}: {
  page: IPreviewPage;
  box: { w: number; h: number };
  src: string;
  isGray: boolean;
  /** 지금 보는 사진에만 준다 */
  zoom?: IZoom;
  isSettling: boolean;
}) => {
  const uid = `p${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const { photo, slot, place } = page;
  const rect = coverRect(slot, photo, place);
  const { width, height } = cardOf(page, box);
  return (
    <div className="flex h-full w-full shrink-0 snap-center snap-always items-center justify-center overflow-hidden">
      <div
        className={cx("relative shrink-0 overflow-hidden rounded-2xl shadow-[0_6px_18px_rgba(45,43,40,0.16)]", isSettling && "motion-safe:transition-transform motion-safe:duration-200")}
        style={{ width, height, transform: zoom && `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})` }}
      >
        <svg viewBox={`${slot.x} ${slot.y} ${slot.w} ${slot.h}`} width={width} height={height} className="block" role="img" aria-label={`${page.index + 1}번 칸 사진`}>
          {isGray && (
            <defs>
              <filter id={`${uid}-bw`} colorInterpolationFilters="sRGB">
                <feColorMatrix type="matrix" values={GRAY_MATRIX} />
              </filter>
            </defs>
          )}
          <image
            href={src}
            x={rect.x}
            y={rect.y}
            width={rect.w}
            height={rect.h}
            preserveAspectRatio="none"
            transform={place.flip ? `matrix(-1 0 0 1 ${rect.x * 2 + rect.w} 0)` : undefined}
            filter={isGray ? `url(#${uid}-bw)` : undefined}
          />
        </svg>
      </div>
    </div>
  );
};

/**
 * 보정을 입힌 칸 사진을 한 장씩 크게 보여 준다. 가로로 넘겨 다른 칸을 보고, canCompare면 꾹 누르는 동안 보정 전 사진을 보여 준다.
 * 두 손가락이나 두 번 누르기, 휠로 그 자리에서 키우고, 키운 채로도 필터를 바꿔 볼 수 있다. PC에서는 화살표 버튼과 좌우 키로도 넘긴다.
 * page는 부모가 들고, 손으로 넘겨 바뀐 쪽은 onPage로 알린다
 */
export const FilterPreview = ({
  pages,
  page,
  isGray,
  canCompare,
  srcOf,
  onPage,
}: {
  pages: IPreviewPage[];
  page: number;
  isGray: boolean;
  canCompare: boolean;
  srcOf: (photo: IBoothPhoto) => string;
  onPage: (page: number) => void;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [isHolding, setIsHolding] = useState(false);
  const holdTimerRef = useRef<number | undefined>(undefined);
  const pageRef = useRef(page);
  pageRef.current = page;
  // 화살표로 넘어가는 중인 쪽. 부드럽게 스크롤되는 동안 지나가는 쪽을 고른 것으로 보지 않는다.
  const targetRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => entry && setBox({ w: entry.contentRect.width, h: entry.contentRect.height }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  // 처음 그릴 때와 화면 폭이 바뀔 때만 보던 칸으로 맞춘다. 손으로 넘기는 중에 맞추면 넘기던 손과 싸운다.
  useLayoutEffect(() => {
    if (ref.current && box.w > 0) ref.current.scrollLeft = pageRef.current * box.w;
  }, [box.w]);
  useEffect(() => () => window.clearTimeout(holdTimerRef.current), []);

  const endHold = () => {
    window.clearTimeout(holdTimerRef.current);
    setIsHolding(false);
  };
  const card = pages[page] ? cardOf(pages[page], box) : { width: 0, height: 0 };
  const { zoom, isZoomed, isSettling, reset, onPointerDown, onPointerMove, onPointerEnd } = usePreviewZoom(ref, card, endHold);

  const go = (step: number) => {
    const next = pageRef.current + step;
    const element = ref.current;
    if (!element || !pages[next]) return;
    reset();
    targetRef.current = next;
    onPage(next);
    const reducesMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    element.scrollTo({ left: next * element.clientWidth, behavior: reducesMotion ? "auto" : "smooth" });
  };
  useArrowKeys(isPrev => go(isPrev ? -1 : 1), pages.length > 1);
  // 초점이 사진에 있으면 브라우저도 좌우 키로 스크롤해서 화살표로 넘기는 것과 겹친다.
  const handleKeyDown = (event: TReactKeyboardEvent) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    if (!event.repeat) go(event.key === "ArrowLeft" ? -1 : 1);
  };

  const startHold = (event: TReactPointerEvent) => {
    if (!canCompare || event.button !== 0) return;
    window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = window.setTimeout(() => setIsHolding(true), HOLD_DELAY);
  };
  const handleScroll = () => {
    const element = ref.current;
    if (!element || element.clientWidth === 0) return;
    endHold();
    if (targetRef.current !== undefined) {
      if (Math.abs(element.scrollLeft - targetRef.current * element.clientWidth) < 2) targetRef.current = undefined;
      return;
    }
    const next = Math.min(pages.length - 1, Math.max(0, Math.round(element.scrollLeft / element.clientWidth)));
    if (next !== pageRef.current) onPage(next);
  };

  // 넓은 화면에서 화살표가 창 끝으로 멀어지지 않게 사진 옆에 붙인다.
  const arrowInset = Math.max(8, (box.w - card.width) / 2 - ARROW_GAP - ARROW_SIZE);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative flex min-h-0 flex-1">
        <div
          ref={ref}
          className={cx(
            "flex min-h-0 min-w-0 flex-1 snap-x snap-mandatory overscroll-x-contain outline-none select-none [-webkit-touch-callout:none] [scrollbar-width:none]",
            isZoomed ? "cursor-grab touch-none overflow-hidden active:cursor-grabbing" : "touch-pan-x overflow-x-auto",
          )}
          tabIndex={0}
          role="group"
          aria-roledescription="사진 넘겨 보기"
          aria-label={`${pages.length}장 중 ${page + 1}번째 사진`}
          onScroll={handleScroll}
          onKeyDown={handleKeyDown}
          onWheel={() => (targetRef.current = undefined)}
          onPointerDown={event => {
            targetRef.current = undefined;
            startHold(event);
            onPointerDown(event);
          }}
          onPointerMove={onPointerMove}
          onPointerUp={event => {
            endHold();
            onPointerEnd(event);
          }}
          onPointerCancel={event => {
            endHold();
            onPointerEnd(event);
          }}
          onPointerLeave={event => {
            endHold();
            onPointerEnd(event);
          }}
          onContextMenu={event => event.preventDefault()}
        >
          {box.w > 0 &&
            pages.map((each, i) => {
              const isOriginal = isHolding && i === page;
              return (
                <Slide
                  key={each.index}
                  page={each}
                  box={box}
                  src={isOriginal ? each.photo.src : srcOf(each.photo)}
                  isGray={isGray}
                  zoom={i === page ? zoom : undefined}
                  isSettling={isSettling}
                />
              );
            })}
        </div>
        {isHolding && <span className="pointer-events-none absolute top-1 left-4 rounded-full bg-black/55 px-2.5 py-1 text-[0.8rem] font-bold text-white">원본</span>}
        {isZoomed && (
          <div className="absolute top-1 right-4">
            <button type="button" onClick={reset} className={cx(TAP_AREA, "rounded-full bg-card/90 px-3 py-1.5 text-[0.8rem] font-bold shadow-[0_0_0_1px_var(--color-line)] active:opacity-70")}>
              전체 보기
            </button>
          </div>
        )}
        {pages.length > 1 && box.w > 0 && (
          <>
            <ArrowButton direction="left" inset={arrowInset} disabled={page === 0} onClick={() => go(-1)} />
            <ArrowButton direction="right" inset={arrowInset} disabled={page === pages.length - 1} onClick={() => go(1)} />
          </>
        )}
      </div>
      <div className="flex h-5 items-center justify-center gap-1.5 pt-2" aria-hidden>
        {pages.length > 1 && pages.map((each, i) => <span key={each.index} className={cx("size-1.5 rounded-full transition-colors", i === page ? "bg-ink" : "bg-line")} />)}
      </div>
      <p className="pt-1 text-center text-[0.8rem] text-muted">{canCompare ? "두 번 누르면 커지고, 꾹 누르면 보정 전 사진이 보여요" : "두 번 누르거나 두 손가락으로 벌려 크게 봐요"}</p>
    </div>
  );
};

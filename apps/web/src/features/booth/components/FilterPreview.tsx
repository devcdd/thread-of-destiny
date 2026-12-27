import { useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent as TReactPointerEvent } from "react";
import type { IFrameSlot } from "@/features/booth/frames";
import type { IBoothPhoto } from "@/features/booth/photos";
import { coverRect, type IPlacement } from "@/features/booth/placement";
import { cx } from "@/shared/ui/ui";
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

const Slide = ({ page, box, src, isGray, isOriginal }: { page: IPreviewPage; box: { w: number; h: number }; src: string; isGray: boolean; isOriginal: boolean }) => {
  const uid = `p${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const { photo, slot, place } = page;
  const rect = coverRect(slot, photo, place);
  const aspect = slot.w / slot.h;
  const w = Math.max(0, Math.min(box.w - SIDE_GAP * 2, (box.h - END_GAP * 2) * aspect));
  return (
    <div className="flex h-full w-full shrink-0 snap-center snap-always items-center justify-center">
      <div className="relative overflow-hidden rounded-2xl shadow-[0_6px_18px_rgba(45,43,40,0.16)]" style={{ width: w, height: w / aspect }}>
        <svg viewBox={`${slot.x} ${slot.y} ${slot.w} ${slot.h}`} width={w} height={w / aspect} className="block" role="img" aria-label={`${page.index + 1}번 칸 사진`}>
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
        {isOriginal && <span className="absolute top-3 left-3 rounded-full bg-black/55 px-2.5 py-1 text-[0.8rem] font-bold text-white">원본</span>}
      </div>
    </div>
  );
};

/**
 * 보정을 입힌 칸 사진을 한 장씩 크게 보여 준다. 가로로 넘겨 다른 칸을 보고, canCompare면 꾹 누르는 동안 보정 전 사진을 보여 준다.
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
  const startHold = (event: TReactPointerEvent) => {
    if (!canCompare || event.button !== 0) return;
    window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = window.setTimeout(() => setIsHolding(true), HOLD_DELAY);
  };
  const handleScroll = () => {
    const element = ref.current;
    if (!element || element.clientWidth === 0) return;
    endHold();
    const next = Math.min(pages.length - 1, Math.max(0, Math.round(element.scrollLeft / element.clientWidth)));
    if (next !== pageRef.current) onPage(next);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={ref}
        className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overscroll-x-contain outline-none select-none [-webkit-touch-callout:none] [scrollbar-width:none]"
        tabIndex={0}
        role="group"
        aria-roledescription="사진 넘겨 보기"
        aria-label={`${pages.length}장 중 ${page + 1}번째 사진`}
        onScroll={handleScroll}
        onPointerDown={startHold}
        onPointerUp={endHold}
        onPointerCancel={endHold}
        onPointerLeave={endHold}
        onContextMenu={event => event.preventDefault()}
      >
        {box.w > 0 &&
          pages.map((each, i) => {
            const isOriginal = isHolding && i === page;
            return <Slide key={each.index} page={each} box={box} src={isOriginal ? each.photo.src : srcOf(each.photo)} isGray={isGray} isOriginal={isOriginal} />;
          })}
      </div>
      <div className="flex h-5 items-center justify-center gap-1.5 pt-2" aria-hidden>
        {pages.length > 1 && pages.map((each, i) => <span key={each.index} className={cx("size-1.5 rounded-full transition-colors", i === page ? "bg-ink" : "bg-line")} />)}
      </div>
      <p className={cx("pt-1 text-center text-[0.8rem] text-muted", !canCompare && "invisible")}>꾹 누르면 보정 전 사진이 보여요</p>
    </div>
  );
};

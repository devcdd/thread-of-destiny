import { useId, useRef, type PointerEvent } from "react";
import { formatRating, parseRating, ratingAt, RATING_MAX, RATING_STEP } from "@/features/foods/rating";
import { haptic } from "@/shared/lib/haptics";
import { cx, TAP_AREA_Y } from "@/shared/ui/ui";

const STAR_PATH = "M12 2.9l2.75 5.75 6.3.85-4.6 4.4 1.15 6.25L12 17.1l-5.6 3.05 1.15-6.25-4.6-4.4 6.3-.85z";

/** 별 하나. fill은 0, 0.5, 1이고 왼쪽부터 채운다 */
const Star = ({ fill }: { fill: number }) => {
  const clipId = useId();
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-full">
      <clipPath id={clipId}>
        <rect width={24 * fill} height="24" />
      </clipPath>
      <path d={STAR_PATH} fill="none" strokeWidth={1.5} strokeLinejoin="round" className="stroke-muted/60" />
      <path d={STAR_PATH} fill="#f0b13a" stroke="#5a3a28" strokeWidth={1.5} strokeLinejoin="round" clipPath={`url(#${clipId})`} />
    </svg>
  );
};

/** 읽기만 하는 별점. 별 하나와 숫자로 적는다 */
export const RatingLabel = ({ rating, label = "별점", className }: { rating: number; label?: string; className?: string }) => (
  <span className={cx("inline-flex items-center gap-0.5 font-bold whitespace-nowrap text-ink tabular-nums", className)}>
    <span className="size-[1.05em] shrink-0">
      <Star fill={1} />
    </span>
    <span className="sr-only">{label} </span>
    {formatRating(rating)}
    <span className="sr-only">점</span>
  </span>
);

/** 별을 누르거나 옆으로 끌어 0.5점씩 고르는 칸. 안 매겨도 되고, 매긴 것은 빼기로 뺀다 */
export const RatingInput = ({ value, onChange }: { value: number | null; onChange: (value: number | null) => void }) => {
  const rowRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const pick = (next: number | null) => {
    if (next === value) return;
    haptic("selection");
    onChange(next);
  };
  const pickAt = (event: PointerEvent) => {
    const box = rowRef.current?.getBoundingClientRect();
    if (box) pick(ratingAt((event.clientX - box.left) / box.width));
  };
  const stop = () => {
    isDraggingRef.current = false;
  };
  return (
    <div className="flex items-center gap-2 text-[0.85rem]">
      <span aria-hidden className="shrink-0 text-muted">
        별점
      </span>
      {/* iOS의 range는 누른 자리로 옮겨 가지 않아서 손가락은 이 칸이 받고, range는 키보드와 스크린 리더만 쓴다. */}
      <div
        data-keeps-keyboard
        onPointerDown={event => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          isDraggingRef.current = true;
          pickAt(event);
        }}
        onPointerMove={event => isDraggingRef.current && pickAt(event)}
        onPointerUp={stop}
        onPointerCancel={stop}
        className="relative shrink-0 cursor-pointer touch-pan-y py-2 select-none"
      >
        <div ref={rowRef} className="flex rounded-md has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink">
          {Array.from({ length: RATING_MAX }, (_, index) => (
            <span key={index} className="size-7 p-px">
              <Star fill={Math.min(1, Math.max(0, (value ?? 0) - index))} />
            </span>
          ))}
          <input
            type="range"
            aria-label="별점"
            aria-valuetext={value === null ? "안 매김" : `${formatRating(value)}점`}
            min={0}
            max={RATING_MAX}
            step={RATING_STEP}
            value={value ?? 0}
            onChange={event => pick(parseRating(event.target.value))}
            className="pointer-events-none absolute inset-0 size-full opacity-0"
          />
        </div>
      </div>
      <span aria-hidden className={cx("min-w-9 font-bold whitespace-nowrap tabular-nums", value === null && "font-normal text-muted")}>
        {value === null ? "안 매김" : `${formatRating(value)}점`}
      </span>
      {value !== null && (
        <button type="button" aria-label="별점 빼기" onClick={() => pick(null)} className={cx("px-1.5 text-muted hover:text-ink active:opacity-60", TAP_AREA_Y)}>
          빼기
        </button>
      )}
    </div>
  );
};

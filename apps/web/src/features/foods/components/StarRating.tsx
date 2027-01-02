import { useRef, type PointerEvent } from "react";
import { formatRating, nudgeRating, parseRating, ratingAt, RATING_MAX, RATING_STEP, ratingTextOf, type TShownRating } from "@/features/foods/rating";
import { haptic } from "@/shared/lib/haptics";
import { cx, TAP_AREA_Y } from "@/shared/ui/ui";
import { Star } from "./Star";

/** 읽기만 하는 별점. 별 하나와 숫자로 적고, 상대만 매긴 별점은 ???로 적는다 */
export const RatingLabel = ({ rating, label = "별점", className }: { rating: TShownRating; label?: string; className?: string }) => (
  <span className={cx("inline-flex items-center gap-0.5 font-bold whitespace-nowrap text-ink tabular-nums", className)}>
    <span className="size-[1.05em] shrink-0">
      <Star fill={1} />
    </span>
    <span className="sr-only">{label} </span>
    <span aria-hidden={rating === "locked"}>{ratingTextOf(rating)}</span>
    <span className="sr-only">{rating === "locked" ? "내 댓글을 남기면 볼 수 있어요" : "점"}</span>
  </span>
);

const NudgeButton = ({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: string }) => (
  <button
    type="button"
    aria-label={label}
    disabled={disabled}
    onClick={onClick}
    className="relative flex size-9 items-center justify-center rounded-full border border-line bg-card text-[1.15rem] leading-none text-ink hover:border-ink/40 active:opacity-60 disabled:opacity-40 after:absolute after:-inset-1"
  >
    {children}
  </button>
);

/** 별을 누르거나 옆으로 끌어 0.5점씩 고르고, 옆의 버튼으로 0.1점씩 맞추는 칸. 안 매겨도 되고, 매긴 것은 빼기로 뺀다 */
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
    // 댓글 수정 창처럼 좁은 칸에서는 버튼이 아랫줄로 내려간다.
    <div
      data-keeps-keyboard
      // 댓글을 쓰다가 눌러도 입력칸의 포커스가 남아서 키보드가 내려가지 않는다.
      onMouseDown={event => event.preventDefault()}
      className="flex flex-wrap items-center gap-x-2 text-[0.85rem] max-[359px]:gap-x-1"
    >
      {value === null ? (
        <span aria-hidden className="w-7 shrink-0 text-muted">
          별점
        </span>
      ) : (
        <button type="button" aria-label="별점 빼기" onClick={() => pick(null)} className={cx("w-7 shrink-0 text-left text-muted hover:text-ink active:opacity-60", TAP_AREA_Y)}>
          빼기
        </button>
      )}
      {/* iOS의 range는 누른 자리로 옮겨 가지 않아서 손가락은 이 칸이 받고, range는 키보드와 스크린 리더만 쓴다. */}
      <div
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
            <span key={index} className="size-7 p-px max-[359px]:size-6">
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
      <div className="ml-auto flex items-center gap-1 py-1">
        <NudgeButton label="0.1점 내리기" disabled={value === null || value <= RATING_STEP} onClick={() => value !== null && pick(nudgeRating(value, -1))}>
          −
        </NudgeButton>
        <span aria-hidden className={cx("w-8 text-center text-[1rem] tabular-nums", value === null ? "text-muted" : "font-bold")}>
          {value === null ? "–" : value.toFixed(1)}
        </span>
        <NudgeButton label="0.1점 올리기" disabled={value === null || value >= RATING_MAX} onClick={() => value !== null && pick(nudgeRating(value, 1))}>
          +
        </NudgeButton>
      </div>
    </div>
  );
};

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { moveItem, nearestPeg, PEG_WIDTH, PEGS, pegTopOf } from "@/features/booth/clothesline";
import type { TCutCount } from "@/features/booth/layouts";
import type { IBoothPhoto } from "@/features/booth/photos";
import { haptic } from "@/shared/lib/haptics";
import { cx } from "@/shared/ui/ui";

const PEG_TILT = [-3, 2, -1, 3, -2, 2, -3, 1, 3];
const STOPS: Record<number, TCutCount> = { 3: 4, 5: 6, 8: 9 };
// 이만큼 움직여야 끌기로 본다. 그보다 적게 움직이고 떼면 누른 것으로 보고 사진을 뺀다.
const DRAG_START = 6;
// 끄는 사진이 줄에서 너무 멀어지면 어느 집게로 가는지 안 보여서 위아래로는 조금만 따라간다.
const DRAG_LIFT = 24;
// 집게 높이 11px에서 사진이 5px 물린다.
const PHOTO_TOP = 6;

interface IDrag {
  from: number;
  to: number;
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  /** 누른 자리와 사진 가운데의 거리. 끄는 동안 이만큼 비켜서 따라가야 사진이 손가락 밑에서 튀지 않는다 */
  grab: number;
  left: number;
  width: number;
  isMoving: boolean;
}

/**
 * 담은 순서대로 사진을 거는 빨랫줄. 4, 6, 9번째 집게 아래에 그 컷 수를 적어 얼마나 더 담아야 하는지 보인다.
 * 걸린 사진을 끌어 다른 집게에 놓거나, 초점을 둔 채 좌우 화살표를 눌러 순서를 바꾼다. 이 순서가 네컷 칸 순서다.
 * 끌지 않고 누르거나 초점을 둔 채 Delete를 누르면 그 사진을 뺀다. 담은 사진을 위 격자에서 다시 찾지 않아도 된다
 */
export const Clothesline = ({ picks, onReorder, onRemove }: { picks: IBoothPhoto[]; onReorder: (from: number, to: number) => void; onRemove: (index: number) => void }) => {
  const lineRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<IDrag>();
  const shown = drag?.isMoving ? moveItem(picks, drag.from, drag.to) : picks;
  const dragged = drag?.isMoving ? picks[drag.from] : undefined;

  const start = (event: PointerEvent<HTMLButtonElement>, index: number) => {
    if (event.button !== 0 || !lineRef.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const box = lineRef.current.getBoundingClientRect();
    const center = box.left + ((PEGS[index]! + PEG_WIDTH / 2) / 100) * box.width;
    setDrag({
      from: index,
      to: index,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      grab: event.clientX - center,
      left: box.left,
      width: box.width,
      isMoving: false,
    });
  };

  const move = (event: PointerEvent<HTMLButtonElement>) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (!drag.isMoving && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < DRAG_START) return;
    const to = nearestPeg(((event.clientX - drag.grab - drag.left) / drag.width) * 100, picks.length);
    if (!drag.isMoving || to !== drag.to) haptic("selection");
    setDrag({ ...drag, to, x: event.clientX, y: event.clientY, isMoving: true });
  };

  const end = (event: PointerEvent<HTMLButtonElement>) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (drag.isMoving && drag.to !== drag.from) onReorder(drag.from, drag.to);
    if (!drag.isMoving) {
      haptic("selection");
      onRemove(drag.from);
    }
    setDrag(undefined);
  };

  const step = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      onRemove(index);
      return;
    }
    const to = event.key === "ArrowLeft" ? index - 1 : event.key === "ArrowRight" ? index + 1 : index;
    if (to === index || to < 0 || to >= picks.length) return;
    event.preventDefault();
    haptic("selection");
    onReorder(index, to);
  };

  const offsetOf = (index: number) => {
    if (!drag) return "";
    const center = drag.left + ((PEGS[index]! + PEG_WIDTH / 2) / 100) * drag.width;
    const lift = Math.max(-DRAG_LIFT, Math.min(DRAG_LIFT, drag.y - drag.startY));
    return `translate(${drag.x - drag.grab - center}px, ${lift}px) scale(1.12)`;
  };

  return (
    <div ref={lineRef} className="relative h-[5.4rem] select-none">
      <svg viewBox="0 0 350 24" preserveAspectRatio="none" className="absolute inset-x-0 top-0 h-6 w-full" fill="none" aria-hidden>
        <path d="M-20 4 Q175 34 370 4" stroke="var(--color-thread)" strokeWidth={2} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {PEGS.map((left, i) => {
        const stop = STOPS[i];
        return (
          <div key={i} aria-hidden className="absolute flex flex-col items-center" style={{ left: `${left}%`, top: `${pegTopOf(i)}px`, width: `${PEG_WIDTH}%` }}>
            <span className={cx("relative z-10 h-[11px] w-[5px] rounded-[2px]", i < picks.length ? "bg-[#b98757]" : "bg-line")} />
            <span className={cx("-mt-[5px] aspect-[34/38] w-full rounded-[3px]", i >= picks.length && "border-[1.5px] border-dashed border-ink/25")} />
            <span className={cx("mt-0.5 h-5 text-[0.85rem] leading-5 whitespace-nowrap", stop && picks.length >= stop ? "font-bold text-thread-strong" : "text-muted")}>
              {stop ? `${stop}컷` : ""}
            </span>
          </div>
        );
      })}
      {shown.map((photo, i) => {
        const isDragged = photo === dragged;
        return (
          <button
            key={photo.key}
            type="button"
            aria-label={`${i + 1}번째 사진. 누르면 빼고, 끌거나 좌우 화살표로 순서를 바꿔요`}
            onPointerDown={event => start(event, i)}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={() => setDrag(undefined)}
            onKeyDown={event => step(event, i)}
            className={cx(
              "absolute aspect-[34/38] cursor-grab touch-none overflow-hidden rounded-[3px] border-2 border-white shadow-[0_1px_4px_rgba(45,43,40,0.28)] outline-offset-2 focus-visible:outline-2 focus-visible:outline-ink",
              isDragged ? "z-20 cursor-grabbing shadow-[0_6px_16px_rgba(45,43,40,0.32)]" : "z-[5] transition-[left,top,transform] duration-200 ease-out",
            )}
            style={{
              left: `${PEGS[i]}%`,
              top: `${pegTopOf(i) + PHOTO_TOP}px`,
              width: `${PEG_WIDTH}%`,
              transform: isDragged ? offsetOf(i) : `rotate(${PEG_TILT[i]}deg)`,
            }}
          >
            <img src={photo.thumb} alt="" draggable={false} className="pointer-events-none size-full object-cover" />
          </button>
        );
      })}
    </div>
  );
};

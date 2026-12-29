import { useEffect, useRef, useState, type PointerEvent as TReactPointerEvent } from "react";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import { haptic } from "@/shared/lib/haptics";
import { ignoreNextClick } from "@/shared/lib/ignoreNextClick";
import { strokeRange } from "./decos";

// 손가락은 이만큼 누르고 있어야 기간을 고른다. 그 전에 움직이면 스크롤하거나 달을 넘기는 손짓이다.
const HOLD_MS = 350;
const SLOP_PX = 8;

export type TDayRange = ReturnType<typeof strokeRange>;

const dayAt = (x: number, y: number) => document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-day]")?.dataset.day;

/**
 * 달력에서 날짜를 꾹 누른 채 끌어 기간을 고른다. 마우스는 누르고 있지 않아도 옆 칸으로 끌면 바로 고른다.
 * 처음 누른 날로 돌아와서 놓으면 고르지 않은 것으로 본다
 */
export const useDayRangeDrag = (onPick: (range: TDayRange) => void) => {
  const gridRef = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState<TDayRange>();
  const isHeldRef = useRef(false);
  const wasHeldRef = useRef(false);
  const stopRef = useRef<() => void>(undefined);
  const onPickRef = useLatestRef(onPick);

  useEffect(() => {
    const grid = gridRef.current;
    // 누른 뒤에 건 리스너는 iOS가 그 터치에 쓰지 않을 수 있어서 늘 걸어 두고, 기간을 고르는 동안만 스크롤을 막는다.
    const holdScroll = (event: TouchEvent) => {
      if (isHeldRef.current && event.cancelable) event.preventDefault();
    };
    grid?.addEventListener("touchmove", holdScroll, { passive: false });
    return () => {
      grid?.removeEventListener("touchmove", holdScroll);
      stopRef.current?.();
    };
  }, []);

  const onPointerDown = (event: TReactPointerEvent) => {
    if (!event.isPrimary) return;
    wasHeldRef.current = false;
    const { pointerId, clientX, clientY } = event;
    const from = dayAt(clientX, clientY);
    if (event.button !== 0 || !from) return;
    const isMouse = event.pointerType === "mouse";
    let to = from;
    let hasLeft = false;

    const hold = () => {
      isHeldRef.current = true;
      wasHeldRef.current = true;
      haptic("medium");
      setRange(strokeRange(from, to));
    };
    const timer = isMouse ? undefined : setTimeout(hold, HOLD_MS);

    const handleMove = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      if (!isHeldRef.current && !isMouse) {
        if (Math.hypot(next.clientX - clientX, next.clientY - clientY) > SLOP_PX) stop();
        return;
      }
      const day = dayAt(next.clientX, next.clientY);
      if (!day || day === to) return;
      to = day;
      hasLeft = true;
      if (!isHeldRef.current) return hold();
      haptic("selection");
      setRange(strokeRange(from, to));
    };
    const handleUp = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      if (hasLeft) ignoreNextClick();
      stop();
      if (to !== from) onPickRef.current(strokeRange(from, to));
    };
    const handleCancel = (next: PointerEvent) => {
      if (next.pointerId === pointerId) stop();
    };
    // 안드로이드는 길게 누르면 메뉴를 띄우면서 터치를 끊는다.
    const handleMenu = (next: Event) => {
      if (!isMouse) next.preventDefault();
    };
    const stop = () => {
      clearTimeout(timer);
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleCancel);
      window.removeEventListener("contextmenu", handleMenu);
      isHeldRef.current = false;
      stopRef.current = undefined;
      setRange(undefined);
    };
    stopRef.current?.();
    stopRef.current = stop;
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleCancel);
    window.addEventListener("contextmenu", handleMenu);
  };

  /** 방금 끝난 손짓이 기간을 고르던 것인지. touchend는 pointerup보다 늦게 와서, 달을 넘기는 스와이프와 가를 때 쓴다 */
  const wasDragging = () => wasHeldRef.current;

  /** 두 손가락으로 벌리기 시작하면 고르던 기간을 버린다 */
  const cancel = () => stopRef.current?.();

  return { range, wasDragging, cancel, gridProps: { ref: gridRef, onPointerDown } };
};

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as TReactPointerEvent } from "react";
import { haptic } from "@/shared/lib/haptics";
import { dropIndexOf, shiftOf } from "@/shared/lib/reorder";
import { useLatestRef } from "./useLatestRef";

// 손가락은 이만큼 누르고 있어야 집는다. 그 전에 움직이면 줄을 옆으로 넘기는 손짓이다.
const HOLD_MS = 250;
const SLOP_PX = 6;
// 줄 끝에서 이만큼 안쪽까지 끌고 가면 줄이 저절로 넘어간다.
const EDGE_PX = 28;
const EDGE_SPEED_PX = 6;

const TILE = "data-drag-tile";

interface IDrag {
  from: number;
  to: number;
  offset: number;
  step: number;
}

/** 버튼 위에서 시작해 끌고 놓으면 브라우저가 그 버튼을 누른 것으로 보내는 클릭을 버린다 */
const ignoreNextClick = () => {
  const ignore = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
  };
  window.addEventListener("click", ignore, { capture: true, once: true });
  setTimeout(() => window.removeEventListener("click", ignore, true), 50);
};

/**
 * 옆으로 늘어선 같은 폭의 칸을 끌어 순서를 바꾼다. 손가락은 길게 눌러서, 마우스는 바로 끌어서, 키보드는 좌우 방향키로 옮긴다.
 * 끄는 동안에는 칸을 transform으로만 옮긴다. 누르고 있는 요소를 DOM에서 옮기면 iOS가 터치를 끊는다
 */
export const useDragReorder = (count: number, onMove: (from: number, to: number) => void) => {
  const rowRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<IDrag>();
  const isLiftedRef = useRef(false);
  const stopRef = useRef<() => void>(undefined);
  const onMoveRef = useLatestRef(onMove);

  useEffect(() => {
    const row = rowRef.current;
    // 누른 뒤에 건 리스너는 iOS가 그 터치에 쓰지 않을 수 있어서 늘 걸어 두고, 집었을 때만 스크롤을 막는다.
    const holdScroll = (event: TouchEvent) => {
      if (isLiftedRef.current && event.cancelable) event.preventDefault();
    };
    row?.addEventListener("touchmove", holdScroll, { passive: false });
    return () => {
      row?.removeEventListener("touchmove", holdScroll);
      stopRef.current?.();
    };
  }, []);

  const start = (event: TReactPointerEvent, from: number) => {
    const row = rowRef.current;
    if (!row || count < 2 || event.button !== 0 || !event.isPrimary) return;
    const tiles = row.querySelectorAll<HTMLElement>(`[${TILE}]`);
    const step = tiles[1]!.offsetLeft - tiles[0]!.offsetLeft;
    const { pointerId, clientX: startX, clientY: startY } = event;
    const isMouse = event.pointerType === "mouse";
    const startScroll = row.scrollLeft;
    let x = startX;
    let to = from;
    let frame = 0;
    let isDragged = false;

    const update = () => {
      const moved = x - startX + row.scrollLeft - startScroll;
      const offset = Math.min((count - 1 - from) * step, Math.max(-from * step, moved));
      const next = dropIndexOf(from, offset, step, count);
      if (next !== to) haptic("selection");
      to = next;
      setDrag({ from, to, offset, step });
    };
    const scrollAtEdge = () => {
      const box = row.getBoundingClientRect();
      const before = row.scrollLeft;
      if (x < box.left + EDGE_PX) row.scrollLeft -= EDGE_SPEED_PX;
      else if (x > box.right - EDGE_PX) row.scrollLeft += EDGE_SPEED_PX;
      if (row.scrollLeft !== before) update();
      frame = requestAnimationFrame(scrollAtEdge);
    };
    const lift = () => {
      isLiftedRef.current = true;
      haptic("medium");
      update();
      frame = requestAnimationFrame(scrollAtEdge);
    };
    const hold = isMouse ? undefined : setTimeout(lift, HOLD_MS);

    const handleMove = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      x = next.clientX;
      if (Math.abs(x - startX) > SLOP_PX) isDragged = true;
      if (isLiftedRef.current) return update();
      if (Math.hypot(x - startX, next.clientY - startY) <= SLOP_PX) return;
      if (isMouse) lift();
      else stop();
    };
    const handleUp = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      const isMoved = isLiftedRef.current && to !== from;
      if (isLiftedRef.current && isDragged) ignoreNextClick();
      stop();
      if (isMoved) onMoveRef.current(from, to);
    };
    const handleCancel = (next: PointerEvent) => {
      if (next.pointerId === pointerId) stop();
    };
    // 안드로이드는 길게 누르면 이미지 메뉴를 띄운다.
    const handleMenu = (next: Event) => {
      if (!isMouse) next.preventDefault();
    };
    const stop = () => {
      clearTimeout(hold);
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleCancel);
      window.removeEventListener("contextmenu", handleMenu);
      isLiftedRef.current = false;
      stopRef.current = undefined;
      setDrag(undefined);
    };
    stopRef.current?.();
    stopRef.current = stop;
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleCancel);
    window.addEventListener("contextmenu", handleMenu);
  };

  const moveByKey = (event: KeyboardEvent, from: number) => {
    if (event.target !== event.currentTarget || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
    event.preventDefault();
    const to = from + (event.key === "ArrowLeft" ? -1 : 1);
    if (to < 0 || to >= count) return;
    onMove(from, to);
    // 칸이 DOM에서 옮겨지면 초점이 풀려서 옮긴 자리의 칸에 다시 준다.
    requestAnimationFrame(() => rowRef.current?.querySelectorAll<HTMLElement>(`[${TILE}]`)[to]?.focus());
  };

  const styleOf = (index: number): CSSProperties | undefined => {
    if (!drag) return undefined;
    if (index === drag.from) return { transform: `translateX(${drag.offset}px) scale(1.06)`, zIndex: 1 };
    return { transform: `translateX(${shiftOf(index, drag.from, drag.to) * drag.step}px)`, transition: "transform 150ms ease-out" };
  };

  /** 줄에는 rowRef를, 칸마다 tileProps(순서)를 건다. 칸 안의 버튼은 끌지 않고 뗐을 때만 눌린다 */
  const tileProps = (index: number) => ({
    [TILE]: "",
    tabIndex: count > 1 ? 0 : undefined,
    style: styleOf(index),
    onPointerDown: (event: TReactPointerEvent) => start(event, index),
    onKeyDown: (event: KeyboardEvent) => moveByKey(event, index),
  });

  return { rowRef, tileProps };
};

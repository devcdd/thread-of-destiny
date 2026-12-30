import { useEffect, useRef, type MouseEvent, type PointerEvent } from "react";
import { haptic } from "@/shared/lib/haptics";
import type { IMenuSpot } from "@/shared/lib/menuPlace";
import { useLatestRef } from "./useLatestRef";

export const HOLD_MS = 420;
/** 누른 채 이보다 멀리 움직이면 스크롤하거나 미는 것으로 본다 */
export const HOLD_SLOP_PX = 10;

/**
 * 요소를 길게 누르거나 PC에서 오른쪽 버튼을 누르면 어디를 눌렀는지와 함께 onHold를 부른다. 돌려준 핸들러를 요소에 펼쳐 붙인다.
 * 길게 누른 손을 뗄 때 오는 클릭은 삼켜서 요소의 onClick이 같이 불리지 않는다. onHold가 없으면 아무것도 받지 않는다
 */
export const useLongPress = (onHold: ((spot: IMenuSpot) => void) | undefined) => {
  const onHoldRef = useLatestRef(onHold);
  const pressRef = useRef<{ x: number; y: number; timer: ReturnType<typeof setTimeout> }>(undefined);
  const swallowsClickRef = useRef(false);

  const cancel = () => {
    clearTimeout(pressRef.current?.timer);
    pressRef.current = undefined;
  };
  useEffect(() => cancel, []);

  const hold = (spot: IMenuSpot) => {
    cancel();
    // 마우스 오른쪽 버튼과 키보드의 메뉴 키 뒤에는 클릭이 오지 않아서, 켜 두면 다음 클릭을 삼킨다.
    swallowsClickRef.current = spot.isTouch;
    haptic("medium");
    onHoldRef.current?.(spot);
  };

  if (!onHold) return {};
  return {
    onPointerDown: (event: PointerEvent) => {
      swallowsClickRef.current = false;
      cancel();
      if (event.pointerType === "mouse" || !event.isPrimary) return;
      // currentTarget은 이벤트가 끝나면 비워져서 지금 꺼내 둔다.
      const { clientX: x, clientY: y, currentTarget: element } = event;
      pressRef.current = { x, y, timer: setTimeout(() => hold({ x, y, rect: element.getBoundingClientRect(), isTouch: true }), HOLD_MS) };
    },
    onPointerMove: (event: PointerEvent) => {
      const press = pressRef.current;
      if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > HOLD_SLOP_PX) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onContextMenu: (event: MouseEvent) => {
      event.preventDefault();
      // Android는 길게 누르면 이 이벤트도 보낸다. 타이머가 먼저 불렀으면 한 번 더 부르지 않는다.
      if (!swallowsClickRef.current) hold({ x: event.clientX, y: event.clientY, rect: event.currentTarget.getBoundingClientRect(), isTouch: pressRef.current !== undefined });
    },
    onClickCapture: (event: MouseEvent) => {
      if (!swallowsClickRef.current) return;
      swallowsClickRef.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
};

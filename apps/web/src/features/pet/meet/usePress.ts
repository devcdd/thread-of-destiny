import { useRef, type MouseEvent, type PointerEvent } from "react";

/** 뗀 직후에 온 click은 같은 누름으로 본다(ms) */
const SAME_PRESS_MS = 500;

/**
 * 걷는 손가락을 둔 채 다른 손가락으로도 눌리는 버튼. 브라우저는 두 번째 손가락에 click을 만들지 않아서, 그 손가락은 버튼 위에서 뗄 때 바로 부른다.
 * 첫 번째 손가락과 마우스, 키보드는 click으로 부른다
 */
export const usePress = (onPress: () => void) => {
  const heldRef = useRef<number>(undefined);
  const pressedAtRef = useRef(-Infinity);
  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (!event.isPrimary) heldRef.current = event.pointerId;
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      if (heldRef.current !== event.pointerId) return;
      heldRef.current = undefined;
      const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) return;
      pressedAtRef.current = event.timeStamp;
      onPress();
    },
    onPointerCancel: (event: PointerEvent<HTMLElement>) => {
      if (heldRef.current === event.pointerId) heldRef.current = undefined;
    },
    onClick: (event: MouseEvent<HTMLElement>) => {
      if (event.timeStamp - pressedAtRef.current > SAME_PRESS_MS) onPress();
    },
  };
};

/**
 * 버튼 여럿을 감싼 칸에 달면 그 안의 버튼이 모두 usePress처럼 걷는 손가락을 둔 채로도 눌린다.
 * 버튼마다 고치지 않아서, 다른 기능이 그 칸에 넣은 버튼에도 먹는다
 */
export const useGroupPress = () => {
  const heldRef = useRef<{ id: number; button: HTMLButtonElement }>(undefined);
  const pressedAtRef = useRef(-Infinity);
  return {
    onPointerDown: ({ isPrimary, pointerId, target }: PointerEvent<HTMLElement>) => {
      const button = !isPrimary && target instanceof Element && target.closest("button");
      if (button) heldRef.current = { id: pointerId, button };
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      const held = heldRef.current;
      if (held?.id !== event.pointerId) return;
      heldRef.current = undefined;
      const { left, right, top, bottom } = held.button.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) return;
      pressedAtRef.current = event.timeStamp;
      held.button.click();
    },
    onPointerCancel: ({ pointerId }: PointerEvent<HTMLElement>) => {
      if (heldRef.current?.id === pointerId) heldRef.current = undefined;
    },
    onClickCapture: (event: MouseEvent<HTMLElement>) => {
      if (event.isTrusted && event.timeStamp - pressedAtRef.current <= SAME_PRESS_MS) event.stopPropagation();
    },
  };
};

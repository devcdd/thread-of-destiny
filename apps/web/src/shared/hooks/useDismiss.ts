import { useEffect, type RefObject } from "react";
import { useEscapeKey } from "./useEscapeKey";
import { useLatestRef } from "./useLatestRef";

/**
 * 열려 있는 동안 ref 바깥을 누르면 닫는다. escape를 주면 Esc로도 닫는다.
 * 바깥 요소가 pointerdown을 막아도 닫히게 capture 단계에서 듣는다
 */
export const useDismiss = (ref: RefObject<HTMLElement | null>, isOpen: boolean, onClose: () => void, { escape = false } = {}) => {
  const closeRef = useLatestRef(onClose);
  useEffect(() => {
    if (!isOpen) return;
    const dismiss = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) closeRef.current();
    };
    document.addEventListener("pointerdown", dismiss, true);
    return () => document.removeEventListener("pointerdown", dismiss, true);
  }, [ref, isOpen]);
  useEscapeKey(onClose, isOpen && escape);
};

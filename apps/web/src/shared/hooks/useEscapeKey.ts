import { useEffect } from "react";
import { useLatestRef } from "./useLatestRef";

/** enabled인 동안 Esc를 누르면 부른다. 한글을 조합하는 중에 누른 Esc는 조합만 끝내게 둔다 */
export const useEscapeKey = (onEscape: () => void, enabled = true) => {
  const onEscapeRef = useLatestRef(onEscape);
  useEffect(() => {
    if (!enabled) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.isComposing) onEscapeRef.current();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enabled]);
};

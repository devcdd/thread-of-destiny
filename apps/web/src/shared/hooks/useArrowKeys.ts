import { useEffect } from "react";
import { isOverlayOpen } from "@/shared/lib/overlays";
import { useLatestRef } from "./useLatestRef";

const OWNS_ARROWS = "input, textarea, select, audio, video, [contenteditable], [role=slider], [role=tablist], [role=menu]";

/** 좌우 키를 스스로 쓰는 곳인지. 옆으로 넘길 것이 남은 사진 줄은 브라우저가 방향키로 넘긴다 */
const ownsArrows = (target: Element) => {
  if (target.closest(OWNS_ARROWS)) return true;
  const row = target.closest("[data-swiper] .overflow-x-auto");
  return row !== null && row.scrollWidth > row.clientWidth;
};

/** enabled인 동안 키보드 좌우 키를 받는다. 왼쪽이면 isPrev가 true다. 팝업이 떠 있거나 조합키를 같이 눌렀을 때, 꾹 눌러 되풀이된 것은 넘긴다 */
export const useArrowKeys = (onArrow: (isPrev: boolean) => void, enabled: boolean) => {
  const onArrowRef = useLatestRef(onArrow);
  useEffect(() => {
    if (!enabled) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (isOverlayOpen() || (event.target instanceof Element && ownsArrows(event.target))) return;
      onArrowRef.current(event.key === "ArrowLeft");
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enabled]);
};

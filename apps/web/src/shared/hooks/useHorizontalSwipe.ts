import { useRef, type TouchEvent } from "react";
import { isOverlayOpen } from "@/shared/ui/ui";

// 앱은 화면 왼쪽 끝에서 밀면 뒤로 간다. 그 근처에서 시작한 스와이프는 받지 않는다.
const SWIPE_EDGE_PX = 20;
const SWIPE_MIN_PX = 60;

/**
 * 좌우로 민 것을 받는다. 오른쪽으로 밀면 isPrev가 true다.
 * 팝업 위, 글을 고르는 입력칸, 옆으로 끌어 옮기는 슬라이더와 사진 줄(data-swiper), 화면 가장자리에서 시작한 것과 세로 스크롤하다 옆으로 밀린 것은 넘긴다.
 */
export const useHorizontalSwipe = (onSwipe: (isPrev: boolean) => void) => {
  const startRef = useRef<{ x: number; y: number }>(undefined);
  return {
    onTouchStart: (event: TouchEvent) => {
      const touch = event.touches[0];
      const target = event.target as HTMLElement;
      const isEdge = touch !== undefined && (touch.clientX < SWIPE_EDGE_PX || touch.clientX > window.innerWidth - SWIPE_EDGE_PX);
      if (!touch || isOverlayOpen() || isEdge || target.closest("textarea, input, [role=slider], [data-swiper]")) {
        startRef.current = undefined;
        return;
      }
      startRef.current = { x: touch.clientX, y: touch.clientY };
    },
    onTouchEnd: (event: TouchEvent) => {
      const start = startRef.current;
      const touch = event.changedTouches[0];
      startRef.current = undefined;
      if (!start || !touch) return;
      const dx = touch.clientX - start.x;
      if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(touch.clientY - start.y) * 1.5) return;
      onSwipe(dx > 0);
    },
  };
};

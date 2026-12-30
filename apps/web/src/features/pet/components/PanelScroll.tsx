import type { ReactNode, UIEvent } from "react";
import { cx } from "@/shared/ui/ui";

/**
 * 방 아래 패널. 이 안에서만 스크롤해서 방과 게이지, 모드 탭은 늘 보인다.
 * hasCategoryBar면 분류 탭 줄이 맨 위에 붙게 위 여백을 두지 않는다
 */
export const PanelScroll = ({ children, onScroll, hasCategoryBar = false }: { children: ReactNode; onScroll?: (event: UIEvent<HTMLElement>) => void; hasCategoryBar?: boolean }) => (
  <div
    onScroll={onScroll}
    className={cx("min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-gutter:stable_both-edges] px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-6", !hasCategoryBar && "pt-4")}
  >
    {children}
  </div>
);

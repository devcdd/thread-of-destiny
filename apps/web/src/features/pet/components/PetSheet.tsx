import type { ReactNode } from "react";
import { FULL_VIEW_MS } from "@/features/pet/useFullView";
import { cx } from "@/shared/ui/ui";

/**
 * 방 아래를 채우는 시트. 크게 보기에서는 맨 위 게이지 줄(bar)만 남기고 화면 아래로 내려간다.
 * 안에 화면 전체를 덮는 팝업이 있어서, 평소에는 fixed의 기준이 바뀌는 transform이나 z-index를 주지 않는다
 */
export const PetSheet = ({ isFull, bar, children }: { isFull: boolean; bar?: ReactNode; children: ReactNode }) => (
  <div
    className={cx(
      "absolute inset-x-0 top-[calc(var(--room)-0.875rem)] bottom-0 flex flex-col rounded-t-3xl bg-paper shadow-[inset_0_2px_0_rgb(255_255_255/0.75),0_-5px_16px_rgb(58_34_24/0.22)] transition-transform dark:shadow-[inset_0_2px_0_rgb(255_255_255/0.1),0_-5px_16px_rgb(0_0_0/0.4)] ease-[cubic-bezier(0.32,0.72,0,1)]",
      isFull && "translate-y-[calc(100%-var(--bar))]",
    )}
    style={{ transitionDuration: `${FULL_VIEW_MS}ms` }}
  >
    {bar}
    <div inert={isFull} className={cx("flex min-h-0 flex-1 flex-col transition-opacity duration-200", isFull && "opacity-0")}>
      {children}
    </div>
  </div>
);

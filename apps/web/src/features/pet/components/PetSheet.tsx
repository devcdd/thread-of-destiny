import type { ReactNode } from "react";
import type { TSheetPhase } from "@/features/pet/sheetPhase";
import { FULL_VIEW_MS } from "@/features/pet/useFullView";
import { cx } from "@/shared/ui/ui";

/**
 * 방 아래를 채우는 시트. 드나들 때는 화면 아래에서 올라오고 내려간다.
 * 안에 화면 전체를 덮는 팝업이 있어서, 다 올라온 뒤에는 fixed의 기준이 바뀌는 transform이나 z-index를 남기지 않는다
 */
export const PetSheet = ({ phase = "open", children }: { phase?: Exclude<TSheetPhase, "closed">; children: ReactNode }) => (
  <div
    inert={phase === "closing"}
    className={cx(
      "absolute inset-x-0 top-[calc(var(--room)-0.875rem)] bottom-0 flex flex-col rounded-t-3xl bg-paper shadow-[inset_0_2px_0_rgb(255_255_255/0.75),0_-5px_16px_rgb(58_34_24/0.22)] dark:shadow-[inset_0_2px_0_rgb(255_255_255/0.1),0_-5px_16px_rgb(0_0_0/0.4)]",
      phase === "opening" && "animate-[sheet-up_cubic-bezier(0.32,0.72,0,1)_backwards]",
      phase === "closing" && "animate-[sheet-down_cubic-bezier(0.32,0.72,0,1)_forwards]",
    )}
    style={{ animationDuration: `${FULL_VIEW_MS}ms` }}
  >
    {children}
  </div>
);

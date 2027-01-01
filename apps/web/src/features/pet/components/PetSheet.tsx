import type { ReactNode } from "react";
import type { TSheetPhase } from "@/features/pet/sheetPhase";
import { FULL_VIEW_MS } from "@/features/pet/useFullView";
import { cx } from "@/shared/ui/ui";

/**
 * 방 아래를 채우는 시트. 드나들 때는 화면 아래에서 올라오고 내려간다. 옆으로 눕힌 화면에서는 아래에 둘 높이가 없어서 방 오른쪽에 선다.
 * 안에 화면 전체를 덮는 팝업이 있어서, 다 올라온 뒤에는 fixed의 기준이 바뀌는 transform이나 z-index를 남기지 않는다
 */
export const PetSheet = ({ phase = "open", children }: { phase?: Exclude<TSheetPhase, "closed">; children: ReactNode }) => (
  <div
    inert={phase === "closing"}
    className={cx(
      "absolute inset-x-0 top-[calc(var(--room)-0.875rem)] bottom-0 flex flex-col rounded-t-3xl bg-paper shadow-[0_0_0_var(--game-line-width)_var(--game-line-day)] lying:top-0 lying:left-auto lying:w-80 lying:rounded-none lying:pr-[env(safe-area-inset-right)]",
      phase === "opening" && "animate-[sheet-up_cubic-bezier(0.32,0.72,0,1)_backwards]",
      phase === "closing" && "animate-[sheet-down_cubic-bezier(0.32,0.72,0,1)_forwards]",
    )}
    style={{ animationDuration: `${FULL_VIEW_MS}ms` }}
  >
    {children}
  </div>
);

import { useEffect, useState } from "react";
import { FULL_VIEW_MS } from "./useFullView";

/** 방 아래 시트가 드나드는 단계. opening과 closing 동안에는 방이 화면 높이로 남아서 시트와 같이 움직인다 */
export type TSheetPhase = "closed" | "opening" | "open" | "closing";

/** isOpen이 바뀌었을 때 옮겨 갈 단계. 움직임을 줄였으면(isStill) 드나드는 단계 없이 바로 바꾼다 */
export const sheetPhaseOf = (phase: TSheetPhase, isOpen: boolean, isStill: boolean): TSheetPhase => {
  const isUp = phase === "open" || phase === "opening";
  if (isUp === isOpen) return phase;
  if (isStill) return isOpen ? "open" : "closed";
  return isOpen ? "opening" : "closing";
};

export const useSheetPhase = (isOpen: boolean): TSheetPhase => {
  const [phase, setPhase] = useState<TSheetPhase>(isOpen ? "open" : "closed");
  const next = sheetPhaseOf(phase, isOpen, window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  // effect로 바꾸면 방만 먼저 커지거나 줄어든 화면이 한 번 그려진다.
  if (next !== phase) setPhase(next);
  useEffect(() => {
    if (next !== "opening" && next !== "closing") return;
    const timer = setTimeout(() => setPhase(next === "opening" ? "open" : "closed"), FULL_VIEW_MS + 60);
    return () => clearTimeout(timer);
  }, [next]);
  return next;
};

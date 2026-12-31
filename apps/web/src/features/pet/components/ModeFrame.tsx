import type { ReactNode } from "react";
import type { TSheetPhase } from "@/features/pet/sheetPhase";
import { PanelScroll } from "./PanelScroll";
import { PetSheet } from "./PetSheet";

/** 외형과 상점의 틀. 방 아래 시트에서 고르개만 스크롤한다 */
export const ModeFrame = ({ label, phase, children }: { label: string; phase: Exclude<TSheetPhase, "closed">; children: ReactNode }) => (
  <PetSheet phase={phase}>
    {/* 붙어 있는 분류 탭 줄이 시트의 둥근 모서리를 덮지 않게 조금 띄운다. */}
    <div className="h-2 shrink-0">
      <h2 className="sr-only">{label}</h2>
    </div>
    <PanelScroll hasCategoryBar>{children}</PanelScroll>
  </PetSheet>
);

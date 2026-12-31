import type { ReactNode } from "react";
import type { TSheetPhase } from "@/features/pet/sheetPhase";
import { PanelScroll } from "./PanelScroll";
import { PetSheet } from "./PetSheet";

/** 외형, 집 꾸미기, 상점의 틀. 방 아래 시트의 머리에 모드 이름을 두고, 그 밑의 고르개만 스크롤한다 */
export const ModeFrame = ({
  icon: Icon,
  label,
  caption,
  phase,
  children,
}: {
  icon: (props: { className?: string }) => ReactNode;
  label: string;
  caption: string;
  phase: Exclude<TSheetPhase, "closed">;
  children: ReactNode;
}) => (
  <PetSheet phase={phase}>
    <header className="flex h-[3.25rem] shrink-0 items-center gap-2 px-4">
      <Icon className="size-8 shrink-0" />
      <h2 className="shrink-0 text-[1.05rem] font-bold">{label}</h2>
      <p className="min-w-0 truncate text-[0.82rem] text-muted">{caption}</p>
    </header>
    <PanelScroll hasCategoryBar>{children}</PanelScroll>
  </PetSheet>
);

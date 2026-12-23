import type { ReactNode } from "react";

/**
 * 방과 시트가 만나는 줄에 뜨는 버튼 막대. 미리 보기 바로 아래라 목록을 가리지 않고, 그동안 쓰지 않는 게이지 줄을 덮는다.
 * 목록과 같이 밀리지 않게 스크롤 칸이 아니라 PetSheet에 맞춰 놓는다. 그래서 스크롤 칸(PanelScroll)에는 position을 주지 않는다
 */
export const FloatingBar = ({ children }: { children: ReactNode }) => (
  <div className="absolute inset-x-3 -top-2.5 z-20 flex h-14 items-center gap-2 rounded-full border border-line bg-card p-1.5 shadow-lg shadow-ink/20 motion-safe:animate-[gift-open_220ms_ease-out]">{children}</div>
);

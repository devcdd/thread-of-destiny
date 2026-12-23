import type { ReactNode } from "react";

/**
 * 방과 시트가 만나는 줄에 뜨는 버튼 막대. 미리 보기 바로 아래라 목록을 가리지 않고, 그동안 쓰지 않는 게이지 줄을 덮는다.
 * 목록과 같이 밀리지 않게 스크롤 칸이 아니라 PetSheet에 맞춰 놓는다. 그래서 스크롤 칸(PanelScroll)에는 position을 주지 않는다
 */
export const FloatingBar = ({ children }: { children: ReactNode }) => (
  // 어두운 화면에서는 ink가 밝은 색이라 그림자가 빛처럼 보인다. 그래서 늘 검정으로 드리운다.
  <div className="absolute inset-x-3 -top-2.5 z-20 flex h-14 items-center gap-2 rounded-full border border-line bg-card p-1.5 shadow-lg shadow-black/20 motion-safe:animate-[gift-open_220ms_ease-out]">{children}</div>
);

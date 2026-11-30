import type { ReactNode } from "react";

/** 온보딩 화면 공통 틀. 위에 로고를 두고 가운데에 내용을 놓는다 */
export const Centered = ({ children }: { children: ReactNode }) => (
  <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center px-6 pb-16">
    <img src="/logo.svg" alt="운명의 실" className="mb-8 w-full max-w-64" />
    {children}
  </main>
);

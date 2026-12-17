import type { ReactNode } from "react";

/** 온보딩 화면 공통 틀. 위에 로고를 두고 가운데에 내용을 놓는다. onSignOut을 주면 맨 아래에 로그아웃을 둔다 */
export const Centered = ({ children, onSignOut }: { children: ReactNode; onSignOut?: () => void }) => (
  <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-16">
    <img src="/logo.svg" alt="운명의 실" className="mb-8 w-full max-w-64" />
    {children}
    {onSignOut && (
      <button type="button" onClick={onSignOut} className="mt-10 text-[0.85rem] text-muted underline-offset-4 hover:text-ink hover:underline">
        로그아웃
      </button>
    )}
  </main>
);

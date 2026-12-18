import type { ReactNode } from "react";

/**
 * 아래 패널 위에 떠 있는 버튼 막대. 긴 목록을 내리는 중에도 바로 누를 수 있게 화면 아래에 붙이고, 막대에 가리지 않게 목록 끝에 그만큼 자리를 비운다.
 * caption은 막대 바로 위에 붙는 한 줄 안내다
 */
export const FloatingBar = ({ caption, children }: { caption?: ReactNode; children: ReactNode }) => (
  <>
    <div aria-hidden className={caption ? "h-28" : "h-20"} />
    {/* 막대 둘레의 빈 곳은 아래 목록을 누를 수 있게 비워 둔다. */}
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-3xl flex-col items-start gap-1.5 px-3 sm:px-6">
      {caption && <p className="pointer-events-auto rounded-full border border-line bg-card px-3 py-1 text-[0.8rem] font-bold break-keep shadow-sm">{caption}</p>}
      <div className="pointer-events-auto flex w-full gap-2 rounded-full border border-line bg-card p-1.5 shadow-lg shadow-ink/20">{children}</div>
    </div>
  </>
);

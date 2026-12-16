import type { ReactNode } from "react";
import { ChevronIcon, cx } from "./ui";

/** 버킷리스트와 먹도감 음식, 깃발이 서로 이어져 있음을 알리는 한 줄. 누르면 이어진 쪽 화면으로 간다 */
export const LinkedNote = ({ icon, kind, name, className, onOpen }: { icon: ReactNode; kind: string; name: string; className?: string; onOpen: () => void }) => (
  <button type="button" onClick={onOpen} className={cx("flex w-full items-center gap-2 rounded-xl bg-paper py-1.5 pr-1.5 pl-2 text-left text-[0.85rem] active:opacity-60", className)}>
    {/* 아이콘 선이 검정이라 어두운 테마에서도 보이게 밝은 바탕을 깐다. */}
    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#fff6ec]">{icon}</span>
    <span className="min-w-0 flex-1 truncate">
      <span className="text-muted">{kind}</span> <span className="font-bold">{name}</span>
    </span>
    <span className="shrink-0 text-muted">
      <ChevronIcon direction="right" />
    </span>
  </button>
);

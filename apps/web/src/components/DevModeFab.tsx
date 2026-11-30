import { useState } from "react";
import type { TDevKey } from "../api";
import { cx } from "./ui";

const MODES: { id: TDevKey; label: string; color: string }[] = [
  { id: "male", label: "남자 모드", color: "var(--color-male)" },
  { id: "female", label: "여자 모드", color: "var(--color-female)" },
];

/** 테스트용. 서버가 DEV_LOGIN을 켰을 때만 보이고, 남자와 여자 더미 사용자를 오간다 */
export const DevModeFab = ({ current, onSelect }: { current?: TDevKey; onSelect: (key: TDevKey) => Promise<void> }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);
  const active = MODES.find(({ id }) => id === current);

  return (
    <div className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 flex flex-col items-end gap-2 font-sans">
      {isOpen && (
        <div className="flex flex-col gap-1 rounded-2xl border border-line bg-card p-1.5 shadow-lg shadow-ink/10">
          {MODES.map(({ id, label, color }) => (
            <button
              key={id}
              type="button"
              disabled={isSwitching}
              onClick={() => {
                setIsSwitching(true);
                onSelect(id).finally(() => {
                  setIsSwitching(false);
                  setIsOpen(false);
                });
              }}
              className={cx(
                "flex h-9 items-center gap-2 rounded-xl px-3 text-[14px]",
                id === current ? "bg-paper font-semibold" : "hover:bg-paper",
              )}
            >
              <span className="size-2.5 rounded-full" style={{ background: color }} />
              {label}
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(open => !open)}
        className="flex h-11 items-center gap-2 rounded-full bg-ink px-4 text-[13px] font-semibold text-paper shadow-lg shadow-ink/20"
      >
        <span className="size-2.5 rounded-full" style={{ background: active?.color ?? "var(--color-muted)" }} />
        {isSwitching ? "바꾸는 중" : (active?.label ?? "테스트 모드")}
      </button>
    </div>
  );
};

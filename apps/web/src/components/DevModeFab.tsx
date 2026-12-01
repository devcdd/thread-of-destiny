import { useState } from "react";
import type { TDevKey } from "../api";
import { cx } from "./ui";

/** 비로그인은 로그아웃해서 로그인 화면을 본다 */
export type TDevMode = TDevKey | "guest";

const MODES: { id: TDevMode; label: string; color: string }[] = [
  { id: "male", label: "남자 모드", color: "var(--color-male)" },
  { id: "female", label: "여자 모드", color: "var(--color-female)" },
  { id: "solo1", label: "새 사람 1 (상대 없음)", color: "#6f9a74" },
  { id: "solo2", label: "새 사람 2 (상대 없음)", color: "#c58b4b" },
  { id: "guest", label: "비로그인", color: "var(--color-muted)" },
];

interface IDevModeFabProps {
  current?: TDevMode;
  onSelect: (mode: TDevMode) => Promise<void>;
  /** 아래에 깔린 막대 수. 웹 하단 앱바와 채팅 입력칸이 있으면 그만큼 위로 올린다 */
  raise: number;
}

const SECTION_TITLE = "px-2 pt-1 pb-0.5 text-[11px] font-semibold text-muted";

/** 테스트용. 서버가 DEV_LOGIN을 켰을 때만 보인다. 남자, 여자 더미 사용자와 비로그인을 오간다 */
export const DevModeFab = ({ current, onSelect, raise }: IDevModeFabProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);
  const active = MODES.find(({ id }) => id === current);

  return (
    <div
      className={cx(
        "fixed right-4 z-40 flex flex-col items-end gap-2 font-sans text-[14px] select-none",
        raise === 0 && "bottom-[max(1rem,env(safe-area-inset-bottom))]",
        raise === 1 && "bottom-[calc(5rem+env(safe-area-inset-bottom))]",
        raise >= 2 && "bottom-[calc(9.5rem+env(safe-area-inset-bottom))]",
      )}
    >
      {isOpen && (
        <div className="flex max-h-[70dvh] w-60 flex-col gap-0.5 overflow-y-auto rounded-2xl border border-line bg-card p-1.5 shadow-lg shadow-ink/10">
          <p className={SECTION_TITLE}>보는 사람</p>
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
              className={cx("flex h-9 shrink-0 items-center gap-2 rounded-xl px-3", id === current ? "bg-paper font-semibold" : "hover:bg-paper")}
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

import { useId, useRef, useState } from "react";
import { PLAY_SEEN_FILTERS, type TPlaySeenFilter } from "@/features/plays/plays";
import { useDismiss } from "@/shared/hooks/useDismiss";
import { haptic } from "@/shared/lib/haptics";
import { cx, TAP_AREA_Y } from "@/shared/ui/ui";

const LABELS: Record<TPlaySeenFilter, string> = { seen: "본 것", unseen: "볼 것" };

/** 찾기 칸 옆에서 본 것, 볼 것을 여러 개 고르는 드롭다운. 아무것도 안 고르면 모두 본다 */
export const SeenFilterSelect = ({ value, onChange }: { value: TPlaySeenFilter[]; onChange: (next: TPlaySeenFilter[]) => void }) => {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  useDismiss(rootRef, isOpen, () => setIsOpen(false), { escape: true });
  const summary = value.length === 0 || value.length === PLAY_SEEN_FILTERS.length ? "전체" : value.map(each => LABELS[each]).join(", ");

  const toggle = (id: TPlaySeenFilter) => {
    haptic("selection");
    onChange(PLAY_SEEN_FILTERS.filter(each => (each === id ? !value.includes(each) : value.includes(each))));
  };

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        aria-label={`보기 거르기: ${summary}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listId}
        onClick={() => setIsOpen(open => !open)}
        className={cx(
          "flex h-10 items-center gap-1 rounded-full border bg-card pr-3 pl-3.5 text-[0.9rem] whitespace-nowrap",
          TAP_AREA_Y,
          isOpen || summary !== "전체" ? "border-ink/40 font-bold" : "border-line text-muted hover:text-ink",
        )}
      >
        {summary}
        <svg viewBox="0 0 24 24" aria-hidden className={cx("size-3.5 transition-transform", isOpen && "rotate-180")} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {isOpen && (
        <div
          id={listId}
          role="listbox"
          aria-label="보기 거르기"
          aria-multiselectable
          className="absolute top-full right-0 z-30 mt-1 flex w-36 animate-[fade-in_120ms_ease-out] flex-col rounded-2xl border border-line bg-card p-1 shadow-lg shadow-ink/10"
        >
          {PLAY_SEEN_FILTERS.map(id => {
            const isOn = value.includes(id);
            return (
              <button
                key={id}
                type="button"
                role="option"
                aria-selected={isOn}
                onClick={() => toggle(id)}
                className={cx("flex h-11 items-center gap-2 rounded-xl px-3 text-left text-[0.95rem]", isOn ? "bg-ink/6 font-bold" : "hover:bg-ink/4")}
              >
                <span aria-hidden className={cx("flex size-4 items-center justify-center rounded-[5px] border", isOn ? "border-ink bg-ink text-paper" : "border-ink/30")}>
                  {isOn && (
                    <svg viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  )}
                </span>
                {LABELS[id]}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

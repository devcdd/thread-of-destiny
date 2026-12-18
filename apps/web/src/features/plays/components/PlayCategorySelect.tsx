import { useId, useRef, useState } from "react";
import type { TPlayCategory } from "@/features/plays/api";
import { PLAY_CATEGORIES, playCategoryOf } from "@/features/plays/plays";
import { useDismiss } from "@/shared/hooks/useDismiss";
import { haptic } from "@/shared/lib/haptics";
import { cx } from "@/shared/ui/ui";
import { PlayCategoryIcon } from "./PlayCategoryIcon";

/** 추가 창에서 카테고리를 아이콘과 함께 하나 고르는 드롭다운 */
export const PlayCategorySelect = ({ value, onChange }: { value: TPlayCategory; onChange: (next: TPlayCategory) => void }) => {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  useDismiss(rootRef, isOpen, () => setIsOpen(false));

  return (
    <div
      ref={rootRef}
      className="relative"
      onKeyDown={event => {
        // 팝업도 Esc로 닫혀서, 목록이 열려 있으면 목록만 닫고 팝업까지 올라가지 않게 한다.
        if (event.key === "Escape" && isOpen) {
          event.stopPropagation();
          setIsOpen(false);
        }
      }}
    >
      <button
        type="button"
        aria-label={`카테고리: ${playCategoryOf(value).label}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listId}
        onClick={() => setIsOpen(open => !open)}
        className={cx(
          "flex h-12 w-full items-center gap-2.5 rounded-xl border bg-card px-4 text-left outline-none focus-visible:border-ink/40",
          isOpen ? "border-ink/40" : "border-line hover:border-ink/30",
        )}
      >
        <PlayCategoryIcon category={value} className="size-5" />
        <span className="flex-1">{playCategoryOf(value).label}</span>
        <svg viewBox="0 0 24 24" aria-hidden className={cx("size-4 text-muted transition-transform", isOpen && "rotate-180")} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {isOpen && (
        <div
          id={listId}
          role="listbox"
          aria-label="카테고리"
          className="absolute inset-x-0 top-full z-30 mt-1 flex animate-[fade-in_120ms_ease-out] flex-col rounded-2xl border border-line bg-card p-1 shadow-lg shadow-ink/10"
        >
          {PLAY_CATEGORIES.map(each => {
            const isOn = each.id === value;
            return (
              <button
                key={each.id}
                type="button"
                role="option"
                aria-selected={isOn}
                onClick={() => {
                  haptic("selection");
                  onChange(each.id);
                  setIsOpen(false);
                }}
                className={cx("flex h-11 items-center gap-2.5 rounded-xl px-3 text-left", isOn ? "bg-ink/6 font-bold" : "hover:bg-ink/4")}
              >
                <PlayCategoryIcon category={each.id} className="size-5" />
                <span className="flex-1">{each.label}</span>
                {isOn && (
                  <svg viewBox="0 0 24 24" aria-hidden className="size-4 text-thread" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

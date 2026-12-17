import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { TFoodCategory } from "@/features/foods/api";
import { FOOD_CATEGORIES, toggleFoodCategory } from "@/features/foods/foods";
import { haptic } from "@/shared/lib/haptics";
import { cx } from "@/shared/ui/ui";

const MIN_ROWS = 3;
// 목록은 칸 아래 mt-1(4px)에서 시작한다.
const LIST_GAP = 4;

/** 목록이 들어갈 수 있는 아래쪽 끝. 가장 가까운 스크롤 칸(팝업 본문)의 안쪽 여백 위까지이고, 없으면 화면 끝이다 */
const roomBottom = (from: HTMLElement) => {
  for (let el = from.parentElement; el; el = el.parentElement) {
    const style = getComputedStyle(el);
    if (/auto|scroll|hidden|clip/.test(style.overflowY)) {
      return Math.min(window.innerHeight, el.getBoundingClientRect().bottom - parseFloat(style.paddingBottom));
    }
  }
  return window.innerHeight;
};

const XIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round">
    <path d="M7 7l10 10M17 7L7 17" />
  </svg>
);

/** 음식 카테고리를 여러 개 고르는 드롭다운. 고른 것은 칸 안에 태그로 남고, 태그의 x로 하나씩 뺀다 */
export const FoodCategorySelect = ({
  value,
  onChange,
  label,
  placeholder,
  disabled,
}: {
  value: TFoodCategory[];
  onChange: (next: TFoodCategory[]) => void;
  label: string;
  placeholder: string;
  disabled?: boolean;
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // 목록이 팝업 본문을 늘리지 않게 남은 높이까지만 쓰고 안에서 스크롤한다. 남은 곳이 좁아도 MIN_ROWS줄은 보인다.
  const [maxHeight, setMaxHeight] = useState<number>();
  const listId = useId();
  const selected = FOOD_CATEGORIES.filter(each => value.includes(each.id));
  const open = isOpen && !disabled;

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      const trigger = triggerRef.current;
      const list = listRef.current;
      if (!trigger || !list) return;
      const row = list.querySelector<HTMLElement>("[role=option]")?.offsetHeight ?? 40;
      const style = getComputedStyle(list);
      const chrome = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
      const room = roomBottom(trigger) - trigger.getBoundingClientRect().bottom - LIST_GAP;
      const least = row * MIN_ROWS + chrome;
      setMaxHeight(Math.max(room, least));
      // 남은 곳이 MIN_ROWS줄보다 좁으면 목록이 팝업 본문 밖으로 잘려서, 본문을 그만큼 올려 목록이 다 보이게 한다.
      if (room < least) requestAnimationFrame(() => listRef.current?.scrollIntoView({ block: "nearest" }));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [open]);

  const toggle = (id: TFoodCategory) => {
    haptic("selection");
    onChange(toggleFoodCategory(value, id));
  };

  return (
    <div
      ref={rootRef}
      className="relative"
      onKeyDown={event => {
        // 팝업도 Esc로 닫혀서, 목록이 열려 있으면 목록만 닫고 팝업까지 올라가지 않게 한다.
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          setIsOpen(false);
        }
      }}
    >
      <div
        ref={triggerRef}
        role="combobox"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-disabled={disabled}
        onClick={() => !disabled && setIsOpen(current => !current)}
        onKeyDown={event => {
          if (!disabled && (event.key === "Enter" || event.key === " " || event.key === "ArrowDown")) {
            event.preventDefault();
            setIsOpen(true);
          }
        }}
        className={cx(
          "flex min-h-11 w-full items-center gap-1.5 rounded-2xl border bg-card py-1.5 pr-2.5 pl-1.5 outline-none focus-visible:border-ink/40",
          open ? "border-ink/40" : "border-line",
          disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:border-ink/30",
        )}
      >
        <span className="flex min-w-0 flex-1 flex-wrap gap-1">
          {selected.length === 0 ? (
            <span className="px-2 text-[0.95rem] text-muted/70">{placeholder}</span>
          ) : (
            selected.map(each => (
              <span key={each.id} className="inline-flex h-7 items-center gap-0.5 rounded-lg bg-ink/8 pr-0.5 pl-2.5 text-[0.85rem] font-bold">
                {each.label}
                <button
                  type="button"
                  aria-label={`${each.label} 빼기`}
                  disabled={disabled}
                  onClick={event => {
                    event.stopPropagation();
                    toggle(each.id);
                  }}
                  className="flex size-6 items-center justify-center rounded-md text-muted enabled:hover:bg-ink/10 enabled:hover:text-ink"
                >
                  <XIcon className="size-3" />
                </button>
              </span>
            ))
          )}
        </span>
        <svg viewBox="0 0 24 24" aria-hidden className={cx("size-4 shrink-0 text-muted transition-transform", open && "rotate-180")} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </div>
      {open && (
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={label}
          aria-multiselectable
          style={{ maxHeight }}
          className="absolute inset-x-0 top-full z-30 mt-1 flex animate-[fade-in_120ms_ease-out] flex-col overflow-y-auto overscroll-contain rounded-2xl border border-line bg-card p-1 shadow-lg shadow-ink/10"
        >
          {FOOD_CATEGORIES.map(each => {
            const isOn = value.includes(each.id);
            return (
              <button
                key={each.id}
                type="button"
                role="option"
                aria-selected={isOn}
                onClick={() => toggle(each.id)}
                className={cx(
                  "flex shrink-0 items-center justify-between rounded-xl px-3 py-2 text-left text-[0.95rem]",
                  isOn ? "bg-ink/6 font-bold" : "hover:bg-ink/4",
                )}
              >
                {each.label}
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

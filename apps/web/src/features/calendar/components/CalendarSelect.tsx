import { Fragment, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import type { ICalendarGroup, ICalendarOption } from "@/features/calendar/calendarPick";
import { useDismiss } from "@/shared/hooks/useDismiss";
import { CheckIcon, ChevronIcon, cx } from "@/shared/ui/ui";

const Dot = ({ color }: { color: string }) => <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ background: color }} />;

/** 새 일정을 넣을 캘린더를 색 점과 함께 하나 고르는 드롭다운. 묶음 사이에는 구분선을 긋는다. 기본 select는 목록에 색을 그릴 수 없다 */
export const CalendarSelect = ({ groups, value, onChange }: { groups: ICalendarGroup[]; value: string; onChange: (id: string) => void }) => {
  const shownGroups = groups.filter(group => group.options.length > 0);
  const options = shownGroups.flatMap(group => group.options);
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const selected = options.find(({ id }) => id === value);
  // Google의 기본 캘린더는 이름이 계정 주소와 같아서 두 번 쓰지 않는다.
  const accountOf = ({ title, account }: ICalendarOption) => (account !== title ? account : undefined);
  // 고른 줄은 좁아서 이름이 같은 캘린더가 또 있을 때만 계정을 붙인다.
  const selectedAccount = selected && options.some(({ id, title }) => id !== selected.id && title === selected.title) ? accountOf(selected) : undefined;

  const close = () => {
    setIsOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  };
  useDismiss(rootRef, isOpen, close, { escape: true });

  useLayoutEffect(() => {
    if (!isOpen) return;
    listRef.current?.querySelector<HTMLElement>("[aria-selected=true]")?.focus({ preventScroll: true });
    // 팝업 본문이 짧으면 목록 아래가 잘려서 다 보일 만큼 올린다.
    listRef.current?.scrollIntoView({ block: "nearest" });
  }, [isOpen]);

  const moveFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Tab") return setIsOpen(false);
    const rows = [...event.currentTarget.querySelectorAll<HTMLElement>("[role=option]")];
    const at = rows.findIndex(row => row === document.activeElement);
    const next = { ArrowDown: Math.min(at + 1, rows.length - 1), ArrowUp: Math.max(at - 1, 0), Home: 0, End: rows.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    rows[next]?.focus();
  };

  return (
    <div ref={rootRef} className="relative text-[0.95rem]">
      <button
        ref={triggerRef}
        type="button"
        aria-label={`캘린더: ${[selected?.title, selectedAccount].filter(Boolean).join(", ")}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listId}
        onClick={() => setIsOpen(open => !open)}
        onKeyDown={event => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          setIsOpen(true);
        }}
        className={cx("flex min-h-12 w-full items-center gap-3 rounded-xl border bg-card px-4 text-left", isOpen ? "border-ink/40" : "border-line hover:border-ink/30")}
      >
        <span className="shrink-0">캘린더</span>
        <span className="flex min-w-0 flex-1 items-center justify-end gap-2">
          {selected && <Dot color={selected.color} />}
          <span className="truncate">
            {selected?.title}
            {selectedAccount && <span className="text-[0.8rem] text-muted"> {selectedAccount}</span>}
          </span>
          <span className={cx("-mr-1 -ml-1 shrink-0 text-muted transition-transform [&_svg]:size-4", isOpen ? "-rotate-90" : "rotate-90")}>
            <ChevronIcon direction="right" />
          </span>
        </span>
      </button>
      {isOpen && (
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label="캘린더"
          onKeyDown={moveFocus}
          className="absolute inset-x-0 top-full z-30 mt-1 flex max-h-72 scroll-mb-3 animate-[fade-in_120ms_ease-out] flex-col overflow-y-auto overscroll-contain rounded-2xl border border-line bg-card p-1 shadow-lg shadow-ink/10"
        >
          {shownGroups.map((group, index) => (
            <Fragment key={group.label}>
              {index > 0 && <div aria-hidden className="mx-3 my-1 h-px shrink-0 bg-line" />}
              <div role="group" aria-label={group.label} className="flex shrink-0 flex-col">
                {group.options.map(option => {
                  const isOn = option.id === value;
                  const account = accountOf(option);
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="option"
                      tabIndex={-1}
                      aria-selected={isOn}
                      onClick={() => {
                        if (!isOn) onChange(option.id);
                        close();
                      }}
                      className={cx("flex min-h-11 shrink-0 items-center gap-2.5 rounded-xl px-3 py-1.5 text-left leading-tight", isOn ? "bg-ink/6 font-bold" : "hover:bg-ink/4")}
                    >
                      <Dot color={option.color} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{option.title}</span>
                        {account && <span className="block truncate text-[0.8rem] font-normal text-muted">{account}</span>}
                      </span>
                      {isOn && (
                        <span className="shrink-0 text-thread">
                          <CheckIcon />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </Fragment>
          ))}
        </div>
      )}
    </div>
  );
};

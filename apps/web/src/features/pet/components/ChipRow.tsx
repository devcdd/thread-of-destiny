import { useLayoutEffect, useRef, type ReactNode } from "react";
import { cx, smoothScroll, TAP_AREA_Y } from "@/shared/ui/ui";

export const Chip = ({ isOn, onClick, role, children }: { isOn: boolean; onClick: () => void; role?: "radio"; children: ReactNode }) => (
  <button
    type="button"
    role={role}
    {...(role ? { "aria-checked": isOn } : { "aria-pressed": isOn })}
    onClick={onClick}
    className={cx("flex h-8 shrink-0 items-center gap-1 rounded-full border px-3 text-[0.82rem] whitespace-nowrap", TAP_AREA_Y, isOn ? "border-ink bg-ink font-bold text-paper" : "border-line bg-card text-muted")}
  >
    {children}
  </button>
);

/** 분류 탭 아래에서 목록을 좁히는 칩 줄. 하나만 고르고, 넘치면 옆으로 민다. lead는 앞에 따로 켜고 끄는 칩이다 */
export const ChipRow = <T extends string>({ label, items, value, onChange, lead }: { label: string; items: { key: T; label: string }[]; value: T; onChange: (key: T) => void; lead?: ReactNode }) => {
  const rowRef = useRef<HTMLDivElement>(null);
  // 다른 화면에서 자리를 정해 들어오면 고른 칩이 줄 밖에 있을 수 있어서 보이는 데까지 민다.
  useLayoutEffect(() => {
    const row = rowRef.current;
    const chip = row?.querySelector<HTMLElement>("[aria-checked=true]");
    if (row && chip) row.scrollTo({ left: chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2, behavior: smoothScroll() });
  }, [value]);
  return (
    // 넓힌 누르는 자리가 스크롤 칸에서 잘리지 않게 위아래 여백을 둔다.
    <div ref={rowRef} className="relative -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 py-1.5 [scrollbar-width:none] sm:-mx-6 sm:px-6">
      {lead}
      {lead && items.length > 0 && <span className="mx-0.5 h-5 w-px shrink-0 bg-line" aria-hidden />}
      {items.length > 0 && (
        <div role="radiogroup" aria-label={label} className="flex gap-1.5">
          {items.map(item => (
            <Chip key={item.key} role="radio" isOn={item.key === value} onClick={() => onChange(item.key)}>
              {item.label}
            </Chip>
          ))}
        </div>
      )}
    </div>
  );
};

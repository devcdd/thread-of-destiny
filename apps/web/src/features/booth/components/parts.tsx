import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type KeyboardEvent, type PointerEvent as TReactPointerEvent, type ReactNode } from "react";
import { haptic } from "@/shared/lib/haptics";
import { ChevronIcon, cx, INK_BUTTON_OFF } from "@/shared/ui/ui";

/** 화면 아래에 붙는 조작판. 위쪽만 둥글고 홈 막대 자리를 비운다. 키보드가 올라오면 홈 막대가 가려져서 그 자리는 비우지 않는다 */
export const BottomPanel = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div
    className={cx(
      "shrink-0 rounded-t-[1.6rem] bg-card px-5 pt-3.5 pb-[max(1.25rem,calc(env(safe-area-inset-bottom)-var(--kb,0px)))] shadow-[0_-1px_0_var(--color-line),0_-10px_26px_rgba(45,43,40,0.09)]",
      className,
    )}
  >
    <div className="mx-auto w-full max-w-md">{children}</div>
  </div>
);

/**
 * 다음 단계로 가는 큰 검은 버튼. 꺼져 있어도 무엇을 해야 하는지 읽히게 글자는 남긴다.
 * isLine은 테두리만 있는 같은 크기의 버튼이라, 검은 버튼 옆에 나란히 둬도 높이와 글씨가 맞는다
 */
export const NextButton = ({ isLine = false, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { isLine?: boolean }) => (
  <button
    type="button"
    className={cx(
      "flex h-13 items-center justify-center gap-2 rounded-full px-5 text-[1.05rem] font-bold whitespace-nowrap transition-opacity enabled:active:opacity-70 disabled:cursor-not-allowed",
      isLine ? "border border-line bg-card text-ink disabled:text-muted" : cx("bg-ink text-paper", INK_BUTTON_OFF),
      className,
    )}
    {...props}
  />
);

/**
 * 고를 것이 많을 때 쓰는 칸. 기본 select를 투명하게 덮어 기기의 고르는 창을 띄우고, 고른 값은 이름 아래에 글자로 그린다.
 * 조작판 안쪽이 스크롤 칸이라 직접 그린 목록은 잘려서 기기 창을 쓴다. swatch를 주면 고른 값 앞에 그 색을 찍는다
 */
export const Dropdown = <T extends string>({
  label,
  value,
  options,
  swatch,
  className,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { id: T; name: string }[];
  swatch?: string;
  className?: string;
  onChange: (value: T) => void;
}) => (
  <div className={cx("relative flex h-13 min-w-0 items-center gap-2 rounded-xl border border-line bg-card pr-2.5 pl-3.5 has-focus-visible:border-ink/40", className)}>
    <span aria-hidden className="flex min-w-0 flex-1 flex-col leading-tight">
      <span className="text-[0.78rem] text-muted">{label}</span>
      <span className="flex min-w-0 items-center gap-1.5 text-[0.98rem] font-semibold">
        {swatch && <span className="size-3.5 shrink-0 rounded-full border border-ink/15" style={{ background: swatch }} />}
        <span className="truncate">{options.find(option => option.id === value)?.name}</span>
      </span>
    </span>
    <span aria-hidden className="shrink-0 rotate-90 text-muted [&_svg]:size-4">
      <ChevronIcon direction="right" />
    </span>
    {/* 16px보다 작으면 iOS가 고를 때 화면을 확대한다. */}
    <select
      aria-label={label}
      value={value}
      onChange={event => {
        haptic("selection");
        onChange(event.target.value as T);
      }}
      className="absolute inset-0 size-full cursor-pointer appearance-none text-[16px] opacity-0"
    >
      {options.map(option => (
        <option key={option.id} value={option.id}>
          {option.name}
        </option>
      ))}
    </select>
  </div>
);

/** 가로로 넘겨 보는 줄. 양 끝 여백을 조작판 여백과 맞춰서 첫 칸이 붙어 보이지 않게 한다 */
export const ScrollRow = ({ label, children, className }: { label?: string; children: ReactNode; className?: string }) => {
  const ref = useRef<HTMLDivElement>(null);
  // 앞 단계로 갔다 오면 고른 칸이 줄 밖에 있을 수 있어서, 처음 그릴 때 고른 칸이 가운데 오게 넘겨 둔다.
  useLayoutEffect(() => {
    const row = ref.current;
    const picked = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !picked) return;
    const box = row.getBoundingClientRect();
    const at = picked.getBoundingClientRect();
    if (at.left < box.left || at.right > box.right) row.scrollLeft += at.left - box.left - (box.width - at.width) / 2;
  }, []);
  return (
    <div ref={ref} role={label ? "group" : undefined} aria-label={label} className={cx("-mx-5 flex gap-1.5 overflow-x-auto px-5 py-1.5 [scrollbar-width:none]", className)}>
      {children}
    </div>
  );
};

/** 손잡이에서 이만큼 안쪽을 누르면 그 자리로 뛰지 않고 잡은 채로 끈다 */
const THUMB_GRAB = 22;

/**
 * 기본 range는 iOS에서 손잡이를 정확히 잡아야 움직이고 웹뷰마다 끄는 느낌이 달라서 직접 그린다.
 * 줄 어디를 눌러도 그 자리로 가고, 끄는 동안 손잡이는 바로 옮기되 값은 한 프레임에 한 번만 넘겨서 무거운 화면이 따라오지 못해도 손잡이는 밀리지 않는다
 */
export const Slider = ({
  label,
  value,
  min,
  max,
  step,
  icon,
  disabled,
  valueText,
  isLabelFit = false,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  icon?: ReactNode;
  disabled?: boolean;
  valueText?: string;
  /** 슬라이더가 하나뿐이라 줄을 맞출 이웃이 없으면 이름 칸을 글자 폭만큼만 잡아 줄을 늘린다 */
  isLabelFit?: boolean;
  onChange: (value: number) => void;
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ pointerId: number; offset: number } | undefined>(undefined);
  const frameRef = useRef(0);
  const pendingRef = useRef<number | undefined>(undefined);
  const [dragValue, setDragValue] = useState<number>();
  useEffect(() => () => cancelAnimationFrame(frameRef.current), []);

  const decimals = (String(step).split(".")[1] ?? "").length;
  const snap = (raw: number) => Number(Math.min(max, Math.max(min, min + Math.round((raw - min) / step) * step)).toFixed(decimals));
  const shown = dragValue ?? value;
  const ratio = (Math.min(max, Math.max(min, shown)) - min) / (max - min);

  const flush = () => {
    cancelAnimationFrame(frameRef.current);
    frameRef.current = 0;
    if (pendingRef.current !== undefined) onChange(pendingRef.current);
    pendingRef.current = undefined;
  };
  const moveTo = (clientX: number) => {
    const drag = dragRef.current;
    const box = trackRef.current?.getBoundingClientRect();
    if (!drag || !box?.width) return;
    const next = snap(min + ((clientX + drag.offset - box.left) / box.width) * (max - min));
    setDragValue(next);
    if (next === pendingRef.current || (pendingRef.current === undefined && next === value)) return;
    pendingRef.current = next;
    if (!frameRef.current) frameRef.current = requestAnimationFrame(flush);
  };
  const handleDown = (event: TReactPointerEvent<HTMLDivElement>) => {
    const box = trackRef.current?.getBoundingClientRect();
    if (disabled || event.button !== 0 || !box) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const thumbX = box.left + ratio * box.width;
    dragRef.current = { pointerId: event.pointerId, offset: Math.abs(event.clientX - thumbX) <= THUMB_GRAB ? thumbX - event.clientX : 0 };
    moveTo(event.clientX);
  };
  const handleUp = (event: TReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = undefined;
    flush();
    setDragValue(undefined);
  };
  const handleKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const keyStep = Math.max(step, (max - min) / 20);
    const next = { ArrowRight: shown + keyStep, ArrowUp: shown + keyStep, ArrowLeft: shown - keyStep, ArrowDown: shown - keyStep, PageUp: shown + (max - min) / 5, PageDown: shown - (max - min) / 5, Home: min, End: max }[event.key];
    if (next === undefined || disabled) return;
    event.preventDefault();
    onChange(snap(next));
  };

  return (
    <div className={cx("flex h-11 items-center gap-3 text-[0.95rem]", disabled && "opacity-45")}>
      {icon}
      <span className={cx("shrink-0 whitespace-nowrap", !isLabelFit && "w-16")}>{label}</span>
      <div
        className={cx("relative h-11 min-w-0 flex-1 touch-none px-3 select-none", !disabled && "cursor-pointer")}
        onPointerDown={handleDown}
        onPointerMove={event => dragRef.current?.pointerId === event.pointerId && moveTo(event.clientX)}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
      >
        <div ref={trackRef} className="relative top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-line">
          <div className="absolute inset-y-0 left-0 rounded-full bg-ink" style={{ width: `${ratio * 100}%` }} />
          <div
            role="slider"
            tabIndex={disabled ? -1 : 0}
            aria-label={label}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={shown}
            aria-valuetext={valueText}
            aria-disabled={disabled || undefined}
            onKeyDown={handleKey}
            className={cx(
              "absolute top-1/2 size-6 -translate-1/2 rounded-full border border-line bg-card shadow-[0_1px_4px_rgba(45,43,40,0.25)] transition-[scale] outline-none focus-visible:ring-2 focus-visible:ring-ink/40",
              dragValue !== undefined && "scale-115",
            )}
            style={{ left: `${ratio * 100}%` }}
          />
        </div>
      </div>
      {valueText && <span className="w-10 shrink-0 text-right text-[0.85rem] text-muted tabular-nums">{valueText}</span>}
    </div>
  );
};

/** 아이콘 위에 이름을 적은 네모 버튼. 자리 맞추기의 도구 줄에 쓴다 */
export const ToolButton = ({ icon, label, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: ReactNode; label: string }) => (
  <button
    type="button"
    className="flex h-16 flex-col items-center justify-center gap-1 rounded-xl text-[0.85rem] transition-colors hover:bg-paper enabled:active:bg-paper disabled:opacity-40"
    {...props}
  >
    {icon}
    {label}
  </button>
);

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className="size-6" aria-hidden>
    <path d={d} />
  </svg>
);

export const ICONS = {
  photo: <Icon d="M5 4.5h14A1.5 1.5 0 0 1 20.5 6v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5ZM4 16.5l4.5-4.5 4 4 2.5-2.5 5 5M15.5 10a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4Z" />,
  timer: <Icon d="M12 20.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15ZM12 9v4l2.5 1.5M9.5 2.5h5" />,
  camera: <Icon d="M4.5 8h3l1.6-2.4h5.8L16.5 8h3A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-8A1.5 1.5 0 0 1 4.5 8ZM12 16.4a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8Z" />,
  zoom: <Icon d="M10.5 16.5a6 6 0 1 0 0-12 6 6 0 0 0 0 12ZM15 15l5 5M8 10.5h5M10.5 8v5" />,
  swap: <Icon d="M7.5 5 4 8.5 7.5 12M4 8.5h13M16.5 12l3.5 3.5-3.5 3.5M20 15.5H7" />,
  flip: <Icon d="M12 4v16M8.5 7.5 4 16.5h4.5ZM15.5 7.5 20 16.5h-4.5Z" />,
  remove: <Icon d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  save: <Icon d="M12 4v10.5M7.5 10.5 12 15l4.5-4.5M5 19.5h14" />,
  check: <Icon d="M5 12.6l4.6 4.6L19 7.6" />,
  sparkle: <Icon d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1-5.1-1.9 5.1-1.9ZM18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8Z" />,
  face: <Icon d="M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM9 10v.5M15 10v.5M8.5 14.5c1.8 1.8 5.2 1.8 7 0" />,
};

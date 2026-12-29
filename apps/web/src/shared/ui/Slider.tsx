import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as TReactPointerEvent, type ReactNode } from "react";
import { cx } from "./ui";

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
  spokenValue = valueText,
  isLabelFit = false,
  paint,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  icon?: ReactNode;
  disabled?: boolean;
  /** 줄 오른쪽에 보이는 값 */
  valueText?: string;
  /** 값을 보여 주지 않고 화면 읽기 프로그램에만 읽어 줄 때 넘긴다 */
  spokenValue?: string;
  /** 슬라이더가 하나뿐이라 줄을 맞출 이웃이 없으면 이름 칸을 글자 폭만큼만 잡아 줄을 늘린다 */
  isLabelFit?: boolean;
  /** 색을 고르는 줄. 채운 만큼 칠하는 대신 track을 깔고 손잡이를 thumb 색으로 칠한다 */
  paint?: { track: string; thumb: string };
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
        <div ref={trackRef} className={cx("relative top-1/2 -translate-y-1/2 rounded-full", paint ? "h-3 inset-ring inset-ring-ink/10" : "h-1.5 bg-line")} style={{ background: paint?.track }}>
          {!paint && <div className="absolute inset-y-0 left-0 rounded-full bg-ink" style={{ width: `${ratio * 100}%` }} />}
          <div
            role="slider"
            tabIndex={disabled ? -1 : 0}
            aria-label={label}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={shown}
            aria-valuetext={spokenValue}
            aria-disabled={disabled || undefined}
            onKeyDown={handleKey}
            className={cx(
              "absolute top-1/2 -translate-1/2 rounded-full transition-[scale] outline-none focus-visible:ring-2 focus-visible:ring-ink/40",
              paint ? "size-7 border-3 border-white shadow-[0_0_4px_rgb(0_0_0/45%)]" : "size-6 border border-line bg-card shadow-[0_1px_4px_rgba(45,43,40,0.25)]",
              dragValue !== undefined && "scale-115",
            )}
            style={{ left: `${ratio * 100}%`, background: paint?.thumb }}
          />
        </div>
      </div>
      {valueText && <span className="w-10 shrink-0 text-right text-[0.85rem] text-muted tabular-nums">{valueText}</span>}
    </div>
  );
};

import { useEffect, type ButtonHTMLAttributes, type ReactNode } from "react";
import type { IUser } from "../api";

export const cx = (...classes: (string | false | null | undefined)[]) => classes.filter(Boolean).join(" ");

type TButtonVariant = "primary" | "ghost" | "line";

const BUTTON_VARIANTS: Record<TButtonVariant, string> = {
  primary: "bg-ink text-paper hover:bg-ink/85 disabled:bg-ink/30",
  line: "border border-line bg-card hover:border-ink/40 disabled:text-muted",
  ghost: "text-muted hover:text-ink disabled:text-muted/50",
};

export const Button = ({
  variant = "line",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: TButtonVariant }) => (
  <button
    type="button"
    className={cx(
      "inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-[0.9rem] transition-colors disabled:cursor-not-allowed",
      BUTTON_VARIANTS[variant],
      className,
    )}
    {...props}
  />
);

export const Segmented = <T extends string>({
  options,
  value,
  onChange,
}: {
  options: { id: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) => (
  <div className="inline-flex rounded-full border border-line bg-paper p-0.5">
    {options.map(({ id, label }) => (
      <button
        key={id}
        type="button"
        aria-pressed={id === value}
        onClick={() => onChange(id)}
        className={cx(
          "h-8 min-w-20 rounded-full px-3 text-[0.9rem] transition-colors",
          id === value ? "bg-ink text-paper" : "text-muted hover:text-ink",
        )}
      >
        {label}
      </button>
    ))}
  </div>
);

/** 바깥을 누르거나 Esc를 누르면 닫힌다 */
export const Modal = ({
  label,
  onClose,
  children,
  className,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) => {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-30 flex items-start justify-center bg-ink/25 px-4 pt-16 pb-6"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal
        aria-label={label}
        className={cx("w-full max-w-sm rounded-3xl border border-line bg-card p-5 shadow-lg shadow-ink/5", className)}
      >
        {children}
      </div>
    </div>
  );
};

export const Avatar = ({ user, color, size = 36 }: { user: IUser; color: string; size?: number }) => (
  <span
    className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 bg-card font-bold"
    style={{ width: size, height: size, borderColor: color, color }}
  >
    {user.avatarUrl ? (
      <img src={user.avatarUrl} alt="" className="size-full object-cover" />
    ) : (
      <span style={{ fontSize: size * 0.45 }}>{user.nickname.slice(0, 1) || "?"}</span>
    )}
  </span>
);

const Icon = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden>
    {children}
  </svg>
);

export const CalendarIcon = () => (
  <Icon>
    <rect x="3.5" y="5" width="17" height="15" rx="3" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </Icon>
);

export const GearIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" />
  </Icon>
);

export const ChevronIcon = ({ direction }: { direction: "left" | "right" }) => (
  <Icon>
    <path d={direction === "left" ? "M14.5 6l-6 6 6 6" : "M9.5 6l6 6-6 6"} />
  </Icon>
);

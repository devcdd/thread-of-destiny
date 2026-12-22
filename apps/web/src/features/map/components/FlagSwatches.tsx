import { FLAG_PALETTE, onColorOf, PALETTE_NAMES } from "@/shared/lib/colors";
import { cx } from "@/shared/ui/ui";

/**
 * 깃발 색을 고르는 동그라미들. 맨 앞은 색을 비워 두는 것(auto)이고, 그때 칠해질 색 위에 이름을 적어 직접 고른 같은 색과 구별한다.
 * 이미 고른 것을 다시 누르면 onPick을 부르지 않는다
 */
export const FlagSwatches = ({
  value,
  auto,
  disabled,
  onPick,
  label = "깃발 색",
  className,
}: {
  /** 고른 색. 비워 두었으면 빈 문자열이다 */
  value: string;
  auto: { hex: string; label: string };
  disabled?: boolean;
  onPick: (value: string) => void;
  label?: string;
  className?: string;
}) => (
  <div role="radiogroup" aria-label={label} className={cx("grid grid-cols-5", className)}>
    {["", ...FLAG_PALETTE].map(swatch => {
      const isChecked = swatch === value;
      const hex = swatch || auto.hex;
      return (
        <button
          key={swatch || "auto"}
          type="button"
          role="radio"
          aria-checked={isChecked}
          aria-label={swatch ? (PALETTE_NAMES[swatch] ?? swatch) : auto.label}
          disabled={disabled}
          onClick={() => {
            if (!isChecked) onPick(swatch);
          }}
          // 보이는 동그라미보다 누르는 자리를 크게 둔다.
          className="flex h-11 min-w-11 items-center justify-center rounded-full transition-transform active:scale-90"
        >
          <span
            className={cx("flex size-7 items-center justify-center rounded-full text-[0.65rem] font-bold", isChecked && "ring-2 ring-ink ring-offset-2 ring-offset-card")}
            style={{ background: hex, color: onColorOf(hex) }}
          >
            {!swatch && auto.label}
          </span>
        </button>
      );
    })}
  </div>
);

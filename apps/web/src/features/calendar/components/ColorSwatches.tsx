import type { INamedColor } from "@/features/calendar/decos";
import { RAINBOW } from "@/shared/lib/colors";
import { haptic } from "@/shared/lib/haptics";
import { cx } from "@/shared/ui/ui";

interface IColorSwatchesProps {
  colors: INamedColor[];
  value: string;
  onPick: (color: string) => void;
  className: string;
  /** 동그라미 하나의 크기와 누르는 자리 */
  swatchClassName: string;
}

/** 바로 고르는 색과 직접 고르기. 직접 고른 색이면 무지개 자리에 그 색이 보인다 */
export const ColorSwatches = ({ colors, value, onPick, className, swatchClassName }: IColorSwatchesProps) => {
  const isCustom = !colors.some(({ color }) => color === value);
  const swatch = (isOn: boolean) => cx("relative rounded-full border-2 transition-transform after:absolute", swatchClassName, isOn ? "scale-110 border-ink" : "border-transparent");
  return (
    <div role="group" aria-label="색" className={className}>
      {colors.map(({ color, name }) => (
        <button
          key={color}
          type="button"
          aria-label={name}
          aria-pressed={color === value}
          onClick={() => {
            haptic("selection");
            onPick(color);
          }}
          className={swatch(color === value)}
          style={{ background: color }}
        />
      ))}
      <label title="직접 고르기" className={swatch(isCustom)} style={{ background: isCustom ? value : RAINBOW }}>
        <input type="color" aria-label="색 직접 고르기" value={value} onChange={event => onPick(event.target.value)} className="absolute inset-0 size-full opacity-0" />
      </label>
    </div>
  );
};

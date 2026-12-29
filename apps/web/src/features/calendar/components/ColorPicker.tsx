import { useState } from "react";
import { colorNameOf } from "@/features/calendar/decos";
import { hexToHsl, hslToHex, type IHsl } from "@/features/calendar/hsl";
import { haptic } from "@/shared/lib/haptics";
import { cx } from "@/shared/ui/ui";

interface IColorPickerProps {
  /** 바로 고를 수 있게 늘 보이는 색 */
  colors: string[];
  /** 최근에 쓴 색. 비어 있으면 줄을 그리지 않는다 */
  recent: string[];
  value: string;
  onPick: (color: string) => void;
}

/** 최근에 쓴 색과 기본 색에서 고르거나 슬라이더로 맞춘다 */
export const ColorPicker = ({ colors, recent, value, onPick }: IColorPickerProps) => (
  <div className="flex flex-col gap-3">
    {recent.length > 0 && <SwatchRow label="최근에 쓴 색" colors={recent} value={value} onPick={onPick} />}
    <SwatchRow label="기본 색" colors={colors} value={value} onPick={onPick} />
    <ColorSliders value={value} onChange={onPick} />
  </div>
);

const SwatchRow = ({ label, colors, value, onPick }: { label: string; colors: string[]; value: string; onPick: (color: string) => void }) => (
  <div role="group" aria-label={label}>
    <p aria-hidden className="mb-1.5 text-[0.8rem] text-muted">
      {label}
    </p>
    <div className="grid grid-cols-10 justify-items-center">
      {colors.map(color => (
        <button
          key={color}
          type="button"
          aria-label={colorNameOf(color)}
          aria-pressed={color === value}
          onClick={() => {
            haptic("selection");
            onPick(color);
          }}
          className={cx(
            "relative aspect-square w-[86%] max-w-8 rounded-full border-2 transition-transform after:absolute after:-inset-x-1 after:-inset-y-2",
            color === value ? "scale-110 border-ink" : "border-ink/10",
          )}
          style={{ background: color }}
        />
      ))}
    </div>
  </div>
);

const TRACK =
  "h-3 min-w-0 flex-1 cursor-pointer appearance-none rounded-full border border-ink/10 bg-origin-border [&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-(--thumb) [&::-moz-range-thumb]:shadow [&::-webkit-slider-thumb]:size-6 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-(--thumb) [&::-webkit-slider-thumb]:shadow-[0_0_3px_rgb(0_0_0/45%)]";

const HUE_STOPS = [0, 60, 120, 180, 240, 300, 360];

const ColorSliders = ({ value, onChange }: { value: string; onChange: (color: string) => void }) => {
  const [kept, setKept] = useState(() => hexToHsl(value));
  // 회색이나 검정에는 색상 값이 없어서, 밀던 값을 따로 들고 있다가 밖에서 색이 바뀔 때만 새로 읽는다.
  const isStale = hslToHex(kept) !== value;
  const hsl = isStale ? hexToHsl(value) : kept;
  if (isStale) setKept(hsl);
  const css = (part: Partial<IHsl>) => hslToHex({ ...hsl, ...part });
  const sliders: { key: keyof IHsl; label: string; max: number; unit: string; stops: string[] }[] = [
    { key: "hue", label: "색상", max: 360, unit: "도", stops: HUE_STOPS.map(hue => hslToHex({ hue, saturation: 85, lightness: 60 })) },
    { key: "saturation", label: "채도", max: 100, unit: "%", stops: [css({ saturation: 0 }), css({ saturation: 100 })] },
    { key: "lightness", label: "밝기", max: 100, unit: "%", stops: ["#000000", css({ lightness: 50 }), "#ffffff"] },
  ];
  return (
    <div>
      {sliders.map(({ key, label, max, unit, stops }) => (
        <label key={key} className="flex h-10 items-center gap-3 text-[0.95rem]">
          <span className="w-14 shrink-0">{label}</span>
          <input
            type="range"
            min={0}
            max={max}
            value={Math.round(hsl[key])}
            aria-valuetext={`${Math.round(hsl[key])}${unit}`}
            onChange={event => {
              const next = { ...hsl, [key]: Number(event.target.value) };
              setKept(next);
              onChange(hslToHex(next));
            }}
            className={TRACK}
            style={{ backgroundImage: `linear-gradient(90deg, ${stops.join(", ")})`, ["--thumb" as string]: value }}
          />
        </label>
      ))}
    </div>
  );
};

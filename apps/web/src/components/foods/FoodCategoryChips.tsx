import { FOOD_CATEGORIES, toggleFoodCategory } from "../../foods";
import type { TFoodCategory } from "../../api";
import { haptic } from "../../haptics";
import { cx } from "../ui";

/** 한식, 양식처럼 음식 카테고리를 여러 개 켜고 끄는 칩 */
export const FoodCategoryChips = ({
  value,
  onChange,
  disabled,
}: {
  value: TFoodCategory[];
  onChange: (next: TFoodCategory[]) => void;
  disabled?: boolean;
}) => (
  <div className="flex flex-wrap gap-1.5">
    {FOOD_CATEGORIES.map(each => {
      const isOn = value.includes(each.id);
      return (
        <button
          key={each.id}
          type="button"
          aria-pressed={isOn}
          disabled={disabled}
          onClick={() => {
            haptic("selection");
            onChange(toggleFoodCategory(value, each.id));
          }}
          className={cx(
            "rounded-full border px-3 py-1.5 text-[0.9rem] whitespace-nowrap enabled:active:opacity-60 disabled:opacity-50",
            isOn ? "border-ink bg-ink font-bold text-paper" : "border-line bg-card text-muted hover:border-ink/40 hover:text-ink",
          )}
        >
          {each.label}
        </button>
      );
    })}
  </div>
);

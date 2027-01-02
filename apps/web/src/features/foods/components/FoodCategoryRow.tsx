import { useId, useState } from "react";
import type { TFoodCategory } from "@/features/foods/api";
import { toggleFoodCategory, type IFoodCategoryOption } from "@/features/foods/foods";
import { haptic } from "@/shared/lib/haptics";
import { Button, ChevronIcon, cx, TAP_AREA_Y } from "@/shared/ui/ui";

/**
 * 먹도감 폼의 카테고리 줄. 접혀 있으면 고른 이름만 보이고, 누르면 줄 아래로 카테고리를 모두 펼친다.
 * 팝업이 짧아서 드롭다운으로 띄우면 목록이 세 줄에서 잘린다
 */
export const FoodCategoryRow = ({
  title = "카테고리",
  options,
  value,
  onChange,
  onAdd,
  startsOpen = false,
}: {
  /** 버킷리스트 폼처럼 다른 카테고리와 같이 있으면 무엇의 카테고리인지 적는다 */
  title?: string;
  options: IFoodCategoryOption[];
  value: TFoodCategory[];
  onChange: (next: TFoodCategory[]) => void;
  /** 카테고리를 직접 추가하는 창을 연다. 추가할 수 없는 사람이면 넘기지 않는다 */
  onAdd?: () => void;
  /** 카테고리만 고치는 창처럼 펼친 채로 시작하려면 켠다 */
  startsOpen?: boolean;
}) => {
  const [isOpen, setIsOpen] = useState(startsOpen);
  const panelId = useId();
  const picked = options.filter(({ id }) => value.includes(id));
  return (
    <div>
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen(open => !open)}
        className="flex min-h-12 w-full items-center gap-3 rounded-xl px-4 py-2 text-left active:opacity-60"
      >
        <span className="shrink-0">{title}</span>
        <span className={cx("min-w-0 flex-1 text-right leading-snug break-keep", picked.length === 0 && "text-muted")}>
          {picked.length > 0 ? picked.map(({ label }) => label).join(", ") : "여러 개 골라도 돼요"}
        </span>
        <span className={cx("-mr-1 -ml-2 shrink-0 text-muted transition-transform [&_svg]:size-4", isOpen ? "-rotate-90" : "rotate-90")}>
          <ChevronIcon direction="right" />
        </span>
      </button>
      {isOpen && (
        <div id={panelId} role="group" aria-label={title} className="flex flex-wrap gap-x-1.5 gap-y-3 px-4 pt-1 pb-4">
          {options.map(({ id, label }) => {
            const isOn = value.includes(id);
            return (
              <button
                key={id}
                type="button"
                aria-pressed={isOn}
                onClick={() => {
                  haptic("selection");
                  onChange(toggleFoodCategory(options, value, id));
                }}
                className={cx(
                  "h-8 rounded-full border px-3 text-[0.9rem] transition-colors",
                  TAP_AREA_Y,
                  isOn ? "border-ink bg-ink text-paper" : "border-line bg-card text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            );
          })}
          {onAdd && (
            <Button size="sm" className="border-dashed text-muted hover:text-ink" onClick={onAdd}>
              <span aria-hidden className="text-[1.05rem] leading-none">
                +
              </span>
              카테고리 추가
            </Button>
          )}
        </div>
      )}
    </div>
  );
};

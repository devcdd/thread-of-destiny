import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { cx, smoothScroll, TAP_AREA, TAP_AREA_ROW } from "@/shared/ui/ui";
import type { ILookColor } from "@/features/pet/lookTabs";
import { LockIcon } from "./PetIcons";

/** 분류 탭 바로 아래에 붙어 있는 줄. 왼쪽에 지금 고른 것의 이름, 오른쪽에 그 색을 둬서 목록을 내려도 고르자마자 색을 바꾼다 */
export const WornRow = ({
  name,
  colors,
  isLocked,
  onPick,
}: {
  name: string;
  colors: ILookColor[];
  isLocked: (color: ILookColor, colorName: string) => boolean;
  onPick: (color: ILookColor, colorName: string) => void;
}) => {
  const [label, setLabel] = useState<string>();
  const color = colors.find(item => item.label === label) ?? colors[0];
  return (
    <div className="flex h-11 items-center gap-2">
      {/* 이름 길이가 달라도 색 견본이 같은 자리에서 시작하게 폭을 고정한다. */}
      <div className={cx("min-w-0", color ? "w-24 shrink-0" : "flex-1")}>
        <p className={cx("text-[0.9rem] leading-tight font-bold break-keep", colors.length > 1 ? "truncate" : "line-clamp-2")}>{name}</p>
        {colors.length > 1 && (
          <div role="radiogroup" aria-label="바꿀 색" className="mt-0.5 flex rounded-full bg-card p-0.5 shadow-[inset_0_0_0_var(--game-line-width)_var(--game-line)]">
            {colors.map(item => (
              <button
                key={item.label}
                type="button"
                role="radio"
                aria-checked={item === color}
                onClick={() => setLabel(item.label)}
                className={cx("h-5 flex-auto rounded-full px-1 text-[0.7rem] whitespace-nowrap", TAP_AREA_ROW, item === color ? "bg-(--game-accent) font-bold text-(--game-ink-day)" : "text-muted")}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {color && <Swatches key={color.label} color={color} isLocked={name => isLocked(color, name)} onPick={name => onPick(color, name)} />}
    </div>
  );
};

// 버튼 사이 gap-2만큼 누르는 자리를 사방으로 넓혀서, 넓힌 자리가 이웃 버튼의 보이는 곳까지 덮지 않는다. 위아래 여백(py-2)도 넓힌 만큼 둬야 줄이 세로로 넘치지 않는다.
const Swatches = ({ color, isLocked, onPick }: { color: ILookColor; isLocked: (name: string) => boolean; onPick: (name: string) => void }) => {
  const listRef = useRef<HTMLDivElement>(null);
  const isSettledRef = useRef(false);
  const picked = Object.keys(color.hexes).find(name => color.hexes[name] === color.value?.toLowerCase());
  // 보이는 색을 눌렀는데 줄이 움직이면 옆 색을 이어서 누르기 어려워서, 고른 색이 가려졌을 때만 민다.
  useLayoutEffect(() => {
    const list = listRef.current;
    const swatch = list?.querySelector<HTMLElement>("[aria-pressed=true]");
    const behavior = isSettledRef.current ? smoothScroll() : "auto";
    isSettledRef.current = true;
    if (!list || !swatch) return;
    const start = swatch.offsetLeft - list.scrollLeft;
    const isHidden = start < swatch.offsetWidth / 2 || start + swatch.offsetWidth * 1.5 > list.clientWidth;
    if (isHidden) list.scrollTo({ left: swatch.offsetLeft - (list.clientWidth - swatch.offsetWidth) / 2, behavior });
  }, [picked]);
  return (
    <div
      ref={listRef}
      role="group"
      aria-label={color.label}
      // 세로로 끄는 손짓을 받으면 아래 목록이 대신 밀리고, iOS에서는 목록이 튕기면서 이 줄까지 끌려 내려간다.
      className="relative -mr-4 flex min-w-0 flex-1 touch-pan-x gap-2 overflow-x-auto overflow-y-hidden py-2 pr-4 pl-2 [mask-image:linear-gradient(to_right,transparent,black_0.5rem)] [scrollbar-width:none] sm:-mr-6 sm:pr-6"
    >
      {Object.entries(color.hexes).map(([name, hex]) => {
        const locked = isLocked(name);
        const isOn = name === picked;
        return (
          <button
            key={name}
            type="button"
            aria-label={locked ? `${color.names[name]}, 실타래로 열어야 해요` : color.names[name]}
            aria-pressed={isOn}
            onClick={() => onPick(name)}
            className={cx("flex size-8 shrink-0 items-center justify-center rounded-full active:scale-90", TAP_AREA, "game-paint", isOn && "outline-[2.5px] outline-offset-2 outline-(--game-mark)")}
            style={{ "--paint": hex } as CSSProperties}
          >
            {locked && <LockIcon className="size-3.5 opacity-70" />}
          </button>
        );
      })}
    </div>
  );
};

import { useLayoutEffect, useRef, useState, type ReactNode, type UIEvent } from "react";
import { startHeaderCollapse, stepHeaderCollapse } from "@/shared/lib/headerCollapse";
import { cx } from "@/shared/ui/ui";
import { PanelScroll } from "./PanelScroll";

const MOVE = "transition-[translate,scale] duration-200 ease-out";
const FADE = "transition-opacity duration-200 ease-out";
const TRAY = "absolute inset-x-0 top-0 rounded-2xl bg-ink/8 shadow-[inset_0_1.5px_3px_rgb(58_34_24/0.2)]";
const TILE = "game-tile absolute inset-x-0 top-0 rounded-xl";

/**
 * 모드 탭과 그 아래 패널. 패널을 내리면 탭 이름을 숨기고 탭 줄을 3.875rem에서 2.125rem으로 줄인다. 페이지 머리가 줄어드는 것과 같은 규칙을 패널 스크롤에 쓴다.
 * 스크롤 칸은 늘 줄어든 탭 줄에 맞춰 두고 펼친 탭 줄이 위쪽 1.75rem을 덮는다. 줄고 커지는 동안 스크롤 칸의 높이를 바꾸면 프레임마다 목록을 다시 배치해서, transform과 opacity만 바꾼다
 */
export const ModePanel = <T extends string>({
  modes,
  mode,
  onPick,
  isScrollable,
  children,
}: {
  modes: { mode: T; label: string; icon: (props: { className?: string }) => ReactNode }[];
  mode: T;
  onPick: (mode: T) => void;
  /** 돌보기처럼 스크롤하지 않는 패널이면 탭 줄을 늘 펼쳐 둔다 */
  isScrollable: boolean;
  children: ReactNode;
}) => {
  // 이 상태를 바깥에 두면 줄고 커질 때마다 방과 목록까지 다시 그린다.
  const [isCompact, setIsCompact] = useState(false);
  const stateRef = useRef(startHeaderCollapse(0));
  const expand = () => {
    stateRef.current = { ...stateRef.current, isCompact: false, travel: 0 };
    setIsCompact(false);
  };
  useLayoutEffect(expand, [mode]);
  const handleScroll = ({ currentTarget: panel }: UIEvent<HTMLElement>) => {
    stateRef.current = stepHeaderCollapse(stateRef.current, panel.scrollTop, panel.scrollHeight - panel.clientHeight, panel.clientHeight / 2);
    setIsCompact(stateRef.current.isCompact);
  };
  return (
    <div data-compact={isCompact ? "" : undefined} className="group/modes contents">
      {/* 줄어든 탭 줄 아래로 남는 자리가 밑의 분류 탭을 누르는 것을 막지 않게, 줄 전체가 아니라 바탕과 탭의 after만 누름을 받는다. */}
      <div className={cx("pointer-events-none relative z-[11] h-[4.25rem] shrink-0", isScrollable && "-mb-7")}>
        {/* 글자 크기에 따라 분류 탭과의 경계가 소수점 픽셀에 걸려 그 틈으로 목록이 비친다. 바탕을 1px 더 내려 덮는다. */}
        <div aria-hidden className="absolute inset-x-0 top-0 -bottom-px overflow-clip">
          <div className={cx("pointer-events-auto size-full bg-paper group-data-compact/modes:-translate-y-7", MOVE)} />
        </div>
        <div role="tablist" aria-label="돌보기와 꾸미기" className="relative mx-3 flex h-[3.875rem] gap-1 p-1">
          <span aria-hidden className={cx(TRAY, "bottom-0 group-data-compact/modes:opacity-0", FADE)} />
          <span aria-hidden className={cx(TRAY, "h-[2.125rem] opacity-0 group-data-compact/modes:opacity-100", FADE)} />
          {modes.map(({ mode: value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={mode === value}
              aria-label={label}
              onClick={() => {
                expand();
                onPick(value);
              }}
              className={cx(
                "relative flex min-w-0 flex-1 flex-col items-center rounded-xl pt-1 group-data-compact/modes:-translate-y-0.5 active:scale-95",
                "after:pointer-events-auto after:absolute after:inset-x-0 after:-inset-y-1.5 group-data-compact/modes:after:bottom-[1.125rem]",
                "transition-[translate] duration-200 ease-out",
                mode === value ? "font-bold" : "text-muted",
              )}
            >
              {mode === value && (
                <>
                  {/* 낮은 판을 늘 깔아 두고 그 위의 높은 판만 흐려지게 해야 바뀌는 동안 판이 비치지 않는다. */}
                  <span aria-hidden className={cx(TILE, "h-[1.875rem]")} />
                  <span aria-hidden className={cx(TILE, "bottom-0 group-data-compact/modes:opacity-0", FADE)} />
                </>
              )}
              {/* 버튼째 흐리게 하면 작은 이름이 잘 안 읽혀서 그림만 흐리게 한다. */}
              <span className={cx("relative flex origin-top group-data-compact/modes:scale-75", MOVE, mode !== value && "opacity-70")}>
                <Icon className="size-8" />
              </span>
              <span aria-hidden className={cx("relative text-[0.72rem] leading-4 whitespace-nowrap group-data-compact/modes:opacity-0", FADE)}>
                {label}
              </span>
            </button>
          ))}
        </div>
      </div>
      {isScrollable ? (
        <PanelScroll onScroll={handleScroll} hasCategoryBar>
          <div aria-hidden className="h-7" />
          {children}
        </PanelScroll>
      ) : (
        children
      )}
    </div>
  );
};

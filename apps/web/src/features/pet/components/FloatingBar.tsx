import { useLayoutEffect, useRef, type ReactNode } from "react";
import { scrollerOf } from "@/features/pet/panelScroll";
import { cx, smoothScroll } from "@/shared/ui/ui";

/** 막대에서 남은 폭을 채우고 값을 같이 적는 버튼. 좁은 화면이나 큰 글자에서는 값이 다음 줄로 내려간다 */
export const PRICED_BUTTON = "h-full! min-w-0 flex-1 flex-wrap gap-y-0! px-3! leading-tight font-bold break-keep whitespace-normal!";

/**
 * 고른 것이 있는 동안 시트에 뜨는 버튼 막대. bottom은 엄지가 닿는 시트 맨 아래에, top은 방과 시트가 만나는 줄에 떠서 시트 머리의 모드 이름을 덮는다.
 * 목록과 같이 밀리지 않게 스크롤 칸이 아니라 PetSheet에 맞춰 놓는다. 그래서 스크롤 칸(PanelScroll)에는 position을 주지 않는다
 */
export const FloatingBar = ({ edge = "bottom", children }: { edge?: "top" | "bottom"; children: ReactNode }) => {
  const ref = useRef<HTMLDivElement>(null);
  const hasFocusRef = useRef(false);
  // 저장이나 되돌리기를 누르면 막대째 사라져서, 키보드로 쓰던 사람은 다음 Tab에 화면 밖으로 나간다. 남아 있는 탭으로 초점을 옮긴다.
  useLayoutEffect(() => {
    const bar = ref.current;
    const page = bar?.closest("main");
    return () => {
      const focused = document.activeElement;
      if (!hasFocusRef.current || (focused !== document.body && !bar?.contains(focused))) return;
      requestAnimationFrame(() => [...(page?.querySelectorAll<HTMLElement>('[role="tab"][aria-selected="true"]') ?? [])].at(-1)?.focus({ preventScroll: true }));
    };
  }, []);
  // 맨 아랫줄을 누르면 막대가 뜨면서 방금 고른 칸을 덮어서, 그 칸이 보일 만큼 목록을 올린다.
  useLayoutEffect(() => {
    const bar = ref.current;
    const scroller = bar && scrollerOf(bar);
    if (!scroller || edge === "top") return;
    // 떠오르는 동안에는 크기가 달라서 움직이지 않는 자리로 잰다.
    const barTop = scroller.getBoundingClientRect().bottom - (parseFloat(getComputedStyle(bar).bottom) || 0) - bar.offsetHeight;
    const hidden = [...scroller.querySelectorAll("[aria-pressed=true]")].map(tile => tile.getBoundingClientRect()).find(({ top, bottom }) => bottom > barTop && top < barTop + bar.offsetHeight);
    if (hidden) scroller.scrollBy({ top: hidden.bottom - barTop + 10, behavior: smoothScroll() });
  }, []);
  return (
    // 어두운 화면에서는 ink가 밝은 색이라 그림자가 빛처럼 보인다. 그래서 늘 검정으로 드리운다.
    <div
      ref={ref}
      data-floating-bar={edge}
      onFocus={() => (hasFocusRef.current = true)}
      // 저장하는 동안 꺼진 버튼은 누르지 않아도 초점을 잃는다. 그때는 막대에 있던 것으로 친다.
      onBlur={({ target }) => (hasFocusRef.current = target.matches(":disabled"))}
      className={cx(
        "game-tile absolute inset-x-2 z-20 flex h-[3.9rem] items-center gap-2 rounded-[1.7rem] px-2 py-1.5 motion-safe:animate-[gift-open_220ms_ease-out]",
        edge === "top" ? "-top-2.5" : "bottom-[calc(0.6rem+env(safe-area-inset-bottom))]",
      )}
    >
      {children}
    </div>
  );
};

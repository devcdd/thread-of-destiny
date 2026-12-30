import { useLayoutEffect, useState, type RefObject } from "react";
import { cellHeightOf, monthRowsOf, type ICellMetrics } from "./monthRows";

/**
 * 달력이 화면을 꽉 채우도록 한 주의 높이를 정한다. below는 달력 아래에 비워 둘 높이를 CSS 길이로 적은 것이다.
 * 앱바가 줄거나 펴져도 below는 그대로라서, 고른 날을 한 번 더 누르는 사이에 칸이 밀리지 않는다
 */
export const useMonthRows = ({ gridRef, weekCount, below }: { gridRef: RefObject<HTMLElement | null>; weekCount: number; below: string }) => {
  const [size, setSize] = useState({ height: 0, metrics: { rem: 16, line: 15 } satisfies ICellMetrics });
  useLayoutEffect(() => {
    // dvh와 safe area, 글자 크기 변수는 CSS만 알아서 보이지 않는 요소로 잰다.
    const screen = document.createElement("div");
    screen.style.cssText = `position:fixed;top:0;left:0;width:0;visibility:hidden;pointer-events:none;height:calc(100dvh - ${below})`;
    const line = document.createElement("div");
    line.style.height = "var(--calendar-label-leading)";
    screen.append(line);
    document.body.append(screen);
    const measure = () => {
      const grid = gridRef.current;
      const main = grid?.closest("main");
      // 쌓아 두고 숨긴 화면에서는 자리를 잴 수 없다.
      if (!grid || !main || grid.getClientRects().length === 0) return;
      const metrics = { rem: parseFloat(getComputedStyle(document.documentElement).fontSize), line: line.getBoundingClientRect().height };
      const box = grid.getBoundingClientRect();
      const top = box.top + grid.clientTop - main.getBoundingClientRect().top;
      // 달력 카드의 아래 여백과 테두리
      const edge = (grid.parentElement?.getBoundingClientRect().bottom ?? box.bottom) - box.bottom;
      const height = monthRowsOf({ room: screen.getBoundingClientRect().height - top - edge, weekCount, metrics });
      setSize(current => (current.height === height && current.metrics.rem === metrics.rem && current.metrics.line === metrics.line ? current : { height, metrics }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(screen);
    observer.observe(line);
    // 달력 위에 안내 띠가 생기거나 사라지면 남는 높이가 달라진다.
    const main = gridRef.current?.closest("main");
    if (main) observer.observe(main);
    return () => {
      observer.disconnect();
      screen.remove();
    };
  }, [gridRef, weekCount, below]);
  return { ...size, cellHeightOf: (lines: number) => cellHeightOf(lines, size.metrics) };
};

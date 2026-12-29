import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import { haptic } from "@/shared/lib/haptics";
import { restingTop, springAt, stretchProgress, stretchTarget } from "./weekStretch";

// 두 손가락이 이만큼 벌어지거나 좁아져야 어느 주를 움직일지 정한다.
const DECIDE_RATIO = 0.03;
const WHEEL_SPEED = 0.01;
const WHEEL_END_MS = 140;
const SETTLE_MS = 700;
// 하단 탭이 가리는 높이
const BOTTOM_BAR_PX = 96;
// 일정이 적은 주도 펼친 것이 보이게 하는 높이
const MIN_OPEN_REM = 13;

/** 펼치는 중이거나 펼친 주. 나머지 주는 원래대로 그린다 */
export interface IStretchedWeek {
  index: number;
  /** 접혀 있을 때의 높이(px) */
  base: number;
}

interface IPinch {
  /** 손가락 밑의 주 */
  hit: number;
  /** 움직이는 주. 벌리는지 오므리는지 알기 전에는 없다 */
  index?: number;
  /** 다른 주를 펼치는 동안 같이 접히는 주 */
  closing?: number;
  from: number;
  ratioAtStart: number;
  /** 움직이는 주 안에서 손가락이 짚은 자리. 0이 위, 1이 아래다 */
  grip: number;
  y: number;
  velocity: number;
  at: number;
}

export const weekVar = (index: number) => `--week-${index}`;

/**
 * 달력에서 두 손가락으로 벌린 주를 펼치고 오므리면 접는다. 트랙패드로 벌려도 된다.
 * 손가락이 움직이는 동안은 다시 그리지 않고 grid의 CSS 변수(weekVar)만 바꿔서 높이가 끊기지 않고 따라온다.
 * linesOf는 그 주에서 줄이 가장 많은 날의 줄 수다. month가 바뀌면 모두 접는다
 */
export const useWeekPinch = ({
  areaRef,
  gridRef,
  month,
  linesOf,
  onStart,
}: {
  areaRef: RefObject<HTMLElement | null>;
  gridRef: RefObject<HTMLElement | null>;
  month: string;
  linesOf: (index: number) => number;
  onStart: () => void;
}) => {
  const [weeks, setWeeks] = useState<IStretchedWeek[]>([]);
  const [metrics, setMetrics] = useState({ rem: 16, line: 15 });
  const weeksRef = useLatestRef(weeks);
  const progressRef = useRef(new Map<number, number>());
  const wasPinchingRef = useRef(false);
  const resetRef = useRef<() => void>(undefined);

  /** 날짜 숫자와 lines줄이 들어가는 칸 높이. 칸의 py-1, size-6, gap-0.5와 같아야 한다 */
  const heightOf = (lines: number) => 2 * metrics.rem + lines * (metrics.line + metrics.rem / 8);
  const openHeightOf = ({ index, base }: IStretchedWeek) => Math.max(heightOf(linesOf(index)) + metrics.rem / 2, base + 4 * metrics.rem, MIN_OPEN_REM * metrics.rem);
  const openHeightRef = useLatestRef(openHeightOf);
  const onStartRef = useLatestRef(onStart);

  useLayoutEffect(() => () => resetRef.current?.(), [month]);

  useEffect(() => {
    const area = areaRef.current;
    const grid = gridRef.current;
    if (!area || !grid) return;
    const root = document.documentElement;
    let pinch: IPinch | undefined;
    let distance = 0;
    let frame = 0;
    let wheelTimer = 0;
    let wheelRatio = 1;
    let steersScroll = false;

    const cellOf = (index: number) => grid.querySelector<HTMLElement>(`[data-week="${index}"]`);
    const put = (index: number, progress: number) => {
      progressRef.current.set(index, progress);
      grid.style.setProperty(weekVar(index), String(progress));
    };
    /** 다 접힌 주는 원래대로 그리게 돌려놓는다 */
    const tidy = () => {
      const kept = weeksRef.current.filter(({ index }) => (progressRef.current.get(index) ?? 0) > 0);
      flushSync(() => setWeeks(kept));
      for (const index of [...progressRef.current.keys()]) {
        if (kept.some(week => week.index === index)) continue;
        progressRef.current.delete(index);
        grid.style.removeProperty(weekVar(index));
      }
      root.style.removeProperty("overflow-anchor");
    };
    const activate = (index: number) => {
      const cell = cellOf(index);
      if (!cell || weeksRef.current.some(week => week.index === index)) return;
      const base = cell.getBoundingClientRect().height;
      const probe = document.createElement("span");
      probe.style.cssText = "position:absolute;visibility:hidden;height:var(--calendar-label-leading)";
      grid.append(probe);
      const line = probe.getBoundingClientRect().height;
      probe.remove();
      put(index, 0);
      flushSync(() => {
        setMetrics({ rem: parseFloat(getComputedStyle(root).fontSize), line });
        setWeeks([...weeksRef.current, { index, base }]);
      });
    };
    const heightsOf = (index: number) => {
      const week = weeksRef.current.find(each => each.index === index);
      return week && { base: week.base, open: openHeightRef.current(week) };
    };
    const apply = (state: IPinch & { index: number }, progress: number) => {
      put(state.index, progress);
      if (state.closing !== undefined) put(state.closing, Math.max(0, 1 - progress));
    };
    /** 주의 위쪽을 화면의 top에 맞춘다 */
    const scrollWeekTo = (index: number, top: number) => {
      const box = cellOf(index)?.getBoundingClientRect();
      if (box) window.scrollBy({ top: box.top - top, behavior: "instant" });
    };

    const stop = () => {
      cancelAnimationFrame(frame);
      clearTimeout(wheelTimer);
      pinch = undefined;
      steersScroll = false;
    };

    const begin = (x: number, y: number) => {
      cancelAnimationFrame(frame);
      onStartRef.current();
      wasPinchingRef.current = true;
      const cells = [...grid.querySelectorAll<HTMLElement>("[data-week]")];
      const hit = cells.find(cell => {
        const box = cell.getBoundingClientRect();
        return box.top <= y && y <= box.bottom && box.left <= x && x <= box.right;
      });
      const index = Number(hit?.dataset.week ?? -1);
      pinch = index < 0 ? undefined : { hit: index, from: 0, ratioAtStart: 1, grip: 0, y, velocity: 0, at: performance.now() };
      root.style.setProperty("overflow-anchor", "none");
    };

    /** 벌리면 손가락 밑의 주를 펼치고, 오므리면 어디를 짚었든 펼친 주를 접는다 */
    const decide = (state: IPinch, ratio: number) => {
      const opened = [...progressRef.current].sort((a, b) => b[1] - a[1])[0];
      const isOnOpened = opened?.[0] === state.hit;
      if (!isOnOpened && Math.abs(ratio - 1) < DECIDE_RATIO) return;
      if (!opened && ratio < 1) return;
      const index = opened && (isOnOpened || ratio < 1) ? opened[0] : state.hit;
      // 접히던 중에 다른 주를 또 벌리면, 다 접히지 않은 주도 이번에 마저 접는다.
      if (opened && index !== opened[0]) {
        for (const other of progressRef.current.keys()) put(other, other === opened[0] ? 1 : 0);
        state.closing = opened[0];
      }
      activate(index);
      state.index = index;
      state.from = progressRef.current.get(index) ?? 0;
      state.ratioAtStart = ratio;
      const box = cellOf(index)?.getBoundingClientRect();
      if (box) state.grip = Math.min(1, Math.max(0, (state.y - box.top) / box.height));
    };

    const move = (ratio: number, y: number) => {
      if (!pinch) return;
      pinch.y = y;
      if (pinch.index === undefined) decide(pinch, ratio);
      const { index } = pinch;
      const heights = index === undefined ? undefined : heightsOf(index);
      if (index === undefined || !heights) return;
      const before = progressRef.current.get(index) ?? 0;
      const progress = stretchProgress({ from: pinch.from, ratio: ratio / pinch.ratioAtStart, ...heights });
      const now = performance.now();
      const elapsed = Math.max(1, now - pinch.at);
      pinch.velocity = pinch.velocity * 0.6 + ((progress - before) / elapsed) * 0.4;
      pinch.at = now;
      apply({ ...pinch, index }, progress);
      const height = cellOf(index)?.getBoundingClientRect().height ?? 0;
      scrollWeekTo(index, y - pinch.grip * height);
    };

    const end = () => {
      const state = pinch;
      pinch = undefined;
      cancelAnimationFrame(frame);
      const index = state?.index;
      const heights = index === undefined ? undefined : heightsOf(index);
      const box = index === undefined ? undefined : cellOf(index)?.getBoundingClientRect();
      if (!state || index === undefined || !heights || !box) return tidy();
      const held = { ...state, index };
      const start = progressRef.current.get(index) ?? 0;
      // 멈췄다가 뗀 손가락에는 앞서 움직이던 속도를 싣지 않는다.
      const velocity = performance.now() - state.at > 80 ? 0 : state.velocity;
      const target = stretchTarget(state.from, start, velocity);
      if (target !== Math.round(state.from)) haptic("light");
      const height = target === 1 ? heights.open : heights.base;
      const header = document.querySelector(".page-header")?.getBoundingClientRect().bottom ?? 0;
      const top = restingTop(state.y - state.grip * height, height, { top: header, bottom: window.innerHeight - BOTTOM_BAR_PX });
      const finish = () => {
        apply(held, target);
        if (steersScroll) scrollWeekTo(index, top);
        steersScroll = false;
        tidy();
      };
      steersScroll = true;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return finish();
      const startedAt = performance.now();
      const step = (now: number) => {
        const t = Math.max(0, now - startedAt);
        if (t >= SETTLE_MS) return finish();
        apply(held, Math.max(0, springAt(start, target, velocity, t)));
        if (steersScroll) scrollWeekTo(index, top + (box.top - top) * springAt(1, 0, 0, t));
        frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    };

    const spreadOf = ([a, b]: TouchList | Touch[]) => ({ x: (a!.clientX + b!.clientX) / 2, y: (a!.clientY + b!.clientY) / 2, distance: Math.max(1, Math.hypot(a!.clientX - b!.clientX, a!.clientY - b!.clientY)) });
    const handleTouchStart = (event: TouchEvent) => {
      // 펼쳐지는 사이에 스크롤하기 시작하면 화면은 손가락에 맡긴다.
      steersScroll = false;
      if (event.touches.length === 1) wasPinchingRef.current = false;
      if (event.touches.length !== 2) return;
      if (event.cancelable) event.preventDefault();
      const spread = spreadOf([...event.touches]);
      distance = spread.distance;
      begin(spread.x, spread.y);
    };
    let latest: { ratio: number; y: number } | undefined;
    const handleTouchMove = (event: TouchEvent) => {
      if (!pinch || event.touches.length !== 2) return;
      // 화면 가장자리에서 벌려도 뒤로 가기 넘기기로 올라가지 않게 막는다.
      event.stopPropagation();
      if (event.cancelable) event.preventDefault();
      const spread = spreadOf([...event.touches]);
      const isWaiting = latest !== undefined;
      latest = { ratio: spread.distance / distance, y: spread.y };
      if (isWaiting) return;
      frame = requestAnimationFrame(() => {
        const next = latest;
        latest = undefined;
        if (next) move(next.ratio, next.y);
      });
    };
    const handleTouchEnd = () => {
      if (!pinch) return;
      if (latest) move(latest.ratio, latest.y);
      latest = undefined;
      end();
    };
    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      if (!wheelTimer) {
        wheelRatio = 1;
        begin(event.clientX, event.clientY);
      }
      clearTimeout(wheelTimer);
      wheelRatio *= Math.exp(-event.deltaY * WHEEL_SPEED);
      move(wheelRatio, event.clientY);
      wheelTimer = window.setTimeout(() => {
        wheelTimer = 0;
        end();
      }, WHEEL_END_MS);
    };

    resetRef.current = () => {
      stop();
      latest = undefined;
      wheelTimer = 0;
      for (const index of progressRef.current.keys()) grid.style.removeProperty(weekVar(index));
      progressRef.current.clear();
      root.style.removeProperty("overflow-anchor");
      setWeeks([]);
    };
    area.addEventListener("touchstart", handleTouchStart, { passive: false });
    area.addEventListener("touchmove", handleTouchMove, { passive: false });
    area.addEventListener("touchend", handleTouchEnd);
    area.addEventListener("touchcancel", handleTouchEnd);
    area.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      stop();
      root.style.removeProperty("overflow-anchor");
      area.removeEventListener("touchstart", handleTouchStart);
      area.removeEventListener("touchmove", handleTouchMove);
      area.removeEventListener("touchend", handleTouchEnd);
      area.removeEventListener("touchcancel", handleTouchEnd);
      area.removeEventListener("wheel", handleWheel);
    };
  }, []);

  /** 펼치는 주의 칸을 그릴 때 쓰는 값. 펼치지 않은 주면 undefined다 */
  const stretchOf = (index: number, limit: number) => {
    const week = weeks.find(each => each.index === index);
    if (!week) return undefined;
    const progress = `var(${weekVar(index)}, 0)`;
    // 다 펼치면 마지막 줄 아래에 남는 자리. 이만큼 늘어나는 동안 줄 하나가 다 나타나서, 펼친 뒤에는 흐린 줄이 없다.
    const openGap = metrics.rem / 2;
    const growth = openHeightOf(week) - week.base;
    return {
      height: `calc(${week.base}px + ${growth}px * ${progress})`,
      /** 접혀 있을 때 +n에 묻히던 줄. 칸이 그 줄까지 늘어나는 만큼 나타난다 */
      lineOpacity: (line: number) => `min(${progress} * 5, ${progress} * ${growth / openGap} + ${(week.base - heightOf(line + 1)) / openGap})`,
      moreTop: heightOf(limit) - metrics.rem / 8,
      moreOpacity: `calc(1 - ${progress} * 5)`,
    };
  };

  /** 방금 끝난 손짓이 주를 펼치던 것인지. 두 손가락을 떼는 것이 달을 넘기는 스와이프로 읽히지 않게 가른다 */
  const wasPinching = () => wasPinchingRef.current;

  return { stretchOf, wasPinching };
};

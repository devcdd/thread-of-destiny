import { useLayoutEffect, useRef } from "react";

/** element를 감싼 세로 스크롤 칸 */
export const scrollerOf = (element: HTMLElement) => {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    const overflow = getComputedStyle(parent).overflowY;
    if (overflow === "auto" || overflow === "scroll") return parent;
  }
  return null;
};

/**
 * 처음 그릴 때와 key가 바뀔 때마다 스크롤 칸을 맨 위로 올리되, 목록에서 볼 칸이 아래에 가려 있으면 그 칸이 보이는 데까지 내린다.
 * 볼 칸은 받은 선물(data-gifted)이 먼저고 없으면 고른 칸이다. 돌려준 ref는 목록에 단다
 */
export const useScrollToPicked = <T extends HTMLElement = HTMLDivElement>(key: string) => {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const list = ref.current;
    const scroller = list && scrollerOf(list);
    if (!list || !scroller) return;
    scroller.scrollTo({ top: 0 });
    const tile = list.querySelector("[data-gifted]") ?? list.querySelector("[aria-pressed=true]");
    if (!tile) return;
    const [head, end] = [list.getBoundingClientRect().top, scroller.getBoundingClientRect().bottom];
    const { top, bottom } = tile.getBoundingClientRect();
    if (bottom > end) scroller.scrollTo({ top: (top + bottom - head - end) / 2 });
  }, [key]);
  return ref;
};

/** 처음 그릴 때와 key가 바뀔 때마다 스크롤 칸을 맨 위로 올린다. 돌려준 ref는 스크롤 칸 안의 요소에 단다 */
export const useScrollTopOn = <T extends HTMLElement = HTMLDivElement>(key: string) => {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    if (ref.current) scrollerOf(ref.current)?.scrollTo({ top: 0 });
  }, [key]);
  return ref;
};

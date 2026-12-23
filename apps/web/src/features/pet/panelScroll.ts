import { useLayoutEffect, useRef } from "react";

/** element를 감싼 세로 스크롤 칸 */
export const scrollerOf = (element: HTMLElement) => {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    const overflow = getComputedStyle(parent).overflowY;
    if (overflow === "auto" || overflow === "scroll") return parent;
  }
  return null;
};

/** 처음 그릴 때와 key가 바뀔 때마다 스크롤 칸을 맨 위로 올린다. 돌려준 ref는 스크롤 칸 안의 요소에 단다 */
export const useScrollTopOn = <T extends HTMLElement = HTMLDivElement>(key: string) => {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    if (ref.current) scrollerOf(ref.current)?.scrollTo({ top: 0 });
  }, [key]);
  return ref;
};

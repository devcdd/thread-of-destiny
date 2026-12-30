import { useSyncExternalStore } from "react";

// 캘린더를 만지는 동안 하단 앱바를 동그란 버튼 하나로 줄여 둔다. iOS 기본 탭바는 손가락으로 스크롤할 때만 줄고 코드로는 줄일 수 없어서, 앱의 탭바는 내리고 버튼은 웹이 그린다.
let isMinimized = false;
const listeners = new Set<() => void>();

export const setBarMinimized = (next: boolean) => {
  if (next === isMinimized) return;
  isMinimized = next;
  listeners.forEach(listener => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const isBarMinimized = () => isMinimized;

export const useIsBarMinimized = () => useSyncExternalStore(subscribe, isBarMinimized);

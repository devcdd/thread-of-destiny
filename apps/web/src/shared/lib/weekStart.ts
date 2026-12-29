import { useSyncExternalStore } from "react";
import type { TWeekStart } from "@/shared/lib/dates";
import { nativeApp } from "@/shared/lib/nativeApp";
import { storage } from "@/shared/lib/storage";

const WEEK_START_KEY = "tod.weekStart";

/** 달력의 한 주를 시작하는 요일. 글자 크기처럼 이 기기에서만 쓰는 취향이고 처음에는 일요일이다 */
let current: TWeekStart = storage.get(WEEK_START_KEY) === "1" ? 1 : 0;
const listeners = new Set<() => void>();

export const savedWeekStart = () => current;

export const pickWeekStart = (next: TWeekStart) => {
  current = next;
  storage.set(WEEK_START_KEY, String(next));
  listeners.forEach(listener => listener());
  void nativeApp.setWidgetWeekStart(next).catch(() => undefined);
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useWeekStart = () => useSyncExternalStore(subscribe, savedWeekStart);

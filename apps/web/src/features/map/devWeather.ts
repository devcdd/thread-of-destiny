import { useSyncExternalStore } from "react";
import type { IWeather } from "./api";
import { storage } from "@/shared/lib/storage";

const STORAGE_KEY = "dev-weather";

/** 개발 메뉴에서 고른 날씨. 두 사람 모두 이 날씨로 보이고 서버는 건드리지 않는다. 새로 고쳐도 남는다 */
let current = storage.getJson<IWeather>(STORAGE_KEY);
const listeners = new Set<() => void>();

export const setDevWeather = (weather: IWeather | undefined) => {
  current = weather;
  storage.setJson(STORAGE_KEY, weather);
  listeners.forEach(listener => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useDevWeather = () => useSyncExternalStore(subscribe, () => current);

import { useSyncExternalStore } from "react";
import { storage } from "@/shared/lib/storage";

const PET_SOUND_KEY = "tod.petSound";

/** 연인 키우기에서 효과음을 낼지. 이 기기에서만 쓰는 설정이고, 끈 적이 없으면 켜져 있다 */
let isOn = storage.get(PET_SOUND_KEY) !== "false";
const listeners = new Set<() => void>();

export const setPetSoundOn = (next: boolean) => {
  isOn = next;
  storage.set(PET_SOUND_KEY, String(next));
  listeners.forEach(listener => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const usePetSoundOn = () => useSyncExternalStore(subscribe, () => isOn);

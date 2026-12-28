import { useSyncExternalStore } from "react";
import { storage } from "@/shared/lib/storage";

const HEIGHT_KEY = "tod.keyboardHeight";
const DEFAULT_HEIGHT = 320;
// 화면에 뜬 작은 키보드나 하드웨어 키보드 막대의 높이로 시트가 납작해지지 않게 한다.
const MIN_HEIGHT = 280;

const listeners = new Set<() => void>();
let isOpen = false;

/** 채팅의 + 시트가 열려 있는지. 시트가 하단 탭 자리까지 써서 App이 이 값으로 탭바를 숨긴다. 뒤 화면을 막는 팝업이 아니라서 overlays에는 올리지 않는다 */
export const setChatSheetOpen = (next: boolean) => {
  if (isOpen === next) return;
  isOpen = next;
  listeners.forEach(listener => listener());
};

export const useIsChatSheetOpen = () =>
  useSyncExternalStore(
    listener => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => isOpen,
  );

/** 시트 높이. 키보드와 자리를 바꿀 때 입력칸이 움직이지 않게 마지막으로 뜬 키보드 높이를 따른다 */
export const sheetHeight = () => {
  const keyboard = parseInt(document.documentElement.style.getPropertyValue("--kb"), 10) || 0;
  if (keyboard >= MIN_HEIGHT) storage.set(HEIGHT_KEY, String(keyboard));
  const saved = Number(storage.get(HEIGHT_KEY)) || DEFAULT_HEIGHT;
  return Math.min(Math.max(saved, MIN_HEIGHT), Math.round(window.innerHeight * 0.6));
};

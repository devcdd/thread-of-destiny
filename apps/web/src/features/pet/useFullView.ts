import { useState } from "react";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";

/** 방의 구도가 바뀌는 시간. 방과 아래 시트가 따로 움직이면 사이가 벌어져 보여서 둘이 같이 쓴다 */
export const FULL_VIEW_MS = 440;

/** 버튼을 치우고 방을 둘러보는 구경하기. 방 전체를 보며 시작하고, 캐릭터에 가까운 구도와 오간다 */
export interface IFullView {
  isFull: boolean;
  /** 방 전체가 아니라 캐릭터를 가까이 보고 있는지 */
  isNear: boolean;
  open: () => void;
  close: () => void;
  toggleNear: () => void;
}

export const useFullView = (): IFullView => {
  const [shown, setShown] = useState<"whole" | "near">();
  const close = () => setShown(undefined);
  useEscapeKey(close, !!shown);
  return {
    isFull: !!shown,
    isNear: shown === "near",
    open: () => setShown("whole"),
    close,
    toggleNear: () => setShown(now => now && (now === "near" ? "whole" : "near")),
  };
};

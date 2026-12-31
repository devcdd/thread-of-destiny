import { useState } from "react";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";

/** 방의 구도가 바뀌는 시간. 방과 아래 시트가 따로 움직이면 사이가 벌어져 보여서 둘이 같이 쓴다 */
export const FULL_VIEW_MS = 440;

/** 버튼을 치우고 캐릭터를 가까이 당겨 보는 크게 보기 */
export interface IFullView {
  isFull: boolean;
  open: () => void;
  close: () => void;
}

export const useFullView = (): IFullView => {
  const [isFull, setIsFull] = useState(false);
  const close = () => setIsFull(false);
  useEscapeKey(close, isFull);
  return { isFull, open: () => setIsFull(true), close };
};

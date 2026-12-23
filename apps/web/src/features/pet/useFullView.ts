import { useEffect, useState } from "react";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";

/** 방이 커지고 작아지는 시간. 방과 아래 시트가 따로 움직이면 사이가 벌어져 보여서 둘이 같이 쓴다 */
export const FULL_VIEW_MS = 440;

/** 방을 화면 가득 보는 크게 보기 */
export interface IFullView {
  isFull: boolean;
  /** 방을 화면 높이로 둘 때. 닫는 동안에도 시트가 다 올라올 때까지는 큰 채로 둔다 */
  isTall: boolean;
  open: () => void;
  close: () => void;
}

export const useFullView = (): IFullView => {
  const [phase, setPhase] = useState<"closed" | "open" | "closing">("closed");
  const isFull = phase === "open";
  const close = () => setPhase(prev => (prev !== "open" ? prev : window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "closed" : "closing"));
  useEffect(() => {
    if (phase !== "closing") return;
    const timer = setTimeout(() => setPhase("closed"), FULL_VIEW_MS + 60);
    return () => clearTimeout(timer);
  }, [phase]);
  useEscapeKey(close, isFull);
  return { isFull, isTall: phase !== "closed", open: () => setPhase("open"), close };
};

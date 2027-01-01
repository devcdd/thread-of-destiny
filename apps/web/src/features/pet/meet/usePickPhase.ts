import { useEffect, useState } from "react";
import type { IMinigame } from "./minigame";
import { COUNT_MS, SHOW_MS, type TPickPhase } from "./pickGame";

/** 동시에 고르는 게임에서 둘 다 고르면 세고, 펼쳐 보여 주고, 다음 것을 고르게 한다. 판을 열었을 때 이미 공개되어 있던 것은 다시 세지 않는다 */
export const usePickPhase = ({ picks }: IMinigame): TPickPhase => {
  const count = picks?.rounds.length ?? 0;
  const [opened, setOpened] = useState(count);
  const [passed, setPassed] = useState(count);
  const phase = opened !== count ? "count" : passed !== count ? "show" : "pick";
  useEffect(() => {
    if (phase === "pick") return;
    const timer = phase === "count" ? setTimeout(() => setOpened(count), COUNT_MS) : setTimeout(() => setPassed(count), SHOW_MS);
    return () => clearTimeout(timer);
  }, [phase, count]);
  return phase;
};

import { useEffect, useState } from "react";
import { storage } from "@/shared/lib/storage";

const HINT_MS = 6000;
const LEARNED_KEY = "tod.meetStickHint";

/** 만나기에 들어왔을 때 잠깐 띄우는 걷는 법 안내. 한 번이라도 걸어 본 기기에는 다시 띄우지 않는다. 그 자리에 다른 알림이 떠 있으면(canShow가 거짓) 걷힐 때까지 기다린다 */
export const useStickHint = (canShow: boolean) => {
  const [isLeft, setIsLeft] = useState(() => !storage.get(LEARNED_KEY));
  const isShown = isLeft && canShow;
  useEffect(() => {
    if (!isShown) return;
    const timer = setTimeout(() => setIsLeft(false), HINT_MS);
    return () => clearTimeout(timer);
  }, [isShown]);
  return {
    isShown,
    learn: () => {
      if (!isLeft && storage.get(LEARNED_KEY)) return;
      storage.set(LEARNED_KEY, "1");
      setIsLeft(false);
    },
  };
};

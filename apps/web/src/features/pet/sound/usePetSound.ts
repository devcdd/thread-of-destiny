import { useEffect, type MouseEvent } from "react";
import { useIsScreenActive } from "@/app/screenStack";
import { useWorkMode } from "@/features/chat/workMode";
import { canMakeSound } from "./canMakeSound";
import { petSound } from "./player";
import { usePetSoundOn } from "./soundSetting";

/** 누르면 제 소리를 따로 내는 버튼에 단다 */
export const OWN_SOUND = { "data-own-sound": "" };

/** 효과음을 켜고, 버튼을 하나하나 고치지 않고 누르는 소리를 한 번에 낸다. 돌려준 것을 화면의 main에 단다. isQuiet은 살금살금 모드다 */
export const usePetSound = (isQuiet: boolean) => {
  const isOn = usePetSoundOn();
  const { isOn: isWorkMode } = useWorkMode();
  const isShown = useIsScreenActive();
  const isAllowed = canMakeSound({ isOn, isWorkMode, isQuiet, isShown });
  useEffect(() => {
    petSound.setAllowed(isAllowed);
    return () => petSound.setAllowed(false);
  }, [isAllowed]);
  return {
    onPointerDownCapture: petSound.wake,
    onClickCapture: ({ target }: MouseEvent) => {
      const button = target instanceof Element && target.closest("button");
      if (button && !button.hasAttribute("data-own-sound")) petSound.play("tap");
    },
  };
};

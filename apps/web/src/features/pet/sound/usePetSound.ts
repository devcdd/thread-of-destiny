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
    // 만나기에서 나오면 두 화면의 효과가 함께 돈다. 떠나는 화면은 끄는 일을 뒷정리에서만 해야 돌아온 화면이 켠 소리를 다시 끄지 않는다.
    if (!isAllowed) return;
    petSound.setAllowed(true);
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

import { useEffect, type CSSProperties } from "react";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import { AffectionIcon, YarnBallIcon } from "./PetIcons";
import { Confetti, SplashWord } from "./Splash";

const SHOW_MS = 3800;

export interface ILevelUp {
  level: number;
  /** 같은 화면에서 두 번 올라도 처음부터 다시 보이게 하는 열쇠 */
  key: number;
}

/** 애정 레벨이 오르면 화면 위에 잠깐 뜨는 축하. 돌보던 손을 막지 않게 버튼만 누를 수 있다. onClaim이 있으면 보상을 받으러 가는 버튼을 단다 */
export const LevelUpSplash = ({ level, onClaim, onClose }: { level: number; onClaim?: () => void; onClose: () => void }) => {
  const closeRef = useLatestRef(onClose);
  useEffect(() => {
    const timer = setTimeout(() => closeRef.current(), SHOW_MS);
    return () => clearTimeout(timer);
  }, [closeRef]);
  return (
    <div role="status" className="splash-level pointer-events-none fixed inset-0 z-[44] flex flex-col items-center pt-[max(7.5rem,19dvh)]" style={{ "--show": `${SHOW_MS}ms` } as CSSProperties}>
      <span className="sr-only">애정 레벨이 올랐어요. 이제 Lv.{level}이에요</span>
      <div aria-hidden className="relative isolate flex flex-col items-center">
        <span className="gift-rays [--rays:24rem]" />
        <Confetti />
        <SplashWord text="레벨 업!" className="text-[2.6rem]" />
        <span className="splash-medal relative mt-2 flex items-center">
          <AffectionIcon className="size-24 drop-shadow-[0_4px_5px_rgb(60_24_30/0.4)]" />
          <span className="game-label -ml-1 text-[3.4rem] leading-none font-bold tabular-nums [-webkit-text-stroke-width:7px]">{level}</span>
        </span>
      </div>
      {onClaim && (
        <button type="button" onClick={onClaim} className="splash-medal game-key pointer-events-auto mt-4 flex h-12 items-center gap-1.5 rounded-full pr-6 pl-4 text-[1rem] font-bold [--key:#ffb65c]">
          <YarnBallIcon className="size-7" />
          보상 받기
        </button>
      )}
    </div>
  );
};

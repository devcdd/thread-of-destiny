import { useEffect, useState } from "react";
import { HEART_PATH } from "@/features/pet/heartPath";

const HEARTS = ["#ff8fa6", "#ffd98a", "#a8ddd0"];

/** 걷히는 움직임이 끝나는 시간. index.css의 stage-curtain과 맞춘다 */
const OPEN_MS = 480;
/** 이만큼 기다려도 준비되지 않으면 지금 그림대로 연다. 만나기에 처음 들어갈 때 기다리는 시간(meetStage의 ENTER_SECONDS)과 같다 */
const WAIT_MS = 3200;

/** GPU 그림이 준비될 때까지 방을 덮는 천. 준비되면 캐릭터를 가운데 두고 둥글게 걷힌다. 만나기에서 장소를 옮길 때 덮는 천(meetPainter)과 같은 무늬다 */
export const StageCurtain = ({ isReady, isNight }: { isReady: boolean; isNight: boolean }) => {
  const [isLate, setIsLate] = useState(false);
  const [isGone, setIsGone] = useState(isReady);
  const isOpen = isReady || isLate;

  useEffect(() => {
    const timer = setTimeout(() => (isOpen ? setIsGone(true) : setIsLate(true)), isOpen ? OPEN_MS : WAIT_MS);
    return () => clearTimeout(timer);
  }, [isOpen]);

  if (isGone) return null;
  return (
    <div aria-hidden data-open={isOpen || undefined} data-night={isNight || undefined} className="stage-curtain pointer-events-none absolute inset-0 z-[1]">
      {!isOpen && (
        <span className="absolute inset-x-0 top-[62%] flex justify-center gap-1.5 opacity-0 animate-[fade-in_160ms_ease-out_180ms_forwards]">
          {HEARTS.map((color, i) => (
            <svg key={color} viewBox="-11 -11 22 21" className="size-6 drop-shadow-[0_2px_0_rgb(90_58_52/0.35)] motion-safe:animate-[curtain-hop_900ms_ease-in-out_infinite]" style={{ animationDelay: `${i * 120}ms` }}>
              <path d={HEART_PATH} fill={color} />
              <path d="M-6.400-4.400C-6.200-5.800-5.300-6.500-4.100-6.700" fill="none" stroke="#fff" strokeWidth={1.7} strokeLinecap="round" opacity={0.8} />
            </svg>
          ))}
        </span>
      )}
    </div>
  );
};

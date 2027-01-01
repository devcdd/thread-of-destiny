import { useEffect } from "react";
import { harvestsOf, justOpenedOf, plantLabelOf, seedOf, type IGarden } from "@/features/pet/meet/garden";
import { usePress } from "@/features/pet/meet/usePress";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import { josa } from "@/shared/lib/josa";
import { cx } from "@/shared/ui/ui";
import { YarnReward } from "./FindCard";
import { PlantIcon } from "./GardenIcons";
import { Confetti } from "./Splash";

const SHOW_MS = 5200;
const FADE_MS = 220;

interface IGardenCardProps {
  /** 거둔 뒤의 텃밭 */
  garden: IGarden;
  partnerName: string;
  /** 놓일 자리 */
  className: string;
  onPickSeed: () => void;
  onClose: () => void;
}

/** 텃밭에서 거둔 것을 잠깐 보여 주는 카드. 줍도감의 FindCard와 같은 모양이고, 누르면 바로 닫힌다 */
export const GardenCard = ({ garden, partnerName, className, onPickSeed, onClose }: IGardenCardProps) => {
  const closeRef = useLatestRef(onClose);
  useEffect(() => {
    const timer = setTimeout(() => closeRef.current(), SHOW_MS);
    return () => clearTimeout(timer);
  }, [closeRef]);
  const press = usePress(onClose);
  const pressSeed = usePress(onPickSeed);
  const { last } = garden;
  if (!last) return null;
  const reward = seedOf(garden, last.plant)?.reward ?? 0;
  const opened = justOpenedOf(garden);
  const isFirst = harvestsOf(garden) === 1;
  return (
    <div role="status" className={cx("pointer-events-none absolute inset-x-3 z-20 flex justify-center", className)}>
      <div className="relative animate-[fade-out_220ms_ease-in_forwards]" style={{ animationDelay: `${SHOW_MS - FADE_MS}ms` }}>
        <Confetti />
        <div className="game-float game-tile game-lift pointer-events-auto motion-safe:animate-[gift-open_260ms_ease-out] relative rounded-3xl py-2.5 pr-5 pl-3">
          <button type="button" className="flex items-center gap-3 text-left" {...press}>
            <PlantIcon plant={last.plant} className="size-16 shrink-0" />
            <span className="min-w-0">
              <span className="block text-[0.82rem] leading-tight font-bold text-[#b2481c]">{last.mine ? (isFirst ? "첫 수확이에요!" : "둘이 같이 키웠어요!") : `${partnerName}님이 거뒀어요!`}</span>
              <span className="block text-[1.15rem] leading-snug font-bold break-keep">{josa(plantLabelOf(last.plant), "을", "를")} 거뒀어요</span>
              {reward > 0 && <YarnReward amount={reward} />}
              {opened.length > 0 && <span className="block text-[0.82rem] leading-snug font-bold break-keep">{opened.map(({ id }) => plantLabelOf(id)).join(", ")} 씨앗이 새로 열렸어요</span>}
            </span>
          </button>
          {last.mine && (
            <button type="button" className="game-key mt-2 ml-1 h-11 w-full rounded-full px-4 text-[0.92rem] font-bold [--key:#ffb65c]" {...pressSeed}>
              다음 씨앗 고르기
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

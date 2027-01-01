import { useEffect } from "react";
import { FIND_TIERS, findWordsOf, type TFindTier } from "@/features/pet/meet/finds";
import type { IShownFind } from "@/features/pet/meet/useFinding";
import { usePress } from "@/features/pet/meet/usePress";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import { josa } from "@/shared/lib/josa";
import { cx } from "@/shared/ui/ui";
import { FindArt } from "./FindArt";
import { YarnCount } from "./shop/YarnCount";
import { Confetti } from "./Splash";

const SHOW_MS = 2500;
/** 처음 찾은 것과 드문 것은 읽을 것이 많아 조금 더 오래 보여 준다 */
const SHOW_LONG_MS = 3600;
const FADE_MS = 220;

const TIER_COLORS: Record<TFindTier, string> = {
  common: "bg-[#e8dccb] text-[#6b5242]",
  uncommon: "bg-[#d6e1ec] text-[#2f5686]",
  rare: "bg-[#f5d582] text-[#6b4300]",
};

export const TierTag = ({ tier, className }: { tier: TFindTier; className?: string }) => (
  <span className={cx("shrink-0 rounded-full px-1.5 text-[0.68rem] leading-4.5 font-bold", TIER_COLORS[tier], className)}>{FIND_TIERS[tier].label}</span>
);

/** 만나기에서 방금 찾은 것을 잠깐 보여 주는 카드. 누르면 바로 닫힌다. className은 놓일 자리다 */
export const FindCard = ({ find: { item, mine }, partnerName, className, onClose }: { find: IShownFind; partnerName: string; className: string; onClose: () => void }) => {
  const isRare = item.tier === "rare";
  const words = findWordsOf(item.id);
  const isNew = mine?.found.isNew ?? false;
  const isSetDone = mine?.found.isSetDone ?? false;
  const showMs = isNew || isRare ? SHOW_LONG_MS : SHOW_MS;
  const closeRef = useLatestRef(onClose);
  useEffect(() => {
    const timer = setTimeout(() => closeRef.current(), showMs);
    return () => clearTimeout(timer);
  }, [closeRef, showMs]);
  const press = usePress(onClose);
  return (
    <div role="status" className={cx("pointer-events-none absolute inset-x-3 z-20 flex justify-center", className)}>
      <div className="relative animate-[fade-out_220ms_ease-in_forwards]" style={{ animationDelay: `${showMs - FADE_MS}ms` }}>
        {mine && (isSetDone || (isNew && isRare)) && <Confetti />}
        <button
          type="button"
          className={cx(
            "game-float game-tile game-lift pointer-events-auto motion-safe:animate-[gift-open_260ms_ease-out] relative flex items-center rounded-3xl text-left",
            mine ? "gap-3 py-2.5 pr-5 pl-3" : "gap-2 py-1.5 pr-4 pl-2",
            isRare && "[--tile:#f9e8b8]",
          )}
          {...press}
        >
          <FindArt id={item.id} className={cx("shrink-0", !mine ? "size-11" : isNew || isRare ? "size-18" : "size-14")} />
          <span className="min-w-0">
            {mine ? (
              <>
                {isNew && <span className="block text-[0.82rem] leading-tight font-bold text-[#b2481c]">{words.fresh}</span>}
                <span className="flex items-center gap-1.5">
                  <span className="text-[1.15rem] leading-snug font-bold break-keep">{item.name}</span>
                  {!isNew && <span className="text-[1.05rem] font-bold text-muted tabular-nums">×{mine.found.count}</span>}
                  {isRare && <TierTag tier={item.tier} />}
                </span>
                {isSetDone && <span className="block text-[0.82rem] leading-snug font-bold break-keep">{josa(mine.kind.label, "을", "를")} 다 모았어요</span>}
                {mine.found.reward > 0 && <YarnReward amount={mine.found.reward} />}
              </>
            ) : (
              <span className="block text-[0.9rem] leading-snug font-bold break-keep">
                {partnerName}님이 {josa(item.name, "을", "를")} {words.done}
              </span>
            )}
          </span>
        </button>
      </div>
    </div>
  );
};

export const YarnReward = ({ amount }: { amount: number }) => (
  <span className="flex items-center text-[0.95rem] leading-snug font-bold">
    <YarnCount value={amount} iconClassName="size-5" />
    <span className="ml-0.5">개 받았어요</span>
  </span>
);

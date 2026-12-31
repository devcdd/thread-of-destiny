import type { CSSProperties } from "react";
import type { IPetAffection } from "@/features/pet/api";
import { cx } from "@/shared/ui/ui";

// 애정 경험치 색. 배부름, 기운, 기분 게이지 색과 겹치지 않는 초록이고 AffectionIcon의 잎과 같다.
export const XP_GREEN = "#7cc576";

export const levelProgressOf = ({ xp, levelXp, nextXp }: IPetAffection) => (nextXp > levelXp ? Math.min(1, Math.max(0, (xp - levelXp) / (nextXp - levelXp))) : 0);

/** 애정 경험치 바. 다음 레벨까지 얼마나 남았는지 눈으로 세기 쉽게 10칸으로 나눈다 */
export const XpTrack = ({ affection, className }: { affection: IPetAffection; className: string }) => {
  const percent = Math.round(levelProgressOf(affection) * 100);
  return (
    <div role="meter" aria-label={`애정 레벨 ${affection.level} 경험치`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className={cx("game-track relative overflow-hidden p-0.5", className)}>
      {percent > 0 && <div className="game-fill h-full min-w-2 transition-[width] duration-700" style={{ width: `${percent}%`, "--fill": XP_GREEN } as CSSProperties} />}
      <div aria-hidden className="absolute inset-0 grid grid-cols-10 *:border-r *:border-ink/20 *:last:border-0">
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} />
        ))}
      </div>
    </div>
  );
};

import type { CSSProperties } from "react";
import { GAIN_LEAVE_MS, type ICareGain } from "@/features/pet/careGain";
import { GAUGES } from "@/features/pet/gauges";
import { cx } from "@/shared/ui/ui";
import { XP_GREEN } from "./XpTrack";

/** 돌본 뒤 캐릭터 위로 떠오르는 오른 수치. 애정은 서버가 답한 뒤에 붙어서, 먼저 뜬 게이지가 밀리지 않게 그 윗줄에 둔다 */
export const CareGain = ({ gain: { gauge, amount, xp, isLeaving } }: { gain: ICareGain }) => {
  const { label, color } = GAUGES.find(({ key }) => key === gauge)!;
  return (
    <div
      aria-hidden
      className={cx("flex flex-col items-center gap-0.5 leading-none", isLeaving && "opacity-0 motion-safe:-translate-y-5 motion-safe:transition-[opacity,translate] motion-safe:ease-in")}
      style={{ transitionDuration: `${GAIN_LEAVE_MS}ms` }}
    >
      {xp > 0 && <Rise label="애정" amount={xp} color={XP_GREEN} />}
      {amount > 0 && <Rise label={label} amount={amount} color={color} />}
    </div>
  );
};

const Rise = ({ label, amount, color }: { label: string; amount: number; color: string }) => (
  <p className="game-gain flex items-baseline gap-1 whitespace-nowrap motion-safe:animate-[gain-in_260ms_cubic-bezier(0.2,0.9,0.3,1.2)]" style={{ "--gain": color } as CSSProperties}>
    <span className="text-[0.95rem]">{label}</span>
    {/* 연타하면 줄은 그대로 두고 숫자만 튄다. */}
    <span key={amount} className="text-[1.35rem] tabular-nums motion-safe:animate-[combo-pop_200ms_ease-out]">
      +{amount}
    </span>
  </p>
);

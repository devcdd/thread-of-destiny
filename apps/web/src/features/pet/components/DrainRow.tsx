import type { IPet } from "@/features/pet/api";
import { GAUGES, type TGaugeKey } from "@/features/pet/gauges";

/** 게이지를 0으로 내려 보는 버튼 줄. 개발 서버에서만 둔다 */
export const DrainRow = ({ stats, onDrain }: { stats: IPet["stats"]; onDrain: (gauge: TGaugeKey) => void }) => (
  <div className="pointer-events-auto flex gap-1.5">
    {GAUGES.map(({ key, label }) => (
      <button key={key} type="button" onClick={() => onDrain(key)} disabled={stats[key] <= 0} className="game-float rounded border border-dashed border-line bg-card px-1.5 text-[0.7rem] disabled:opacity-40">
        {label} 0으로
      </button>
    ))}
  </div>
);

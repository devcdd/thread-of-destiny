import type { IPetHistory } from "@/features/pet/api";
import { agoOf } from "@/features/pet/ago";
import { cx } from "@/shared/ui/ui";
import { ACTIONS } from "@/features/pet/careActions";
import { formatNumber } from "./shop/YarnCount";

/** 행동마다 지금까지 한 횟수와 마지막으로 한 때. 한 번도 안 한 행동은 0번으로 보여 주고, doneOnly면 뺀다 */
export const HistoryList = ({ history, doneOnly = false }: { history?: IPetHistory[]; doneOnly?: boolean }) => {
  const byAction = new Map((history ?? []).map(item => [item.action, item]));
  return (
    <ul className="grid grid-cols-2 gap-2.5 pb-1">
      {ACTIONS.filter(({ action }) => !doneOnly || byAction.has(action)).map(({ action, label, icon }) => {
        const item = byAction.get(action);
        return (
          <li key={action} className={cx("game-tile flex items-center gap-2 game-corner py-2.5 pr-2 pl-2.5", !item && "opacity-60")}>
            <span className="flex shrink-0 items-center justify-center [&>svg]:size-11 max-[350px]:[&>svg]:size-8">{icon}</span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block text-[0.82rem] font-bold">{label}</span>
              <span className="block text-[1.1rem] font-bold whitespace-nowrap tabular-nums max-[350px]:text-[0.95rem]">{formatNumber(item?.count ?? 0)}번</span>
              <span className="block text-[0.74rem] text-muted tabular-nums">{item ? agoOf(item.lastAt) : "아직 안 했어요"}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
};

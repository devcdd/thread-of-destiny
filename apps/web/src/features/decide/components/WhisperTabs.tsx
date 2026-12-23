import { useEffect } from "react";
import { navigate } from "@/app/router";
import { useIsScreenActive } from "@/app/screenStack";
import { useMe } from "@/features/account/queries";
import { hasBalanceNews } from "@/features/balance/balance";
import { readBalanceSeen } from "@/features/balance/deviceMemory";
import { useBalanceGames } from "@/features/balance/queries";
import { rememberWhisperTab, type TWhisperTab } from "@/shared/lib/settings";
import { Segmented } from "@/shared/ui/ui";

const PATHS: Record<TWhisperTab, string> = { decide: "/decide", balance: "/decide/balance" };

/** 소곤소곤 탭 안에서 정하자와 밸런스게임을 오간다. 보고 있는 쪽을 기억해서 다음에 탭을 누르면 그쪽부터 연다 */
export const WhisperTabs = ({ value }: { value: TWhisperTab }) => {
  useEffect(() => rememberWhisperTab(value), [value]);
  // 위에 쌓인 밸런스게임을 보고 돌아왔을 때 다시 그려서 점을 지운다.
  useIsScreenActive();
  const waiting = useMe().data?.waitingQuestions;
  const games = useBalanceGames().data ?? [];
  const hasNews = value !== "balance" && hasBalanceNews(games, readBalanceSeen());
  return (
    <div className="mb-3 flex">
      <Segmented
        options={[
          { id: "decide", label: "정하자", badge: waiting },
          { id: "balance", label: "밸런스게임", news: hasNews ? "새 소식이 있어요" : undefined },
        ]}
        value={value}
        onChange={next => navigate(PATHS[next], { replace: true })}
      />
    </div>
  );
};

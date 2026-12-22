import { useEffect } from "react";
import { navigate } from "@/app/router";
import { useMe } from "@/features/account/queries";
import { rememberWhisperTab, type TWhisperTab } from "@/shared/lib/settings";
import { Segmented } from "@/shared/ui/ui";

const PATHS: Record<TWhisperTab, string> = { decide: "/decide", balance: "/decide/balance" };

/** 소곤소곤 탭 안에서 정하자와 밸런스게임을 오간다. 보고 있는 쪽을 기억해서 다음에 탭을 누르면 그쪽부터 연다 */
export const WhisperTabs = ({ value }: { value: TWhisperTab }) => {
  useEffect(() => rememberWhisperTab(value), [value]);
  const waiting = useMe().data?.waitingQuestions;
  return (
    <div className="mb-3 flex">
      <Segmented
        options={[
          { id: "decide", label: "정하자", badge: waiting },
          { id: "balance", label: "밸런스게임" },
        ]}
        value={value}
        onChange={next => navigate(PATHS[next], { replace: true })}
      />
    </div>
  );
};

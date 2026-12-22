import { navigate } from "@/app/router";
import { Segmented } from "@/shared/ui/ui";

const TABS: { id: "decide" | "balance"; label: string; path: string }[] = [
  { id: "decide", label: "정하자", path: "/decide" },
  { id: "balance", label: "밸런스게임", path: "/decide/balance" },
];

/** 소곤소곤 탭 안에서 정하자와 밸런스게임을 오간다 */
export const WhisperTabs = ({ value }: { value: "decide" | "balance" }) => (
  <div className="mb-3 flex">
    <Segmented options={TABS} value={value} onChange={next => navigate(TABS.find(tab => tab.id === next)!.path, { replace: true })} />
  </div>
);

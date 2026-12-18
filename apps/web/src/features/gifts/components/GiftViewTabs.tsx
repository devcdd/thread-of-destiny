import { navigate } from "@/app/router";
import { Segmented } from "@/shared/ui/ui";

export type TGiftView = "shop" | "box";

const VIEWS: { id: TGiftView; label: string }[] = [
  { id: "shop", label: "상점" },
  { id: "box", label: "내 선물함" },
];

const PATHS: Record<TGiftView, string> = { shop: "/gifts/shop", box: "/gifts/box" };

/** 선물 화면의 상점과 내 선물함을 오가는 버튼. 기록을 쌓지 않고 바꿔서 뒤로 가면 이것저것으로 돌아간다 */
export const GiftViewTabs = ({ view }: { view: TGiftView }) => (
  <div className="mt-1 mb-3 flex">
    <Segmented options={VIEWS} value={view} onChange={id => navigate(PATHS[id], { replace: true })} />
  </div>
);

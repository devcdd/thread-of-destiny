import type { ReactNode } from "react";
import { navigate } from "../../router";
import { PageHeader } from "../PageHeader";
import { Segmented } from "../ui";

type TWhisperView = "decide" | "bucket";

const VIEWS: { id: TWhisperView; label: string; path: string }[] = [
  { id: "decide", label: "정하자", path: "/decide" },
  { id: "bucket", label: "버킷리스트", path: "/decide/bucket" },
];

/** 소곤소곤 탭의 머리. 정하자와 버킷리스트를 오가는 버튼을 제목 아래에 두고, action은 그 줄 오른쪽에 둔다 */
export const WhisperHeader = ({ view, action }: { view: TWhisperView; action?: ReactNode }) => (
  <>
    <PageHeader hasActions>
      <h1 className="text-[1.3rem] font-bold whitespace-nowrap">소곤소곤</h1>
    </PageHeader>
    <div className="mb-3 flex items-center justify-between gap-2">
      <Segmented
        options={VIEWS}
        value={view}
        onChange={id => navigate(VIEWS.find(each => each.id === id)!.path, { replace: true })}
      />
      {action}
    </div>
  </>
);

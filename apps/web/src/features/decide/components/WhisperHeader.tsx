import { useEffect, type ReactNode } from "react";
import { navigate } from "@/app/router";
import { rememberWhisperView, WHISPER_PATHS, type TWhisperView } from "@/features/decide/whisperView";
import { PageHeader } from "@/shared/ui/PageHeader";
import { Segmented } from "@/shared/ui/ui";

const VIEWS: { id: TWhisperView; label: string }[] = [
  { id: "decide", label: "정하자" },
  { id: "bucket", label: "버킷리스트" },
];

/**
 * 소곤소곤 탭의 머리. 정하자와 버킷리스트를 오가는 버튼을 제목 아래에 두고, action은 그 줄 오른쪽에 둔다.
 * 보고 있는 화면을 기억해서 탭을 다시 누르면 그 화면부터 연다
 */
export const WhisperHeader = ({ view, action }: { view: TWhisperView; action?: ReactNode }) => {
  useEffect(() => rememberWhisperView(view), [view]);
  return (
    <>
      <PageHeader hasActions>
        <h1 className="text-[1.3rem] font-bold whitespace-nowrap">소곤소곤</h1>
      </PageHeader>
      <div className="mb-3 flex items-center justify-between gap-2">
        <Segmented options={VIEWS} value={view} onChange={id => navigate(WHISPER_PATHS[id], { replace: true })} />
        {action}
      </div>
    </>
  );
};

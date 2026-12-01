import { useEffect } from "react";
import { formatDayLabel } from "../dates";
import { markPatchNotesSeen, PATCH_NOTES } from "../patchNotes";
import { navigate } from "../router";
import { PageHeader } from "./PageHeader";
import { BackIcon } from "./ui";

// 패치노트는 푸터에서만 들어오므로 앞 화면이 있으면 그리로, 주소로 바로 열었으면 일상 기록으로 간다.
const goBack = () => (history.length > 1 ? history.back() : navigate("/"));

/** 지금까지 바뀐 것을 날짜별로 보여 준다 */
export const PatchNotes = ({ onOpenSettings }: { onOpenSettings: () => void }) => {
  // 주소로 바로 열어도 본 것으로 친다.
  useEffect(markPatchNotesSeen, []);
  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader onOpenSettings={onOpenSettings}>
        <h1 className="min-w-0">
          <button type="button" onClick={goBack} className="flex min-w-0 items-center gap-1 rounded-full py-1.5 pr-3 pl-1.5 text-muted hover:text-ink">
            <BackIcon />
            <span className="text-[1.2rem] font-bold text-ink">패치노트</span>
          </button>
        </h1>
      </PageHeader>
      <ol className="mt-2 flex flex-col gap-3">
        {PATCH_NOTES.map(note => (
          <li key={note.day} className="rounded-3xl border border-line bg-card p-4">
            <h2 className="font-bold">{formatDayLabel(note.day)}</h2>
            <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-[0.95rem] leading-relaxed break-keep marker:text-muted">
              {note.items.map(item => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </main>
  );
};

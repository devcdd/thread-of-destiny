import { useEffect } from "react";
import { formatDayLabel } from "../dates";
import { markPatchNotesSeen } from "../patchNotes";
import { usePatchNotes } from "../queries";
import { BackTitle, goBackOr, PageHeader } from "./PageHeader";

// 패치노트는 푸터에서만 들어와서 주소로 바로 열었으면 일상 기록으로 돌아간다.
const goBack = goBackOr("/");

/** 지금까지 바뀐 것을 날짜별로 보여 준다 */
export const PatchNotes = ({ onOpenSettings }: { onOpenSettings: () => void }) => {
  const notes = usePatchNotes();
  // 주소로 바로 열어도 본 것으로 친다.
  useEffect(() => {
    if (notes.data) markPatchNotesSeen(notes.data);
  }, [notes.data]);
  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader onOpenSettings={onOpenSettings}>
        <BackTitle title="패치노트" onBack={goBack} />
      </PageHeader>
      {notes.isPending && <p className="mt-2 text-muted">불러오는 중</p>}
      {notes.isError && <p className="mt-2 text-[0.9rem] text-thread">{notes.error.message}</p>}
      <ol className="mt-2 flex flex-col gap-3">
        {notes.data?.map(note => (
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

import { useEffect } from "react";
import { formatDayLabel } from "@/shared/lib/dates";
import { markPatchNotesSeen } from "@/features/patch-notes/patchNotes";
import { usePatchNotes } from "@/features/patch-notes/queries";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { LoadState } from "@/shared/ui/LoadState";

// 푸터와 설정에서 들어온다. 주소로 바로 열었으면 끄적끄적으로 돌아간다.
const goBack = goBackOr("/");

/** 지금까지 바뀐 것을 날짜별로 보여 준다 */
export const PatchNotes = () => {
  const notes = usePatchNotes();
  // 주소로 바로 열어도 본 것으로 친다.
  useEffect(() => {
    if (notes.data) markPatchNotesSeen(notes.data);
  }, [notes.data]);
  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader>
        <BackTitle title="패치노트" onBack={goBack} />
      </PageHeader>
      {!notes.data ? (
        <LoadState query={notes} />
      ) : notes.data.length === 0 ? (
        <p className="py-16 text-center text-muted">아직 패치노트가 없어요</p>
      ) : null}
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

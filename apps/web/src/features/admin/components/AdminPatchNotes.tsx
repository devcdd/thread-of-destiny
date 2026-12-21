import { useState } from "react";
import { type IPatchNote } from "@/features/patch-notes/api";
import { koreanToday } from "@/shared/lib/dates";
import { useDeletePatchNoteMutation, useSavePatchNoteMutation } from "@/features/admin/mutations";
import { usePatchNotes } from "@/features/patch-notes/queries";
import { AutoGrowTextarea } from "@/shared/ui/AutoGrowTextarea";
import { useToast } from "@/shared/ui/Toast";
import { Button, DateInput } from "@/shared/ui/ui";
import { ConfirmModal } from "./ConfirmModal";

/** 날짜마다 한 묶음이다. 같은 날짜로 저장하면 그날 내용을 통째로 바꾼다 */
export const AdminPatchNotes = () => {
  const notes = usePatchNotes();
  // undefined는 닫힘, null은 새로 쓰기, 날짜는 그날 고치기
  const [editing, setEditing] = useState<string | null>();
  const [deleting, setDeleting] = useState<string>();
  const toast = useToast();
  const deletePatchNote = useDeletePatchNoteMutation();

  if (notes.isPending) return <p className="text-muted">불러오는 중</p>;
  if (notes.isError) return <p className="text-[0.9rem] text-thread">{notes.error.message}</p>;
  return (
    <div className="flex flex-col gap-3">
      {editing === null ? (
        <PatchNoteEditor
          note={{ day: koreanToday(), items: [] }}
          existingDays={notes.data.map(note => note.day)}
          onDone={() => setEditing(undefined)}
        />
      ) : (
        <Button className="self-start" onClick={() => setEditing(null)}>
          새 패치노트
        </Button>
      )}
      {notes.data.map(note =>
        editing === note.day ? (
          <PatchNoteEditor
            key={note.day}
            note={note}
            existingDays={notes.data.map(other => other.day)}
            onDone={() => setEditing(undefined)}
          />
        ) : (
          <article key={note.day} className="rounded-2xl border border-line bg-card px-4 py-3">
            <div className="flex items-center gap-2">
              <h3 className="min-w-0 flex-1 font-bold tabular-nums">{note.day}</h3>
              <Button size="sm" onClick={() => setEditing(note.day)}>
                수정하기
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setDeleting(note.day)}>
                지우기
              </Button>
            </div>
            <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-[0.9rem] leading-relaxed break-keep marker:text-muted">
              {note.items.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          </article>
        ),
      )}
      {deleting && (
        <ConfirmModal
          title="패치노트 지우기"
          confirmLabel="지우기"
          onClose={() => setDeleting(undefined)}
          onConfirm={async () => {
            await deletePatchNote.mutateAsync(deleting);
            toast(`${deleting} 패치노트를 지웠어요`);
          }}
        >
          {deleting} 패치노트를 지웁니다. 사용자 화면에서도 바로 사라집니다.
        </ConfirmModal>
      )}
    </div>
  );
};

const PatchNoteEditor = ({
  note,
  existingDays,
  onDone,
}: {
  note: IPatchNote;
  existingDays: string[];
  onDone: () => void;
}) => {
  const toast = useToast();
  const isNew = note.items.length === 0;
  const [day, setDay] = useState(note.day);
  const [text, setText] = useState(note.items.join("\n"));
  const savePatchNote = useSavePatchNoteMutation();
  const isSaving = savePatchNote.isPending;
  const items = text.split("\n").filter(line => line.trim() !== "");
  // 다른 날짜의 패치노트 위에 저장하면 그날 내용이 사라져서 미리 알린다.
  const overwrites = day !== note.day && existingDays.includes(day);

  const save = () =>
    savePatchNote.mutate(
      { day, items, movedFrom: isNew ? undefined : note.day },
      {
        onSuccess: () => {
          toast(`${day} 패치노트를 저장했어요`);
          onDone();
        },
      },
    );

  return (
    <article className="rounded-2xl border border-ink/40 bg-card px-4 py-3">
      <label className="block text-[0.85rem] text-muted">
        날짜
        <DateInput value={day} onChange={event => setDay(event.target.value)} className="mt-1" />
      </label>
      {overwrites && <p className="mt-1 text-[0.8rem] text-thread">{day}에 이미 패치노트가 있어요. 저장하면 그날 내용을 이걸로 바꿉니다.</p>}
      <label className="mt-3 block text-[0.85rem] text-muted">
        바뀐 점 (한 줄에 하나)
        <AutoGrowTextarea
          value={text}
          maxRows={16}
          onChange={event => setText(event.target.value)}
          placeholder="사용자가 알아챌 만한 변화만 적어요"
          className="mt-1 block w-full resize-none rounded-xl border border-line bg-card px-4 py-3 text-[0.9rem] leading-relaxed text-ink outline-none placeholder:text-muted/70 focus:border-ink/40"
        />
      </label>
      {savePatchNote.error && <p className="mt-2 text-[0.85rem] text-thread">{savePatchNote.error.message}</p>}
      <div className="mt-3 flex justify-end gap-2">
        <Button onClick={onDone} disabled={isSaving}>
          취소
        </Button>
        <Button variant="primary" disabled={isSaving || items.length === 0 || !day} onClick={save}>
          {isSaving ? "저장하는 중" : "저장"}
        </Button>
      </div>
    </article>
  );
};

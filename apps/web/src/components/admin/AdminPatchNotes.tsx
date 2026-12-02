import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { adminDeletePatchNote, adminSavePatchNote, type IPatchNote } from "../../api";
import { koreanToday } from "../../dates";
import { queryKeys, usePatchNotes } from "../../queries";
import { AutoGrowTextarea } from "../AutoGrowTextarea";
import { useToast } from "../Toast";
import { Button, DateInput } from "../ui";
import { ConfirmModal } from "./ConfirmModal";

/** 날짜마다 한 묶음이다. 같은 날짜로 저장하면 그날 내용을 통째로 바꾼다 */
export const AdminPatchNotes = () => {
  const notes = usePatchNotes();
  // undefined는 닫힘, null은 새로 쓰기, 날짜는 그날 고치기
  const [editing, setEditing] = useState<string | null>();
  const [deleting, setDeleting] = useState<string>();
  const queryClient = useQueryClient();
  const toast = useToast();
  const refresh = () =>
    Promise.all([queryClient.invalidateQueries({ queryKey: queryKeys.patchNotes }), queryClient.invalidateQueries({ queryKey: queryKeys.admin })]);

  if (notes.isPending) return <p className="text-muted">불러오는 중</p>;
  if (notes.isError) return <p className="text-[0.9rem] text-thread">{notes.error.message}</p>;
  return (
    <div className="flex flex-col gap-3">
      {editing === null ? (
        <PatchNoteEditor
          note={{ day: koreanToday(), items: [] }}
          existingDays={notes.data.map(note => note.day)}
          onDone={() => setEditing(undefined)}
          onSaved={refresh}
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
            onSaved={refresh}
          />
        ) : (
          <article key={note.day} className="rounded-2xl border border-line bg-card px-4 py-3">
            <div className="flex items-center gap-2">
              <h3 className="min-w-0 flex-1 font-bold tabular-nums">{note.day}</h3>
              <Button size="sm" onClick={() => setEditing(note.day)}>
                고치기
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
            await adminDeletePatchNote(deleting);
            await refresh();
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
  onSaved,
}: {
  note: IPatchNote;
  existingDays: string[];
  onDone: () => void;
  onSaved: () => Promise<unknown>;
}) => {
  const toast = useToast();
  const isNew = note.items.length === 0;
  const [day, setDay] = useState(note.day);
  const [text, setText] = useState(note.items.join("\n"));
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string>();
  const items = text.split("\n").filter(line => line.trim() !== "");
  // 다른 날짜의 패치노트 위에 저장하면 그날 내용이 사라져서 미리 알린다.
  const overwrites = day !== note.day && existingDays.includes(day);

  const save = async () => {
    setIsSaving(true);
    setError(undefined);
    try {
      await adminSavePatchNote(day, items);
      // 날짜를 바꿨으면 예전 날짜의 묶음을 지워서 옮긴 것처럼 만든다.
      if (!isNew && day !== note.day) await adminDeletePatchNote(note.day);
      await onSaved();
      toast(`${day} 패치노트를 저장했어요`);
      onDone();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setIsSaving(false);
    }
  };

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
      {error && <p className="mt-2 text-[0.85rem] text-thread">{error}</p>}
      <div className="mt-3 flex justify-end gap-2">
        <Button onClick={onDone} disabled={isSaving}>
          취소
        </Button>
        <Button variant="primary" disabled={isSaving || items.length === 0 || !day} onClick={() => void save()}>
          {isSaving ? "저장하는 중" : "저장"}
        </Button>
      </div>
    </article>
  );
};

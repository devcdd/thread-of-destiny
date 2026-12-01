import { useState, type KeyboardEvent } from "react";
import { addComment, deleteComment, deletePhoto, saveEntry, updateComment, uploadPhoto, type IComment, type IEntry, type IPhoto, type IUser } from "../api";
import { tintOf } from "../colors";
import { formatTime, isFreeToWrite } from "../dates";
import { clearDraft, peekDraft, useDraft } from "../drafts";
import { haptic, type THaptic } from "../haptics";
import { AutoGrowTextarea } from "./AutoGrowTextarea";
import { IS_FINE_POINTER } from "../shell";
import { CountedTextarea } from "./CountedTextarea";
import { LikeButton } from "./LikeButton";
import { PhotoGrid, PhotoPicker, type IPhotoDraft } from "./Photos";
import { useToast } from "./Toast";
import { Avatar, Button, cx, Modal } from "./ui";

interface IEntryColumnProps {
  owner: IUser;
  color: string;
  isMine: boolean;
  /** 보고 있는 사람. 이 사람이 쓴 댓글만 고치고 지울 수 있다 */
  viewerId: string;
  entry: IEntry | null;
  day: string;
  today: string;
  /** 지난 날짜 쓰기 이용권 */
  passesLeft: number;
  nameOf: (userId: string) => { name: string; color: string };
  onChanged: () => void;
}

const TEXTAREA =
  "w-full resize-none rounded-2xl border border-line bg-paper/60 px-3 py-2.5 leading-relaxed outline-none placeholder:text-muted/70 focus:border-ink/40";

const EMPTY_DRAFT: IPhotoDraft = { add: [], remove: [] };

const Composer = ({
  draftKey,
  initial,
  photos = [],
  submitLabel,
  placeholder,
  onSubmit,
  onCancel,
}: {
  /** 쓰던 글을 브라우저에 남겨 둘 이름 */
  draftKey: string;
  initial: string;
  /** 고치는 글에 이미 붙은 사진 */
  photos?: IPhoto[];
  submitLabel: string;
  placeholder: string;
  onSubmit: (body: string, draft: IPhotoDraft) => Promise<void>;
  onCancel?: () => void;
}) => {
  const [body, setBody, clearBody] = useDraft(draftKey, initial);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string>();
  const submit = () => {
    setIsSaving(true);
    setError(undefined);
    onSubmit(body, draft)
      .then(clearBody)
      .catch(reason => setError(reason instanceof Error ? reason.message : String(reason)))
      .finally(() => setIsSaving(false));
  };
  return (
    <div className="flex flex-col gap-2">
      <CountedTextarea
        value={body}
        rows={6}
        placeholder={placeholder}
        onChange={event => setBody(event.target.value)}
        className={TEXTAREA}
      />
      <PhotoPicker existing={photos} draft={draft} onChange={setDraft} onError={setError} />
      {error && <p className="text-[0.85rem] text-thread">{error}</p>}
      <div className="flex justify-end gap-1">
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            취소
          </Button>
        )}
        <Button variant="primary" disabled={isSaving || !body.trim()} onClick={submit}>
          {isSaving ? (draft.add.length > 0 ? "사진 올리는 중" : "저장하는 중") : submitLabel}
        </Button>
      </div>
    </div>
  );
};

const COMMENT_INPUT =
  "min-h-9 min-w-0 flex-1 resize-none rounded-[1.125rem] border border-line bg-paper/60 px-3 py-[0.4rem] text-[0.9rem] leading-[1.4] outline-none placeholder:text-muted/70 focus:border-ink/40";
const COMMENT_ACTION = "text-[0.75rem] text-muted hover:text-ink disabled:opacity-40";

/** PC는 Enter로 보내고 Shift+Enter로 줄을 바꾼다. 휴대폰 키보드의 Enter는 줄바꿈으로 둔다 */
const isSubmitEnter = (event: KeyboardEvent) =>
  // 한글 조합 중의 Enter까지 받으면 마지막 글자가 한 번 더 들어가서 조합이 끝난 뒤에만 보낸다.
  event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && IS_FINE_POINTER;

// 서버 commentMaxRunes와 맞춘다.
const COMMENT_MAX_LENGTH = 500;

const CommentEditDialog = ({ comment, onClose, onSaved }: { comment: IComment; onClose: () => void; onSaved: () => void }) => {
  const toast = useToast();
  const [draft, setDraft] = useState(comment.body);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string>();
  const save = () => {
    if (!draft.trim() || isSaving) return;
    if (draft === comment.body) {
      onClose();
      return;
    }
    setIsSaving(true);
    setError(undefined);
    updateComment(comment.id, draft)
      .then(() => {
        toast("댓글을 수정했어요");
        onSaved();
        onClose();
      })
      .catch(reason => {
        haptic("error");
        setError(reason instanceof Error ? reason.message : String(reason));
      })
      .finally(() => setIsSaving(false));
  };
  return (
    <Modal label="댓글 수정" onClose={onClose}>
      <h2 className="mb-3 text-[1.1rem] font-bold">댓글 수정</h2>
      <form
        className="flex flex-col gap-3"
        onSubmit={event => {
          event.preventDefault();
          save();
        }}
      >
        <CountedTextarea
          autoFocus
          value={draft}
          rows={4}
          maxLength={COMMENT_MAX_LENGTH}
          onChange={event => setDraft(event.target.value)}
          onKeyDown={event => {
            if (!isSubmitEnter(event)) return;
            event.preventDefault();
            save();
          }}
          className={TEXTAREA}
        />
        {error && <p className="text-[0.85rem] text-thread">{error}</p>}
        <div className="flex justify-end gap-1">
          <Button variant="ghost" onClick={onClose}>
            취소
          </Button>
          <Button type="submit" variant="primary" disabled={isSaving || !draft.trim()}>
            {isSaving ? "저장하는 중" : "저장"}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

// 앱 웹뷰는 window.confirm 창을 띄우지 못해서 직접 그린다.
const CommentDeleteDialog = ({ comment, onClose, onDeleted }: { comment: IComment; onClose: () => void; onDeleted: () => void }) => {
  const toast = useToast();
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string>();
  const remove = () => {
    setIsDeleting(true);
    setError(undefined);
    deleteComment(comment.id)
      .then(() => {
        toast("댓글을 삭제했어요");
        onDeleted();
        onClose();
      })
      .catch(reason => {
        haptic("error");
        setError(reason instanceof Error ? reason.message : String(reason));
      })
      .finally(() => setIsDeleting(false));
  };
  return (
    <Modal label="댓글 삭제" onClose={onClose}>
      <h2 className="text-[1.1rem] font-bold">댓글을 삭제할까요?</h2>
      <p className="mt-1 text-[0.9rem] text-muted">삭제한 댓글은 되돌릴 수 없어요.</p>
      {error && <p className="mt-2 text-[0.85rem] text-thread">{error}</p>}
      <div className="mt-4 flex justify-end gap-1">
        <Button variant="ghost" onClick={onClose}>
          취소
        </Button>
        <Button variant="primary" disabled={isDeleting} onClick={remove} className="bg-thread hover:bg-thread/85 disabled:bg-thread/40">
          {isDeleting ? "삭제하는 중" : "삭제"}
        </Button>
      </div>
    </Modal>
  );
};

const CommentItem = ({ comment, isMine, nameOf, onChanged }: { comment: IComment; isMine: boolean; nameOf: IEntryColumnProps["nameOf"]; onChanged: () => void }) => {
  const author = nameOf(comment.authorId);
  const [dialog, setDialog] = useState<"edit" | "delete">();

  return (
    <li className="text-[0.9rem] leading-snug">
      <div className="flex items-end gap-2">
        <p className="min-w-0 flex-1">
          <span className="mr-1.5 font-bold" style={{ color: author.color }}>
            {author.name}
          </span>
          <span className="break-keep wrap-break-word whitespace-pre-wrap">{comment.body}</span>
        </p>
        {(comment.editedAt || isMine) && (
          <span className="flex shrink-0 items-center gap-1.5">
            {comment.editedAt && <span className="text-[0.75rem] text-muted">수정함</span>}
            {isMine && (
              <>
                <button type="button" onClick={() => setDialog("edit")} className={COMMENT_ACTION}>
                  수정
                </button>
                <button type="button" onClick={() => setDialog("delete")} className={COMMENT_ACTION}>
                  삭제
                </button>
              </>
            )}
          </span>
        )}
      </div>
      {dialog === "edit" && <CommentEditDialog comment={comment} onClose={() => setDialog(undefined)} onSaved={onChanged} />}
      {dialog === "delete" && <CommentDeleteDialog comment={comment} onClose={() => setDialog(undefined)} onDeleted={onChanged} />}
    </li>
  );
};

const Comments = ({
  entry,
  viewerId,
  nameOf,
  onChanged,
}: {
  entry: IEntry;
  viewerId: string;
  nameOf: IEntryColumnProps["nameOf"];
  onChanged: () => void;
}) => {
  const [body, setBody, clearBody] = useDraft(`comment.${entry.id}`);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string>();
  const toast = useToast();
  const send = () => {
    if (!body.trim()) return;
    setIsSending(true);
    setError(undefined);
    addComment(entry.id, body)
      .then(() => {
        setBody("");
        clearBody();
        toast("댓글을 남겼어요");
        onChanged();
      })
      .catch(reason => {
        haptic("error");
        setError(reason instanceof Error ? reason.message : String(reason));
      })
      .finally(() => setIsSending(false));
  };
  return (
    <div className="mt-3 border-t border-dashed border-line pt-3">
      {entry.comments.length > 0 && (
        <ul className="mb-2 flex flex-col gap-1.5">
          {entry.comments.map(comment => (
            <CommentItem key={comment.id} comment={comment} isMine={comment.authorId === viewerId} nameOf={nameOf} onChanged={onChanged} />
          ))}
        </ul>
      )}
      <form
        className="flex items-end gap-1.5"
        onSubmit={event => {
          event.preventDefault();
          send();
        }}
      >
        <AutoGrowTextarea
          value={body}
          maxLength={COMMENT_MAX_LENGTH}
          maxRows={3}
          placeholder="댓글"
          onChange={event => setBody(event.target.value)}
          onKeyDown={event => {
            if (!isSubmitEnter(event)) return;
            event.preventDefault();
            if (!isSending) send();
          }}
          className={COMMENT_INPUT}
        />
        <button
          type="submit"
          aria-label="댓글 등록"
          disabled={isSending || !body.trim()}
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-paper disabled:bg-ink/20"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden>
            <path d="M12 19V5M6 11l6-6 6 6" />
          </svg>
        </button>
      </form>
      {error && <p className="mt-1 text-[0.85rem] text-thread">{error}</p>}
    </div>
  );
};

/** 한 사람의 그날 기록. 내 칸이면 쓰기와 고치기를, 상대 칸이면 읽기만 한다. 댓글은 두 칸 모두 단다 */
export const EntryColumn = ({ owner, color, isMine, viewerId, entry, day, today, passesLeft, nameOf, onChanged }: IEntryColumnProps) => {
  // 고치던 글이 남아 있으면 고치기 화면을 다시 연다.
  const [isEditing, setIsEditing] = useState(() => Boolean(entry && peekDraft(`entry-edit.${entry.id}`, entry.body)));
  const [isUsingPass, setIsUsingPass] = useState(false);
  const toast = useToast();
  const isToday = day === today;

  const save = async (body: string, draft: IPhotoDraft) => {
    const saved = await saveEntry(day, body);
    let feel: THaptic = "success";
    let message = entry ? "고쳤어요" : isUsingPass ? "이용권을 써서 남겼어요" : isToday ? "오늘 이야기를 남겼어요" : "이 날 이야기를 남겼어요";
    // 글은 이미 저장했으니 사진이 실패해도 창을 닫고 무엇이 안 됐는지만 알린다.
    try {
      for (const photoId of draft.remove) await deletePhoto(saved.id, photoId);
      for (const file of draft.add) await uploadPhoto(saved.id, file);
    } catch (reason) {
      feel = "warning";
      message = `글은 남겼지만 사진을 올리지 못했어요. ${reason instanceof Error ? reason.message : String(reason)}`;
    }
    toast(message, feel);
    setIsEditing(false);
    setIsUsingPass(false);
    onChanged();
  };

  let content;
  if (entry && !isEditing) {
    content = (
      <>
        <p className="leading-relaxed break-keep wrap-break-word whitespace-pre-wrap">{entry.body}</p>
        <PhotoGrid photos={entry.photos} />
        <div className="mt-2 flex items-center justify-between text-[0.8rem] text-muted">
          <span>
            {formatTime(entry.createdAt)}
            {entry.updatedAt !== entry.createdAt && " · 수정함"}
          </span>
          <span className="flex items-center gap-3">
            {entry.editable && (
              <button type="button" onClick={() => setIsEditing(true)} className="hover:text-ink">
                고치기
              </button>
            )}
            <LikeButton entry={entry} canLike={!isMine} />
          </span>
        </div>
        <Comments entry={entry} viewerId={viewerId} nameOf={nameOf} onChanged={onChanged} />
      </>
    );
  } else if (entry && isEditing) {
    content = (
      <Composer
        draftKey={`entry-edit.${entry.id}`}
        initial={entry.body}
        photos={entry.photos}
        submitLabel="고치기"
        placeholder=""
        onSubmit={save}
        onCancel={() => {
          clearDraft(`entry-edit.${entry.id}`);
          setIsEditing(false);
        }}
      />
    );
  } else if (isMine && isToday) {
    content = <Composer draftKey={`entry.${day}`} initial="" submitLabel="남기기" placeholder="오늘 무슨 일이 있었어?" onSubmit={save} />;
  } else if (isMine && isFreeToWrite(day, today)) {
    content = (
      <>
        <p className="mb-2 text-[0.8rem] text-muted">어제와 그제는 이용권 없이 쓸 수 있어요</p>
        <Composer draftKey={`entry.${day}`} initial="" submitLabel="남기기" placeholder="이 날 있었던 일을 적어 봐" onSubmit={save} />
      </>
    );
  } else if (isMine && isUsingPass) {
    content = (
      <Composer
        draftKey={`entry.${day}`}
        initial=""
        submitLabel="이용권 쓰고 남기기"
        placeholder="이 날 있었던 일을 적어 봐"
        onSubmit={save}
        onCancel={() => setIsUsingPass(false)}
      />
    );
  } else if (isMine) {
    content = (
      <div className="flex flex-col items-center gap-3 py-6 text-center text-[0.9rem] text-muted">
        <p>이 날은 비어 있어요</p>
        {passesLeft > 0 ? (
          <Button onClick={() => setIsUsingPass(true)}>이용권으로 쓰기 ({passesLeft}장 남음)</Button>
        ) : (
          <p className="text-[0.8rem]">지난 날짜 쓰기 이용권이 없어요. 다음 달에 한 장 더 생겨요.</p>
        )}
      </div>
    );
  } else {
    content = (
      <p className="py-6 text-center text-[0.9rem] break-keep text-muted">{isToday ? "아직 오늘 이야기를 안 남겼어요" : isFreeToWrite(day, today) ? "아직 이 날 이야기를 안 남겼어요" : "이 날은 비어 있어요"}</p>
    );
  }

  return (
    <section className="flex min-w-0 flex-col gap-2">
      {/* 좁은 화면에서는 Diary의 나, 상대 탭이 이 머리를 대신한다. */}
      <header className="hidden items-center gap-2 px-1 sm:flex">
        <Avatar user={owner} color={color} size={30} />
        <span className="truncate font-bold" style={{ color }}>
          {owner.nickname}
        </span>
        {isMine && <span className="text-[0.8rem] text-muted">나</span>}
      </header>
      <div
        className={cx("rounded-3xl border bg-card p-3.5 shadow-sm shadow-ink/[0.03]", entry ? "border-line" : "border-dashed border-line")}
        style={entry ? { borderTopColor: color, borderTopWidth: 3, backgroundColor: tintOf(color) } : undefined}
      >
        {content}
      </div>
    </section>
  );
};

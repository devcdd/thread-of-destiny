import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  ApiError,
  addComment,
  addVoiceComment,
  deleteComment,
  deleteEntry,
  deleteEntryDraft,
  getDay,
  saveEntry,
  saveEntryDraft,
  updateComment,
  type IComment,
  type IDay,
  type IEntry,
  type IEntryDraft,
  type IEntryPhotoChange,
  type IPhoto,
  type IUser,
} from "../api";
import { inkOf, tintOf } from "../colors";
import { formatDateTime, formatRelativeTime, formatTime, formatWrittenAt, isFreeToWrite } from "../dates";
import { useDraftPhotos } from "../draftPhotos";
import { clearDraft, peekDraft, saveDraft, useDraft } from "../drafts";
import { haptic } from "../haptics";
import { navigate } from "../router";
import { AutoGrowTextarea } from "./AutoGrowTextarea";
import { IS_FINE_POINTER } from "../shell";
import { CommentLikeButton, useCommentLike, useDoubleTap } from "./CommentLikeButton";
import { CountedTextarea } from "./CountedTextarea";
import { LikeButton } from "./LikeButton";
import { queryKeys } from "../queries";
import { PhotoGrid, PhotoPicker } from "./Photos";
import { useToast } from "./Toast";
import { Avatar, Button, cx, Modal } from "./ui";
import { CAN_RECORD_VOICE } from "../voice";
import { MicIcon, VoiceComposer, VoicePlayer } from "./VoiceComment";

interface IEntryColumnProps {
  owner: IUser;
  color: string;
  isMine: boolean;
  /** 보고 있는 사람. 이 사람이 쓴 댓글만 고치고 지울 수 있다 */
  viewerId: string;
  entry: IEntry | null;
  /** 남기기 전에 임시저장한 내 글. 내 칸에만 준다 */
  myDraft?: IEntryDraft | null;
  /** 글에 붙이려고 미리 올려 둔 내 사진. 내 칸에만 준다 */
  myDraftPhotos?: IPhoto[];
  day: string;
  today: string;
  /** 지난 날짜 쓰기 이용권 */
  passesLeft: number;
  nameOf: (userId: string) => { name: string; color: string };
  onChanged: () => void;
}

const TEXTAREA =
  "w-full resize-none rounded-2xl border border-line bg-paper/60 px-3 py-2.5 leading-relaxed outline-none placeholder:text-muted/70 focus:border-ink/40";

const NO_PHOTOS: IPhoto[] = [];

// 작은 글자 버튼. 음수 여백으로 줄 높이는 두고 누르는 자리만 넓힌다.
const TEXT_BUTTON = "-my-2 px-1 py-2 hover:text-ink active:opacity-60";

const errorText = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));

// 앱 웹뷰는 window.confirm 창을 띄우지 못해서 직접 그린다.
const DeleteDialog = ({
  title,
  description,
  onDelete,
  onClose,
}: {
  title: string;
  description: string;
  onDelete: () => Promise<void>;
  onClose: () => void;
}) => {
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string>();
  const remove = () => {
    setIsDeleting(true);
    setError(undefined);
    onDelete()
      .then(onClose)
      .catch(reason => {
        haptic("error");
        setError(errorText(reason));
      })
      .finally(() => setIsDeleting(false));
  };
  return (
    <Modal label={title} onClose={onClose}>
      <h2 className="text-[1.1rem] font-bold">{title}</h2>
      <p className="mt-1 text-[0.9rem] break-keep text-muted">{description}</p>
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

const Composer = ({
  draftKey,
  day,
  initial,
  photos = NO_PHOTOS,
  draftPhotos,
  submitLabel,
  placeholder,
  onSubmit,
  onCancel,
  savedDraft = null,
  onSaveDraft,
  onDiscardDraft,
}: {
  /** 쓰던 글을 브라우저에 남겨 둘 이름 */
  draftKey: string;
  day: string;
  initial: string;
  /** 고치는 글에 이미 붙은 사진 */
  photos?: IPhoto[];
  /** 그날 미리 올려 둔 사진 */
  draftPhotos: IPhoto[];
  submitLabel: string;
  placeholder: string;
  onSubmit: (body: string, photos: IEntryPhotoChange) => Promise<void>;
  onCancel?: () => void;
  /** 서버에 임시저장해 둔 글. 이 기기에 남은 글이 더 나중 것이면 그쪽을 보여 준다 */
  savedDraft?: IEntryDraft | null;
  /** 주면 임시저장 버튼을 보여 준다. 사진은 고르는 대로 올라가서 따로 임시저장하지 않는다 */
  onSaveDraft?: (body: string) => Promise<IEntryDraft>;
  onDiscardDraft?: () => Promise<void>;
}) => {
  const [body, setBody, clearBody] = useDraft(draftKey, savedDraft?.body ?? initial, savedDraft ? Date.parse(savedDraft.savedAt) : undefined);
  const [removedPhotoIds, setRemovedPhotoIds] = useState<string[]>([]);
  const [saved, setSaved] = useState(savedDraft);
  // 화면을 열어 둔 사이 다른 기기에서 새로 임시저장한 글. 쓰던 게 없으면 바로 받고, 있으면 불러올지 묻는다.
  const [seenRemoteAt, setSeenRemoteAt] = useState(savedDraft?.savedAt);
  const [incoming, setIncoming] = useState<IEntryDraft>();
  if (savedDraft && savedDraft.savedAt !== seenRemoteAt) {
    setSeenRemoteAt(savedDraft.savedAt);
    if (body === savedDraft.body) {
      // 이 화면에서 임시저장한 글이 다시 들어온 것이라 안내 없이 저장 시각만 맞춘다.
      setSaved(savedDraft);
    } else if (!saved || Date.parse(savedDraft.savedAt) > Date.parse(saved.savedAt)) {
      const isUntouched = !body.trim() || body === (saved?.body ?? initial);
      if (isUntouched) {
        setBody(savedDraft.body);
        setSaved(savedDraft);
      } else {
        setIncoming(savedDraft);
      }
    }
  }
  const [isSaving, setIsSaving] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isDiscarding, setIsDiscarding] = useState(false);
  const [error, setError] = useState<string>();
  const toast = useToast();
  const draftPhotoState = useDraftPhotos(day, draftPhotos, setError);
  const isUploading = draftPhotoState.tiles.some(tile => tile.status === "uploading");
  const submit = () => {
    if (draftPhotoState.tiles.some(tile => tile.status === "failed")) {
      haptic("warning");
      setError("올리지 못한 사진이 있어요. 다시 올리거나 빼고 남겨 주세요.");
      return;
    }
    setIsSaving(true);
    setError(undefined);
    onSubmit(body, { removePhotoIds: removedPhotoIds, draftPhotoIds: draftPhotoState.tiles.flatMap(tile => (tile.photo ? [tile.photo.id] : [])) })
      .then(clearBody)
      .catch(reason => setError(errorText(reason)))
      .finally(() => setIsSaving(false));
  };
  const saveDraft = () => {
    if (!onSaveDraft) return;
    setIsSavingDraft(true);
    setError(undefined);
    onSaveDraft(body)
      .then(next => {
        setSaved(next);
        toast("임시저장했어요");
      })
      .catch(reason => {
        haptic("error");
        setError(errorText(reason));
      })
      .finally(() => setIsSavingDraft(false));
  };
  return (
    <div className="flex flex-col gap-2">
      <CountedTextarea
        aria-label="끄적끄적"
        value={body}
        rows={6}
        placeholder={placeholder}
        onChange={event => setBody(event.target.value)}
        className={TEXTAREA}
      />
      <PhotoPicker
        existing={photos}
        removedIds={removedPhotoIds}
        onRemoveExisting={photoId => setRemovedPhotoIds(current => [...current, photoId])}
        drafts={draftPhotoState}
        onError={setError}
      />
      {incoming && (
        <p className="flex flex-wrap items-center gap-x-2 rounded-xl bg-thread/10 px-3 py-2 text-[0.8rem] text-thread">
          <span>다른 기기에서 {formatTime(incoming.savedAt)}에 임시저장한 글이 있어요</span>
          <button
            type="button"
            className="-my-2 px-1 py-2 font-bold underline underline-offset-2 active:opacity-60"
            onClick={() => {
              setBody(incoming.body);
              setSaved(incoming);
              setIncoming(undefined);
            }}
          >
            불러오기
          </button>
        </p>
      )}
      {saved && (
        <p className="flex items-center gap-2 text-[0.8rem] text-muted">
          <span>{formatTime(saved.savedAt)}에 임시저장함</span>
          {onDiscardDraft && (
            <button type="button" onClick={() => setIsDiscarding(true)} className={TEXT_BUTTON}>
              지우기
            </button>
          )}
        </p>
      )}
      {error && <p className="text-[0.85rem] text-thread">{error}</p>}
      <div className="flex flex-wrap justify-end gap-1">
        {onCancel && (
          <Button
            variant="ghost"
            onClick={() => {
              // 임시저장이 없는 고치기 화면은 취소하면 쓰던 글을 버려서, 미리 올린 사진도 같이 버린다.
              if (!onSaveDraft && draftPhotoState.tiles.length > 0) {
                void deleteEntryDraft(day).catch(() => undefined);
                draftPhotoState.forget();
              }
              onCancel();
            }}
          >
            취소
          </Button>
        )}
        {onSaveDraft && (
          <Button variant="ghost" disabled={isSaving || isSavingDraft || !body.trim() || body.trim() === saved?.body} onClick={saveDraft}>
            {isSavingDraft ? "임시저장하는 중" : "임시저장"}
          </Button>
        )}
        <Button variant="primary" disabled={isSaving || isSavingDraft || isUploading || !body.trim()} onClick={submit}>
          {isUploading ? "사진 올리는 중" : isSaving ? "저장하는 중" : submitLabel}
        </Button>
      </div>
      {isDiscarding && onDiscardDraft && (
        <DeleteDialog
          title="임시저장한 글을 지울까요?"
          description="지금 쓰던 내용과 올려 둔 사진도 함께 비워져요."
          onClose={() => setIsDiscarding(false)}
          onDelete={() =>
            onDiscardDraft().then(() => {
              draftPhotoState.forget();
              setSaved(null);
              setBody("");
              toast("임시저장한 글을 지웠어요");
            })
          }
        />
      )}
    </div>
  );
};

const COMMENT_INPUT =
  "min-h-9 min-w-0 flex-1 resize-none rounded-[1.125rem] border border-line bg-paper/60 px-3 py-[0.4rem] text-[max(0.9rem,16px)] leading-[1.4] outline-none placeholder:text-muted/70 focus:border-ink/40";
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
    <Modal label="댓글 수정" onClose={onClose} dismissible={draft === comment.body}>
      <h2 className="mb-3 text-[1.1rem] font-bold">댓글 수정</h2>
      <form
        className="flex flex-col gap-3"
        onSubmit={event => {
          event.preventDefault();
          save();
        }}
      >
        <CountedTextarea
          aria-label="댓글"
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

const MoreIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="size-[18px]" aria-hidden>
    <circle cx="5" cy="12" r="1.6" />
    <circle cx="12" cy="12" r="1.6" />
    <circle cx="19" cy="12" r="1.6" />
  </svg>
);

const MENU_ITEM = "px-4 py-2 text-left text-[0.9rem] hover:bg-ink/5";

/** 내 댓글의 수정과 삭제를 묶은 메뉴. 밖을 누르거나 Esc를 누르면 닫힌다 */
const CommentMenu = ({ onEdit, onDelete }: { onEdit?: () => void; onDelete: () => void }) => {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen]);
  const pick = (action: () => void) => () => {
    setIsOpen(false);
    action();
  };
  return (
    // 버튼은 누르기 쉽게 32px로 두고, 음수 여백으로 이름 줄 높이 안에 맞춘다.
    <div ref={ref} className="relative -my-1.5 -ml-1 shrink-0">
      <button
        type="button"
        aria-label="댓글 메뉴"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(open => !open)}
        className="flex size-8 items-center justify-center rounded-full text-muted hover:bg-ink/5 hover:text-ink active:opacity-60"
      >
        <MoreIcon />
      </button>
      {isOpen && (
        <div role="menu" className="absolute top-full left-0 z-20 mt-1 flex w-28 flex-col rounded-2xl border border-line bg-card py-1 shadow-lg shadow-ink/5">
          {onEdit && (
            <button type="button" role="menuitem" onClick={pick(onEdit)} className={MENU_ITEM}>
              수정
            </button>
          )}
          <button type="button" role="menuitem" onClick={pick(onDelete)} className={cx(MENU_ITEM, "text-thread")}>
            삭제
          </button>
        </div>
      )}
    </div>
  );
};

export const commentElementId = (id: string) => `comment-${id}`;

const CommentItem = ({ comment, isMine, nameOf, onChanged }: { comment: IComment; isMine: boolean; nameOf: IEntryColumnProps["nameOf"]; onChanged: () => void }) => {
  const author = nameOf(comment.authorId);
  const [dialog, setDialog] = useState<"edit" | "delete">();
  const toast = useToast();
  const like = useCommentLike(comment);
  const doubleTap = useDoubleTap(like.like);

  return (
    <li id={commentElementId(comment.id)} className="text-[0.9rem] leading-snug">
      {/* 상대 댓글은 두 번 톡톡 쳐도 하트가 켜진다. 끄는 것은 하트 버튼으로만 한다. */}
      <div className={cx("flex items-start gap-2", !isMine && "touch-manipulation")} {...(!isMine && doubleTap)}>
        <div className="min-w-0 flex-1">
          <div className="flex items-center text-[0.75rem] text-muted">
            <p className="min-w-0">
              <span className="text-[0.9rem] font-bold" style={{ color: inkOf(author.color) }}>
                {author.name}
              </span>
              {" · "}
              <time dateTime={comment.createdAt} title={formatDateTime(comment.createdAt)}>
                {formatRelativeTime(comment.createdAt)}
              </time>
              {comment.editedAt && " · 수정됨"}
            </p>
            {isMine && <CommentMenu onEdit={comment.voice ? undefined : () => setDialog("edit")} onDelete={() => setDialog("delete")} />}
          </div>
          {comment.voice ? (
            <VoicePlayer
              url={comment.voice.url}
              durationMs={comment.voice.durationMs}
              wave={comment.voice.wave}
              color={inkOf(author.color)}
              className="mt-1 max-w-64"
            />
          ) : (
            <p className="mt-0.5 break-keep wrap-break-word whitespace-pre-wrap">{comment.body}</p>
          )}
        </div>
        <CommentLikeButton like={like} canLike={!isMine} />
      </div>
      {dialog === "edit" && <CommentEditDialog comment={comment} onClose={() => setDialog(undefined)} onSaved={onChanged} />}
      {dialog === "delete" && (
        <DeleteDialog
          title="댓글을 삭제할까요?"
          description="삭제한 댓글은 되돌릴 수 없어요."
          onClose={() => setDialog(undefined)}
          onDelete={() =>
            deleteComment(comment.id).then(() => {
              toast("댓글을 삭제했어요");
              onChanged();
            })
          }
        />
      )}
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
  const [isRecording, setIsRecording] = useState(false);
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
        <ul className="mb-3 flex flex-col gap-2.5">
          {entry.comments.map(comment => (
            <CommentItem key={comment.id} comment={comment} isMine={comment.authorId === viewerId} nameOf={nameOf} onChanged={onChanged} />
          ))}
        </ul>
      )}
      {isRecording ? (
        <VoiceComposer
          onCancel={() => setIsRecording(false)}
          onSend={recording =>
            addVoiceComment(entry.id, recording.blob, recording.durationMs, recording.wave).then(() => {
              setIsRecording(false);
              toast("음성 댓글을 남겼어요");
              onChanged();
            })
          }
        />
      ) : (
        <form
          className="flex items-end gap-1.5"
          onSubmit={event => {
            event.preventDefault();
            send();
          }}
        >
          <AutoGrowTextarea
            aria-label="댓글"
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
          {CAN_RECORD_VOICE && !body.trim() ? (
            <button
              type="button"
              aria-label="음성 댓글 녹음"
              disabled={isSending}
              onClick={() => {
                setError(undefined);
                setIsRecording(true);
              }}
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-paper enabled:active:opacity-60 disabled:bg-ink/20"
            >
              <MicIcon />
            </button>
          ) : (
            <button
              type="submit"
              aria-label="댓글 등록"
              disabled={isSending || !body.trim()}
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-paper enabled:active:opacity-60 disabled:bg-ink/20"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden>
                <path d="M12 19V5M6 11l6-6 6 6" />
              </svg>
            </button>
          )}
        </form>
      )}
      {error && <p className="mt-1 text-[0.85rem] text-thread">{error}</p>}
    </div>
  );
};

/** 한 사람의 그날 기록. 내 칸이면 쓰기와 고치기를, 상대 칸이면 읽기만 한다. 댓글은 두 칸 모두 단다 */
export const EntryColumn = ({
  owner,
  color,
  isMine,
  viewerId,
  entry,
  myDraft = null,
  myDraftPhotos = NO_PHOTOS,
  day,
  today,
  passesLeft,
  nameOf,
  onChanged,
}: IEntryColumnProps) => {
  // 고치던 글이나 고치면서 올려 둔 사진이 남아 있으면 고치기 화면을 다시 연다. 이제 고칠 수 없는 글이면 그 초안은 버린다.
  const [isEditing, setIsEditing] = useState(() => {
    if (!entry) return false;
    const key = `entry-edit.${entry.id}`;
    if (!entry.editable) {
      clearDraft(key);
      return false;
    }
    return Boolean(peekDraft(key, entry.body)) || myDraftPhotos.length > 0;
  });
  // 이용권이 드는 날에 임시저장한 글이나 올려 둔 사진이 있으면 쓰던 화면을 바로 연다.
  const [isUsingPass, setIsUsingPass] = useState(() =>
    Boolean(isMine && !entry && (myDraft || myDraftPhotos.length > 0) && !isFreeToWrite(day, today)),
  );
  const [isDeleting, setIsDeleting] = useState(false);
  const toast = useToast();
  const queryClient = useQueryClient();
  const isToday = day === today;

  /** 다른 기기에서 먼저 쓰거나 고친 글과 부딪혔을 때. 다시 불러오되 쓰던 글은 고치기 초안으로 남긴다 */
  const recoverConflict = async (body: string) => {
    const fresh = (await getDay(day)).mine;
    if (fresh) {
      saveDraft(`entry-edit.${fresh.id}`, body);
      setIsEditing(true);
    }
    setIsUsingPass(false);
    toast(
      fresh ? "다른 기기에서 먼저 남긴 글을 불러왔어요. 쓰던 글은 고치기 화면에 남겨 두었어요" : "다른 기기에서 글이 지워졌어요",
      "warning",
    );
    onChanged();
  };

  const save = async (body: string, photos: IEntryPhotoChange) => {
    let saved;
    try {
      saved = await saveEntry(day, body, entry ? { baseUpdatedAt: entry.updatedAt } : { create: true, clientToday: today }, photos);
    } catch (reason) {
      // 화면을 켜 둔 채 자정이 지났다. 오늘과 그날 글을 다시 받고, 쓰던 글은 그대로 둔 채 서버 문구를 보여 준다.
      // 422는 붙이려던 사진이 맞지 않는 경우라 같이 다시 받는다.
      if (reason instanceof ApiError && (reason.status === 412 || reason.status === 422)) onChanged();
      if (!(reason instanceof ApiError && reason.status === 409)) throw reason;
      await recoverConflict(body);
      throw reason;
    }
    // 붙인 사진은 이제 글의 사진이다. 다시 받기 전에 고치기를 열어도 올려 둔 사진으로 또 보이지 않게 캐시에서 뺀다.
    queryClient.setQueryData<IDay>(queryKeys.day(day), old =>
      old ? { ...old, myDraftPhotos: (old.myDraftPhotos ?? []).filter(photo => !photos.draftPhotoIds.includes(photo.id)) } : old,
    );
    let message = entry ? "고쳤어요" : saved.late ? "이용권을 써서 남겼어요" : isToday ? "오늘 이야기를 남겼어요" : "이 날 이야기를 남겼어요";
    if (saved.pointsEarned) {
      message += saved.feverTitle
        ? `. ${saved.feverTitle} 피버타임이라 실타래 ${saved.pointsEarned}개를 받았어요`
        : `. 실타래 ${saved.pointsEarned}개를 받았어요`;
    }
    toast(message);
    setIsEditing(false);
    setIsUsingPass(false);
    onChanged();
  };

  const draftProps = {
    savedDraft: myDraft,
    // 탭을 옮겼다 돌아와도 방금 임시저장한 글을 다른 기기의 것으로 보지 않게 캐시에도 넣는다.
    onSaveDraft: (body: string) =>
      saveEntryDraft(day, body).then(next => {
        queryClient.setQueryData<IDay>(queryKeys.day(day), old => (old ? { ...old, myDraft: next } : old));
        return next;
      }),
    onDiscardDraft: () => deleteEntryDraft(day).then(onChanged),
  };

  let content;
  if (entry && !isEditing) {
    content = (
      <>
        <p className="leading-relaxed break-keep wrap-break-word whitespace-pre-wrap">{entry.body}</p>
        <PhotoGrid photos={entry.photos} />
        <div className="mt-2 flex items-center justify-between gap-3 text-[0.8rem] text-muted">
          <span>
            <time dateTime={entry.createdAt} className="whitespace-nowrap">
              {formatWrittenAt(entry.createdAt)}
            </time>
            {entry.updatedAt !== entry.createdAt && (
              <>
                {" "}
                <span className="whitespace-nowrap">· 수정됨</span>
              </>
            )}
          </span>
          <span className="flex shrink-0 items-center gap-3">
            {entry.editable && (
              <>
                <button type="button" onClick={() => setIsEditing(true)} className={TEXT_BUTTON}>
                  고치기
                </button>
                <button type="button" onClick={() => setIsDeleting(true)} className={TEXT_BUTTON}>
                  삭제
                </button>
              </>
            )}
            <LikeButton entry={entry} canLike={!isMine} />
          </span>
        </div>
        <Comments entry={entry} viewerId={viewerId} nameOf={nameOf} onChanged={onChanged} />
        {isDeleting && (
          <DeleteDialog
            title="이 날 글을 삭제할까요?"
            description={`댓글과 사진도 함께 지워지고 되돌릴 수 없어요.${entry.late ? " 쓴 이용권은 돌아와요." : ""}`}
            onClose={() => setIsDeleting(false)}
            onDelete={() =>
              deleteEntry(day).then(() => {
                clearDraft(`entry-edit.${entry.id}`);
                toast("글을 삭제했어요");
                onChanged();
              })
            }
          />
        )}
      </>
    );
  } else if (entry && isEditing) {
    content = (
      <Composer
        draftKey={`entry-edit.${entry.id}`}
        day={day}
        initial={entry.body}
        photos={entry.photos}
        draftPhotos={myDraftPhotos}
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
    content = <Composer draftKey={`entry.${day}`} day={day} draftPhotos={myDraftPhotos} initial="" submitLabel="남기기" placeholder="오늘 무슨 일이 있었어?" onSubmit={save} {...draftProps} />;
  } else if (isMine && isFreeToWrite(day, today)) {
    content = (
      <>
        <p className="mb-2 text-[0.8rem] text-muted">어제와 그제는 이용권 없이 쓸 수 있어요</p>
        <Composer draftKey={`entry.${day}`} day={day} draftPhotos={myDraftPhotos} initial="" submitLabel="남기기" placeholder="이 날 있었던 일을 적어 봐" onSubmit={save} {...draftProps} />
      </>
    );
  } else if (isMine && isUsingPass) {
    content = (
      <Composer
        draftKey={`entry.${day}`}
        day={day}
        draftPhotos={myDraftPhotos}
        initial=""
        submitLabel="이용권 쓰고 남기기"
        placeholder="이 날 있었던 일을 적어 봐"
        onSubmit={save}
        onCancel={() => setIsUsingPass(false)}
        {...draftProps}
      />
    );
  } else if (isMine) {
    content = (
      <div className="flex flex-col items-center gap-3 py-6 text-center text-[0.9rem] text-muted">
        <p>이 날은 비어 있어요</p>
        {passesLeft > 0 ? (
          <Button onClick={() => setIsUsingPass(true)}>이용권으로 쓰기 ({passesLeft}장 남음)</Button>
        ) : (
          <>
            <p className="text-[0.8rem] break-keep">지난 날짜 쓰기 이용권이 없어요. 다음 달에 한 장 더 생기고, 실타래로 살 수도 있어요.</p>
            <Button size="sm" onClick={() => navigate("/gifts")}>
              실타래로 이용권 사기
            </Button>
          </>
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
        <span className="truncate font-bold" style={{ color: inkOf(color) }}>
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

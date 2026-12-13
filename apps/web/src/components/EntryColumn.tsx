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
import { clearDraft, peekDraft, pickDraft, saveDraft, useDraft } from "../drafts";
import { haptic } from "../haptics";
import { decodeRich, EMPTY_RICH, encodeRich, type IRichText } from "../richText";
import { navigate } from "../router";
import { AutoGrowTextarea } from "./AutoGrowTextarea";
import { IS_FINE_POINTER } from "../shell";
import { CommentLikeButton, useCommentLike, useDoubleTap } from "./CommentLikeButton";
import { ConfirmDialog } from "./ConfirmDialog";
import { CountedTextarea } from "./CountedTextarea";
import { EntryEditor } from "./EntryEditor";
import { LikeButton } from "./LikeButton";
import { queryKeys } from "../queries";
import { PhotoGrid } from "./Photos";
import { RichText } from "./RichText";
import { useToast } from "./Toast";
import { Avatar, Button, cx, Modal, useIsOverlayOpen } from "./ui";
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
  /** 위젯처럼 글쓰기로 바로 들어왔을 때. 쓸 수 있는 날이고 아직 안 썼으면 에디터를 연다 */
  openEditor?: boolean;
  onEditorOpened?: () => void;
}

const TEXTAREA =
  "w-full resize-none rounded-2xl border border-line bg-paper/60 px-3 py-2.5 leading-relaxed outline-none placeholder:text-muted/70 focus:border-ink/40";

const NO_PHOTOS: IPhoto[] = [];

// 작은 글자 버튼. 음수 여백으로 줄 높이는 두고 누르는 자리만 넓힌다.
const TEXT_BUTTON = "-my-2 px-1 py-2 hover:text-ink active:opacity-60";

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
        <ConfirmDialog
          title="댓글을 삭제할까요?"
          description="삭제한 댓글은 되돌릴 수 없어요."
          confirmLabel="삭제"
          workingLabel="삭제하는 중"
          onClose={() => setDialog(undefined)}
          onConfirm={() =>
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
  openEditor = false,
  onEditorOpened,
}: IEntryColumnProps) => {
  const [editor, setEditor] = useState<"new" | "edit">();
  const [isDeleting, setIsDeleting] = useState(false);
  const toast = useToast();
  const queryClient = useQueryClient();
  const isToday = day === today;
  const isFree = isToday || isFreeToWrite(day, today);
  const entryText: IRichText | undefined = entry ? { body: entry.body, marks: entry.marks ?? [] } : undefined;
  const editKey = entry ? `entry-edit.${entry.id}` : undefined;
  // 이제 고칠 수 없는 글이면 고치던 초안은 버린다.
  if (entry && editKey && !entry.editable) clearDraft(editKey);
  // 고치던 글이나 고치면서 올려 둔 사진이 남아 있으면 이어서 고칠 수 있게 알린다.
  const hasEditDraft = Boolean(entry?.editable && editKey && entryText && (peekDraft(editKey, encodeRich(entryText)) || myDraftPhotos.length > 0));
  // 남기기 전에 쓰던 글. 이 기기에 남은 것과 서버에 임시저장한 것 가운데 나중 것이다.
  const draftText =
    isMine && !entry
      ? decodeRich(
          pickDraft(`entry.${day}`, myDraft ? encodeRich({ body: myDraft.body, marks: myDraft.marks ?? [] }) : "", myDraft ? Date.parse(myDraft.savedAt) : undefined),
        )
      : EMPTY_RICH;
  const hasDraft = Boolean(draftText.body.trim()) || (isMine && !entry && myDraftPhotos.length > 0);

  const canWriteNow = isMine && !entry && isFree;
  // 출석 보상처럼 앱을 열 때 뜬 팝업이 있으면 닫힐 때까지 기다렸다가 연다.
  const isOverlayShown = useIsOverlayOpen();
  useEffect(() => {
    if (!openEditor || isOverlayShown) return;
    onEditorOpened?.();
    if (canWriteNow) setEditor("new");
  }, [openEditor, isOverlayShown]);

  /** 다른 기기에서 먼저 쓰거나 고친 글과 부딪혔을 때. 다시 불러오되 쓰던 글은 고치기 초안으로 남긴다 */
  const recoverConflict = async (text: IRichText) => {
    const fresh = (await getDay(day)).mine;
    if (fresh) saveDraft(`entry-edit.${fresh.id}`, encodeRich(text));
    setEditor(fresh ? "edit" : undefined);
    toast(
      fresh ? "다른 기기에서 먼저 남긴 글을 불러왔어요. 쓰던 글은 고치기 화면에 남겨 두었어요" : "다른 기기에서 글이 지워졌어요",
      "warning",
    );
    onChanged();
  };

  const save = async (text: IRichText, photos: IEntryPhotoChange) => {
    let saved;
    try {
      saved = await saveEntry(day, text, entry ? { baseUpdatedAt: entry.updatedAt } : { create: true, clientToday: today }, photos);
    } catch (reason) {
      // 화면을 켜 둔 채 자정이 지났다. 오늘과 그날 글을 다시 받고, 쓰던 글은 그대로 둔 채 서버 문구를 보여 준다.
      // 422는 붙이려던 사진이 맞지 않는 경우라 같이 다시 받는다.
      if (reason instanceof ApiError && (reason.status === 412 || reason.status === 422)) onChanged();
      if (!(reason instanceof ApiError && reason.status === 409)) throw reason;
      await recoverConflict(text);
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
    setEditor(undefined);
    onChanged();
  };

  const placeholder = isToday ? "오늘 무슨 일이 있었어?" : "이 날 있었던 일을 적어 봐";
  // 눌러서 에디터를 여는 자리. 쓰던 글이 있으면 앞부분을 보여 준다.
  const writeCard = (
    <button
      type="button"
      onClick={() => setEditor("new")}
      className="flex min-h-28 w-full flex-col gap-2 rounded-2xl border border-line bg-paper/60 px-3 py-2.5 text-left hover:border-ink/40 active:opacity-70"
    >
      {draftText.body.trim() ? (
        <RichText as="span" {...draftText} className="line-clamp-4 leading-relaxed break-keep wrap-break-word whitespace-pre-wrap" />
      ) : (
        <span className="leading-relaxed text-muted/70">{placeholder}</span>
      )}
      <span className="mt-auto flex w-full flex-wrap items-center justify-end gap-x-2 text-[0.8rem] text-muted">
        {myDraft && <span>{formatTime(myDraft.savedAt)}에 임시저장함</span>}
        {myDraftPhotos.length > 0 && <span>사진 {myDraftPhotos.length}장</span>}
        <span className="font-bold text-ink">{hasDraft ? (isFree ? "이어 쓰기" : "이용권으로 이어 쓰기") : "글쓰기"}</span>
      </span>
    </button>
  );

  let content;
  if (entry && entryText) {
    content = (
      <>
        <RichText {...entryText} className="leading-relaxed break-keep wrap-break-word whitespace-pre-wrap" />
        <PhotoGrid photos={entry.photos} />
        {hasEditDraft && (
          <p className="mt-2 flex flex-wrap items-center gap-x-2 rounded-xl bg-thread/10 px-3 py-2 text-[0.8rem] text-thread">
            <span>고치던 내용이 남아 있어요</span>
            <button type="button" className="-my-2 px-1 py-2 font-bold underline underline-offset-2 active:opacity-60" onClick={() => setEditor("edit")}>
              이어 고치기
            </button>
          </p>
        )}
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
                <button type="button" onClick={() => setEditor("edit")} className={TEXT_BUTTON}>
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
          <ConfirmDialog
            title="이 날 글을 삭제할까요?"
            description={`댓글과 사진도 함께 지워지고 되돌릴 수 없어요.${entry.late ? " 쓴 이용권은 돌아와요." : ""}`}
            confirmLabel="삭제"
            workingLabel="삭제하는 중"
            onClose={() => setIsDeleting(false)}
            onConfirm={() =>
              deleteEntry(day).then(() => {
                clearDraft(`entry-edit.${entry.id}`);
                toast("글을 삭제했어요");
                onChanged();
              })
            }
          />
        )}
        {editor === "edit" && entry.editable && editKey && (
          <EntryEditor
            draftKey={editKey}
            day={day}
            today={today}
            initial={entryText}
            photos={entry.photos}
            draftPhotos={myDraftPhotos}
            submitLabel="고치기"
            placeholder=""
            onSubmit={save}
            onClose={() => setEditor(undefined)}
          />
        )}
      </>
    );
  } else if (isMine && (isFree || hasDraft)) {
    content = (
      <>
        {!isToday && isFree && <p className="mb-2 text-[0.8rem] text-muted">어제와 그제는 이용권 없이 쓸 수 있어요</p>}
        {writeCard}
      </>
    );
  } else if (isMine) {
    content = (
      <div className="flex flex-col items-center gap-3 py-6 text-center text-[0.9rem] text-muted">
        <p>이 날은 비어 있어요</p>
        {passesLeft > 0 ? (
          <Button onClick={() => setEditor("new")}>이용권으로 쓰기 ({passesLeft}장 남음)</Button>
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
      {editor === "new" && isMine && !entry && (
        <EntryEditor
          draftKey={`entry.${day}`}
          day={day}
          today={today}
          initial={EMPTY_RICH}
          draftPhotos={myDraftPhotos}
          submitLabel={isFree ? "남기기" : "이용권 쓰고 남기기"}
          placeholder={placeholder}
          onSubmit={save}
          onClose={() => setEditor(undefined)}
          savedDraft={myDraft}
          // 탭을 옮겼다 돌아와도 방금 임시저장한 글을 다른 기기의 것으로 보지 않게 캐시에도 넣는다.
          onSaveDraft={text =>
            saveEntryDraft(day, text).then(next => {
              queryClient.setQueryData<IDay>(queryKeys.day(day), old => (old ? { ...old, myDraft: next } : old));
              return next;
            })
          }
          onDiscardDraft={() => deleteEntryDraft(day).then(onChanged)}
        />
      )}
    </section>
  );
};

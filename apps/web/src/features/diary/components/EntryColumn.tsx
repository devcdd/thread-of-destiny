import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { useQuietNote } from "@/features/account/useQuietNote";
import { answeredOnlyNote } from "@/features/diary/answerMarks";
import { ApiError } from "@/shared/api/client";
import { type IComment, type IEntry, type IEntryDraft, type IEntryPhotoChange, type IPhoto } from "@/features/diary/api";
import { deleteEntryNote } from "@/features/diary/deleteEntryNote";
import { asidesBeside, editEntryKey, newEntryKey, pickEntryText, remoteOfDraft, setAsideDraft, useAsides, type IAsideText } from "@/features/diary/entryDrafts";
import { type IUser } from "@/shared/api/types";
import { pageInkOf } from "@/shared/lib/colors";
import { formatDateTime, formatRelativeTime, formatTime, formatWrittenAt, isFreeToWrite } from "@/shared/lib/dates";
import { clearDraft, peekDraft, saveDraft, useDraft } from "@/shared/lib/drafts";
import { haptic } from "@/shared/lib/haptics";
import { copyText } from "@/shared/lib/nativeApp";
import { decodeRich, EMPTY_RICH, encodeRich, type IRichText } from "@/features/diary/richText";
import { AsideNotice } from "./AsideNotice";
import { DraftNotice } from "./DraftNotice";
import { AutoGrowTextarea } from "@/shared/ui/AutoGrowTextarea";
import { IS_FINE_POINTER } from "@/shared/lib/shell";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { CountedTextarea } from "@/shared/ui/CountedTextarea";
import { EntryEditor } from "./EntryEditor";
import { PastDayPassBuyModal } from "@/features/gifts/components/PassShop";
import { HeartToggle, useDoubleTap, useHeartToggle } from "./HeartToggle";
import { LikeButton } from "./LikeButton";
import {
  useAddCommentMutation,
  useAddVoiceCommentMutation,
  useDeleteCommentMutation,
  useDeleteEntryDraftMutation,
  useDeleteEntryMutation,
  useSaveEntryDraftMutation,
  useSaveEntryMutation,
  useSetCommentLikeMutation,
  useUpdateCommentMutation,
} from "@/features/diary/mutations";
import { EntryPhotos } from "./Photos";
import { RichText } from "./RichText";
import { useToast } from "@/shared/ui/Toast";
import { Avatar, Button, cx, INK_BUTTON_OFF, Modal, PokeIcon, TAP_AREA, TAP_AREA_Y, useIsOverlayOpen } from "@/shared/ui/ui";
import { CAN_RECORD_VOICE } from "@/features/diary/voice";
import { unsentVoiceKey, useUnsentVoice } from "@/features/diary/voiceDrafts";
import { MicIcon, VoiceComposer, VoicePlayer } from "./VoiceComment";
import { useDismiss } from "@/shared/hooks/useDismiss";

interface IEntryColumnProps {
  owner: IUser;
  color: string;
  isMine: boolean;
  /** 이 기기에서 아직 열지 않은 글인지. 상대 칸에만 준다 */
  isNew?: boolean;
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
  /** 다른 기기에서 먼저 쓰거나 지운 글과 부딪혀 그날 글을 다시 받아야 할 때 */
  onChanged: () => Promise<unknown>;
  /** 위젯처럼 글쓰기로 바로 들어왔을 때. 쓸 수 있는 날이고 아직 안 썼으면 에디터를 연다 */
  openEditor?: boolean;
  onEditorOpened?: () => void;
  /** owner가 그날 오늘의 질문에 답했는지. 상대 칸에만 준다 */
  hasAnswer?: boolean;
  /** 그날의 답 창을 연다 */
  onOpenAnswers?: () => void;
  /** 콕 찌르기 창을 연다. 오늘 상대 칸에만 준다 */
  onPoke?: () => void;
}

const TEXTAREA =
  "w-full resize-none rounded-2xl border border-line bg-paper/60 px-3 py-2.5 leading-relaxed outline-none placeholder:text-muted/70 focus:border-ink/40";

const NO_PHOTOS: IPhoto[] = [];

// 작은 글자 버튼. 음수 여백으로 줄 높이는 두고 누르는 자리만 넓힌다.
const TEXT_BUTTON = cx("-my-2 px-1 py-2 hover:text-ink active:opacity-60", TAP_AREA_Y);

const COMMENT_INPUT =
  "min-h-9 min-w-0 flex-1 resize-none rounded-[1.125rem] border border-line bg-card/70 px-3 py-[0.4rem] text-[max(0.9rem,16px)] leading-[1.4] outline-none placeholder:text-muted/70 focus:border-ink/40";
/** PC는 Enter로 보내고 Shift+Enter로 줄을 바꾼다. 휴대폰 키보드의 Enter는 줄바꿈으로 둔다 */
const isSubmitEnter = (event: KeyboardEvent) =>
  // 한글 조합 중의 Enter까지 받으면 마지막 글자가 한 번 더 들어가서 조합이 끝난 뒤에만 보낸다.
  event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && IS_FINE_POINTER;

const COMMENT_SEND_BUTTON = cx(
  "flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-paper enabled:active:opacity-60",
  INK_BUTTON_OFF,
  TAP_AREA_Y,
);

// 서버 commentMaxRunes와 맞춘다.
const COMMENT_MAX_LENGTH = 500;

const CommentEditDialog = ({ comment, day, onClose }: { comment: IComment; day: string; onClose: () => void }) => {
  const toast = useToast();
  const [draft, setDraft] = useState(comment.body);
  const update = useUpdateCommentMutation(day);
  const isSaving = update.isPending;
  const error = update.error?.message;
  const save = () => {
    if (!draft.trim() || isSaving) return;
    if (draft === comment.body) {
      onClose();
      return;
    }
    update.mutate(
      { id: comment.id, body: draft },
      {
        onSuccess: () => {
          toast("댓글을 수정했어요");
          onClose();
        },
        onError: () => haptic("error"),
      },
    );
  };
  return (
    <Modal label="댓글 수정하기" onClose={onClose} isDirty={draft !== comment.body}>
      <h2 className="mb-3 text-[1.1rem] font-bold">댓글 수정하기</h2>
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
            {isSaving ? "수정하는 중" : "수정하기"}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

/** 쓴 날이 지나 글에 넣지 못한 고치던 내용. 복사해 둘 수 있게 보여 주고, 지우기를 누를 때까지 기기에 남긴다 */
const UnsavedEditDialog = ({ text, onDiscard, onClose }: { text: IRichText; onDiscard: () => void; onClose: () => void }) => {
  const toast = useToast();
  const copy = () =>
    copyText(text.body).then(
      () => toast("수정하던 내용을 복사했어요"),
      () => toast("복사하지 못했어요. 글을 길게 눌러 골라 주세요", "error"),
    );
  return (
    <Modal label="글에 넣지 못한 수정한 내용" title="글에 넣지 못한 수정한 내용" onClose={onClose}>
      <p className="text-[0.85rem] break-keep text-muted">글은 쓴 날에만 수정할 수 있어서 이 내용은 저장하지 못했어요. 필요하면 복사해 두세요.</p>
      <RichText {...text} className="mt-3 rounded-2xl bg-paper/60 px-3 py-2.5 leading-relaxed break-keep wrap-break-word whitespace-pre-wrap select-text" />
      <div className="mt-4 flex justify-end gap-1">
        <Button variant="ghost" onClick={onDiscard}>
          지우기
        </Button>
        <Button variant="primary" onClick={() => void copy()}>
          복사하기
        </Button>
      </div>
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

const MENU_ITEM = "px-4 py-3 text-left text-[0.9rem] hover:bg-ink/5";

/** 내 댓글의 고치기와 지우기를 묶은 메뉴. 밖을 누르거나 Esc를 누르면 닫힌다 */
const CommentMenu = ({ onEdit, onDelete }: { onEdit?: () => void; onDelete: () => void }) => {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, isOpen, () => setIsOpen(false), { escape: true });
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
        className={cx("flex size-8 items-center justify-center rounded-full text-muted hover:bg-ink/5 hover:text-ink active:opacity-60", TAP_AREA)}
      >
        <MoreIcon />
      </button>
      {isOpen && (
        <div role="menu" className="absolute top-full left-0 z-20 mt-1 flex w-28 flex-col rounded-2xl border border-line bg-card py-1 shadow-lg shadow-ink/5">
          {onEdit && (
            <button type="button" role="menuitem" onClick={pick(onEdit)} className={MENU_ITEM}>
              수정하기
            </button>
          )}
          <button type="button" role="menuitem" onClick={pick(onDelete)} className={cx(MENU_ITEM, "text-thread")}>
            지우기
          </button>
        </div>
      )}
    </div>
  );
};

export const commentElementId = (id: string) => `comment-${id}`;

const CommentItem = ({ comment, day, isMine, nameOf }: { comment: IComment; day: string; isMine: boolean; nameOf: IEntryColumnProps["nameOf"] }) => {
  const author = nameOf(comment.authorId);
  const [dialog, setDialog] = useState<"edit" | "delete">();
  const toast = useToast();
  const remove = useDeleteCommentMutation(day);
  const setLike = useSetCommentLikeMutation(day);
  const like = useHeartToggle(comment.liked, (liked, keepalive) => setLike.mutateAsync({ id: comment.id, liked, keepalive }));
  const doubleTap = useDoubleTap(like.like);

  return (
    <li id={commentElementId(comment.id)} className="text-[0.9rem] leading-snug">
      {/* 상대 댓글은 두 번 톡톡 쳐도 하트가 켜진다. 끄는 것은 하트 버튼으로만 한다.
          본문은 길게 눌러 글자를 고를 수 있다. 길게 누르면 앞 탭과 300ms 넘게 떨어져서 두 번 톡톡으로 세지 않는다. */}
      <div className={cx("flex items-start gap-2", !isMine && "touch-manipulation")} {...(!isMine && doubleTap)}>
        <div className="min-w-0 flex-1">
          <div className="flex items-center text-[0.75rem] text-muted">
            <p className="min-w-0">
              <span className="text-[0.9rem] font-bold select-text" style={{ color: pageInkOf(author.color) }}>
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
              color={pageInkOf(author.color)}
              className="mt-1 max-w-64"
            />
          ) : (
            <p className="mt-0.5 break-keep wrap-break-word whitespace-pre-wrap select-text">{comment.body}</p>
          )}
        </div>
        <HeartToggle label="댓글 하트" like={like} canLike={!isMine} />
      </div>
      {dialog === "edit" && <CommentEditDialog comment={comment} day={day} onClose={() => setDialog(undefined)} />}
      {dialog === "delete" && (
        <ConfirmDialog
          title="댓글을 지울까요?"
          description="지운 댓글은 되돌릴 수 없어요."
          confirmLabel="지우기"
          workingLabel="지우는 중"
          onClose={() => setDialog(undefined)}
          onConfirm={() =>
            remove.mutateAsync(comment.id).then(() => {
              toast("댓글을 지웠어요");
            })
          }
        />
      )}
    </li>
  );
};

const Comments = ({ entry, viewerId, nameOf }: { entry: IEntry; viewerId: string; nameOf: IEntryColumnProps["nameOf"] }) => {
  const [body, setBody, clearBody] = useDraft(`comment.${entry.id}`);
  const [isRecording, setIsRecording] = useState(false);
  const voiceKey = unsentVoiceKey(viewerId, entry.id);
  const hasUnsentVoice = useUnsentVoice(voiceKey) !== undefined;
  const add = useAddCommentMutation(entry.day);
  const addVoice = useAddVoiceCommentMutation(entry.day);
  const isSending = add.isPending;
  const error = add.error?.message;
  const toast = useToast();
  const withQuietNote = useQuietNote();
  const send = () => {
    if (!body.trim()) return;
    add.mutate(
      { entryId: entry.id, body },
      {
        onSuccess: () => {
          setBody("");
          clearBody();
          toast(withQuietNote("댓글을 남겼어요"));
        },
        onError: () => haptic("error"),
      },
    );
  };
  return (
    <div className="mt-3 border-t border-line pt-3">
      {entry.comments.length > 0 && (
        <ul className="mb-3 flex flex-col gap-2.5">
          {entry.comments.map(comment => (
            <CommentItem key={comment.id} comment={comment} day={entry.day} isMine={comment.authorId === viewerId} nameOf={nameOf} />
          ))}
        </ul>
      )}
      {isRecording || hasUnsentVoice ? (
        <VoiceComposer
          draftKey={voiceKey}
          onCancel={() => setIsRecording(false)}
          onSend={recording =>
            addVoice.mutateAsync({ entryId: entry.id, blob: recording.blob, durationMs: recording.durationMs, wave: recording.wave }).then(() => {
              setIsRecording(false);
              toast(withQuietNote("음성 댓글을 남겼어요"));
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
                add.reset();
                setIsRecording(true);
              }}
              className={COMMENT_SEND_BUTTON}
            >
              <MicIcon />
            </button>
          ) : (
            <button
              type="submit"
              aria-label="댓글 남기기"
              disabled={isSending || !body.trim()}
              className={COMMENT_SEND_BUTTON}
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

/** 이 기기에서 아직 열지 않은 상대 글에 붙는 표시 */
export const NewEntryBadge = () => <span className="shrink-0 rounded-full bg-thread px-1.5 py-0.5 text-[0.7rem] leading-tight font-bold text-paper">새 글</span>;

/** diary-page와 diary-tab(index.css)이 읽는 사람 색 */
export const ownerStyle = (color: string) => ({ "--owner": color }) as CSSProperties;

/** 글 칸에서 탭과 맞닿는 위쪽 모서리. 휴대폰 폭은 탭 두 개가 좌우를 나눠 쓰고, PC는 이름 탭이 늘 왼쪽에 붙는다 */
export const PAGE_CORNER = { mine: "rounded-tl-none", partner: "max-sm:rounded-tr-none sm:rounded-tl-none" };

/** 한 사람의 그날 기록. 내 칸이면 쓰기와 고치기를, 상대 칸이면 읽기만 한다. 댓글은 두 칸 모두 단다 */
export const EntryColumn = ({
  owner,
  color,
  isMine,
  isNew = false,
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
  hasAnswer = false,
  onOpenAnswers,
  onPoke,
}: IEntryColumnProps) => {
  const [editor, setEditor] = useState<"new" | "edit">();
  const [isDeleting, setIsDeleting] = useState(false);
  const toast = useToast();
  const withQuietNote = useQuietNote();
  const saveEntry = useSaveEntryMutation(day);
  const deleteEntry = useDeleteEntryMutation(day);
  const saveServerDraft = useSaveEntryDraftMutation(day);
  const deleteServerDraft = useDeleteEntryDraftMutation(day);
  const isToday = day === today;
  const isFree = isToday || isFreeToWrite(day, today);
  const entryText: IRichText | undefined = entry ? { body: entry.body, marks: entry.marks ?? [] } : undefined;
  const editKey = entry ? editEntryKey(entry.id) : undefined;
  // 고치던 글이나 고치면서 올려 둔 사진이 남아 있으면 이어서 고칠 수 있게 알린다.
  const hasEditDraft = Boolean(entry?.editable && editKey && entryText && (peekDraft(editKey, encodeRich(entryText)) || myDraftPhotos.length > 0));
  // 쓴 날이 지나 더는 넣을 수 없는 고치던 글. 말없이 버리지 않고 보여 준 뒤 사용자가 지운다.
  const unsavedEdit = isMine && entry && !entry.editable && editKey && entryText ? peekDraft(editKey, encodeRich(entryText)) : undefined;
  const [isUnsavedEditOpen, setIsUnsavedEditOpen] = useState(false);
  // 이용권이 없는 지난 날에서 바로 사는 창. 사고 나면 내 정보를 다시 받아 같은 칸이 이용권으로 쓰기로 바뀐다.
  const [isBuyingPass, setIsBuyingPass] = useState(false);
  // 남기기 전에 쓰던 글. 내 칸이 비어 있을 때만 있다.
  const draft = isMine && !entry ? pickEntryText(day, remoteOfDraft(myDraft)) : undefined;
  const hasDraft = Boolean(draft?.text.body.trim()) || (isMine && !entry && myDraftPhotos.length > 0);

  const asides = useAsides(day);
  const lastEntryIdRef = useRef(entry?.id);
  // 다른 기기에서 글을 남기거나 지우거나 더 나중에 임시저장하면 이 기기에서 쓰던 글은 보일 자리가 없어져서 따로 둔다.
  useLayoutEffect(() => {
    // 내가 저장하는 중에 먼저 도착한 글은 다른 기기의 글이 아니다. 에디터가 열린 동안의 임시저장은 에디터가 맡는다.
    if (!isMine || saveEntry.isPending) return;
    const lastEntryId = lastEntryIdRef.current;
    lastEntryIdRef.current = entry?.id;
    let isKept = false;
    if (entry) isKept = setAsideDraft(day, newEntryKey(day), entryText);
    else if (lastEntryId) isKept = setAsideDraft(day, editEntryKey(lastEntryId));
    else if (!editor && draft?.kind === "draft") isKept = setAsideDraft(day, newEntryKey(day), draft.text);
    if (isKept) asides.refresh();
    if (editor !== (entry ? "new" : "edit")) return;
    setEditor(undefined);
    const news = entry ? "다른 기기에서 먼저 남긴 글을 불러왔어요" : "다른 기기에서 글을 지웠어요";
    toast(isKept ? `${news}. 쓰던 글은 따로 두었어요` : news, "warning");
  }, [entry?.id, myDraft?.savedAt, editor, saveEntry.isPending]);

  const canWriteNow = isMine && !entry && isFree;
  // 받은 선물처럼 앱을 열 때 뜬 팝업이 있으면 닫힐 때까지 기다렸다가 연다.
  const isOverlayShown = useIsOverlayOpen();
  // iOS는 누른 순간에 이어서 초점을 옮겨야 키보드를 올린다. useEffect에서 열면 다음 렌더로 밀려 키보드가 안 올라온다.
  useLayoutEffect(() => {
    if (!openEditor || isOverlayShown) return;
    onEditorOpened?.();
    if (canWriteNow) setEditor("new");
  }, [openEditor, isOverlayShown]);

  const startEdit = () => setEditor("edit");

  const save = async (text: IRichText, photos: IEntryPhotoChange) => {
    let saved;
    try {
      saved = await saveEntry.mutateAsync({
        text,
        base: entry ? { baseUpdatedAt: entry.updatedAt } : { create: true, clientToday: today },
        photos,
      });
    } catch (reason) {
      // 다른 기기에서 먼저 남기거나 고치거나 지웠다. 그 글을 받아 오면 쓰던 글을 따로 두거나 에디터가 어느 글을 쓸지 묻는다.
      // 403, 412, 422는 훅이 다시 받는다. 쓰던 글은 그대로 둔 채 서버 문구를 보여 준다.
      if (reason instanceof ApiError && reason.status === 409) await onChanged();
      throw reason;
    }
    const parts = [entry ? "수정했어요" : saved.late ? "이용권을 써서 남겼어요" : isToday ? "오늘 이야기를 남겼어요" : "이 날 이야기를 남겼어요"];
    if (saved.pointsEarned) {
      parts.push(saved.feverTitle ? `${saved.feverTitle} 피버타임이라 실타래 ${saved.pointsEarned}개를 받았어요` : `실타래 ${saved.pointsEarned}개를 받았어요`);
    }
    // 고치기는 글을 남긴 날(한국 시간)에만 된다. 이용권으로 지난 날짜에 남긴 글도 같다.
    if (!entry) parts.push("오늘 자정까지 수정할 수 있어요");
    const done = parts.join(". ");
    toast(entry ? done : withQuietNote(done));
    setEditor(undefined);
    return saved;
  };

  /** 카드에 보이는 글과 따로 둔 글을 바꾼다. 지금 임시저장을 이어받은 것으로 적어서 카드가 이 글을 나중 것으로 본다 */
  const swapDraft = (aside: IAsideText) => {
    if (draft) asides.put(draft);
    saveDraft(newEntryKey(day), encodeRich(aside.text), myDraft?.savedAt);
    asides.drop(aside);
    if (!hasDraft) setEditor("new");
  };

  const placeholder = isToday ? "오늘 무슨 일이 있었어?" : "이 날 있었던 일을 적어 봐";
  // 눌러서 에디터를 여는 자리. 쓰던 글이 있으면 앞부분을 보여 준다.
  const writeCard = (
    <button
      type="button"
      onClick={() => setEditor("new")}
      className="group flex min-h-28 w-full flex-col gap-2 text-left active:opacity-70"
    >
      {draft?.text.body.trim() ? (
        <RichText as="span" {...draft.text} className="line-clamp-4 leading-relaxed break-keep wrap-break-word whitespace-pre-wrap" />
      ) : (
        <span className="leading-relaxed text-muted/70">{placeholder}</span>
      )}
      <span className="mt-auto flex w-full flex-wrap items-center justify-end gap-x-2 text-[0.8rem] text-muted">
        {draft?.savedAt && <span>{formatTime(draft.savedAt)}에 임시저장함</span>}
        {myDraftPhotos.length > 0 && <span>사진 {myDraftPhotos.length}장</span>}
        <span className="font-bold text-ink group-hover:underline">{hasDraft ? (isFree ? "이어 쓰기" : "이용권으로 이어 쓰기") : "글쓰기"}</span>
      </span>
    </button>
  );

  const asideNotice = isMine && (
    <AsideNotice
      asides={asidesBeside(asides.asides, entryText ?? draft?.text ?? EMPTY_RICH)}
      swapLabel={hasDraft ? undefined : "이어 쓰기"}
      // 남긴 글은 수정하기 화면에서 바꾼다. 여기서 바꾸면 상대에게 보이는 글이 바로 바뀌는 줄 안다.
      onSwap={entry ? undefined : swapDraft}
      onDrop={asides.drop}
      className="mt-2"
    />
  );

  let content;
  if (entry && entryText) {
    content = (
      <>
        <RichText {...entryText} className="leading-relaxed break-keep wrap-break-word whitespace-pre-wrap select-text" />
        <EntryPhotos key={entry.id} photos={entry.photos} />
        {hasEditDraft && (
          <DraftNotice action="이어 수정하기" onAction={startEdit} className="mt-2">
            수정하던 내용이 남아 있어요
          </DraftNotice>
        )}
        {unsavedEdit && (
          <DraftNotice action="보기" onAction={() => setIsUnsavedEditOpen(true)} className="mt-2">
            쓴 날이 지나서 수정하던 내용을 글에 넣지 못했어요
          </DraftNotice>
        )}
        {asideNotice}
        <div className="mt-2 flex items-center justify-between gap-3 text-[0.8rem] text-muted">
          <span className="min-w-0">
            <time dateTime={entry.createdAt} className="whitespace-nowrap">
              {formatWrittenAt(entry.createdAt)}
            </time>
            {entry.updatedAt !== entry.createdAt && (
              <>
                {" "}
                <span className="whitespace-nowrap">· 수정됨</span>
              </>
            )}
            {isMine && !entry.editable && <span className="block text-[0.75rem] break-keep">쓴 날이 지나서 수정할 수 없어요</span>}
          </span>
          <span className="flex shrink-0 items-center gap-3">
            {entry.editable && (
              <button type="button" onClick={startEdit} className={TEXT_BUTTON}>
                수정하기
              </button>
            )}
            {isMine && (
              <button type="button" onClick={() => setIsDeleting(true)} className={TEXT_BUTTON}>
                지우기
              </button>
            )}
            <LikeButton entry={entry} canLike={!isMine} />
          </span>
        </div>
        <Comments entry={entry} viewerId={viewerId} nameOf={nameOf} />
        {isDeleting && (
          <ConfirmDialog
            title="이 날 글을 지울까요?"
            description={deleteEntryNote({ entry, nameOf, isFree })}
            confirmLabel="지우기"
            workingLabel="지우는 중"
            onClose={() => setIsDeleting(false)}
            onConfirm={() =>
              deleteEntry.mutateAsync().then(() => {
                clearDraft(editEntryKey(entry.id));
                toast("글을 지웠어요");
              })
            }
          />
        )}
        {unsavedEdit && isUnsavedEditOpen && editKey && (
          <UnsavedEditDialog
            text={decodeRich(unsavedEdit)}
            onDiscard={() => {
              clearDraft(editKey);
              setIsUnsavedEditOpen(false);
            }}
            onClose={() => setIsUnsavedEditOpen(false)}
          />
        )}
        {/* 열어 둔 사이 자정이 지나 고칠 수 없게 되어도 닫지 않는다. 저장이 거절되면 쓰던 글을 복사할 수 있게 남겨 둔다. */}
        {editor === "edit" && editKey && (
          <EntryEditor
            draftKey={editKey}
            day={day}
            today={today}
            remote={{ text: entryText, at: entry.updatedAt }}
            photos={entry.photos}
            draftPhotos={myDraftPhotos}
            submitLabel="수정하기"
            placeholder=""
            onSubmit={save}
            onClose={() => setEditor(undefined)}
            asides={asides.asides}
            onAside={asides.put}
            onDropAside={asides.drop}
            isLocked={!entry.editable}
          />
        )}
      </>
    );
  } else if (isMine && (isFree || hasDraft)) {
    content = (
      <>
        {!isToday && isFree && <p className="mb-2 text-[0.8rem] text-muted">어제와 그제는 이용권 없이 쓸 수 있어요</p>}
        {writeCard}
        {!isFree && passesLeft === 0 && (
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-2 text-[0.8rem] break-keep text-muted">
            <p>이어 쓰려면 지난 날짜 쓰기 이용권이 있어야 해요</p>
            <Button size="sm" onClick={() => setIsBuyingPass(true)}>
              실타래로 이용권 사기
            </Button>
          </div>
        )}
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
            <Button size="sm" onClick={() => setIsBuyingPass(true)}>
              실타래로 이용권 사기
            </Button>
          </>
        )}
      </div>
    );
  } else if (hasAnswer && onOpenAnswers) {
    // 답은 글과 따로 저장돼서 이 칸에 없다. 글이 없다는 말만 보이면 답한 것을 놓쳐서 답 창으로 이어 준다.
    content = (
      <button
        type="button"
        onClick={onOpenAnswers}
        className="flex w-full flex-col items-center gap-1.5 py-6 text-center text-[0.9rem] break-keep text-muted active:opacity-60"
      >
        <span>{answeredOnlyNote(isToday)}</span>
        <span className="font-bold text-ink underline underline-offset-2">답 보기</span>
      </button>
    );
  } else {
    content = (
      <div className="flex flex-col items-center gap-3 py-6 text-center text-[0.9rem] break-keep text-muted">
        <p>{isToday ? "아직 오늘 이야기를 안 남겼어요" : isFreeToWrite(day, today) ? "아직 이 날 이야기를 안 남겼어요" : "이 날은 비어 있어요"}</p>
        {onPoke && (
          <Button className="text-ink" onClick={onPoke}>
            <PokeIcon />
            콕 찌르기
          </Button>
        )}
      </div>
    );
  }

  return (
    <section className="flex min-w-0 flex-col" style={ownerStyle(color)}>
      {/* 좁은 화면에서는 Diary의 나, 상대 탭이 이 머리를 대신한다. */}
      <header data-curve="right" className="diary-page diary-tab -mb-px hidden h-12 max-w-[calc(100%-2rem)] items-center gap-2 self-start pr-4 pl-3 sm:flex">
        <Avatar user={owner} color={color} size={30} />
        <span className="truncate font-bold" style={{ color: pageInkOf(color) }}>
          {owner.nickname}
        </span>
        {isMine && <span className="shrink-0 text-[0.8rem] text-muted">나</span>}
        {isNew && <NewEntryBadge />}
      </header>
      <div className={cx("diary-page rounded-2xl p-4", PAGE_CORNER[isMine ? "mine" : "partner"])}>
        {content}
        {!entry && asideNotice}
      </div>
      {isBuyingPass && <PastDayPassBuyModal passesLeft={passesLeft} onClose={() => setIsBuyingPass(false)} />}
      {editor === "new" && isMine && !entry && (
        <EntryEditor
          draftKey={newEntryKey(day)}
          day={day}
          today={today}
          remote={remoteOfDraft(myDraft)}
          draftPhotos={myDraftPhotos}
          submitLabel={isFree ? "남기기" : "이용권 쓰고 남기기"}
          placeholder={placeholder}
          onSubmit={save}
          onClose={() => setEditor(undefined)}
          asides={asides.asides}
          onAside={asides.put}
          onDropAside={asides.drop}
          onSaveDraft={saveServerDraft.mutateAsync}
          onDiscardDraft={deleteServerDraft.mutateAsync}
        />
      )}
    </section>
  );
};

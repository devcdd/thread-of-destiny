import { useState } from "react";
import { useQuietNote } from "@/features/account/useQuietNote";
import {
  COMMENT_INPUT,
  COMMENT_MAX_LENGTH,
  COMMENT_SEND_BUTTON,
  COMMENT_TEXTAREA,
  CommentMenu,
  CommentSendIcon,
  isSubmitEnter,
} from "@/features/diary/components/CommentParts";
import { HeartToggle, useDoubleTap, useHeartToggle } from "@/features/diary/components/HeartToggle";
import { MicIcon, VoiceComposer, VoicePlayer } from "@/features/diary/components/VoiceComment";
import { CAN_RECORD_VOICE } from "@/features/diary/voice";
import { unsentVoiceKey, useUnsentVoice } from "@/features/diary/voiceDrafts";
import type { IFoodComment } from "@/features/foods/api";
import {
  useAddFoodCommentMutation,
  useAddFoodVoiceCommentMutation,
  useDeleteFoodCommentMutation,
  useSetFoodCommentLikeMutation,
  useUpdateFoodCommentMutation,
} from "@/features/foods/mutations";
import { useFoodComments } from "@/features/foods/queries";
import { parseRating } from "@/features/foods/rating";
import { useFocusItem } from "@/shared/hooks/useFocusItem";
import { inkOf } from "@/shared/lib/colors";
import { formatDateTime, formatRelativeTime } from "@/shared/lib/dates";
import { useDraft } from "@/shared/lib/drafts";
import { haptic } from "@/shared/lib/haptics";
import { AutoGrowTextarea } from "@/shared/ui/AutoGrowTextarea";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { CountedTextarea } from "@/shared/ui/CountedTextarea";
import { LoadState } from "@/shared/ui/LoadState";
import { useToast } from "@/shared/ui/Toast";
import { Button, cx, Modal, smoothScroll } from "@/shared/ui/ui";
import { RatingInput, RatingLabel } from "./StarRating";

type TNameOf = (userId: string) => { name: string; color: string };

const commentElementId = (id: string) => `food-comment-${id}`;

const LockIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
    <path d="M5.5 11h13v9h-13zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11" />
  </svg>
);

/** 댓글 목록. focusId는 댓글 알림의 ?comment=이고, 그 댓글까지 내려가 잠깐 강조한다 */
export const FoodCommentList = ({ foodId, viewerId, nameOf, focusId }: { foodId: string; viewerId: string; nameOf: TNameOf; focusId?: string }) => {
  const query = useFoodComments(foodId);
  const comments = query.data?.comments;
  const toast = useToast();
  useFocusItem({
    id: focusId,
    param: "comment",
    query,
    stateOf: id => (!comments ? "loading" : comments.some(each => each.id === id) ? "shown" : "missing"),
    onMissing: () => {
      if (!query.isError) toast("지워진 댓글이에요");
    },
    elementId: commentElementId,
  });
  const mineCount = comments?.filter(each => each.authorId === viewerId).length ?? 0;
  const locksOnDelete = mineCount === 1 && comments !== undefined && comments.length > 1;
  return (
    <section aria-label="댓글" className="mt-5 border-t border-line pt-4">
      <h2 className="text-[0.95rem] font-bold">
        댓글 {comments && comments.length > 0 && <span className="text-muted tabular-nums">{comments.length}</span>}
      </h2>
      {!comments && <LoadState query={query} className="py-8" />}
      {comments?.length === 0 && <p className="py-6 text-center text-[0.9rem] break-keep text-muted">먹어 보니 어땠는지 댓글과 별점으로 남겨 봐요.</p>}
      {comments && comments.length > 0 && (
        <ul className="mt-3 flex flex-col gap-4">
          {comments.map(comment => (
            <CommentItem key={comment.id} foodId={foodId} comment={comment} isMine={comment.authorId === viewerId} locksOnDelete={locksOnDelete} nameOf={nameOf} />
          ))}
        </ul>
      )}
    </section>
  );
};

const CommentItem = ({
  foodId,
  comment,
  isMine,
  locksOnDelete,
  nameOf,
}: {
  foodId: string;
  comment: IFoodComment;
  isMine: boolean;
  /** 하나뿐인 내 댓글이라 지우면 상대 댓글이 다시 가려진다 */
  locksOnDelete: boolean;
  nameOf: TNameOf;
}) => {
  const author = nameOf(comment.authorId);
  const [dialog, setDialog] = useState<"edit" | "delete">();
  const toast = useToast();
  const remove = useDeleteFoodCommentMutation();
  const setLike = useSetFoodCommentLikeMutation(foodId);
  const like = useHeartToggle(comment.liked, (liked, keepalive) => setLike.mutateAsync({ id: comment.id, liked, keepalive }));
  const doubleTap = useDoubleTap(like.like);
  const canLike = !isMine && !comment.locked;
  return (
    <li id={commentElementId(comment.id)} className="text-[0.9rem] leading-snug [--flash-radius:0.75rem]">
      {/* 끄적끄적 댓글처럼 상대 댓글은 두 번 톡톡 쳐도 하트가 켜진다. */}
      <div className={cx("flex items-start gap-2", canLike && "touch-manipulation")} {...(canLike && doubleTap)}>
        <div className="min-w-0 flex-1">
          <div className="flex items-center text-[0.75rem] text-muted">
            <p className="flex min-w-0 flex-wrap items-center gap-x-1.5">
              <span className="text-[0.9rem] font-bold select-text" style={{ color: inkOf(author.color) }}>
                {author.name}
              </span>
              {comment.rating !== null && <RatingLabel rating={comment.rating} className="text-[0.85rem]" />}
              <span>
                <time dateTime={comment.createdAt} title={formatDateTime(comment.createdAt)}>
                  {formatRelativeTime(comment.createdAt)}
                </time>
                {comment.editedAt && " · 수정됨"}
              </span>
            </p>
            {isMine && <CommentMenu onEdit={() => setDialog("edit")} onDelete={() => setDialog("delete")} />}
          </div>
          {comment.locked && (
            <p className="mt-1 flex items-center gap-1.5 rounded-xl bg-ink/5 px-3 py-2 text-[0.85rem] break-keep text-muted">
              <LockIcon className="size-4 shrink-0" />
              내 댓글을 남기면 볼 수 있어요
            </p>
          )}
          {comment.voice && (
            <VoicePlayer url={comment.voice.url} durationMs={comment.voice.durationMs} wave={comment.voice.wave} color={inkOf(author.color)} className="mt-1 max-w-64" />
          )}
          {comment.body !== "" && <p className="mt-0.5 break-keep wrap-break-word whitespace-pre-wrap select-text">{comment.body}</p>}
        </div>
        {!comment.locked && <HeartToggle label="댓글 하트" like={like} canLike={canLike} />}
      </div>
      {dialog === "edit" && <CommentEditDialog comment={comment} onClose={() => setDialog(undefined)} />}
      {dialog === "delete" && (
        <ConfirmDialog
          title="댓글을 지울까요?"
          description={`지운 댓글${comment.rating === null ? "은" : "과 별점은"} 되돌릴 수 없어요.${locksOnDelete ? " 다시 남길 때까지 상대 댓글도 가려져요." : ""}`}
          confirmLabel="지우기"
          workingLabel="지우는 중"
          onClose={() => setDialog(undefined)}
          onConfirm={async () => {
            await remove.mutateAsync(comment.id);
            toast("댓글을 지웠어요");
          }}
        />
      )}
    </li>
  );
};

/** 글과 별점을 고친다. 음성 댓글은 별점만 고친다 */
const CommentEditDialog = ({ comment, onClose }: { comment: IFoodComment; onClose: () => void }) => {
  const toast = useToast();
  const [body, setBody] = useState(comment.body);
  const [rating, setRating] = useState(comment.rating);
  const update = useUpdateFoodCommentMutation();
  const isVoice = comment.voice !== null;
  const isDirty = body !== comment.body || rating !== comment.rating;
  const canSave = !update.isPending && (isVoice || body.trim() !== "" || rating !== null);
  const label = isVoice ? "별점 수정하기" : "댓글 수정하기";
  const save = () => {
    if (!canSave) return;
    if (!isDirty) {
      onClose();
      return;
    }
    update.mutate(
      { id: comment.id, input: { body, rating } },
      {
        onSuccess: () => {
          toast(isVoice ? "별점을 수정했어요" : "댓글을 수정했어요");
          onClose();
        },
        onError: () => haptic("error"),
      },
    );
  };
  return (
    <Modal label={label} title={label} isDirty={isDirty} onClose={onClose}>
      <form
        className="flex flex-col gap-2"
        onSubmit={event => {
          event.preventDefault();
          save();
        }}
      >
        <RatingInput value={rating} onChange={setRating} />
        {!isVoice && (
          <CountedTextarea
            aria-label="댓글"
            autoFocus
            value={body}
            rows={4}
            maxLength={COMMENT_MAX_LENGTH}
            onChange={event => setBody(event.target.value)}
            onKeyDown={event => {
              if (!isSubmitEnter(event)) return;
              event.preventDefault();
              save();
            }}
            className={COMMENT_TEXTAREA}
          />
        )}
        {update.error && <p className="text-[0.85rem] break-keep text-thread">{update.error.message}</p>}
        <div className="flex justify-end">
          <Button type="submit" variant="primary" disabled={!canSave}>
            {update.isPending ? "수정하는 중" : "수정하기"}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

/** 화면 아래에 붙는 댓글 칸. 별점만 남길 수도 있고, 글과 별점은 보내기 전까지 기기에 남는다 */
export const FoodCommentComposer = ({ foodId, viewerId }: { foodId: string; viewerId: string }) => {
  const [body, setBody, clearBody] = useDraft(`food-comment.${foodId}`);
  const [ratingText, setRatingText, clearRating] = useDraft(`food-rating.${foodId}`);
  const rating = parseRating(ratingText);
  const [isRecording, setIsRecording] = useState(false);
  const voiceKey = unsentVoiceKey(viewerId, foodId);
  const hasUnsentVoice = useUnsentVoice(voiceKey) !== undefined;
  const add = useAddFoodCommentMutation(foodId);
  const addVoice = useAddFoodVoiceCommentMutation(foodId);
  const toast = useToast();
  const withQuietNote = useQuietNote();
  const isBlank = body.trim() === "";
  const canSend = !add.isPending && (!isBlank || rating !== null);
  const finish = (text: string) => {
    setBody("");
    setRatingText("");
    clearBody();
    clearRating();
    toast(withQuietNote(text));
    // 새 댓글은 맨 아래에 붙어서, 남긴 것이 보이게 내려간다.
    requestAnimationFrame(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: smoothScroll() }));
  };
  const send = () => {
    if (!canSend) return;
    add.mutate({ body, rating }, { onSuccess: () => finish(isBlank ? "별점을 남겼어요" : "댓글을 남겼어요"), onError: () => haptic("error") });
  };
  return (
    <div className="fixed inset-x-0 bottom-[var(--kb,0px)] z-20 border-t border-line bg-paper pb-[max(0.5rem,calc(env(safe-area-inset-bottom)-var(--kb,0px)))]">
      <div className="mx-auto max-w-3xl px-3 pt-0.5 sm:px-6">
        <RatingInput value={rating} onChange={next => setRatingText(next === null ? "" : String(next))} />
        {isRecording || hasUnsentVoice ? (
          <VoiceComposer
            draftKey={voiceKey}
            onCancel={() => setIsRecording(false)}
            onSend={async recording => {
              await addVoice.mutateAsync({ recording, rating });
              setIsRecording(false);
              finish("음성 댓글을 남겼어요");
            }}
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
              maxRows={4}
              placeholder="댓글"
              onChange={event => setBody(event.target.value)}
              onKeyDown={event => {
                if (!isSubmitEnter(event)) return;
                event.preventDefault();
                send();
              }}
              className={COMMENT_INPUT}
            />
            {CAN_RECORD_VOICE && isBlank && (
              <button
                type="button"
                aria-label="음성 댓글 녹음"
                disabled={add.isPending}
                onClick={() => {
                  add.reset();
                  setIsRecording(true);
                }}
                className={cx(COMMENT_SEND_BUTTON, rating !== null && "border border-line bg-card! text-ink!")}
              >
                <MicIcon />
              </button>
            )}
            {(!CAN_RECORD_VOICE || !isBlank || rating !== null) && (
              <button type="submit" aria-label={isBlank && rating !== null ? "별점만 남기기" : "댓글 남기기"} disabled={!canSend} className={COMMENT_SEND_BUTTON}>
                <CommentSendIcon />
              </button>
            )}
          </form>
        )}
        {add.error && <p className="mt-1 text-[0.85rem] break-keep text-thread">{add.error.message}</p>}
      </div>
    </div>
  );
};

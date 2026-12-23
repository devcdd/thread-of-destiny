import { useState } from "react";
import { useQuietNote } from "@/features/account/useQuietNote";
import type { IDailyAnswer } from "@/features/diary/api";
import { answerFieldOf } from "@/features/diary/dailyQuestion";
import {
  useAddAnswerMutation,
  useDeleteAnswerMutation,
  useSetAnswerLikeMutation,
  useUpdateAnswerMutation,
} from "@/features/diary/mutations";
import { inkOf } from "@/shared/lib/colors";
import { formatDateTime, formatDayLabel, formatRelativeTime } from "@/shared/lib/dates";
import { useDraft } from "@/shared/lib/drafts";
import { haptic } from "@/shared/lib/haptics";
import { copyText } from "@/shared/lib/nativeApp";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { CountedTextarea } from "@/shared/ui/CountedTextarea";
import { useToast } from "@/shared/ui/Toast";
import { Button, cx, Modal, TAP_AREA_Y } from "@/shared/ui/ui";
import { DraftNotice } from "./DraftNotice";
import { HeartToggle, useDoubleTap, useHeartToggle } from "./HeartToggle";

/** 서버의 answerMaxRunes와 맞춘다 */
const ANSWER_MAX_LENGTH = 1000;

const TEXTAREA =
  "w-full resize-none rounded-2xl border border-line bg-paper/60 px-3 py-2.5 leading-relaxed outline-none placeholder:text-muted/70 focus:border-ink/40";

const TEXT_BUTTON = cx("-my-2 px-1 py-2 hover:text-ink active:opacity-60", TAP_AREA_Y);

/** 그날 질문에 쓰던 답을 이 기기에 남기는 이름. 앱이 꺼지거나 새로 열려도 이어 쓴다 */
export const answerDraftKey = (day: string) => `daily-answer.${day}`;

const useCopyWritten = () => {
  const toast = useToast();
  return (text: string) =>
    copyText(text.trim()).then(
      () => toast("쓰던 답을 복사했어요"),
      () => toast("복사하지 못했어요. 답을 길게 눌러 골라 주세요", "error"),
    );
};

/** 그날 질문에 두 사람이 남긴 답을 보고, 내 답을 한 번 남기거나 고치는 창. 끄적끄적 글과 따로 저장된다 */
export const DailyAnswersModal = ({
  day,
  today,
  question,
  answers,
  viewerId,
  nameOf,
  onClose,
}: {
  day: string;
  today: string;
  /** 상대 이름을 채운 질문 */
  question: string;
  answers: IDailyAnswer[];
  viewerId: string;
  nameOf: (userId: string) => { name: string; color: string };
  onClose: () => void;
}) => {
  const [body, setBody, clearBody] = useDraft(answerDraftKey(day));
  const [todayAtOpen] = useState(today);
  const [editingId, setEditingId] = useState<string>();
  const [isEditDirty, setIsEditDirty] = useState(false);
  const add = useAddAnswerMutation(day);
  const toast = useToast();
  const withQuietNote = useQuietNote();
  const copyWritten = useCopyWritten();
  const mine = answers.filter(each => each.authorId === viewerId);
  const field = answerFieldOf(mine, body);
  const title = day === today ? "오늘의 질문" : `${formatDayLabel(day, today)} 질문`;
  const send = () => {
    if (!body.trim() || add.isPending) return;
    add.mutate(body, {
      onSuccess: () => {
        setBody("");
        toast(withQuietNote("답을 남겼어요. 오늘 자정까지 수정할 수 있어요"));
      },
      onError: () => haptic("error"),
    });
  };
  return (
    <Modal
      label={title}
      title={title}
      isDirty={(field !== undefined && Boolean(body.trim())) || isEditDirty}
      onClose={() => {
        // 쓰던 답이 있으면 버릴지 물은 뒤에 불린다.
        clearBody();
        onClose();
      }}
    >
      {field === "open" && day === todayAtOpen && today !== todayAtOpen && (
        <DraftNotice className="mb-3">자정이 지났어요. {formatDayLabel(day, today)} 답으로 남아요</DraftNotice>
      )}
      <p className="rounded-2xl bg-thread/10 px-3 py-2.5 leading-snug break-keep">
        <span className="font-bold text-thread-strong">Q.</span> {question}
      </p>
      {answers.length > 0 ? (
        <ul className="mt-4 flex flex-col gap-3">
          {answers.map(answer => (
            <AnswerItem
              key={answer.id}
              answer={answer}
              author={nameOf(answer.authorId)}
              isMine={answer.authorId === viewerId}
              isEditing={editingId === answer.id}
              onEdit={() => setEditingId(answer.id)}
              onEditDone={() => {
                setEditingId(undefined);
                setIsEditDirty(false);
              }}
              onEditDirtyChange={setIsEditDirty}
              // 다시 답할 수 있게 됐으니, 이미 답했다고 거절된 문구가 새 입력칸에 남지 않게 지운다.
              onDeleted={add.reset}
            />
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-center text-[0.85rem] break-keep text-muted">아직 남긴 답이 없어요</p>
      )}
      {!editingId && mine.some(each => !each.editable) && (
        <p className="mt-3 text-[0.8rem] break-keep text-muted">남긴 날이 지난 답은 수정할 수 없어요</p>
      )}
      {field && (
        <form
          className="mt-4 flex flex-col gap-2 border-t border-dashed border-line pt-4"
          onSubmit={event => {
            event.preventDefault();
            send();
          }}
        >
          <CountedTextarea
            aria-label="답"
            value={body}
            rows={3}
            maxLength={ANSWER_MAX_LENGTH}
            placeholder="떠오르는 대로 답해 봐"
            onChange={event => setBody(event.target.value)}
            className={TEXTAREA}
          />
          {field === "leftover" ? (
            <DraftNotice action="복사하기" onAction={() => void copyWritten(body)}>
              이미 답한 질문이에요. 쓰던 내용을 복사해 두세요
            </DraftNotice>
          ) : (
            <>
              {add.error && <p className="text-[0.85rem] text-thread">{add.error.message}</p>}
              <div className="flex items-center justify-between gap-3">
                <p className="text-[0.8rem] break-keep text-muted">한 번만 답할 수 있어요</p>
                <Button type="submit" variant="primary" className="shrink-0" disabled={add.isPending || !body.trim()}>
                  {add.isPending ? "남기는 중" : "답 남기기"}
                </Button>
              </div>
            </>
          )}
        </form>
      )}
    </Modal>
  );
};

const AnswerItem = ({
  answer,
  author,
  isMine,
  isEditing,
  onEdit,
  onEditDone,
  onEditDirtyChange,
  onDeleted,
}: {
  answer: IDailyAnswer;
  author: { name: string; color: string };
  isMine: boolean;
  isEditing: boolean;
  onEdit: () => void;
  onEditDone: () => void;
  onEditDirtyChange: (dirty: boolean) => void;
  onDeleted: () => void;
}) => {
  const [draft, setDraft] = useState(answer.body);
  const [isAskingDelete, setIsAskingDelete] = useState(false);
  const update = useUpdateAnswerMutation(answer.day);
  const remove = useDeleteAnswerMutation(answer.day);
  const setLike = useSetAnswerLikeMutation(answer.day);
  const like = useHeartToggle(answer.liked ?? false, (liked, keepalive) => setLike.mutateAsync({ id: answer.id, liked, keepalive }));
  const canLike = !isMine && answer.liked !== undefined;
  const doubleTap = useDoubleTap(like.like);
  const toast = useToast();
  const copyWritten = useCopyWritten();
  const save = () => {
    if (!draft.trim() || update.isPending) return;
    if (draft === answer.body) return onEditDone();
    update.mutate(
      { id: answer.id, body: draft },
      {
        onSuccess: () => {
          toast("답을 수정했어요");
          onEditDone();
        },
        onError: () => haptic("error"),
      },
    );
  };
  return (
    <li className={cx("text-[0.9rem] leading-snug", canLike && "touch-manipulation")} {...(canLike && doubleTap)}>
      <div className="flex items-center gap-2 text-[0.75rem] text-muted">
        <p className="min-w-0 flex-1">
          <span className="text-[0.9rem] font-bold" style={{ color: inkOf(author.color) }}>
            {author.name}
          </span>
          {" · "}
          <time dateTime={answer.createdAt} title={formatDateTime(answer.createdAt)}>
            {formatRelativeTime(answer.createdAt)}
          </time>
          {answer.updatedAt !== answer.createdAt && " · 수정됨"}
        </p>
        {answer.editable && !isEditing && (
          <button
            type="button"
            className={TEXT_BUTTON}
            onClick={() => {
              setDraft(answer.body);
              onEdit();
            }}
          >
            수정하기
          </button>
        )}
        {isMine && !isEditing && (
          <button type="button" className={TEXT_BUTTON} onClick={() => setIsAskingDelete(true)}>
            지우기
          </button>
        )}
        {(isMine || canLike) && <HeartToggle label="답 하트" like={like} canLike={canLike} />}
      </div>
      {isEditing ? (
        <form
          className="mt-1.5 flex flex-col gap-2"
          onSubmit={event => {
            event.preventDefault();
            save();
          }}
        >
          <CountedTextarea
            aria-label="수정할 답"
            autoFocus
            value={draft}
            rows={3}
            maxLength={ANSWER_MAX_LENGTH}
            onChange={event => {
              setDraft(event.target.value);
              onEditDirtyChange(event.target.value !== answer.body);
            }}
            className={TEXTAREA}
          />
          {update.error && <p className="text-[0.85rem] text-thread">{update.error.message}</p>}
          {!answer.editable && (
            <DraftNotice action="복사하기" onAction={() => void copyWritten(draft)}>
              자정이 지나서 수정할 수 없어요. 쓰던 내용을 복사해 두세요
            </DraftNotice>
          )}
          <div className="flex justify-end gap-1">
            <Button variant="ghost" size="sm" onClick={onEditDone}>
              취소
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={update.isPending || !draft.trim() || !answer.editable}>
              {update.isPending ? "수정하는 중" : "수정하기"}
            </Button>
          </div>
        </form>
      ) : (
        <p className="mt-0.5 break-keep wrap-break-word whitespace-pre-wrap select-text">{answer.body}</p>
      )}
      {isAskingDelete && (
        <ConfirmDialog
          title="답을 지울까요?"
          description="지운 답은 되돌릴 수 없어요."
          confirmLabel="지우기"
          workingLabel="지우는 중"
          onClose={() => setIsAskingDelete(false)}
          onConfirm={() =>
            remove.mutateAsync(answer.id).then(() => {
              toast("답을 지웠어요");
              onDeleted();
            })
          }
        />
      )}
    </li>
  );
};

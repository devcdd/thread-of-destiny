import { useState } from "react";
import { CHAT_MAX_LENGTH, type IChatMessage } from "@/features/chat/api";
import { newMessageId } from "@/features/chat/chatState";
import { usePostNoticeMutation } from "@/features/chat/mutations";
import { useNotices } from "@/features/chat/queries";
import { MessageText } from "@/features/questions/components/MessageText";
import { inkOf } from "@/shared/lib/colors";
import { formatDateTime } from "@/shared/lib/dates";
import { haptic } from "@/shared/lib/haptics";
import { CountedTextarea } from "@/shared/ui/CountedTextarea";
import { LoadState } from "@/shared/ui/LoadState";
import { useToast } from "@/shared/ui/Toast";
import { Button, ChevronIcon, Modal } from "@/shared/ui/ui";
import { MegaphoneIcon } from "./ChatIcons";

interface IPerson {
  name: string;
  color: string;
}

/** 채팅 맨 위에 붙어 있는 지금 공지 */
export const NoticeBar = ({ notice, onOpen }: { notice: IChatMessage; onOpen: () => void }) => (
  <button
    type="button"
    onClick={onOpen}
    className="flex min-h-11 w-full items-center gap-2 rounded-2xl border border-line bg-card py-2 pr-2.5 pl-3.5 text-left text-[0.9rem] active:opacity-60"
  >
    <span className="shrink-0 text-thread">
      <MegaphoneIcon />
      <span className="sr-only">공지사항</span>
    </span>
    <span className="line-clamp-2 min-w-0 flex-1 leading-snug break-keep wrap-break-word">{notice.body}</span>
    <ChevronIcon direction="right" />
  </button>
);

/** 지금 공지를 보고 수정하거나 내린다. 두 사람 모두 고칠 수 있고, 올리고 수정하고 내린 것이 모두 기록에 쌓인다 */
export const NoticeDialog = ({ notice, personOf, onClose }: { notice: IChatMessage | null; personOf: (authorId: string) => IPerson; onClose: () => void }) => {
  const current = notice?.body ?? "";
  const [draft, setDraft] = useState(current ? undefined : "");
  const [isDropping, setIsDropping] = useState(false);
  const mutation = usePostNoticeMutation();
  const historyQuery = useNotices(notice?.id);
  const toast = useToast();
  const isEditing = draft !== undefined;
  const canSave = isEditing && draft.trim() !== "" && draft.trim() !== current;
  const post = (body: string, done: string) =>
    mutation.mutate(
      { id: newMessageId(), body, baseId: notice?.id },
      {
        onSuccess: () => {
          haptic("light");
          toast(done);
          onClose();
        },
        onError: () => haptic("error"),
      },
    );
  const writtenBy = (item: IChatMessage) => {
    const { name, color } = personOf(item.authorId);
    return (
      <p className="text-[0.8rem] text-muted">
        <span className="font-bold" style={{ color: inkOf(color) }}>
          {name}
        </span>{" "}
        {formatDateTime(item.createdAt)}
      </p>
    );
  };
  return (
    <Modal label="공지사항" title="공지사항" isDirty={isEditing && draft !== current} onClose={onClose}>
      {isEditing ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={event => {
            event.preventDefault();
            if (canSave) post(draft, current ? "공지사항을 수정했어요" : "공지사항을 올렸어요");
          }}
        >
          <CountedTextarea
            aria-label="공지사항"
            autoFocus
            value={draft}
            rows={4}
            maxLength={CHAT_MAX_LENGTH}
            placeholder="채팅 맨 위에 붙여 둘 말을 적어 주세요"
            onChange={event => setDraft(event.target.value)}
            className="w-full resize-none rounded-2xl border border-line bg-paper/60 px-3 py-2.5 leading-relaxed outline-none placeholder:text-muted/70 focus:border-ink/40"
          />
          <div className="flex justify-end gap-1">
            {current && (
              <Button variant="ghost" onClick={() => setDraft(undefined)}>
                취소
              </Button>
            )}
            <Button type="submit" variant="primary" disabled={!canSave || mutation.isPending}>
              {current ? "수정하기" : "올리기"}
            </Button>
          </div>
        </form>
      ) : (
        notice && (
          <>
            <p className="leading-relaxed break-keep wrap-break-word whitespace-pre-wrap select-text">
              <MessageText body={current} />
            </p>
            <div className="mt-1.5">{writtenBy(notice)}</div>
            {isDropping ? (
              <div className="mt-3">
                <p className="text-[0.9rem] break-keep">채팅 맨 위에서 공지를 내릴까요? 기록에는 남아요.</p>
                <div className="mt-2 flex justify-end gap-1">
                  <Button variant="ghost" onClick={() => setIsDropping(false)}>
                    취소
                  </Button>
                  <Button variant="primary" disabled={mutation.isPending} onClick={() => post("", "공지사항을 내렸어요")}>
                    내리기
                  </Button>
                </div>
              </div>
            ) : (
              <div className="mt-3 flex justify-end gap-1">
                <Button variant="ghost" onClick={() => setIsDropping(true)}>
                  내리기
                </Button>
                <Button onClick={() => setDraft(current)}>수정하기</Button>
              </div>
            )}
          </>
        )
      )}
      {mutation.error && (
        <p role="alert" className="mt-2 text-[0.85rem] break-keep text-thread">
          {mutation.error.message}
        </p>
      )}
      {notice && (
        <section className="mt-5 border-t border-line pt-4">
          <h3 className="text-[0.9rem] font-bold">지난 기록</h3>
          {!historyQuery.data && <LoadState query={historyQuery} />}
          <ol className="mt-2 flex flex-col gap-3">
            {historyQuery.data?.map(item => (
              <li key={item.id} className="border-l-2 border-line pl-3">
                {writtenBy(item)}
                <p className={item.body ? "mt-0.5 leading-snug break-keep wrap-break-word whitespace-pre-wrap select-text" : "mt-0.5 text-muted"}>
                  {item.body || "공지사항을 내렸어요"}
                </p>
              </li>
            ))}
          </ol>
        </section>
      )}
    </Modal>
  );
};

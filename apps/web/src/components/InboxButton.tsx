import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { markInboxRead, type IInboxItem, type TPushKind } from "../api";
import { formatDateTime, formatRelativeTime } from "../dates";
import { josa } from "../josa";
import { queryKeys, useInbox, useMe } from "../queries";
import { navigate } from "../router";
import { BellIcon, cx, Modal } from "./ui";

const KIND_LABELS: Partial<Record<TPushKind, string>> = {
  poke: "콕 찌르기",
  question: "질문",
  answer: "답",
  chat: "대화",
  diary: "끄적끄적",
  comment: "댓글",
  like: "하트",
  schedule: "일정",
  gift: "선물",
  pet: "상태",
};

type TInbox = { items: IInboxItem[]; unread: number };

/** 머리줄 종 버튼. 상대가 나에게 한 일을 최근 40개까지 모아 보여 주고, 열어 보지 않은 게 있으면 빨간 점을 띄운다 */
export const InboxButton = ({ className }: { className: string }) => {
  const partner = useMe().data?.partner;
  const inbox = useInbox().data;
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  // 열자마자 읽음으로 바꾸므로, 이번에 새로 온 줄을 표시하려고 연 순간의 안 읽은 줄을 따로 기억한다.
  const [freshIds, setFreshIds] = useState<ReadonlySet<string>>(new Set());
  if (!partner) return null;

  const unread = inbox?.unread ?? 0;
  const markRead = () => {
    queryClient.setQueryData<TInbox>(queryKeys.inbox, old => old && { unread: 0, items: old.items.map(item => ({ ...item, unread: false })) });
    void markInboxRead().catch(() => queryClient.invalidateQueries({ queryKey: queryKeys.inbox }));
  };
  const open = () => {
    setFreshIds(new Set(inbox?.items.filter(item => item.unread).map(item => item.id)));
    setIsOpen(true);
    if (unread > 0) markRead();
  };
  // 목록을 보는 동안 새로 온 것도 닫을 때 읽은 것으로 둔다.
  const close = () => {
    setIsOpen(false);
    if ((queryClient.getQueryData<TInbox>(queryKeys.inbox)?.unread ?? 0) > 0) markRead();
  };

  return (
    <>
      <button type="button" aria-label={unread > 0 ? `${partner.nickname}의 새 소식 있음` : `${partner.nickname}의 소식`} onClick={open} className={cx(className, "relative")}>
        <BellIcon />
        {unread > 0 && <span className="absolute top-1.5 right-1.5 size-2.5 rounded-full border-2 border-paper bg-thread" aria-hidden />}
      </button>
      {isOpen && (
        <Modal label={`${partner.nickname}의 소식`} title={`${partner.nickname}의 소식`} onClose={close} className="max-w-md!">
          {!inbox || inbox.items.length === 0 ? (
            <p className="py-6 text-center text-[0.95rem] break-keep text-muted">
              {josa(partner.nickname, "이", "가")} 콕 찌르거나 선물을 보내면 여기에 모여요.
            </p>
          ) : (
            <ul className="-mx-3.5 flex flex-col gap-1.5">
              {inbox.items.map(item => (
                <li key={item.id}>
                  <InboxRow
                    item={item}
                    isFresh={item.unread || freshIds.has(item.id)}
                    onOpen={() => {
                      close();
                      navigate(item.path);
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}
    </>
  );
};

const InboxRow = ({ item, isFresh, onOpen }: { item: IInboxItem; isFresh: boolean; onOpen: () => void }) => (
  <button type="button" onClick={onOpen} className={cx("flex w-full flex-col gap-0.5 rounded-2xl px-3 py-2.5 text-left hover:bg-paper active:opacity-60", isFresh && "bg-thread/8")}>
    <span className="flex items-center gap-1.5 text-[0.75rem] text-muted">
      {isFresh && <span className="size-1.5 shrink-0 rounded-full bg-thread" aria-label="새 소식" />}
      <span className="font-semibold">{KIND_LABELS[item.kind] ?? "소식"}</span>
      <time dateTime={item.createdAt} title={formatDateTime(item.createdAt)} className="ml-auto shrink-0 tabular-nums">
        {formatRelativeTime(item.createdAt)}
      </time>
    </span>
    {item.title && <span className="truncate text-[0.95rem] font-semibold">{item.title}</span>}
    <span className="line-clamp-2 text-[0.95rem] break-keep">{item.body}</span>
  </button>
);

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useRoute } from "@/app/router";
import { type IInboxItem } from "@/features/inbox/api";
import { type TPushKind } from "@/shared/api/types";
import { formatDateTime, formatRelativeTime } from "@/shared/lib/dates";
import { errorText } from "@/shared/lib/errorText";
import { freshItems } from "@/features/inbox/freshItems";
import { inboxItemKey, openInboxItem } from "@/features/inbox/inboxToast";
import { removedBatchOf, type IRemovedItem } from "@/features/inbox/inboxItems";
import { useClearInboxMutation, useDeleteInboxItemMutation, useMarkInboxReadMutation, useRestoreInboxItemsMutation } from "@/features/inbox/mutations";
import { queryKeys } from "@/shared/api/queryClient";
import { useInbox } from "@/features/inbox/queries";
import { useMe } from "@/features/account/queries";
import { PokeDialog } from "@/features/poke/components/PokeDialog";
import { LoadState } from "@/shared/ui/LoadState";
import { useToast } from "@/shared/ui/Toast";
import { BellIcon, Button, cx, Modal, TAP_AREA } from "@/shared/ui/ui";

const KIND_LABELS: Partial<Record<TPushKind, string>> = {
  poke: "콕 찌르기",
  question: "질문",
  answer: "답",
  chat: "대화",
  diary: "끄적끄적",
  comment: "댓글",
  like: "하트",
  schedule: "일정",
  reminder: "일정",
  anniversary: "기념일",
  gift: "선물",
  thanks: "선물",
  pet: "연인 키우기",
  bucket: "버킷리스트",
  food: "먹도감",
  play: "놀도감",
  booth: "네컷",
  map: "찾아가기",
  flag: "깃발",
  grant: "운영자",
  couple: "우리 둘",
};

type TInbox = { items: IInboxItem[]; unread: number };

/** 머리줄 종 버튼. 상대와 운영자가 나에게 한 일을 최근 40개까지 모아 보여 주고, 열어 보지 않은 게 있으면 빨간 점을 띄운다 */
export const InboxButton = ({ className }: { className: string }) => {
  const me = useMe().data;
  const partner = me?.partner;
  const inboxQuery = useInbox();
  const inbox = inboxQuery.data;
  const queryClient = useQueryClient();
  const toast = useToast();
  const markInboxRead = useMarkInboxReadMutation();
  const deleteInboxItem = useDeleteInboxItemMutation();
  const clearInbox = useClearInboxMutation();
  const restoreInboxItems = useRestoreInboxItemsMutation();
  const [isOpen, setIsOpen] = useState(false);
  const [isPokeOpen, setIsPokeOpen] = useState(false);
  const [freshKeys, setFreshKeys] = useState<ReadonlySet<string>>(new Set());
  const removedRef = useRef<IRemovedItem[]>([]);
  const openedPathRef = useRef<string>(undefined);
  const route = useRoute();
  const leave = useEffectEvent(() => {
    if (isOpen && openedPathRef.current !== location.pathname) close();
  });
  // 창 위에 뜬 토스트를 눌러 다른 화면으로 가면, 돌아왔을 때 창이 다시 나오지 않게 닫는다.
  useEffect(() => leave(), [route]);

  const unread = inbox?.unread ?? 0;
  const markRead = () => markInboxRead.mutate();
  const open = () => {
    setFreshKeys(freshItems.open(inbox?.items ?? []));
    openedPathRef.current = location.pathname;
    setIsOpen(true);
    if (unread > 0) markRead();
  };
  // 목록을 보는 동안 새로 온 것도 닫을 때 읽은 것으로 둔다.
  const close = () => {
    setIsOpen(false);
    const latest = queryClient.getQueryData<TInbox>(queryKeys.inbox);
    freshItems.close(latest?.items ?? []);
    if ((latest?.unread ?? 0) > 0) markRead();
  };
  // 확인을 묻지 않고 바로 지우는 대신 잠깐 토스트를 눌러 되돌릴 수 있게 한다.
  const restore = (items: IInboxItem[]) => {
    removedRef.current = [];
    restoreInboxItems.mutate(items, {
      onSuccess: () => toast("소식을 되돌렸어요", "light"),
      onError: reason => toast(errorText(reason), "error"),
    });
  };
  const failToRemove = () => toast("소식을 지우지 못했어요. 다시 해 주세요", "error");
  const remove = (item: IInboxItem) => {
    deleteInboxItem.mutate(item, { onError: failToRemove });
    // 토스트는 하나씩만 떠서, 이어서 지운 것을 묶지 않으면 마지막 것만 되돌릴 수 있다.
    const batch = (removedRef.current = removedBatchOf(removedRef.current, item, Date.now()));
    toast(batch.length > 1 ? `소식 ${batch.length}개를 지웠어요. 누르면 모두 되돌려요` : "소식을 지웠어요. 누르면 되돌려요", "light", undefined, () =>
      restore(batch.map(each => each.item)),
    );
  };
  const clear = (items: IInboxItem[]) => {
    clearInbox.mutate(items, { onError: failToRemove });
    toast("소식을 모두 지웠어요. 누르면 되돌려요", "light", undefined, () => restore(items));
  };

  if (!partner) return null;

  return (
    <>
      <button type="button" aria-label={unread > 0 ? "받은 소식, 새 소식 있음" : "받은 소식"} onClick={open} className={cx(className, "relative")}>
        <BellIcon />
        {unread > 0 && <span className="absolute top-1.5 right-1.5 size-2.5 rounded-full border-2 border-paper bg-thread" aria-hidden />}
      </button>
      {isOpen && (
        // 상대가 한 일과 운영자가 보낸 지급 소식이 함께 모여서 상대 이름을 넣지 않는다.
        <Modal label="받은 소식" title="받은 소식" onClose={close} className="max-w-lg!">
          {!inbox ? (
            <LoadState query={inboxQuery} className="py-6" />
          ) : inbox.items.length === 0 ? (
            <div className="py-6 text-center break-keep">
              <p className="text-[0.95rem] font-bold">받은 소식이 없어요</p>
              <p className="mt-1 text-[0.9rem] text-muted">{partner.nickname}의 글과 댓글, 하트, 콕 찌르기, 일정, 선물 같은 소식이 여기에 모여요.</p>
            </div>
          ) : (
            <>
              <ul className="-mx-5 flex flex-col divide-y divide-line border-y border-line">
                {inbox.items.map(item => (
                  <InboxRow
                    key={item.id}
                    item={item}
                    isFresh={item.unread || freshKeys.has(inboxItemKey(item))}
                    onOpen={() => {
                      close();
                      freshItems.visit(item);
                      openInboxItem(item, () => setIsPokeOpen(true));
                    }}
                    onDelete={() => remove(item)}
                  />
                ))}
              </ul>
              {inbox.items.length > 1 && (
                <div className="mt-3 flex justify-center">
                  <Button variant="ghost" onClick={() => clear(inbox.items)}>
                    모두 지우기
                  </Button>
                </div>
              )}
            </>
          )}
        </Modal>
      )}
      {isPokeOpen && <PokeDialog partnerName={partner.nickname} isQuiet={me?.quietMode ?? false} onClose={() => setIsPokeOpen(false)} />}
    </>
  );
};

const InboxRow = ({ item, isFresh, onOpen, onDelete }: { item: IInboxItem; isFresh: boolean; onOpen: () => void; onDelete: () => void }) => (
  <li className={cx("flex items-start hover:bg-paper", isFresh && "bg-amber-100/70 dark:bg-amber-300/10")}>
    <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 flex-col gap-0.5 py-3 pl-5 text-left active:opacity-60">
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
    {/* 창의 닫기(X)와 헷갈려 닫으려다 지우지 않게 휴지통 모양을 쓴다. */}
    <button
      type="button"
      aria-label="이 소식 지우기"
      onClick={onDelete}
      className={cx("mt-1 mr-2 ml-2 flex size-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-line hover:text-ink active:opacity-60", TAP_AREA)}
    >
      <TrashIcon />
    </button>
  </li>
);

const TrashIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className="size-[18px]" aria-hidden>
    <path d="M4.5 7h15M9.5 7V5.2c0-.7.5-1.2 1.2-1.2h2.6c.7 0 1.2.5 1.2 1.2V7M6.5 7l.8 11.6c.1 1 .9 1.9 2 1.9h5.4c1.1 0 1.9-.9 2-1.9L17.5 7M10.2 11v5.5M13.8 11v5.5" />
  </svg>
);

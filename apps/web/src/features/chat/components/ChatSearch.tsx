import { useEffect, useState } from "react";
import type { IChatHit } from "@/features/chat/api";
import { useChatSearch } from "@/features/chat/queries";
import { markMatches, snippetOf } from "@/features/chat/searchText";
import { inkOf } from "@/shared/lib/colors";
import { formatDateTime } from "@/shared/lib/dates";
import { LoadMore } from "@/shared/ui/LoadMore";
import { LoadState } from "@/shared/ui/LoadState";
import { Modal } from "@/shared/ui/ui";

const TYPING_MS = 250;
const KIND_LABELS: Partial<Record<IChatHit["kind"], string>> = { question: "정하자", gift: "선물", notice: "공지사항" };

/** 채팅에서 말을 찾는다. 고르면 onPick이 그 메시지로 데려간다 */
export const ChatSearch = ({
  initialQ = "",
  personOf,
  onPick,
  onClose,
}: {
  /** 앞서 찾던 말. 목록을 다시 열 때 이어서 보여 준다 */
  initialQ?: string;
  personOf: (authorId: string) => { name: string; color: string };
  onPick: (hit: IChatHit, q: string) => void;
  onClose: () => void;
}) => {
  const [text, setText] = useState(initialQ);
  const [q, setQ] = useState(initialQ);
  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), TYPING_MS);
    return () => clearTimeout(timer);
  }, [text]);
  const query = useChatSearch(q);
  const hits = query.data?.pages.flatMap(page => page.hits);
  return (
    <Modal label="채팅 검색" title="채팅 검색" onClose={onClose}>
      <input
        autoFocus
        type="search"
        value={text}
        maxLength={100}
        enterKeyHint="search"
        aria-label="찾을 말"
        placeholder="메시지, 공지사항, 질문에서 찾기"
        onChange={event => setText(event.target.value)}
        onKeyDown={event => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          setQ(text.trim());
          event.currentTarget.blur();
        }}
        className="h-11 w-full rounded-full border border-line bg-paper/60 px-4 outline-none placeholder:text-muted/70 focus:border-ink/40 [&::-webkit-search-cancel-button]:hidden"
      />
      {q && !hits && <LoadState query={query} />}
      {q && hits?.length === 0 && <p className="py-10 text-center text-muted">찾은 메시지가 없어요</p>}
      {q && hits && hits.length > 0 && (
        <ul className="mt-2 divide-y divide-line">
          {hits.map(hit => {
            const { name, color } = personOf(hit.authorId);
            const kind = KIND_LABELS[hit.kind];
            return (
              <li key={hit.id}>
                <button type="button" onClick={() => onPick(hit, q)} className="w-full py-2.5 text-left active:opacity-60">
                  <span className="flex items-center justify-between gap-2 text-[0.8rem] text-muted">
                    <span className="min-w-0 truncate">
                      <span className="font-bold" style={{ color: inkOf(color) }}>
                        {name}
                      </span>
                      {kind && ` ${kind}`}
                    </span>
                    <span className="shrink-0">{formatDateTime(hit.createdAt)}</span>
                  </span>
                  <span className="mt-0.5 line-clamp-2 leading-snug break-keep wrap-break-word">
                    {markMatches(snippetOf(hit.questionTitle || hit.body, q), q).map((part, index) =>
                      part.isMatch ? (
                        <mark key={index} className="bg-transparent font-bold text-thread">
                          {part.text}
                        </mark>
                      ) : (
                        part.text
                      ),
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {q && <LoadMore query={query} />}
    </Modal>
  );
};

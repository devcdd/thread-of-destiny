import { useEffect } from "react";
import type { IChatHit } from "@/features/chat/api";
import { useChatSearch } from "@/features/chat/queries";
import { hitsAround } from "@/features/chat/searchHits";
import { ChevronIcon, CloseIcon, cx } from "@/shared/ui/ui";
import { SearchIcon } from "./ChatIcons";

// 찾은 말이 보일 자리를 넓히려고 가로는 좁히고, 누르는 자리는 바 높이만큼 둔다.
const BUTTON = "flex h-11 w-8 shrink-0 items-center justify-center rounded-full text-muted enabled:hover:text-ink enabled:active:opacity-60 disabled:opacity-30";

/** 검색 결과를 고른 뒤 채팅 위에 남는 바. 화살표로 앞뒤 결과로 옮겨 가고, 찾은 말을 누르면 목록을 다시 연다 */
export const ChatSearchBar = ({ q, seq, onGo, onOpen, onClose }: { q: string; /** 보고 있는 결과의 차례 */ seq: number; onGo: (hit: IChatHit) => void; onOpen: () => void; onClose: () => void }) => {
  const { data, hasNextPage, isFetching, isFetchNextPageError, fetchNextPage } = useChatSearch(q);
  const hits = data?.pages.flatMap(page => page.hits) ?? [];
  const { older, newer, position } = hitsAround(hits, seq);
  // 받아 둔 결과의 끝에 닿으면 위 화살표를 누르기 전에 다음 쪽을 받아 둔다.
  const needsMore = !older && hasNextPage;
  useEffect(() => {
    if (needsMore && !isFetching && !isFetchNextPageError) void fetchNextPage();
  }, [needsMore, isFetching, isFetchNextPageError, fetchNextPage]);
  return (
    <div role="group" aria-label="채팅 검색 결과" className="flex h-11 w-full items-center rounded-2xl border border-line bg-card pr-1.5 pl-3.5 text-[0.9rem]">
      <button type="button" aria-label={`${q} 검색 결과 목록 열기`} aria-haspopup="dialog" onClick={onOpen} className="flex h-full min-w-0 flex-1 items-center gap-2 text-left active:opacity-60">
        <SearchIcon className="size-4.5 shrink-0 text-muted" />
        <span className="truncate">{q}</span>
      </button>
      <span role="status" className="shrink-0 pr-1 pl-2 text-[0.85rem] text-muted tabular-nums">
        <span className="sr-only">검색 결과 </span>
        {position}/{hits.length}
        {hasNextPage && "+"}
      </span>
      <button type="button" aria-label="이전 검색 결과" disabled={!older && (!hasNextPage || isFetching)} onClick={() => (older ? onGo(older) : void fetchNextPage())} className={BUTTON}>
        <span aria-hidden className="-rotate-90">
          <ChevronIcon direction="right" />
        </span>
      </button>
      <button type="button" aria-label="다음 검색 결과" disabled={!newer} onClick={() => newer && onGo(newer)} className={BUTTON}>
        <span aria-hidden className="rotate-90">
          <ChevronIcon direction="right" />
        </span>
      </button>
      <button type="button" aria-label="검색 끝내기" onClick={onClose} className={cx(BUTTON, "[&_svg]:size-4")}>
        <CloseIcon />
      </button>
    </div>
  );
};

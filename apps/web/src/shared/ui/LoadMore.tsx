import { useEffect, useRef } from "react";
import { LoadState } from "./LoadState";
import { Button } from "./ui";

/** useInfiniteQuery가 돌려준 값에서 LoadMore가 보는 것만 */
interface IMoreQuery {
  error: unknown;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  isPaused: boolean;
  fetchNextPage: () => unknown;
}

/**
 * 끝을 알리는 칸이 화면에 들어오면 다음 쪽을 받는다. 칸을 못 보는 환경을 위해 더 보기 버튼도 둔다.
 * 받다 실패하면 저절로 되풀이하지 않고, 인터넷이 끊겼을 때처럼 그 이유를 LoadState로 그린다
 */
export const LoadMore = ({ query }: { query: IMoreQuery }) => {
  const { error, hasNextPage, isFetchingNextPage: isFetching, isFetchNextPageError: isFailed, isPaused, fetchNextPage } = query;
  const sentinelRef = useRef<HTMLDivElement>(null);
  const canFetch = hasNextPage && !isFetching && !isFailed;
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !canFetch) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) void fetchNextPage();
    });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [canFetch, fetchNextPage]);
  if (!hasNextPage) return null;
  return (
    <div ref={sentinelRef} className="mt-4 flex justify-center">
      {isFailed || isPaused ? (
        <LoadState query={{ error: isFailed ? error : undefined, isFetching, isPaused, refetch: fetchNextPage }} className="" />
      ) : (
        <Button disabled={isFetching} onClick={() => void fetchNextPage()}>
          {isFetching ? "불러오는 중" : "더 보기"}
        </Button>
      )}
    </div>
  );
};

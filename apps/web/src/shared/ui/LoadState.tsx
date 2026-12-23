import { errorText } from "@/shared/lib/errorText";
import { Button, cx } from "./ui";

/** useQuery가 돌려준 값에서 LoadState가 보는 것만 */
export interface ILoadQuery {
  error: unknown;
  isFetching: boolean;
  /** 인터넷이 끊겨 요청을 보내지 않고 기다리는지. 다시 연결되면 저절로 이어서 받는다 */
  isPaused?: boolean;
  refetch: () => unknown;
}

/**
 * 첫 불러오기를 기다리거나 실패한 자리. 받는 중이면 "불러오는 중"을 조금 늦게 띄워서 금방 끝날 때 글자가 번쩍이지 않고,
 * 실패하면 그 이유와 다시 시도 버튼을 그린다. 여러 쿼리를 넘기면 실패한 것만 다시 받는다. 인터넷이 끊겨 멈췄으면 그렇다고 알린다.
 * 데이터를 받은 뒤에 다시 받다 실패한 것은 보여 주지 않으니, 데이터가 없을 때만 그린다.
 * className의 기본값은 위아래 여백이라, 넘기면 여백을 갈아 끼운다
 */
export const LoadState = ({
  query,
  loadingText = "불러오는 중",
  className = "py-16",
}: {
  query: ILoadQuery | readonly ILoadQuery[];
  loadingText?: string;
  className?: string;
}) => {
  const queries: readonly ILoadQuery[] = Array.isArray(query) ? query : [query as ILoadQuery];
  const failed = queries.filter(each => each.error);
  if (failed.length === 0 && queries.some(each => each.isPaused)) {
    return (
      <p role="status" className={cx("text-center break-keep text-muted", className)}>
        인터넷 연결이 끊겼어요. 다시 연결되면 이어서 불러올게요
      </p>
    );
  }
  if (failed.length === 0) {
    return <p className={cx("animate-[fade-in_200ms_400ms_both] text-center text-muted", className)}>{loadingText}</p>;
  }
  const isRetrying = failed.some(each => each.isFetching);
  return (
    <div role="alert" className={cx("flex flex-col items-center gap-3 text-center", className)}>
      <p className="text-[0.95rem] break-keep text-thread">{errorText(failed[0]!.error)}</p>
      <Button variant="primary" disabled={isRetrying} onClick={() => failed.forEach(each => void each.refetch())}>
        {isRetrying ? "다시 하는 중" : "다시 시도"}
      </Button>
    </div>
  );
};

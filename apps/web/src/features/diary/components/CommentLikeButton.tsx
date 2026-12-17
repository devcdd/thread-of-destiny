import { useEffect, useRef, useState, type PointerEvent } from "react";
import { setCommentLike, type IComment } from "@/features/diary/api";
import { haptic } from "@/shared/lib/haptics";
import { useToast } from "@/shared/ui/Toast";
import { cx, HeartIcon } from "@/shared/ui/ui";

// 켰다 껐다를 빠르게 반복하면 마지막 상태만 보낸다.
const FLUSH_MS = 400;
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_SLOP_PX = 24;

/** 댓글 하트 상태. 누르면 화면에 바로 반영하고 서버에는 잠시 모았다가 마지막 상태만 보낸다 */
export const useCommentLike = (comment: IComment) => {
  const [liked, setLiked] = useState(comment.liked);
  const [bump, setBump] = useState(0);
  const toast = useToast();
  const likedRef = useRef(comment.liked);
  const savedRef = useRef(comment.liked);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  // 댓글을 다시 받으면 서버 값을 따르되, 보내려고 기다리는 동안에는 누른 상태를 지킨다.
  useEffect(() => {
    savedRef.current = comment.liked;
    if (timerRef.current !== undefined) return;
    likedRef.current = comment.liked;
    setLiked(comment.liked);
  }, [comment.liked]);

  const flush = (keepalive = false) => {
    clearTimeout(timerRef.current);
    timerRef.current = undefined;
    const want = likedRef.current;
    if (want === savedRef.current) return;
    void setCommentLike(comment.id, want, keepalive)
      .then(() => {
        savedRef.current = want;
      })
      .catch((reason: unknown) => {
        likedRef.current = savedRef.current;
        setLiked(savedRef.current);
        toast(reason instanceof Error ? reason.message : String(reason), "error");
      });
  };
  const flushRef = useRef(flush);
  flushRef.current = flush;
  // 다른 날짜로 넘기거나 화면을 떠나도 마지막으로 누른 상태를 버리지 않는다.
  useEffect(() => () => flushRef.current(true), []);

  const set = (next: boolean) => {
    haptic("light");
    if (next) setBump(value => value + 1);
    if (next === likedRef.current) return;
    likedRef.current = next;
    setLiked(next);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => flushRef.current(), FLUSH_MS);
  };

  return { liked, bump, toggle: () => set(!likedRef.current), like: () => set(true) };
};

/**
 * 댓글을 두 번 톡톡 치면 onDoubleTap을 부른다. iOS 웹뷰는 dblclick을 믿을 수 없어서 탭 사이 시간과 거리를 직접 잰다.
 * 버튼, 링크, 입력칸, 음성 재생 줄을 친 것은 세지 않는다
 */
export const useDoubleTap = (onDoubleTap: () => void) => {
  const lastRef = useRef<{ at: number; x: number; y: number }>(undefined);
  return {
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      if ((event.target as HTMLElement).closest("button, a, input, textarea, [role=slider], [role=menu]")) {
        lastRef.current = undefined;
        return;
      }
      const last = lastRef.current;
      const tap = { at: event.timeStamp, x: event.clientX, y: event.clientY };
      if (last && tap.at - last.at < DOUBLE_TAP_MS && Math.hypot(tap.x - last.x, tap.y - last.y) < DOUBLE_TAP_SLOP_PX) {
        lastRef.current = undefined;
        onDoubleTap();
        return;
      }
      lastRef.current = tap;
    },
    // 마우스로 두 번 누르면 브라우저가 단어를 골라 버린다.
    onMouseDown: (event: { detail: number; preventDefault: () => void }) => {
      if (event.detail > 1) event.preventDefault();
    },
  };
};

/** 상대 댓글이면 켜고 끄는 하트, 내 댓글이면 상대가 눌렀을 때만 채운 하트를 보여 준다 */
export const CommentLikeButton = ({ like, canLike }: { like: ReturnType<typeof useCommentLike>; canLike: boolean }) => {
  const { liked, bump, toggle } = like;
  if (!canLike) {
    if (!liked) return null;
    return (
      <span className="-my-1.5 flex size-8 shrink-0 items-center justify-center text-thread" aria-label="상대가 좋아요를 눌렀어요">
        <HeartIcon filled className="size-4" />
      </span>
    );
  }

  return (
    <button
      type="button"
      aria-label="댓글 좋아요"
      aria-pressed={liked}
      onClick={toggle}
      // touch-manipulation이 없으면 iOS가 빠른 두 번 탭을 화면 확대로 보고 탭을 삼킨다.
      className={cx(
        "-my-1.5 flex size-8 shrink-0 touch-manipulation items-center justify-center rounded-full select-none active:opacity-60",
        liked ? "text-thread" : "text-muted hover:text-ink",
      )}
    >
      <span key={bump} className={cx(bump > 0 && "animate-[like-pop_220ms_ease-out]")}>
        <HeartIcon filled={liked} className="size-4" />
      </span>
    </button>
  );
};

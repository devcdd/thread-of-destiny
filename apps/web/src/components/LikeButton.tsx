import { useEffect, useRef, useState } from "react";
import { addLikes, type IEntry } from "../api";
import { formatCount } from "../count";
import { haptic } from "../haptics";
import { useMe } from "../queries";
import { useToast } from "./Toast";
import { cx } from "./ui";

// 연타가 끝나고 이만큼 지나면 모은 수를 한 번에 보낸다.
const FLUSH_MS = 600;
// 서버가 한 번에 받는 최대 수. 계속 누르고 있어도 이만큼 모이면 바로 보낸다.
const BATCH_MAX = 200;

const HeartIcon = ({ filled }: { filled: boolean }) => (
  <svg viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" className="size-[18px]" aria-hidden>
    <path d="M12 21C6 16.5 2.5 13 2.5 8.8 2.5 6 4.6 4 7.2 4c2.4 0 4.4 2.6 4.8 7 .4-4.4 2.4-7 4.8-7 2.6 0 4.7 2 4.7 4.8 0 4.2-3.5 7.7-9.5 12.2Z" />
  </svg>
);

/** 상대 글이면 여러 번 누를 수 있는 하트, 내 글이면 받은 수만 보여 준다 */
export const LikeButton = ({ entry, canLike }: { entry: IEntry; canLike: boolean }) => {
  const [pending, setPending] = useState(0);
  // 보낸 뒤 서버가 돌려준 합계. 하루 정보를 다시 받으면 entry.likes가 따라온다.
  const [sent, setSent] = useState<{ likes: number; myLikes: number }>();
  const [bump, setBump] = useState(0);
  const partnerName = useMe().data?.partner?.nickname ?? "상대";
  const toast = useToast();
  const pendingRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const flush = (keepalive = false) => {
    clearTimeout(timerRef.current);
    const count = pendingRef.current;
    if (count === 0) return;
    pendingRef.current = 0;
    void addLikes(entry.id, count, keepalive)
      .then(totals => {
        setSent(totals);
        toast(`${partnerName}에게 하트${count > 1 ? ` ${count}개를` : "를"} 보냈어요`, "light", (
          <span className="text-thread">
            <HeartIcon filled />
          </span>
        ));
      })
      .catch((reason: unknown) => toast(reason instanceof Error ? reason.message : String(reason), "error"))
      .finally(() => setPending(value => Math.max(0, value - count)));
  };
  const flushRef = useRef(flush);
  flushRef.current = flush;
  // 다른 날짜로 넘기거나 화면을 떠나도 모아 둔 수를 버리지 않는다.
  useEffect(() => () => flushRef.current(true), []);

  const likes = Math.max(entry.likes, sent?.likes ?? 0) + pending;
  const myLikes = Math.max(entry.myLikes, sent?.myLikes ?? 0) + pending;

  if (!canLike) {
    if (likes === 0) return null;
    return (
      <span className="flex items-center gap-1 text-thread" aria-label={`좋아요 ${likes}개`}>
        <HeartIcon filled />
        <span className="font-sans tabular-nums">{formatCount(likes)}</span>
      </span>
    );
  }

  return (
    <button
      type="button"
      aria-label={`좋아요, 지금 ${likes}개`}
      onClick={() => {
        haptic("light");
        pendingRef.current += 1;
        setPending(value => value + 1);
        setBump(value => value + 1);
        clearTimeout(timerRef.current);
        if (pendingRef.current >= BATCH_MAX) flush();
        else timerRef.current = setTimeout(() => flushRef.current(), FLUSH_MS);
      }}
      className={cx("flex items-center gap-1 rounded-full px-1.5 py-0.5 select-none", myLikes > 0 ? "text-thread" : "hover:text-ink")}
    >
      <span key={bump} className={cx(bump > 0 && "animate-[like-pop_220ms_ease-out]")}>
        <HeartIcon filled={myLikes > 0} />
      </span>
      {likes > 0 && <span className="font-sans tabular-nums">{formatCount(likes)}</span>}
    </button>
  );
};

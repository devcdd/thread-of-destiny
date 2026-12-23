import { useRef, useState } from "react";
import type { IEntry } from "@/features/diary/api";
import { formatCount } from "@/features/diary/count";
import { useAddLikesMutation } from "@/features/diary/mutations";
import { haptic } from "@/shared/lib/haptics";
import { useHoldRepeat } from "@/shared/hooks/useHoldRepeat";
import { useMe } from "@/features/account/queries";
import { hasSeenLikeHoldHint, markLikeHoldHintSeen } from "@/shared/lib/settings";
import { useToast } from "@/shared/ui/Toast";
import { cx, HeartIcon } from "@/shared/ui/ui";
import { errorText } from "@/shared/lib/errorText";
import { useDebouncedFlush } from "@/shared/hooks/useDebouncedFlush";

// 연타가 끝나고 이만큼 지나면 모은 수를 한 번에 보낸다.
const FLUSH_MS = 600;
// 서버가 한 번에 받는 최대 수. 계속 누르고 있어도 이만큼 모이면 바로 보낸다.
const BATCH_MAX = 200;
// 피어오르는 하트가 사라지는 시간. index.css의 like-float와 맞춘다.
const FLOAT_MS = 700;
// 연달아 누를 때 하트가 한 줄로 겹치지 않게 차례로 옆으로 흩뿌린다.
const DRIFTS = [-10, 8, -4, 12, -12, 4];

/** 상대 글이면 여러 번 누를 수 있는 하트, 내 글이면 받은 수만 보여 준다 */
export const LikeButton = ({ entry, canLike }: { entry: IEntry; canLike: boolean }) => {
  const [pending, setPending] = useState(0);
  // 보낸 뒤 서버가 돌려준 합계. 하루 정보를 다시 받으면 entry.likes가 따라온다.
  const [sent, setSent] = useState<{ likes: number; myLikes: number }>();
  const [bump, setBump] = useState(0);
  const [floats, setFloats] = useState<{ id: number; drift: number }[]>([]);
  const partnerName = useMe().data?.partner?.nickname ?? "상대";
  const toast = useToast();
  const add = useAddLikesMutation(entry.day);
  const pendingRef = useRef(0);

  // 다른 날짜로 넘기거나 화면을 떠나도 모아 둔 수를 버리지 않는다.
  const { schedule, flushNow } = useDebouncedFlush(keepalive => {
    const count = pendingRef.current;
    if (count === 0) return;
    pendingRef.current = 0;
    void add
      .mutateAsync({ entryId: entry.id, count, keepalive })
      .then(totals => {
        setSent(totals);
        // 한 번씩만 눌러 온 사람에게 처음 한 번만 꾹 누르기를 알려 준다. 이미 여러 개를 보냈으면 아는 것으로 본다.
        const showsHint = count === 1 && !hasSeenLikeHoldHint();
        markLikeHoldHintSeen();
        const sentMessage = `${partnerName}에게 하트${count > 1 ? ` ${count}개를` : "를"} 보냈어요`;
        toast(showsHint ? `${sentMessage}. 꾹 누르고 있으면 연달아 보낼 수 있어요` : sentMessage, "light", (
          <span className="text-thread">
            <HeartIcon filled />
          </span>
        ));
      })
      .catch((reason: unknown) => toast(errorText(reason), "error"))
      .finally(() => setPending(value => Math.max(0, value - count)));
  }, FLUSH_MS);

  const addOne = () => {
    haptic("light");
    pendingRef.current += 1;
    setPending(value => value + 1);
    setBump(value => value + 1);
    const id = Date.now() + Math.random();
    setFloats(list => [...list.slice(-5), { id, drift: DRIFTS[Math.floor(id) % DRIFTS.length]! }]);
    setTimeout(() => setFloats(list => list.filter(item => item.id !== id)), FLOAT_MS);
    if (pendingRef.current >= BATCH_MAX) flushNow();
    else schedule();
  };
  const hold = useHoldRepeat(addOne);

  const likes = Math.max(entry.likes, sent?.likes ?? 0) + pending;
  const myLikes = Math.max(entry.myLikes, sent?.myLikes ?? 0) + pending;

  if (!canLike) {
    if (likes === 0) return null;
    return (
      // 역할 없는 span의 aria-label은 스크린 리더가 대부분 읽지 않아서 읽을 글을 따로 둔다.
      <span className="flex items-center gap-1 text-thread">
        <HeartIcon filled />
        <span aria-hidden className="font-sans tabular-nums">
          {formatCount(likes)}
        </span>
        <span className="sr-only">받은 하트 {likes}개</span>
      </span>
    );
  }

  return (
    <button
      type="button"
      aria-label={`하트, 지금 ${likes}개`}
      ref={hold.ref}
      {...hold.handlers}
      onClick={() => {
        if (!hold.consumeClick()) addOne();
      }}
      // touch-manipulation이 없으면 iOS가 빠른 두 번 탭을 화면 확대로 보고 탭을 삼킨다.
      // 보이는 크기는 그대로 두고 after로 누르는 자리만 넓힌다. 누를 때는 하트와 숫자만 흐리게 해서 떠오르는 하트는 또렷하게 둔다.
      className={cx(
        "group relative -my-2 flex min-h-9 min-w-9 touch-manipulation items-center justify-center gap-1 rounded-full px-1.5 py-0.5 select-none [-webkit-touch-callout:none] after:absolute after:-inset-2",
        myLikes > 0 ? "text-thread" : "hover:text-ink",
      )}
    >
      {/* 하트는 누를 때마다 새로 그려진다. 포인터 이벤트의 대상이 되면 누르는 중에 대상이 사라지므로 버튼이 직접 받게 한다. */}
      <span key={bump} className={cx("pointer-events-none group-active:opacity-60", bump > 0 && "animate-[like-pop_220ms_ease-out]")}>
        <HeartIcon filled={myLikes > 0} />
      </span>
      {likes > 0 && <span className="pointer-events-none font-sans tabular-nums group-active:opacity-60">{formatCount(likes)}</span>}
      <span aria-hidden className="pointer-events-none absolute top-0 left-1.5 text-thread motion-reduce:hidden">
        {floats.map(({ id, drift }) => (
          <span key={id} className="absolute top-0 left-0 animate-[like-float_700ms_ease-out_both]" style={{ "--drift": `${drift}px` } as React.CSSProperties}>
            <HeartIcon filled className="size-3.5" />
          </span>
        ))}
      </span>
    </button>
  );
};

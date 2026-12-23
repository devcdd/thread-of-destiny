import { type IQuestion } from "@/features/questions/api";
import { canPoke, nextPokeAtOf, waitingTextOf } from "@/features/questions/questionStatus";
import { useNow } from "@/shared/hooks/useNow";
import { formatTime } from "@/shared/lib/dates";
import { Button } from "@/shared/ui/ui";

/** 누구의 답이 남았는지와 콕 찌르기. 찌른 뒤에는 언제 다시 찌를 수 있는지 적는다 */
export const WaitingRow = ({
  question: q,
  partnerName,
  isQuiet,
  isBusy,
  onPoke,
}: {
  question: IQuestion;
  partnerName: string;
  isQuiet: boolean;
  isBusy: boolean;
  onPoke: () => void;
}) => {
  // 적어 둔 때가 되면 화면을 다시 열지 않아도 버튼이 켜진다.
  const now = useNow(5_000);
  const text = waitingTextOf(q, partnerName);
  if (!text) return null;
  const nextPokeAt = nextPokeAtOf(q, now);
  const notes = [isQuiet && "살금살금 모드라 알림은 가지 않아요.", nextPokeAt && `${formatTime(nextPokeAt)}에 다시 찌를 수 있어요.`].filter(Boolean);
  return (
    <div className="mt-4 border-t border-dashed border-line pt-3 text-[0.9rem] text-muted">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="break-keep">{text}</span>
        {canPoke(q) && (
          <Button
            disabled={nextPokeAt !== undefined || isBusy}
            aria-label={nextPokeAt ? undefined : `${partnerName}에게 이 질문에 답해 달라고 콕 찌르기`}
            onClick={onPoke}
          >
            {nextPokeAt ? "콕 찔렀어요" : "콕 찌르기"}
          </Button>
        )}
      </div>
      {canPoke(q) && notes.length > 0 && <p className="mt-1.5 text-right text-[0.8rem] break-keep">{notes.join(" ")}</p>}
    </div>
  );
};

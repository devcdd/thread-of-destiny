import type { IPetAffection } from "@/features/pet/api";
import { cx, TAP_AREA_Y } from "@/shared/ui/ui";
import { AffectionIcon } from "./PetIcons";
import { levelProgressOf, XP_GREEN } from "./XpTrack";
import { YarnTally } from "./YarnTally";

/**
 * 나가기 버튼 오른쪽에 묶어 둔 애정 레벨과 내 실타래. 레벨은 레벨 팝업을, 실타래는 실타래 창을 연다.
 * 실타래는 누구 캐릭터를 보든 내 것이다. 레벨 밑의 막대는 다음 레벨까지 모은 경험치다. 받을 보상이 있으면 레벨에 빨간 점을, 기념일이라 경험치가 두 배면 ×2를 단다
 */
export const StatusCard = ({
  affection,
  points,
  holdsPoints = false,
  knowsPoints,
  hasReward,
  isFever,
  onOpenLevel,
  onOpenWallet,
}: {
  affection?: IPetAffection;
  points: number;
  /** 팝업이 화면을 가려서 바뀐 실타래를 아직 세지 않는다 */
  holdsPoints?: boolean;
  /** points가 서버에서 막 받은 수인지. 아니면 바뀌어도 받거나 쓴 것으로 세지 않는다 */
  knowsPoints: boolean;
  hasReward: boolean;
  isFever: boolean;
  onOpenLevel: () => void;
  onOpenWallet: () => void;
}) => {
  const yarn = points.toLocaleString("ko-KR");
  const level = affection?.level;
  const percent = affection ? Math.round(levelProgressOf(affection) * 100) : 0;
  const part = cx("flex h-full items-center", TAP_AREA_Y, "active:scale-95");
  return (
    <div className="game-key flex h-11 shrink-0 items-center rounded-full text-[0.9rem] font-bold whitespace-nowrap @max-[15.5rem]:text-[0.76rem]">
      {level !== undefined && (
        <>
          <button
            type="button"
            onClick={onOpenLevel}
            aria-label={`애정 레벨 ${level}, 경험치 ${percent}%${isFever ? ", 오늘은 경험치 두 배" : ""}${hasReward ? ", 받을 보상이 있어요" : ""}`}
            className={cx(part, "gap-0.5 pr-2.5 pl-1.5 @max-[19.25rem]:pl-3 @max-[15.5rem]:px-2")}
          >
            {/* 글자를 크게 하거나 화면이 좁으면 옆의 상대 이름이 사라져서 그림부터 뺀다. */}
            <AffectionIcon className="size-7 shrink-0 @max-[19.25rem]:hidden" />
            {/* 경험치는 레벨 밑의 짧은 막대로만 보이고, 자세한 것은 눌러서 여는 레벨 창에 있다. */}
            <span className="relative flex flex-col leading-none">
              <span className="tabular-nums">Lv.{level}</span>
              {/* 막대가 들어와 글자가 올라가서, 모서리에 두면 숫자를 덮는다. 글자 오른쪽 위로 뺀다. */}
              {hasReward && <span className="absolute -top-1.5 -right-2 size-2.5 rounded-full border-[1.5px] border-white bg-thread" />}
              <span aria-hidden className="mt-[3px] block h-[5px] overflow-hidden rounded-full bg-(--game-ink-day)/18">
                <span className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${percent}%`, background: XP_GREEN }} />
              </span>
            </span>
            {/* 레벨 옆에 두면 좁은 화면에서 상대 이름이 밀려 사라져서, 자리를 차지하지 않게 모서리에 겹친다. */}
            {isFever && <span className="absolute -top-2 left-3 rounded-full px-1.5 text-[0.68rem] leading-4 text-white" style={{ background: XP_GREEN }}>×2</span>}
          </button>
          <span className="h-4 w-px shrink-0 bg-(--game-ink-day)/20" aria-hidden />
        </>
      )}
      <button type="button" onClick={onOpenWallet} aria-label={`내 실타래 ${yarn}개`} className={cx(part, "pr-3 @max-[15.5rem]:pr-2", level === undefined ? "pl-3" : "pl-2 @max-[15.5rem]:pl-1.5")}>
        <YarnTally value={points} isHeld={holdsPoints} isKnown={knowsPoints} />
      </button>
    </div>
  );
};

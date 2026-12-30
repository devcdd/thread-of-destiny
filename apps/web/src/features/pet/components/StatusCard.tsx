import { cx, TAP_AREA_Y } from "@/shared/ui/ui";
import { AffectionIcon, YarnBallIcon } from "./PetIcons";
import { XP_GREEN } from "./XpTrack";

/**
 * 나가기 버튼 오른쪽에 묶어 둔 애정 레벨과 내 실타래. 레벨은 레벨 팝업을, 실타래는 실타래 창을 연다.
 * 실타래는 누구 캐릭터를 보든 내 것이다. 받을 보상이 있으면 레벨에 빨간 점을, 기념일이라 경험치가 두 배면 ×2를 단다
 */
export const StatusCard = ({
  level,
  points,
  hasReward,
  isFever,
  onOpenLevel,
  onOpenWallet,
}: {
  level?: number;
  points: number;
  hasReward: boolean;
  isFever: boolean;
  onOpenLevel: () => void;
  onOpenWallet: () => void;
}) => {
  const yarn = points.toLocaleString("ko-KR");
  const part = cx("flex h-full items-center", TAP_AREA_Y, "active:scale-95");
  return (
    <div className="game-key flex h-10 shrink-0 items-center rounded-full text-[0.9rem] font-bold whitespace-nowrap">
      {level !== undefined && (
        <>
          <button
            type="button"
            onClick={onOpenLevel}
            aria-label={`애정 레벨 ${level}${isFever ? ", 오늘은 경험치 두 배" : ""}${hasReward ? ", 받을 보상이 있어요" : ""}`}
            className={cx(part, "gap-0.5 pr-2 pl-1.5 @max-[19.25rem]:pl-3")}
          >
            {/* 글자를 크게 하거나 화면이 좁으면 옆의 상대 이름이 사라져서 그림부터 뺀다. */}
            <AffectionIcon className="size-7 shrink-0 @max-[19.25rem]:hidden" />
            <span className="tabular-nums">Lv.{level}</span>
            {hasReward && <span className="absolute top-0.5 right-0.5 size-3 rounded-full border-2 border-white bg-thread" />}
            {/* 레벨 옆에 두면 좁은 화면에서 상대 이름이 밀려 사라져서, 자리를 차지하지 않게 모서리에 겹친다. */}
            {isFever && <span className="absolute -top-2 left-3 rounded-full px-1.5 text-[0.68rem] leading-4 text-white" style={{ background: XP_GREEN }}>×2</span>}
          </button>
          <span className="h-4 w-px shrink-0 bg-[#4a332b]/20" aria-hidden />
        </>
      )}
      <button type="button" onClick={onOpenWallet} aria-label={`내 실타래 ${yarn}개`} className={cx(part, "gap-1 pr-3", level === undefined ? "pl-3" : "pl-2")}>
        <YarnBallIcon className="size-5.5 shrink-0" />
        <span className="tabular-nums">{yarn}</span>
      </button>
    </div>
  );
};

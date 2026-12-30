import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { IPetAffection } from "@/features/pet/api";
import { GiftStage } from "@/features/gifts/components/GiftStage";
import { josa } from "@/shared/lib/josa";
import { Button, cx, HeartIcon, Modal } from "@/shared/ui/ui";
import { AffectionIcon, ClaimedIcon, PadlockIcon, YarnBallIcon } from "./PetIcons";
import { XP_GREEN, XpTrack } from "./XpTrack";

/** 애정 레벨 팝업. 돌보는 사람(canClaim)은 레벨마다 실타래 보상을 받는다. 받은 보상도 빼지 않고 연하게 남겨서 깬 레벨이 보이게 한다 */
export const AffectionModal = ({
  affection,
  partnerName,
  canClaim,
  onClaim,
  isClaiming,
  onOpenGuide,
  onClose,
}: {
  affection: IPetAffection;
  partnerName: string;
  canClaim: boolean;
  onClaim: (level?: number) => Promise<number>;
  isClaiming: boolean;
  /** 이 팝업을 닫고 놀이 방법을 연다 */
  onOpenGuide: () => void;
  onClose: () => void;
}) => {
  const [received, setReceived] = useState<{ points: number; levels: number[] }>();
  const listRef = useRef<HTMLDivElement>(null);
  // 받은 보상이 쌓이면 목록이 길어져서, 열 때 아직 받지 않은 첫 보상이 위에 오게 내려 둔다.
  useLayoutEffect(() => {
    const list = listRef.current;
    const first = list?.querySelector<HTMLElement>("[data-first-open]");
    if (list && first) list.scrollTop = first.offsetTop - 10;
  }, []);
  const rewards = affection.rewards ?? [];
  const claimable = rewards.filter(reward => !reward.claimed && reward.level <= affection.level);
  const firstOpenLevel = rewards.find(reward => !reward.claimed)?.level;
  const claim = async (level?: number) => {
    const levels = level ? [level] : claimable.map(reward => reward.level);
    const points = await onClaim(level);
    if (points > 0) setReceived({ points, levels });
  };
  const format = (n: number) => n.toLocaleString("ko-KR");
  return (
    <>
      {/* 받은 실타래 팝업이 위에 떠 있는 동안 Esc를 눌러도 이 팝업까지 같이 닫히지 않게 한다. */}
      <Modal label="애정 레벨" title="애정 레벨" onClose={onClose} dismissible={!received}>
        <div className="flex items-center gap-3">
          <AffectionIcon className="size-14 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="flex items-baseline justify-between gap-2">
              <span className="text-[1.35rem] font-bold tabular-nums">Lv.{affection.level}</span>
              <span className="text-[0.8rem] text-muted tabular-nums">다음 레벨까지 {format(affection.nextXp - affection.xp)}</span>
            </p>
            <XpTrack affection={affection} className="mt-1.5 h-4.5" />
          </div>
        </div>
        <p className="mt-3 text-[0.85rem] break-keep text-muted">
          {canClaim
            ? "배부름, 기운, 기분을 채워 준 만큼 경험치가 쌓여요. 70 위로 채운 만큼은 두 배로 쌓이고, 가득 찬 게이지는 더 채워도 쌓이지 않아요."
            : `${josa(partnerName, "이", "가")} 내 캐릭터를 채워 준 만큼 경험치가 쌓여요. 레벨 보상은 ${josa(partnerName, "이", "가")} 받아요.`}
        </p>
        {affection.fever && (
          <p className="mt-2 rounded-xl px-3 py-2 text-[0.85rem] font-bold break-keep" style={{ background: `${XP_GREEN}26` }}>
            오늘은 {josa(affection.fever, "이라", "라")} 경험치가 두 배로 쌓여요
          </p>
        )}
        {canClaim && rewards.length > 0 && (
          <section className="mt-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold">레벨 보상</h3>
              {claimable.length > 1 && (
                <Button variant="primary" onClick={() => void claim()} disabled={isClaiming} className="h-9 px-4">
                  모두 받기
                </Button>
              )}
            </div>
            <div ref={listRef} className="relative mt-1 max-h-[min(22rem,45dvh)] overflow-y-auto overscroll-contain">
              <ul className="grid grid-cols-4 gap-x-2 gap-y-3 px-1 pt-1.5 pb-3">
                {rewards.map(reward => (
                  <li key={reward.level} data-first-open={reward.level === firstOpenLevel || undefined}>
                    <RewardTile {...reward} isReached={reward.level <= affection.level} disabled={isClaiming} onClaim={() => void claim(reward.level)} />
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}
        <Button onClick={onOpenGuide} className="mt-4 h-11 w-full">
          놀이 방법
        </Button>
      </Modal>
      {/* Modal은 포털 없이 그 자리에 그려서, 레벨 팝업 안이 아니라 옆에 둬야 화면 전체를 덮는다. */}
      {received && <LevelRewardReceived {...received} onClose={() => setReceived(undefined)} />}
    </>
  );
};

/** 레벨 보상 한 칸. 받을 수 있는 칸은 통째로 누르는 버튼이다 */
const RewardTile = ({ level, points, bonus, claimed, isReached, disabled, onClaim }: NonNullable<IPetAffection["rewards"]>[number] & { isReached: boolean; disabled: boolean; onClaim: () => void }) => {
  const isOpen = isReached && !claimed;
  const amount = points.toLocaleString("ko-KR");
  const tile = isOpen ? "color-mix(in oklab, #ffb65c 48%, var(--color-card))" : bonus && !claimed ? "color-mix(in oklab, #ffd447 26%, var(--color-card))" : undefined;
  return (
    <button
      type="button"
      onClick={onClaim}
      disabled={!isOpen || disabled}
      aria-label={`Lv.${level} 보상 실타래 ${amount}개, ${claimed ? "받았어요" : isOpen ? "받기" : "아직 잠겨 있어요"}`}
      className="game-tile relative flex w-full flex-col items-center rounded-2xl pt-1.5 pb-2 tabular-nums"
      style={tile ? ({ "--tile": tile } as CSSProperties) : undefined}
    >
      <span className={cx("text-[0.76rem] font-bold", !isReached && "text-muted")}>Lv.{level}</span>
      <YarnBallIcon className={cx("my-1 size-9", claimed ? "opacity-35 grayscale" : !isReached && "opacity-75")} />
      <span className={cx("text-[0.88rem] leading-5 font-bold", claimed && "text-muted")}>{amount}</span>
      <span className="mt-1 flex h-6 items-center justify-center">
        {claimed ? <ClaimedIcon className="size-6" /> : isOpen ? <span className="game-key rounded-full px-2.5 text-[0.76rem] leading-5.5 font-bold [--key:#ffb65c]">받기</span> : <PadlockIcon className="size-6" />}
      </span>
      {bonus && <span className="absolute -top-1.5 -right-1 rounded-full bg-[#7cc576] px-1.5 text-[0.68rem] leading-[1.15rem] font-bold text-white shadow-[0_1.5px_0_#4f9350]">3배</span>}
    </button>
  );
};

/** 레벨 보상을 받으면 띄우는 팝업. 운영자가 실타래를 보냈을 때 뜨는 팝업(GiftWatcher)과 같은 모양이다 */
const LevelRewardReceived = ({ points, levels, onClose }: { points: number; levels: number[]; onClose: () => void }) => (
  <Modal label="받은 실타래" onClose={onClose}>
    <div className="flex animate-[gift-open_320ms_ease-out] flex-col items-center pt-2 text-center">
      <GiftStage className="my-6 [--rays:16rem]">
        <YarnBallIcon className="size-28 motion-safe:gift-sway" />
      </GiftStage>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-[1.05rem] font-bold break-keep">
        <span>실타래 {points.toLocaleString("ko-KR")}개를 받았어요</span>
        <HeartIcon filled className="size-5 shrink-0 text-thread" />
      </p>
      <p className="mt-1.5 text-[0.9rem] break-keep text-muted">
        {levels.length > 1 ? `애정 레벨 Lv.${levels[0]}부터 Lv.${levels[levels.length - 1]}까지 보상` : `애정 레벨 Lv.${levels[0]} 보상`}
      </p>
    </div>
    <div className="mt-6 flex justify-center">
      <Button variant="primary" onClick={onClose}>
        고마워요
      </Button>
    </div>
  </Modal>
);

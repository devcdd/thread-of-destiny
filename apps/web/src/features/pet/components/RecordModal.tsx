import { useState, type ComponentType } from "react";
import { badgeInfoOf, recordCountsOf, recordNoteOf, readyCountOf, type IBadgeClaim, type IBadges, type TBadgeId } from "@/features/pet/badges";
import type { IPetHistory } from "@/features/pet/api";
import { FIND_TOTAL } from "@/features/pet/meet/finds";
import { usePetBadges } from "@/features/pet/queries";
import { haptic } from "@/shared/lib/haptics";
import { LoadState } from "@/shared/ui/LoadState";
import { Modal } from "@/shared/ui/ui";
import { BADGE_ICONS, BadgeIcon, BadgeMedal } from "./BadgeArt";
import { BadgePanel } from "./BadgePanel";
import { HistoryList } from "./HistoryList";
import { IconTab } from "./IconTab";
import { ChartIcon } from "./PetIcons";
import { formatNumber } from "./shop/YarnCount";
import { YarnReceived } from "./YarnReceived";

type TTab = "record" | "badges";

interface IRecordModalProps {
  partnerName: string;
  history?: IPetHistory[];
  /** 지금 받을 수 있는 배지의 수. 있으면 배지 탭부터 연다 */
  badgesReady: number;
  isClaiming: boolean;
  /** 배지를 받는다. 받지 못했으면 아무것도 돌려주지 않는다 */
  onClaim: (id?: TBadgeId) => Promise<(IBadges & IBadgeClaim) | undefined>;
  onClose: () => void;
}

/** 돌보기 화면의 기록 창. 지금까지 한 일을 모아 보는 기록 탭과 오래 두고 채우는 배지 탭이 있다 */
export const RecordModal = ({ partnerName, history, badgesReady, isClaiming, onClaim, onClose }: IRecordModalProps) => {
  const [tab, setTab] = useState<TTab>(badgesReady > 0 ? "badges" : "record");
  const [received, setReceived] = useState<IBadges & IBadgeClaim>();
  const query = usePetBadges();
  const ready = query.data ? readyCountOf(query.data.badges) : badgesReady;
  const select = (next: TTab) => {
    haptic("selection");
    setTab(next);
  };
  return (
    <>
      {/* 받은 실타래 팝업이 위에 떠 있는 동안 Esc를 눌러도 이 창까지 같이 닫히지 않게 한다. */}
      <Modal label="기록" title="기록" onClose={onClose} dismissible={!received}>
        <div role="tablist" aria-label="기록과 배지 가운데 무엇을 볼지" className="mb-3 flex gap-2">
          <IconTab label="기록" isOn={tab === "record"} onClick={() => select("record")}>
            <ChartIcon className="size-7" />
          </IconTab>
          <IconTab label={ready > 0 ? `배지, 받을 배지가 ${ready}개 있어요` : "배지"} text="배지" isOn={tab === "badges"} onClick={() => select("badges")}>
            <span className="relative flex">
              <BadgeIcon className="size-7" />
              {ready > 0 && (
                <span aria-hidden className="absolute -top-0.5 -right-3 min-w-4.5 rounded-full bg-thread px-1 text-center font-sans text-[11px] leading-[18px] font-semibold text-paper">
                  {ready}
                </span>
              )}
            </span>
          </IconTab>
        </div>
        {tab === "record" ? (
          <>
            {query.data ? <Summary data={query.data} /> : <LoadState query={query} className="py-12" />}
            <h3 className="mt-4 mb-2 px-1 text-[0.95rem] font-bold break-keep">{partnerName}에게 해 준 돌보기</h3>
            <HistoryList history={history} />
          </>
        ) : query.data ? (
          <BadgePanel
            data={query.data}
            partnerName={partnerName}
            isClaiming={isClaiming}
            onClaim={id => {
              void onClaim(id).then(setReceived);
            }}
          />
        ) : (
          <LoadState query={query} />
        )}
      </Modal>
      {/* Modal은 포털 없이 그 자리에 그려서, 기록 창 안이 아니라 옆에 둬야 화면 전체를 덮는다. */}
      {received && <BadgesReceived claim={received} onClose={() => setReceived(undefined)} />}
    </>
  );
};

const Summary = ({ data }: { data: IBadges }) => {
  const counts = recordCountsOf(data);
  const note = recordNoteOf(counts);
  return (
    <section aria-label="지금까지 한 일">
      <dl className="grid grid-cols-3 gap-2">
        <Count icon={BADGE_ICONS.days} label="돌본 날" value={counts.days} unit="일" />
        <Count icon={BADGE_ICONS.streak} label="이어서 돌본 날" value={counts.streak} unit="일" note={counts.longest > counts.streak ? `가장 길게 ${formatNumber(counts.longest)}일` : undefined} />
        <Count icon={BADGE_ICONS.tasks} label="할 일 다 한 날" value={counts.tasks} unit="일" />
        <Count icon={BADGE_ICONS.finds} label="줍도감" value={counts.finds} unit={` / ${FIND_TOTAL}`} />
        <Count icon={BADGE_ICONS.games} label="미니게임" value={counts.games} unit="판" note={counts.wins > 0 ? `${formatNumber(counts.wins)}판 이겼어요` : undefined} />
        <Count icon={BADGE_ICONS.venues} label="가 본 장소" value={counts.venues} unit="곳" />
      </dl>
      {note && <p className="mt-2.5 px-1 text-[0.85rem] leading-snug break-keep text-muted">{note}</p>}
    </section>
  );
};

const Count = ({ icon: Icon, label, value, unit, note }: { icon: ComponentType<{ className?: string }>; label: string; value: number; unit: string; note?: string }) => (
  <div className="game-tile flex flex-col items-center game-corner px-1 pt-2 pb-2 text-center">
    <Icon className={value === 0 ? "size-9 opacity-45 grayscale" : "size-9"} />
    <dt className="mt-1 text-[0.74rem] leading-tight font-bold whitespace-nowrap text-muted">{label}</dt>
    <dd className="leading-tight">
      <span className="text-[1.15rem] font-bold tabular-nums">{formatNumber(value)}</span>
      <span className="text-[0.82rem] font-bold">{unit}</span>
      {note && <span className="block text-[0.7rem] text-muted tabular-nums">{note}</span>}
    </dd>
  </div>
);

const BadgesReceived = ({ claim: { got, earned, badges: all }, onClose }: { claim: IBadges & IBadgeClaim; onClose: () => void }) => {
  const badges = got.flatMap(({ id, tier }) => {
    const info = badgeInfoOf(id);
    const goal = all.find(badge => badge.id === id)?.goals[tier - 1] ?? 0;
    return info ? [{ id: info.id, name: info.name, tier, done: info.goal(formatNumber(goal)) }] : [];
  });
  const [only] = badges;
  if (badges.length === 1 && only) {
    return (
      <YarnReceived points={earned} note={`${only.name} 배지 ${only.tier}단계 보상`} art={<BadgeMedal id={only.id} tier={only.tier} className="size-32" />} onClose={onClose}>
        <p className="text-[0.85rem] break-keep text-muted">{only.done}</p>
      </YarnReceived>
    );
  }
  return (
    <YarnReceived points={earned} note={`배지 ${got.length}개 보상`} onClose={onClose}>
      <ul className="mt-4 flex flex-wrap justify-center gap-x-1 gap-y-2">
        {badges.map(({ id, name, tier }) => (
          <li key={id} className="flex w-16 flex-col items-center">
            <BadgeMedal id={id} tier={tier} className="size-12" />
            <span className="mt-0.5 text-[0.72rem] leading-tight font-bold whitespace-nowrap">{name}</span>
          </li>
        ))}
      </ul>
    </YarnReceived>
  );
};

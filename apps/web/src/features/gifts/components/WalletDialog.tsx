import { type ComponentType, type ReactNode } from "react";
import { navigate } from "@/app/router";
import { BOOTH_SHEET_PRICE } from "@/features/booth/api";
import { type IGifts } from "@/features/gifts/api";
import { cheapestGiftPrice } from "@/features/gifts/giftGroups";
import { claimableRewardOf } from "@/features/gifts/levelReward";
import { pointMoveLabel } from "@/features/gifts/pointMove";
import { usePointHistory } from "@/features/gifts/queries";
import { useMapState } from "@/features/map/queries";
import { MapIcon } from "@/features/pet/components/MeetIcons";
import { CameraIcon, CareIcon, DiaryIcon, GiftIcon, ShopIcon, TicketIcon } from "@/features/pet/components/PetIcons";
import { usePet } from "@/features/pet/queries";
import { useIsRelief } from "@/features/pet/relief";
import { formatRelativeTime } from "@/shared/lib/dates";
import { HAS_KAKAO_MAP } from "@/shared/lib/kakaoMap";
import { LoadState } from "@/shared/ui/LoadState";
import { ChevronIcon, cx, Modal } from "@/shared/ui/ui";
import { AttendanceWeek } from "./AttendanceWeek";
import { IconPlate } from "./IconPlate";

const formatNumber = (n: number) => n.toLocaleString("ko-KR");

/** 머리의 실타래 수를 누르면 여는 창. 실타래를 받는 곳과 쓰는 곳, 최근 내역을 보여 주고 줄을 누르면 그 화면으로 간다 */
export const WalletDialog = ({
  gifts,
  onClose,
  onLeave,
  onOpenLevel,
}: {
  gifts: IGifts;
  onClose: () => void;
  /** 다른 창 위에 열었을 때, 줄을 눌러 떠나면서 그 창도 닫는다 */
  onLeave?: () => void;
  /** 연인 키우기에서 열었을 때, 이미 그 화면이라 옮기는 대신 애정 레벨 창을 연다 */
  onOpenLevel?: () => void;
}) => {
  const isRelief = useIsRelief();
  const cheapest = cheapestGiftPrice(gifts.catalog);
  const goTo = (path: string) => () => {
    onClose();
    onLeave?.();
    // 그 화면에 이미 있으면 같은 화면을 두 번 쌓지 않는다.
    navigate(path, { replace: location.pathname === path.split("?")[0] });
  };
  return (
    <Modal label="내 실타래" title={`내 실타래 ${formatNumber(gifts.points)}개`} onClose={onClose}>
      <Group title="받는 곳">
        <div className={cx("px-3 py-3", isRelief && "game-tile rounded-2xl")}>
          <p className="text-[0.95rem] font-bold">출석</p>
          <p className="mb-2 text-[0.85rem] break-keep text-muted">앱을 열면 하루에 한 번 저절로 받아요</p>
          <AttendanceWeek />
        </div>
        <PlaceRow
          icon={DiaryIcon}
          plate="#f6cf5f"
          title="끄적끄적 쓰기"
          caption={`하루에 한 번 ${gifts.pointsPerEntry}개, 기념일과 생일에는 ${gifts.pointsPerFever}개`}
          onClick={goTo("/?side=mine&write=1")}
        />
        <PetRow
          onClick={
            onOpenLevel
              ? () => {
                  onClose();
                  onOpenLevel();
                }
              : goTo("/gifts/pet")
          }
        />
        {HAS_KAKAO_MAP && <TripRow onClick={goTo("/settings/map?travel=1")} />}
      </Group>
      <Group title="쓰는 곳">
        <PlaceRow
          icon={GiftIcon}
          plate="#f5a55a"
          title="선물 상점"
          caption={cheapest === undefined ? "상대에게 보낼 선물을 골라요" : `${formatNumber(cheapest)}개부터 상대에게 선물할 수 있어요`}
          onClick={goTo("/gifts/shop")}
        />
        <PlaceRow icon={TicketIcon} plate="#8fb4e3" title="이용권" caption="지난 날짜에 쓰거나 슈퍼 찌르기를 더 해요" onClick={goTo("/gifts/shop?view=pass")} />
        <PlaceRow icon={ShopIcon} plate="#9ccf9a" title="연인 키우기 상점" caption="캐릭터의 옷과 방 물건을 사거나 선물해요" onClick={goTo("/gifts/pet?tab=shop")} />
        <PlaceRow icon={CameraIcon} plate="#b9a4e6" title="네컷" caption={`한 장에 ${formatNumber(BOOTH_SHEET_PRICE)}개로 둘만의 네컷을 만들어요`} onClick={goTo("/gifts/booth")} />
      </Group>
      <PointHistory />
    </Modal>
  );
};

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-5 first:mt-0">
    <h3 className="mb-2 text-[0.95rem] font-bold">{title}</h3>
    <div className={useIsRelief() ? "flex flex-col gap-2.5" : "divide-y divide-line rounded-2xl border border-line"}>{children}</div>
  </section>
);

interface IPlaceRowProps {
  icon: ComponentType<{ className?: string }>;
  /** 아이콘 밑 받침의 색 */
  plate: string;
  title: string;
  caption: string;
  onClick: () => void;
}

const PlaceRow = ({ icon: Icon, plate, title, caption, onClick }: IPlaceRowProps) => (
  <button
    type="button"
    onClick={onClick}
    className={cx("flex w-full items-center gap-3 px-3 py-2.5 text-left", useIsRelief() ? "game-tile rounded-2xl transition-[translate] active:translate-y-0.5" : "active:opacity-60")}
  >
    <IconPlate color={plate} className="size-11">
      <Icon className="size-8" />
    </IconPlate>
    <span className="min-w-0 flex-1">
      <span className="block text-[0.95rem] font-bold">{title}</span>
      <span className="block text-[0.85rem] break-keep text-muted">{caption}</span>
    </span>
    <span className="shrink-0 text-muted">
      <ChevronIcon direction="right" />
    </span>
  </button>
);

const PetRow = ({ onClick }: { onClick: () => void }) => {
  const reward = claimableRewardOf(usePet().data?.affection);
  const caption = reward > 0 ? `애정 레벨 보상으로 ${formatNumber(reward)}개를 받을 수 있어요` : "애정 레벨이 오를 때마다 보상을 받아요";
  return <PlaceRow icon={CareIcon} plate="#f3a6b8" title="연인 키우기" caption={caption} onClick={onClick} />;
};

const TripRow = ({ onClick }: { onClick: () => void }) => {
  const map = useMapState().data;
  const caption = map ? `길에서 만나면 ${map.meetPoints}개(하루 ${map.meetRewardsPerDay ?? 3}번), 상대에게 닿으면 거리만큼` : "길에서 만나거나 상대에게 닿으면 받아요";
  return <PlaceRow icon={MapIcon} plate="#a8ddd0" title="찾아가기" caption={caption} onClick={onClick} />;
};

const PointHistory = () => {
  const isRelief = useIsRelief();
  const history = usePointHistory();
  const moves = history.data?.moves;
  return (
    <section className="mt-5">
      <h3 className="mb-2 flex items-baseline justify-between text-[0.95rem] font-bold">
        최근 내역 <span className="text-[0.8rem] font-normal text-muted">최근 10개까지</span>
      </h3>
      {!moves ? (
        <LoadState query={history} className="py-4" />
      ) : moves.length === 0 ? (
        <p className="text-[0.85rem] text-muted">아직 받거나 쓴 실타래가 없어요</p>
      ) : (
        <ul className={cx("divide-y divide-line rounded-2xl", isRelief ? "game-tile" : "border border-line")}>
          {moves.map(move => (
            <li key={`${move.at} ${move.reason}`} className="flex items-center gap-3 px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block text-[0.9rem] break-keep">{pointMoveLabel(move)}</span>
                <span className="block text-[0.8rem] text-muted">{formatRelativeTime(move.at)}</span>
              </span>
              <span className={cx("shrink-0 text-[0.95rem] tabular-nums", move.amount > 0 && "font-bold text-thread")}>
                {move.amount > 0 ? "+" : "−"}
                {formatNumber(Math.abs(move.amount))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

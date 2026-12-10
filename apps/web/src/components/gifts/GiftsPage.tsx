import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { buyPasses, type IGiftItem, type IGifts, type IMe } from "../../api";
import { hasUnseenPartnerTrip } from "../../travel";
import { HAS_KAKAO_MAP } from "../../kakaoMap";
import { queryKeys, useGifts, useMapState } from "../../queries";
import { navigate } from "../../router";
import { Character, CharacterPlaceholder } from "../character/Character";
import { FoodBookIcon } from "../foods/FoodBookIcon";
import { PageHeader } from "../PageHeader";
import { MapIcon } from "../TravelIcons";
import { useToast } from "../Toast";
import { Button, ChevronIcon, cx, GearIcon, Modal, YarnIcon } from "../ui";
import { GiftArt } from "./GiftArt";

const formatNumber = (n: number) => n.toLocaleString("ko-KR");

interface IColors {
  mine: string;
  partner: string;
}

/** 이것저것 탭. 상대 캐릭터를 키우고, 선물 상점과 내 선물함으로 들어간다 */
export const GiftsPage = ({ me, colors }: { me: IMe; colors: IColors }) => {
  const giftsQuery = useGifts();
  const data = giftsQuery.data;
  const partnerName = me.partner?.nickname ?? "상대";
  const mapQuery = useMapState();
  const hasNewTrip = HAS_KAKAO_MAP && !!mapQuery.data && hasUnseenPartnerTrip(me.user.id, mapQuery.data.trips);

  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader hasActions>
        <h1 className="min-w-0 flex-1 text-[1.3rem] font-bold whitespace-nowrap">이것저것</h1>
      </PageHeader>
      {!data ? (
        <p className={cx("py-16 text-center", giftsQuery.error ? "text-thread" : "text-muted")}>{giftsQuery.error?.message ?? "불러오는 중"}</p>
      ) : (
        <>
          {data.feverToday && <FeverBanner title={data.feverToday} points={data.pointsPerFever} />}
          <CharacterStage spec={data.characters?.partner} partnerName={partnerName} onOpen={() => navigate("/gifts/pet")} />
          <div className={cx("mt-3 grid gap-2.5", HAS_KAKAO_MAP && "grid-cols-2")}>
            {HAS_KAKAO_MAP && (
              <ShortcutButton
                icon={<MapIcon className="size-9" />}
                title="지도 보기"
                caption={`${partnerName}님과 나의 위치`}
                hasDot={hasNewTrip}
                dotLabel={`${partnerName}님이 보낸 것이 가는 중이에요`}
                onClick={() => navigate("/settings/map")}
              />
            )}
            <ShortcutButton
              icon={<FoodBookIcon className="size-9" />}
              title="먹도감"
              caption="먹은, 먹을 음식들 모아 보기"
              onClick={() => navigate("/gifts/foods")}
            />
          </div>
          <GiftEntryCard
            catalog={data.catalog}
            accent={colors.mine}
            title="선물 상점"
            caption={`실타래 ${formatNumber(data.points)}개로 ${partnerName}님에게 선물해요`}
            onClick={() => navigate("/gifts/shop")}
          />
          <GiftEntryCard
            catalog={data.catalog}
            accent={colors.partner}
            title="내 선물함"
            caption="받은 선물과 주고받은 기록을 봐요"
            onClick={() => navigate("/gifts/box")}
          />
          {me.passes && data.passPrice && <PassShop passPrice={data.passPrice} points={data.points} passesLeft={me.passes.left} />}
        </>
      )}
      <SettingsCard />
    </main>
  );
};

/** 선물 상점과 내 선물함으로 들어가는 줄 */
const GiftEntryCard = ({
  catalog,
  accent,
  title,
  caption,
  onClick,
}: {
  catalog: IGiftItem[];
  accent: string;
  title: string;
  caption: string;
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    className="mt-2.5 flex w-full items-center gap-3 rounded-3xl border border-line bg-card py-3 pr-4 pl-4 text-left hover:border-ink/30 active:opacity-60"
  >
    <span className="flex shrink-0 -space-x-2">
      {catalog.slice(0, 3).map(item => (
        <GiftArt key={item.kind} kind={item.kind} still accent={accent} className="size-8" />
      ))}
    </span>
    <span className="min-w-0 flex-1">
      <span className="block font-bold">{title}</span>
      <span className="block text-[0.8rem] break-keep text-muted">{caption}</span>
    </span>
    <span className="text-muted">
      <ChevronIcon direction="right" />
    </span>
  </button>
);

const SettingsCard = () => (
  <button
    type="button"
    onClick={() => navigate("/settings")}
    className="mt-6 flex w-full items-center gap-3 rounded-3xl border border-line bg-card px-5 py-4 text-left hover:border-ink/40 active:opacity-60"
  >
    <span className="text-muted">
      <GearIcon />
    </span>
    <span className="min-w-0 flex-1">
      <span className="block font-bold">설정</span>
      <span className="mt-0.5 block text-[0.85rem] text-muted">프로필과 알림, 내 위치, 통계를 바꾸고 봐요</span>
    </span>
    <span className="text-muted">
      <ChevronIcon direction="right" />
    </span>
  </button>
);

/** 캐릭터 아래에 나란히 놓는 바로 가기. hasDot이면 아이콘 오른쪽 위에 빨간 점을 단다 */
const ShortcutButton = ({
  icon,
  title,
  caption,
  hasDot = false,
  dotLabel,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  caption: string;
  hasDot?: boolean;
  dotLabel?: string;
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    className="flex min-w-0 flex-col rounded-3xl border border-line bg-card px-4 pt-3 pb-3.5 text-left hover:border-ink/30 active:opacity-60"
  >
    {/* 반쪽 너비라 글이 잘리지 않게 아이콘을 위에, 글을 아래에 둔다. */}
    <span className="flex items-center justify-between">
      <span className="relative">
        {icon}
        {hasDot && <span role="img" aria-label={dotLabel} className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-thread ring-2 ring-card" />}
      </span>
      <span className="-mr-1.5 text-muted">
        <ChevronIcon direction="right" />
      </span>
    </span>
    <span className="mt-1.5 block font-bold">{title}</span>
    <span className="block text-[0.8rem] break-keep text-muted">{caption}</span>
  </button>
);

/** 상대의 캐릭터. 누르면 돌보고 꾸미는 화면으로 간다 */
const CharacterStage = ({ spec, partnerName, onOpen }: { spec: unknown; partnerName: string; onOpen: () => void }) => (
  <button
    type="button"
    onClick={onOpen}
    className="mt-2 flex w-full flex-col items-center rounded-3xl border border-line bg-card px-4 pt-4 pb-3.5 hover:border-ink/30 active:opacity-80"
  >
    <span className="flex w-full items-center justify-between px-1">
      <span className="font-bold">{partnerName} 키우기</span>
      <span className="flex items-center text-[0.85rem] text-muted">
        돌보러 가기
        <ChevronIcon direction="right" />
      </span>
    </span>
    {spec == null ? (
      <CharacterPlaceholder label={`${partnerName}의 캐릭터, 아직 성별을 고르지 않았어요`} size={150} className="-mt-9" />
    ) : (
      <Character spec={spec} label={`${partnerName}의 캐릭터`} size={150} className="-mt-9 origin-bottom animate-[character-bob_2.4s_ease-in-out_infinite]" />
    )}
  </button>
);

const FeverBanner = ({ title, points }: { title: string; points: number }) => (
  <p className="mt-2 rounded-2xl bg-thread/10 px-4 py-2.5 text-[0.9rem] font-bold break-keep text-thread">
    오늘은 {title}! 피버타임이라 끄적끄적을 남기면 실타래 {points}개를 받아요
  </p>
);

// 한 번에 살 수 있는 이용권 수. 서버 passBuyMax와 맞춘다.
const PASS_BUY_MAX = 10;

/** 지난 날짜 쓰기 이용권을 실타래로 산다 */
const PassShop = ({ passPrice, points, passesLeft }: { passPrice: number; points: number; passesLeft: number }) => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <section className="mt-6">
      <h2 className="px-1 font-bold">이용권</h2>
      <div className="mt-3 flex items-center gap-3 rounded-3xl border border-line bg-card px-5 py-4">
        <span className="min-w-0 flex-1">
          <span className="block font-bold">지난 날짜 쓰기 이용권</span>
          <span className="block text-[0.85rem] break-keep text-muted">
            그제보다 지난 날에도 끄적끄적을 남길 수 있어요. 지금 {passesLeft}장 있어요.
          </span>
        </span>
        <Button size="sm" disabled={points < passPrice} onClick={() => setIsOpen(true)}>
          <YarnIcon className="size-4" />
          {formatNumber(passPrice)}
        </Button>
      </div>
      {isOpen && <BuyPassModal passPrice={passPrice} points={points} passesLeft={passesLeft} onClose={() => setIsOpen(false)} />}
    </section>
  );
};

const BuyPassModal = ({ passPrice, points, passesLeft, onClose }: { passPrice: number; points: number; passesLeft: number; onClose: () => void }) => {
  const queryClient = useQueryClient();
  const toast = useToast();
  const affordable = Math.max(1, Math.min(PASS_BUY_MAX, Math.floor(points / passPrice)));
  const [count, setCount] = useState(1);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string>();
  const cost = passPrice * count;

  const buy = async () => {
    setIsSaving(true);
    setError(undefined);
    try {
      const result = await buyPasses(count);
      queryClient.setQueryData<IGifts>(queryKeys.gifts, previous => (previous ? { ...previous, points: result.points } : previous));
      // 이용권 수는 내 정보에 있다.
      await queryClient.invalidateQueries({ queryKey: queryKeys.me });
      toast(`이용권 ${count}장을 샀어요. 이제 ${result.passes.left}장 있어요`);
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal label="이용권 사기" title="지난 날짜 쓰기 이용권 사기" onClose={onClose}>
      <div className="flex items-center justify-center gap-4">
        <Button aria-label="한 장 덜" disabled={count <= 1} onClick={() => setCount(value => value - 1)}>
          −
        </Button>
        <span className="w-16 text-center text-[1.4rem] font-bold tabular-nums">{count}장</span>
        <Button aria-label="한 장 더" disabled={count >= affordable} onClick={() => setCount(value => value + 1)}>
          +
        </Button>
      </div>
      <div className="mt-3 flex items-center justify-center gap-1.5 text-[0.95rem]">
        <YarnIcon />
        <span className="tabular-nums">실타래 {formatNumber(cost)}개를 써요</span>
      </div>
      <p className="mt-1 text-center text-[0.85rem] break-keep text-muted tabular-nums">
        사고 나면 이용권 {passesLeft + count}장, 실타래 {formatNumber(points - cost)}개가 남아요
      </p>
      {error && <p className="mt-3 text-center text-[0.85rem] break-keep text-thread">{error}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose}>취소</Button>
        <Button variant="primary" disabled={points < cost || isSaving} onClick={() => void buy()}>
          {isSaving ? "사는 중" : "사기"}
        </Button>
      </div>
    </Modal>
  );
};

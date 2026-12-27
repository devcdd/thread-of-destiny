import { type ReactNode } from "react";
import { type IMe } from "@/shared/api/types";
import { useFoods } from "@/features/foods/queries";
import { comingTripOf, comingTripText, mapSummaryOf } from "@/features/map/mapSummary";
import { hasUnseenPartnerTrip } from "@/features/map/travel";
import { HAS_KAKAO_MAP } from "@/shared/lib/kakaoMap";
import { useNow } from "@/shared/hooks/useNow";
import { claimableRewardOf } from "@/features/gifts/levelReward";
import { useGifts } from "@/features/gifts/queries";
import { useMapState } from "@/features/map/queries";
import { navigate } from "@/app/router";
import { Character, CharacterPlaceholder, sanitizeCharacter } from "@/features/pet/components/Character";
import type { IPet } from "@/features/pet/api";
import { moodFaceOf, moodInfoOf } from "@/features/pet/mood";
import { usePet } from "@/features/pet/queries";
import { FoodBookIcon } from "@/features/foods/components/FoodBookIcon";
import { PlayBookIcon } from "@/features/plays/components/PlayBookIcon";
import { BucketIcon } from "@/features/bucket/components/BucketIcon";
import { ChartIcon } from "@/features/pet/components/PetIcons";
import { BoothIcon } from "@/features/booth/components/BoothIcon";
import { PageFooter } from "@/shared/ui/PageFooter";
import { PageHeader } from "@/shared/ui/PageHeader";
import { MapIcon, TRAVELER_ICONS } from "@/features/map/components/TravelIcons";
import { ChevronIcon, cx, GearIcon, TAP_AREA } from "@/shared/ui/ui";
import { GiftArt } from "./GiftArt";

interface IColors {
  mine: string;
  partner: string;
}

/** 이것저것 탭. 둘이 놀기, 모아 보기 묶음으로 나눠 각 화면으로 들어간다 */
export const GiftsPage = ({ me, colors }: { me: IMe; colors: IColors }) => {
  const data = useGifts().data;
  const partnerName = me.partner?.nickname ?? "상대";
  const petQuery = usePet();
  // 선물과 연인 키우기 중 먼저 온 쪽의 캐릭터로 그린다. undefined면 아직 둘 다 오지 않았고, null이면 아직 고르지 않았다.
  const partnerCharacter = data?.characters !== undefined ? data.characters.partner : petQuery.data?.character;

  return (
    <main className="relative mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader hasActions>
        {/* 폭이 모자라면 톱니가 다음 줄로 넘어가 잘린다. 그때도 설정은 맨 아래 카드로 들어간다. 제목만 놓기에도 좁으면 글자를 줄인다. */}
        <div className="@container flex h-14 min-w-0 flex-1 flex-wrap content-start gap-x-1 overflow-hidden">
          <h1 className="flex h-14 items-center text-[min(1.3rem,26cqw)] font-bold whitespace-nowrap">이것저것</h1>
          <span className="flex h-14 items-center">
            <button
              type="button"
              aria-label="설정"
              onClick={() => navigate("/settings")}
              className={cx("rounded-full p-2 text-muted hover:bg-card hover:text-ink active:opacity-60", TAP_AREA)}
            >
              <GearIcon />
            </button>
          </span>
        </div>
      </PageHeader>
      {data?.feverToday && <FeverBanner title={data.feverToday} points={data.pointsPerFever} />}
      <Group title="둘이 놀기">
        {HAS_KAKAO_MAP && <MapCard userId={me.user.id} partnerName={partnerName} />}
        <CharacterStage
          spec={partnerCharacter}
          pet={petQuery.data}
          partnerName={partnerName}
          hasReward={claimableRewardOf(petQuery.data?.affection) > 0}
          onOpen={() => navigate("/gifts/pet")}
        />
        <RowCard
          icon={
            // 그림을 받는 동안에도 글이 밀리지 않게 자리를 잡아 둔다.
            <span className="flex h-8 w-20 -space-x-2">
              {data?.catalog.slice(0, 3).map(item => (
                <GiftArt key={item.kind} kind={item.kind} still accent={colors.mine} className="size-8" />
              ))}
            </span>
          }
          title="선물"
          caption="실타래로 선물하고 이용권을 사요. 받은 선물도 여기 있어요"
          onClick={() => navigate("/gifts/shop")}
        />
      </Group>
      <Group title="모아 보기">
        <div className="grid grid-cols-2 gap-2.5">
          <ShortcutButton icon={<FoodBookIcon className="size-9" />} title="먹도감" caption="같이 먹은 음식과 먹고 싶은 음식" onClick={() => navigate("/gifts/foods")} />
          <ShortcutButton icon={<PlayBookIcon className="size-9" />} title="놀도감" caption="같이 보는 영화, 시리즈, 공연, 전시회" onClick={() => navigate("/gifts/plays")} />
          <ShortcutButton icon={<BucketIcon className="size-9" />} title="버킷리스트" caption="언젠가 같이 할 일" onClick={() => navigate("/gifts/bucket")} />
          <ShortcutButton icon={<ChartIcon className="size-9" />} title="우리 기록" caption="지금까지 남긴 글과 사진, 음성 댓글" onClick={() => navigate("/settings/stats")} />
          <ShortcutButton icon={<BoothIcon className="size-9" />} title="네컷" caption="담아 둔 사진으로 만드는 네 컷 사진" onClick={() => navigate("/gifts/booth")} />
        </div>
      </Group>
      <SettingsCard />
      <PageFooter />
    </main>
  );
};

/** 성격이 같은 화면끼리 묶어 제목을 단다 */
const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-5 first-of-type:mt-2">
    <h2 className="mb-1.5 px-1 text-[0.85rem] font-bold text-muted">{title}</h2>
    <div className="flex flex-col gap-2.5">{children}</div>
  </section>
);

/** 묶음 안에서 한 줄을 다 쓰는 바로 가기. children은 설명 아래에 한 줄 더 놓는 말이다 */
const RowCard = ({
  icon,
  title,
  caption,
  onClick,
  children,
}: {
  icon: ReactNode;
  title: string;
  caption: string;
  onClick: () => void;
  children?: ReactNode;
}) => (
  <button
    type="button"
    onClick={onClick}
    className="flex w-full items-center gap-3 rounded-3xl border border-line bg-card px-4 py-3 text-left hover:border-ink/30 active:opacity-60"
  >
    <span className="relative shrink-0">{icon}</span>
    <span className="min-w-0 flex-1">
      <span className="block font-bold">{title}</span>
      <span className="block min-h-[1lh] text-[0.8rem] break-keep text-muted">{caption}</span>
      {children}
    </span>
    <span className="text-muted">
      <ChevronIcon direction="right" />
    </span>
  </button>
);

// 상대의 찾아가기가 도착하면 이 안에 오는 중이라는 말을 거둔다.
const TRIP_CHECK_MS = 15_000;

/** 지도로 가는 카드. 지금 지도에 있는 것을 세어 적고, 상대의 찾아가기가 오는 중이면 무엇이 오는지 더한다 */
const MapCard = ({ userId, partnerName }: { userId: string; partnerName: string }) => {
  const mapQuery = useMapState();
  const foodsQuery = useFoods();
  const now = useNow(TRIP_CHECK_MS);
  const map = mapQuery.data;
  const foods = foodsQuery.data?.items ?? (foodsQuery.isError ? [] : undefined);
  const coming = map && comingTripOf(map.trips, now);
  const TravelerIcon = coming && TRAVELER_ICONS[coming.traveler];
  return (
    <RowCard
      icon={
        <>
          <MapIcon className="size-9" />
          {map && hasUnseenPartnerTrip(userId, map.trips, now) && <span aria-hidden className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-thread ring-2 ring-card" />}
        </>
      }
      title="지도 보기"
      // 다 받기 전에 다른 말을 적으면 숫자로 바뀔 때 번쩍여서 비워 둔다.
      caption={map && foods ? mapSummaryOf(map.flags, foods) : mapQuery.isError ? "두 사람의 위치와 깃발을 봐요" : ""}
      onClick={() => navigate("/settings/map")}
    >
      {coming && (
        <span className="mt-1 flex items-center gap-1.5 text-[0.85rem] font-bold break-keep text-thread">
          {TravelerIcon && (
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#fff6ec]">
              <TravelerIcon className="size-4.5" />
            </span>
          )}
          <span className="min-w-0">{comingTripText(coming, partnerName)}</span>
        </span>
      )}
    </RowCard>
  );
};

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
      <span className="mt-0.5 block text-[0.85rem] text-muted">프로필과 알림, 내 위치를 바꿔요</span>
    </span>
    <span className="text-muted">
      <ChevronIcon direction="right" />
    </span>
  </button>
);

/** 두 칸짜리 묶음에 놓는 바로 가기 */
const ShortcutButton = ({ icon, title, caption, onClick }: { icon: ReactNode; title: string; caption: string; onClick: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    className="flex min-w-0 flex-col rounded-3xl border border-line bg-card px-4 pt-3 pb-3.5 text-left hover:border-ink/30 active:opacity-60"
  >
    {/* 반쪽 너비에서도 글이 잘리지 않게 아이콘을 위에, 글을 아래에 둔다. */}
    <span className="flex items-center justify-between">
      {icon}
      <span className="-mr-1.5 text-muted">
        <ChevronIcon direction="right" />
      </span>
    </span>
    <span className="mt-1.5 block font-bold">{title}</span>
    <span className="block text-[0.8rem] break-keep text-muted">{caption}</span>
  </button>
);

const STAGE_SIZE = 150;

/**
 * 상대의 캐릭터. 연인 키우기 화면처럼 고른 상태나 배고픔, 졸림을 표정에 담는다. 누르면 돌보고 꾸미는 화면으로 간다.
 * spec이 undefined면 아직 받는 중이라 캐릭터 자리만 비워 둔다
 */
const CharacterStage = ({
  spec,
  pet,
  partnerName,
  hasReward,
  onOpen,
}: {
  spec: unknown;
  pet: IPet | undefined;
  partnerName: string;
  /** 받지 않은 애정 레벨 보상이 있는지 */
  hasReward: boolean;
  onOpen: () => void;
}) => {
  const { collapsed = false, ...face } = pet ? moodFaceOf(pet.stats, moodInfoOf(pet.mood?.mood)) : {};
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full flex-col items-center rounded-3xl border border-line bg-card px-4 pt-4 pb-3.5 hover:border-ink/30 active:opacity-80"
    >
      <span className="flex w-full items-center justify-between px-1">
        <span className="relative font-bold">
          {partnerName} 키우기
          {hasReward && <span role="img" aria-label="받을 애정 레벨 보상이 있어요" className="absolute top-0 -right-2.5 size-2 rounded-full bg-thread" />}
        </span>
        <span className="flex items-center text-[0.85rem] text-muted">
          돌보러 가기
          <ChevronIcon direction="right" />
        </span>
      </span>
      {spec === undefined ? (
        <span aria-hidden className="-mt-9" style={{ width: STAGE_SIZE, height: Math.round((STAGE_SIZE * 264) / 220) }} />
      ) : spec === null ? (
        <CharacterPlaceholder label={`${partnerName}의 캐릭터, 아직 성별을 고르지 않았어요`} size={STAGE_SIZE} className="-mt-9" />
      ) : (
        <Character
          spec={{ ...sanitizeCharacter(spec), ...face }}
          label={`${partnerName}의 캐릭터`}
          size={STAGE_SIZE}
          collapsed={collapsed}
          className={cx("-mt-9 origin-bottom", !collapsed && "animate-[character-bob_2.4s_ease-in-out_infinite]")}
        />
      )}
    </button>
  );
};

const FeverBanner = ({ title, points }: { title: string; points: number }) => (
  <p className="mt-2 rounded-2xl bg-thread/10 px-4 py-2.5 text-[0.9rem] font-bold break-keep text-thread-strong">
    오늘은 {title}! 피버타임이라 끄적끄적을 남기면 실타래 {points}개를 받아요
  </p>
);

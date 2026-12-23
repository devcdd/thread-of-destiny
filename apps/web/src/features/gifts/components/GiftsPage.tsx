import { type ReactNode } from "react";
import { type IGiftItem } from "@/features/gifts/api";
import { type IMe } from "@/shared/api/types";
import { hasUnseenPartnerTrip } from "@/features/map/travel";
import { HAS_KAKAO_MAP } from "@/shared/lib/kakaoMap";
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
import { LoadState } from "@/shared/ui/LoadState";
import { PageHeader } from "@/shared/ui/PageHeader";
import { MapIcon } from "@/features/map/components/TravelIcons";
import { ChevronIcon, cx, GearIcon } from "@/shared/ui/ui";
import { GiftArt } from "./GiftArt";

const formatNumber = (n: number) => n.toLocaleString("ko-KR");

interface IColors {
  mine: string;
  partner: string;
}

/** 이것저것 탭. 둘이 놀기, 모아 보기, 실타래 묶음으로 나눠 각 화면으로 들어간다 */
export const GiftsPage = ({ me, colors }: { me: IMe; colors: IColors }) => {
  const giftsQuery = useGifts();
  const data = giftsQuery.data;
  const partnerName = me.partner?.nickname ?? "상대";
  const mapQuery = useMapState();
  const petQuery = usePet();
  const hasNewTrip = HAS_KAKAO_MAP && !!mapQuery.data && hasUnseenPartnerTrip(me.user.id, mapQuery.data.trips);
  // 선물과 연인 키우기 중 먼저 온 쪽의 캐릭터로 그린다. undefined면 아직 둘 다 오지 않았고, null이면 아직 고르지 않았다.
  const partnerCharacter = data?.characters !== undefined ? data.characters.partner : petQuery.data?.character;

  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader hasActions>
        <h1 className="min-w-0 flex-1 text-[1.3rem] font-bold whitespace-nowrap">이것저것</h1>
      </PageHeader>
      {data?.feverToday && <FeverBanner title={data.feverToday} points={data.pointsPerFever} />}
      <Group title="둘이 놀기">
        <CharacterStage
          spec={partnerCharacter}
          pet={petQuery.data}
          partnerName={partnerName}
          hasReward={claimableRewardOf(petQuery.data?.affection) > 0}
          onOpen={() => navigate("/gifts/pet")}
        />
        {HAS_KAKAO_MAP && (
          <ShortcutButton
            icon={<MapIcon className="size-9" />}
            title="지도 보기"
            caption={`${partnerName}님과 나의 위치`}
            hasDot={hasNewTrip}
            dotLabel={`${partnerName}님의 찾아가기가 오는 중이에요`}
            onClick={() => navigate("/settings/map")}
          />
        )}
      </Group>
      <Group title="모아 보기">
        <div className="grid grid-cols-2 gap-2.5">
          <ShortcutButton icon={<FoodBookIcon className="size-9" />} title="먹도감" caption="같이 먹은 음식과 먹고 싶은 음식" onClick={() => navigate("/gifts/foods")} />
          <ShortcutButton icon={<PlayBookIcon className="size-9" />} title="놀도감" caption="본, 볼 영화, 시리즈, 공연, 전시회 모아 보기" onClick={() => navigate("/gifts/plays")} />
          <ShortcutButton icon={<BucketIcon className="size-9" />} title="버킷리스트" caption="언젠가 같이 할 일" onClick={() => navigate("/gifts/bucket")} />
          <ShortcutButton icon={<ChartIcon className="size-9" />} title="우리 기록" caption="쓴 글과 사진, 음성 댓글 모아 보기" onClick={() => navigate("/settings/stats")} />
        </div>
      </Group>
      <Group title="실타래">
        {data ? (
          <GiftEntryCard
            catalog={data.catalog}
            accent={colors.mine}
            title="선물"
            caption={`실타래 ${formatNumber(data.points)}개로 선물하고, 받은 선물을 봐요`}
            onClick={() => navigate("/gifts/shop")}
          />
        ) : (
          <LoadState query={giftsQuery} className="rounded-3xl border border-line bg-card px-4 py-5" />
        )}
      </Group>
      <SettingsCard />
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

/** 선물 화면으로 들어가는 줄 */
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
    className="flex w-full items-center gap-3 rounded-3xl border border-line bg-card py-3 pr-4 pl-4 text-left hover:border-ink/30 active:opacity-60"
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
      <span className="mt-0.5 block text-[0.85rem] text-muted">프로필과 알림, 내 위치를 바꿔요</span>
    </span>
    <span className="text-muted">
      <ChevronIcon direction="right" />
    </span>
  </button>
);

/** 묶음 안에 놓는 바로 가기. hasDot이면 아이콘 오른쪽 위에 빨간 점을 단다 */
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
    {/* 반쪽 너비에서도 글이 잘리지 않게 아이콘을 위에, 글을 아래에 둔다. */}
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
  <p className="mt-2 rounded-2xl bg-thread/10 px-4 py-2.5 text-[0.9rem] font-bold break-keep text-thread">
    오늘은 {title}! 피버타임이라 끄적끄적을 남기면 실타래 {points}개를 받아요
  </p>
);

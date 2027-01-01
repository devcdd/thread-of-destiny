import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { type IMe } from "@/shared/api/types";
import { haptic } from "@/shared/lib/haptics";
import type { TBadgeId } from "@/features/pet/badges";
import { useClaimPetBadgesMutation, useClaimPetLevelRewardMutation, useDrainPetGaugeMutation } from "@/features/pet/mutations";
import { sanitizeHome } from "@/features/pet/home";
import { useShownAffection, useWaitingLevelUp } from "@/features/pet/levelUps";
import { usePet } from "@/features/pet/queries";
import { furnishedOf } from "@/features/pet/room/homePlan";
import { WalletDialog } from "@/features/gifts/components/WalletDialog";
import { useGifts } from "@/features/gifts/queries";
import { goBackOr } from "@/shared/ui/PageHeader";
import { usePageScrollLock } from "@/shared/lib/pageScrollLock";
import { navigate, setLeaveGuard, useRoute } from "@/app/router";
import { useIsScreenActive } from "@/app/screenStack";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { LoadState } from "@/shared/ui/LoadState";
import { useToast } from "@/shared/ui/Toast";
import { cx, TAP_AREA_Y } from "@/shared/ui/ui";
import { sanitizeCharacter, withGender } from "./Character";
import type { TGaugeKey } from "@/features/pet/gauges";
import { PetGuide } from "./PetGuide";
import { DoodleButton, DoorIcon } from "./PetIcons";
import { GenderSetup } from "./GenderSetup";
import { LevelUpSplash, type ILevelUp } from "./LevelUpSplash";
import { petSound } from "@/features/pet/sound/player";
import { usePetSound } from "@/features/pet/sound/usePetSound";
import { useTaskCards } from "@/features/pet/useTaskCards";
import { useFullView } from "@/features/pet/useFullView";
import { AffectionModal } from "./AffectionModal";
import { MyPetStatus } from "./MyPetStatus";
import { PetGame, type TDraftKind } from "./PetGame";
import { RecordModal } from "./RecordModal";
import { StatusCard } from "./StatusCard";
import { TaskCard } from "./TaskCard";

const goBack = goBackOr("/gifts");

const DISCARD_TEXTS: Record<TDraftKind, { title: string; description: string; confirmLabel: string }> = {
  look: { title: "꾸미던 외형을 버릴까요?", description: "저장하지 않으면 바꾼 외형이 원래대로 돌아가요.", confirmLabel: "버리기" },
  home: { title: "꾸미던 방을 버릴까요?", description: "저장하지 않으면 바꾼 방이 원래대로 돌아가요.", confirmLabel: "버리기" },
  picks: { title: "담은 것을 비울까요?", description: "상점에서 담은 것이 모두 빠져요.", confirmLabel: "비우기" },
};

// 시간이 지나 줄어든 게이지와 풀린 기분을 화면을 켜 둔 채로도 따라간다. 상대가 바꾼 것은 ChangeWatcher가 더 빨리 알려 준다.
const PET_REFRESH_MS = 60_000;

/** 상대 캐릭터 키우기 화면. 방이 화면을 다 채우고 그 위에 게이지와 돌보기 버튼이 뜬다. 외형, 집 꾸미기, 상점에 들어가면 방 아래에 고르개가 붙는다 */
export const PetPage = ({ me, startMine = false }: { me: IMe; startMine?: boolean }) => {
  usePageScrollLock();
  const soundProps = usePetSound(me.quietMode ?? false);
  // 만나기에서 한 것은 이 화면의 요청이 아니라서, 돌아오면 방금 받은 것이 있어도 받을 배지의 수를 다시 받는다.
  const petQuery = usePet({ refetchInterval: PET_REFRESH_MS, refetchOnMount: "always" });
  const pet = petQuery.data;
  // 앱에서는 이 화면이 만나기 밑에 숨어 있다가 다시 보여서 새로 그려지지 않는다.
  const isActive = useIsScreenActive();
  const wasHidden = useRef(false);
  const { refetch } = petQuery;
  useEffect(() => {
    if (isActive && wasHidden.current) void refetch();
    wasHidden.current = !isActive;
  }, [isActive, refetch]);
  const partnerName = me.partner?.nickname ?? "상대";
  // 고른 쪽을 주소(?view=mine)에 남겨서 새로 고쳐도 그대로다. 주소가 바뀌면 App이 이 화면을 새로 그린다.
  const view = startMine ? "mine" : "partner";
  const route = useRoute();
  const startTab = route.name === "pet" ? route.tab : undefined;
  const startItems = route.name === "pet" ? route.items : undefined;
  // 예전 서버는 내 캐릭터(mine)를 보내지 않아서 그때는 스위치를 숨긴다.
  const mine = pet?.mine;
  const gifts = useGifts().data;
  // 실타래 창과 같은 수를 보여 준다. pet의 수는 다른 화면에서 받거나 쓴 뒤에 늦게 바뀐다.
  const points = gifts?.points ?? pet?.points ?? 0;
  const fullView = useFullView();
  // 크게 보는 동안 받은 선물 팝업에서 꾸미러 가면 고르개가 붙은 방으로 돌아온다.
  useEffect(() => {
    if (startTab) fullView.close();
  }, [startTab]);

  const toast = useToast();
  const drainGauge = useDrainPetGaugeMutation();
  const drain = async (whose: "partner" | "mine", gauge: TGaugeKey) => {
    try {
      await drainGauge.mutateAsync({ whose, gauge });
    } catch (error) {
      toast(error instanceof Error ? error.message : "게이지를 내리지 못했어요", "error");
    }
  };

  const [isLevelOpen, setIsLevelOpen] = useState(false);
  const [isRecordOpen, setIsRecordOpen] = useState(false);
  const [levelUp, setLevelUp] = useState<ILevelUp>();
  // 돌보던 동작이 끝나면 레벨 축하가 뜬다. 할 일 카드는 그 뒤에 띄워야 떴다가 가려지지 않는다.
  const isLevelWaiting = useWaitingLevelUp() !== undefined && view === "partner";
  const taskCards = useTaskCards({ isCovered: !!levelUp || isLevelWaiting || isLevelOpen || isRecordOpen });
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [isWalletOpen, setIsWalletOpen] = useState(false);
  // 성별을 막 골랐으면 처음 한 번 무료인 이름 짓기를 바로 연다. 그러지 않으면 상점의 기타 칸에 숨어 있다.
  const [asksName, setAsksName] = useState(false);
  // 내 캐릭터의 레벨 보상은 돌보는 상대가 받아서, 나 화면에서는 레벨과 경험치만 보여 준다.
  const partnerAffection = useShownAffection(pet?.affection);
  const affection = view === "mine" ? mine?.affection : partnerAffection;
  const canClaim = view === "partner";
  const hasReward = canClaim && !!affection?.rewards?.some(reward => !reward.claimed && reward.level <= affection.level);
  /** 받은 실타래 수를 돌려준다. 받지 못했으면 알림을 띄우고 0이다 */
  const claimLevelReward = useClaimPetLevelRewardMutation();
  const claimReward = async (level?: number) => {
    try {
      const result = await claimLevelReward.mutateAsync(level);
      haptic("success");
      petSound.play("acquire");
      return result.claimed;
    } catch (error) {
      toast(error instanceof Error ? error.message : "보상을 받지 못했어요", "error");
      return 0;
    }
  };

  const claimBadges = useClaimPetBadgesMutation();
  const claimBadge = async (id?: TBadgeId) => {
    try {
      const result = await claimBadges.mutateAsync(id);
      haptic("success");
      petSound.play("acquire");
      return result;
    } catch (error) {
      toast(error instanceof Error ? error.message : "배지를 받지 못했어요", "error");
      return undefined;
    }
  };

  // 외형과 집 꾸미기는 고르는 즉시 방에 입혀 보여 줘서 저장한 것처럼 보인다. 저장하지 않은 채 옮기거나 나가면 버릴지 묻는다.
  const [draftKind, setDraftKind] = useState<TDraftKind>();
  const [discarding, setDiscarding] = useState<() => void>();
  const askDiscard = (next: () => void) => (draftKind ? setDiscarding(() => next) : next());
  useEffect(() => {
    if (!draftKind) return;
    setLeaveGuard(leave => setDiscarding(() => leave));
    // 새로 고침과 창 닫기는 앱이 막지 못해서 브라우저가 묻게 한다.
    const askBrowser = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", askBrowser);
    return () => {
      window.removeEventListener("beforeunload", askBrowser);
      setLeaveGuard(undefined);
      setDiscarding(undefined);
    };
  }, [draftKind]);

  const switchView = (value: "partner" | "mine") => {
    if (view === value) return;
    haptic("selection");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const move = () => navigate(value === "mine" ? "/gifts/pet?view=mine" : "/gifts/pet", { replace: true });
    // 두 화면이 겹쳐 흐려지며 바뀌게 브라우저의 화면 전환(cross-fade)을 쓴다. 지원하지 않으면 바로 바꾼다.
    if (!reduce && document.startViewTransition) document.startViewTransition(() => flushSync(move));
    else move();
  };

  const openLevel = () => {
    haptic("selection");
    setIsLevelOpen(true);
  };

  // 레벨과 배지의 보상은 그 창 위에 받은 실타래 창이 또 떠서, 둘 다 닫힌 뒤에 센다.
  const tally = { points, knowsPoints: !!gifts, holdsPoints: isLevelOpen || isRecordOpen || isWalletOpen };
  const status = pet && (
    <StatusCard
      {...tally}
      affection={affection}
      hasReward={hasReward}
      isFever={!!affection?.fever}
      onOpenLevel={openLevel}
      onOpenWallet={() => setIsWalletOpen(true)}
    />
  );

  // 외형과 상점은 캐릭터 머리가 위 버튼 줄까지 올라와서, 값을 치를 실타래만 오른쪽에 두고 가운데를 비운다.
  const wallet = <StatusCard {...tally} hasReward={false} isFever={false} onOpenLevel={openLevel} onOpenWallet={() => setIsWalletOpen(true)} />;

  const topBar = (
    <>
      <div className="flex shrink-0 items-center gap-1.5 @max-[15.5rem]:gap-1">
        <DoodleButton label="나가기" onClick={() => askDiscard(goBack)}>
          <DoorIcon className="size-8" />
        </DoodleButton>
        {status}
      </div>
      {mine && (
        // 캐릭터 이름은 이름표에만 두고, 탭은 누구 캐릭터인지 알게 상대 이름과 "나"로 쓴다. 이름이 길면 상대 이름이 줄어든다.
        <div role="tablist" aria-label="누구의 캐릭터를 볼지" className="game-key ml-2 flex h-11 min-w-0 @max-[15.5rem]:ml-1 @max-[15.5rem]:gap-0 items-stretch gap-0.5 rounded-full p-1 *:items-center">
          {(
            [
              ["partner", partnerName],
              ["mine", "나"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={view === value}
              onClick={() => askDiscard(() => switchView(value))}
              className={cx(
                "grid max-w-24 grid-cols-[minmax(0,1fr)] rounded-full px-3 text-[0.85rem] @max-[19.25rem]:px-2 @max-[15.5rem]:px-1 @max-[15.5rem]:text-[0.76rem]",
                TAP_AREA_Y,
                // 좁은 화면에서는 탭이 작아져서 바깥쪽으로 누르는 자리를 넓힌다.
                value === "partner" ? "min-w-0 after:-left-2.5" : "min-w-7 shrink-0 after:-right-3.5",
                view === value ? "bg-(--game-accent) font-bold text-(--game-ink-day)" : "text-(--game-ink-day)/75",
              )}
            >
              {/* 고른 탭만 굵게 바뀌어도 폭이 그대로이게 굵은 글씨 폭을 늘 잡아 둔다. */}
              <span className="invisible col-start-1 row-start-1 truncate font-bold">{label}</span>
              <span className="col-start-1 row-start-1 truncate">{label}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );

  return (
    // 하단 탭이 없어서 방이 맨 위부터 화면 끝까지 채운다. 외형과 상점에서는 방을 줄이고 아래에 붙는 패널만 안에서 스크롤한다.
    // --room은 패널이 붙을 때의 방 높이다. 외형과 상점은 PetGame이 따로 정한다.
    <main {...soundProps} className="relative mx-auto flex h-dvh max-w-3xl flex-col overflow-hidden game-page [--room:calc(min(390px,max(250px,100dvh-460px))+env(safe-area-inset-top))]">
      <h1 className="sr-only">{view === "mine" ? "내 캐릭터" : `${pet?.name || partnerName} 키우기`}</h1>
      {pet && view === "mine" && mine ? (
        <MyPetStatus
          myId={me.user.id}
          character={withGender(sanitizeCharacter(mine.character), mine.gender)}
          isEmpty={mine.gender == null}
          home={furnishedOf(sanitizeHome(mine.home), mine.homeItems)}
          stats={mine.stats}
          history={mine.history}
          mood={mine.mood}
          asked={mine.asked}
          makeover={mine.makeover ?? undefined}
          isQuiet={me.quietMode ?? false}
          meetAt={pet.meet?.partnerAt}
          myName={me.user.nickname}
          petName={mine.name}
          partnerName={partnerName}
          topBar={topBar}
          fullView={fullView}
          onDrain={pet.devMode ? gauge => void drain("mine", gauge) : undefined}
        />
      ) : pet && pet.gender === null ? (
        <GenderSetup partnerName={partnerName} swapPrice={pet.genderSwapPrice} topBar={topBar} onPicked={() => setAsksName(true)} />
      ) : pet ? (
        <PetGame
          myId={me.user.id}
          pet={pet}
          loadedAt={petQuery.dataUpdatedAt}
          partnerName={partnerName}
          isQuiet={me.quietMode ?? false}
          topBar={topBar}
          wallet={wallet}
          fullView={fullView}
          onDrain={pet.devMode ? gauge => void drain("partner", gauge) : undefined}
          onDraftChange={setDraftKind}
          onAskDiscard={askDiscard}
          asksName={asksName}
          points={points}
          onOpenLevel={openLevel}
          onOpenGuide={() => setIsGuideOpen(true)}
          onOpenRecord={() => {
            haptic("selection");
            setIsRecordOpen(true);
          }}
          onLevelUp={level => setLevelUp({ level, key: Date.now() })}
          startTab={startTab}
          startItems={startItems}
        />
      ) : (
        // 앱 탭바와 가장자리 스와이프가 꺼진 화면이라, 불러오는 동안이나 실패했을 때도 나가기 버튼을 둔다.
        <section className="flex min-h-0 flex-1 flex-col bg-paper px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <div className="flex items-center justify-between">{topBar}</div>
          <LoadState query={petQuery} className="my-auto py-16" />
        </section>
      )}
      {levelUp && (
        <LevelUpSplash
          key={levelUp.key}
          level={levelUp.level}
          onClaim={() => {
            setLevelUp(undefined);
            openLevel();
          }}
          onClose={() => setLevelUp(undefined)}
        />
      )}
      {taskCards.card && <TaskCard key={taskCards.card.key} card={taskCards.card} partnerName={partnerName} className="top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)]" onClose={taskCards.dismiss} />}
      {isLevelOpen && affection && (
        <AffectionModal
          affection={affection}
          partnerName={partnerName}
          canClaim={canClaim}
          onClaim={claimReward}
          isClaiming={claimLevelReward.isPending}
          onOpenGuide={() => {
            setIsLevelOpen(false);
            setIsGuideOpen(true);
          }}
          onClose={() => setIsLevelOpen(false)}
        />
      )}
      {isRecordOpen && pet && (
        <RecordModal
          partnerName={partnerName}
          history={pet.history}
          badgesReady={pet.badgesReady ?? 0}
          isClaiming={claimBadges.isPending}
          onClaim={claimBadge}
          onClose={() => setIsRecordOpen(false)}
        />
      )}
      {isGuideOpen && <PetGuide partnerName={partnerName} onClose={() => setIsGuideOpen(false)} />}
      {/* 나 화면의 레벨 창에는 내가 받을 보상이 없어서, 그때는 상대 캐릭터 화면으로 옮긴다. */}
      {isWalletOpen && gifts && <WalletDialog gifts={gifts} onClose={() => setIsWalletOpen(false)} onOpenLevel={canClaim ? openLevel : undefined} />}
      {discarding && draftKind && (
        <ConfirmDialog
          {...DISCARD_TEXTS[draftKind]}
          onConfirm={() => {
            setLeaveGuard(undefined);
            discarding();
          }}
          onClose={() => setDiscarding(undefined)}
        />
      )}
    </main>
  );
};

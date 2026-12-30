import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type UIEvent } from "react";
import { flushSync } from "react-dom";
import { ApiError } from "@/shared/api/client";
import { type TPetGender, type IPet, type IPetAffection, type IPetHistory, type IPetMakeover, type IPetMood, type TPetAction, type TPetMood, type TPetMoodReply } from "@/features/pet/api";
import { type IMe } from "@/shared/api/types";
import { haptic } from "@/shared/lib/haptics";
import { startHeaderCollapse, stepHeaderCollapse } from "@/shared/lib/headerCollapse";
import { josa } from "@/shared/lib/josa";
import {
  useAskPetMutation,
  useCarePetMutation,
  useClaimPetLevelRewardMutation,
  useDrainPetGaugeMutation,
  usePetCheckoutMutation,
  usePickPetGenderMutation,
  usePutPartnerCharacterMutation,
  usePutPartnerHomeMutation,
  useRenamePetMutation,
  useReplyPetMoodMutation,
  useSetPetMoodMutation,
  useSwapPetGenderMutation,
  useThankPetMakeoverMutation,
} from "@/features/pet/mutations";
import { usePet } from "@/features/pet/queries";
import { WalletDialog } from "@/features/gifts/components/WalletDialog";
import { useGifts } from "@/features/gifts/queries";
import { goBackOr } from "@/shared/ui/PageHeader";
import { usePageScrollLock } from "@/shared/lib/pageScrollLock";
import { dropQueryParam, navigate, setLeaveGuard, useRoute, type TPetTab } from "@/app/router";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { LoadState } from "@/shared/ui/LoadState";
import { useToast } from "@/shared/ui/Toast";
import { Button, cx, HeartIcon, Modal, TAP_AREA_Y, YarnIcon } from "@/shared/ui/ui";
import { Character, sanitizeCharacter, withGender } from "./Character";
import { gainOf, isAllFilled, WANTS_CARE } from "@/features/pet/careRules";
import type { TGaugeKey } from "@/features/pet/gauges";
import { CharacterEditor } from "./CharacterEditor";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { AffectionIcon, ClaimedIcon, PadlockIcon, CareIcon, HouseIcon, ShirtIcon, ChartIcon, DoodleButton, DoorIcon, ShopIcon } from "./PetIcons";
import { ACTIONS, CarePanel, type IActionInfo } from "./CarePanel";
import { Gauges } from "./Gauges";
import { HomeEditor } from "./HomeEditor";
import { MoodReplyModal } from "./MoodReplyModal";
import { UnlockColorsModal } from "./UnlockColorsModal";
import { IconTab } from "./IconTab";
import { MeetButton } from "./MeetButton";
import { bottomedGaugeOf, isCollapsed, MOOD_CROP, MOOD_REPLIES, moodFaceOf, MOODS, moodInfoOf, type IMoodInfo } from "@/features/pet/mood";
import { useDraftHistory } from "@/features/pet/draftHistory";
import { savableLookOf, triedColorsOf } from "@/features/pet/lookTabs";
import { takePetHint } from "@/features/pet/petHints";
import { applyHomeItem, homeItemsOf, isSameFurnitureZone, isSameHome, sanitizeHome, type IHome } from "@/features/pet/home";
import { useFullView, type IFullView } from "@/features/pet/useFullView";
import { PetSheet } from "./PetSheet";
import { Room } from "./Room";
import { DraftBar } from "./DraftBar";
import { RenameModal } from "./RenameModal";
import { ShopPanel, type IShopStart } from "./ShopPanel";
import { applyItem, isHomeSlot, isSameLook, splitItem, wornColorsOf, wornItemsOf } from "@/features/pet/wardrobe";
import { useNow } from "@/shared/hooks/useNow";
import { useDebouncedFlush } from "@/shared/hooks/useDebouncedFlush";

const goBack = goBackOr("/gifts");

type TMode = "care" | "dress" | "home" | "shop";

/** 저장하지 않은 것. 외형이나 방을 고쳤거나 상점에서 담은 것이 있다 */
type TDraftKind = "look" | "home" | "picks";

const DISCARD_TEXTS: Record<TDraftKind, { title: string; description: string; confirmLabel: string }> = {
  look: { title: "꾸미던 외형을 버릴까요?", description: "저장하지 않으면 바꾼 외형이 원래대로 돌아가요.", confirmLabel: "버리기" },
  home: { title: "꾸미던 방을 버릴까요?", description: "저장하지 않으면 바꾼 방이 원래대로 돌아가요.", confirmLabel: "버리기" },
  picks: { title: "담은 것을 비울까요?", description: "상점에서 담은 것이 모두 빠져요.", confirmLabel: "비우기" },
};

const MODES: {
  mode: TMode;
  label: string;
  icon: (props: { className?: string }) => ReactNode;
}[] = [
  { mode: "care", label: "돌보기", icon: CareIcon },
  { mode: "dress", label: "외형", icon: ShirtIcon },
  { mode: "home", label: "집 꾸미기", icon: HouseIcon },
  { mode: "shop", label: "상점", icon: ShopIcon },
];

const modeOfTab = (tab: TPetTab | undefined): TMode => (tab === "look" ? "dress" : (tab ?? "care"));

const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)]!;

// 같은 음식이 두 번 연달아 나오지 않게 행동마다 직전 것을 빼고 고른다.
const lastPoses = new Map<TPetAction, Partial<ICharacterSpec>>();
const pickPose = (info: IActionInfo) => {
  const pose = pick(info.poses.length > 1 ? info.poses.filter(item => item !== lastPoses.get(info.action)) : info.poses);
  lastPoses.set(info.action, pose);
  return pose;
};

/** 가장 모자란 게이지로 평소 한마디를 고른다. 주인이 고른 기분이 있으면 그 기분의 말을 한다 */
const idleLineOf = (stats: IPet["stats"], mood?: IMoodInfo) => {
  if (mood) return mood.line;
  const bottomed = bottomedGaugeOf(stats);
  if (bottomed) return bottomed.line;
  const lowest = Math.min(stats.fullness, stats.energy, stats.happiness);
  if (lowest >= WANTS_CARE) return "오늘도 좋은 하루!";
  if (lowest === stats.fullness) return "배고파…";
  if (lowest === stats.energy) return "졸려…";
  return "심심해…";
};

// 말풍선이 모자를 가려서, 돌보기 반응이 아닌 평소 말은 잠깐만 보여 준다.
const AMBIENT_BUBBLE_MS = 3000;
// 손짓을 알려 주는 말은 처음 보는 말이라 조금 더 둔다.
const HINT_BUBBLE_MS = 4500;

/** text를 처음 받았을 때와 바뀔 때마다 AMBIENT_BUBBLE_MS 동안만 돌려준다. replay를 부르면 다시 보여 준다 */
const useBriefly = (text: string) => {
  const [visible, setVisible] = useState<string>();
  const [replays, setReplays] = useState(0);
  useEffect(() => {
    setVisible(text);
    const timer = setTimeout(() => setVisible(undefined), AMBIENT_BUBBLE_MS);
    return () => clearTimeout(timer);
  }, [text, replays]);
  return [visible, () => setReplays(count => count + 1)] as const;
};

const RAPID_ACTIONS = new Set<TPetAction>(["hug", "pat", "love"]);
const RAPID_DEBOUNCE_MS = 700;
// 서버 maxCareCount와 같다. 다 차면 기다리지 않고 바로 보낸다.
const RAPID_MAX = 30;

/** 상대 캐릭터 키우기 화면. 위에는 방과 캐릭터, 아래에는 돌보기 버튼이나 꾸미기 고르개가 있다 */
// 시간이 지나 줄어든 게이지와 풀린 기분을 화면을 켜 둔 채로도 따라간다. 상대가 바꾼 것은 ChangeWatcher가 더 빨리 알려 준다.
const PET_REFRESH_MS = 60_000;

export const PetPage = ({ me, startMine = false }: { me: IMe; startMine?: boolean }) => {
  usePageScrollLock();
  const petQuery = usePet({ refetchInterval: PET_REFRESH_MS });
  const pet = petQuery.data;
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
  // 크게 보는 동안 받은 선물 팝업에서 꾸미러 가면 가려진 고르개를 다시 보여 준다.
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
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [isWalletOpen, setIsWalletOpen] = useState(false);
  // 성별을 막 골랐으면 처음 한 번 무료인 이름 짓기를 바로 연다. 그러지 않으면 상점의 기타 칸에 숨어 있다.
  const [asksName, setAsksName] = useState(false);
  // 내 캐릭터의 레벨 보상은 돌보는 상대가 받아서, 나 화면에서는 레벨과 경험치만 보여 준다.
  const affection = view === "mine" ? mine?.affection : pet?.affection;
  const canClaim = view === "partner";
  const hasReward = canClaim && !!affection?.rewards?.some(reward => !reward.claimed && reward.level <= affection.level);
  /** 받은 실타래 수를 돌려준다. 받지 못했으면 알림을 띄우고 0이다 */
  const claimLevelReward = useClaimPetLevelRewardMutation();
  const claimReward = async (level?: number) => {
    try {
      const result = await claimLevelReward.mutateAsync(level);
      haptic("success");
      return result.claimed;
    } catch (error) {
      toast(error instanceof Error ? error.message : "보상을 받지 못했어요", "error");
      return 0;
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

  const status = pet && (
    <StatusCard
      level={affection?.level}
      points={points}
      hasReward={hasReward}
      isFever={!!affection?.fever}
      onOpenLevel={openLevel}
      onOpenWallet={() => setIsWalletOpen(true)}
    />
  );

  const topBar = (
    <>
      <div className="flex shrink-0 items-center gap-1.5">
        <DoodleButton label="나가기" onClick={() => askDiscard(goBack)}>
          <DoorIcon className="size-8" />
        </DoodleButton>
        {status}
      </div>
      {mine && (
        // 캐릭터 이름은 이름표에만 두고, 탭은 누구 캐릭터인지 알게 상대 이름과 "나"로 쓴다. 이름이 길면 상대 이름이 줄어든다.
        <div role="tablist" aria-label="누구의 캐릭터를 볼지" className="ml-2 flex min-w-0 gap-0.5 rounded-full border border-ink/10 bg-white/85 p-0.5 shadow-sm backdrop-blur">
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
                "grid max-w-24 grid-cols-[minmax(0,1fr)] rounded-full px-3 py-1.5 text-[0.85rem] @max-[19.25rem]:px-2",
                TAP_AREA_Y,
                // "나"는 한 글자라 좁아서 화면 끝까지 누르는 자리를 넓힌다.
                value === "partner" ? "min-w-0" : "shrink-0 after:-right-3.5",
                view === value ? "bg-[#2d2b28] font-bold text-white" : "text-[#2d2b28]/70",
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
    // 화면 높이에 맞춰 방과 탭은 고정하고, 아래 패널만 안에서 스크롤한다. 하단 탭이 없어서 방이 맨 위부터 화면 끝까지 채운다.
    // --room은 평소 방 높이, --bar는 크게 보기에서도 남는 경험치 막대와 게이지 줄의 높이다.
    <main className="relative mx-auto flex h-dvh max-w-3xl flex-col overflow-hidden [--bar:calc(2.875rem+env(safe-area-inset-bottom))] [--room:calc(min(390px,max(250px,100dvh-460px))+env(safe-area-inset-top))]">
      <h1 className="sr-only">{view === "mine" ? "내 캐릭터" : `${pet?.name || partnerName} 키우기`}</h1>
      {pet && view === "mine" && mine ? (
        <MyPetStatus
          character={withGender(sanitizeCharacter(mine.character), mine.gender)}
          isEmpty={mine.gender == null}
          home={mine.home}
          stats={mine.stats}
          history={mine.history}
          mood={mine.mood}
          asked={mine.asked}
          makeover={mine.makeover ?? undefined}
          isQuiet={me.quietMode ?? false}
          meetAt={pet.meet?.partnerAt}
          myName={me.user.nickname}
          petName={mine.name}
          affection={mine.affection}
          partnerName={partnerName}
          topBar={topBar}
          fullView={fullView}
          onDrain={pet.devMode ? gauge => void drain("mine", gauge) : undefined}
          onOpenLevel={openLevel}
        />
      ) : pet && pet.gender === null ? (
        <GenderSetup partnerName={partnerName} swapPrice={pet.genderSwapPrice} topBar={topBar} onPicked={() => setAsksName(true)} />
      ) : pet ? (
        <PetGame
          pet={pet}
          loadedAt={petQuery.dataUpdatedAt}
          partnerName={partnerName}
          isQuiet={me.quietMode ?? false}
          topBar={topBar}
          fullView={fullView}
          onDrain={pet.devMode ? gauge => void drain("partner", gauge) : undefined}
          onDraftChange={setDraftKind}
          onAskDiscard={askDiscard}
          asksName={asksName}
          points={points}
          onOpenLevel={openLevel}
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

interface IReaction {
  info: IActionInfo;
  pose: Partial<ICharacterSpec>;
  line: string;
  key: number;
  /** 반응이 끝나기 전에 이어서 누른 횟수 */
  count: number;
}

/** loadedAt은 pet을 받은 시각이다. 서버가 준 남은 초를 이 시각부터 화면에서 센다 */
const PetGame = ({
  pet,
  loadedAt,
  partnerName,
  isQuiet,
  topBar,
  fullView,
  onDrain,
  onDraftChange,
  onAskDiscard,
  asksName,
  points,
  onOpenLevel,
  startTab,
  startItems = [],
}: {
  pet: IPet;
  loadedAt: number;
  partnerName: string;
  /** 살금살금 모드라 알림이 가지 않는다 */
  isQuiet: boolean;
  topBar: ReactNode;
  fullView: IFullView;
  onDrain?: (gauge: TGaugeKey) => void;
  /** 저장하지 않은 것이 생기거나 없어질 때마다 부른다 */
  onDraftChange: (kind: TDraftKind | undefined) => void;
  /** 저장하지 않은 것이 있으면 버릴지 묻고, 버리거나 없으면 next를 부른다 */
  onAskDiscard: (next: () => void) => void;
  /** 성별을 막 골라서 이름이 없으면 이름 짓기를 연다 */
  asksName: boolean;
  /** 내 실타래 수 */
  points: number;
  onOpenLevel: () => void;
  /** 주소의 ?tab=. 받은 선물을 꾸미러 가거나 상점으로 바로 올 때 그 탭을 펼친다 */
  startTab?: TPetTab;
  /** 주소의 ?item=. 꾸미러 온 받은 선물의 상품 id다 */
  startItems?: string[];
}) => {
  const toast = useToast();
  const saved = withGender(sanitizeCharacter(pet.character), pet.gender);
  // 상대가 키우는 내 캐릭터. 산책 갈 때 옆에서 같이 걷는다. 아직 성별을 고르지 않았으면 혼자 간다.
  const walkMate = pet.mine?.gender ? withGender(sanitizeCharacter(pet.mine.character), pet.mine.gender) : undefined;
  const partnerMood = moodInfoOf(pet.mood?.mood);
  const [mode, setMode] = useState<TMode>(modeOfTab(startTab));
  const [isTabsCompact, onPanelScroll, expandTabs] = usePanelCollapse();
  const [picks, setPicks] = useState<string[]>([]);
  const [shopStart, setShopStart] = useState<IShopStart>();
  const [isStatsOpen, setIsStatsOpen] = useState(false);
  const [isReplying, setIsReplying] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const look = useDraftHistory(saved, isSameLook);
  const savedHome = sanitizeHome(pet.home);
  const room = useDraftHistory(savedHome, isSameHome);
  const [reaction, setReaction] = useState<IReaction>();
  const [busyLine, setBusyLine] = useState<string>();
  const now = useNow();
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pendingRef = useRef<{ action: TPetAction; count: number }>(undefined);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const draftKind: TDraftKind | undefined =
    mode === "dress" && look.isDirty
      ? "look"
      : mode === "home" && room.isDirty
        ? "home"
        : mode === "shop" && picks.length > 0
          ? "picks"
          : undefined;
  useEffect(() => onDraftChange(draftKind), [draftKind]);
  useEffect(() => () => onDraftChange(undefined), []);
  // 이 화면에 있는 동안 선물 팝업의 꾸미러 가기나 실타래 창의 연인 키우기 상점을 누르면 주소의 탭만 바뀐다.
  const [shownTab, setShownTab] = useState(startTab);
  const [gifted, setGifted] = useState(startItems);
  if (startTab !== shownTab) {
    setShownTab(startTab);
    if (startTab) {
      setMode(modeOfTab(startTab));
      setGifted(startItems);
      look.reset(saved);
      room.reset(savedHome);
      setPicks([]);
      setShopStart(undefined);
    }
  }

  // 주소에 탭이 남아 있으면 다음에 받은 선물의 꾸미러 가기가 같은 주소라서 듣지 않는다.
  useEffect(() => {
    if (!startTab) return;
    dropQueryParam("tab");
    dropQueryParam("item");
  }, [startTab]);

  const changeMode = (value: TMode) => {
    setMode(value);
    look.reset(saved);
    room.reset(savedHome);
    setPicks([]);
    setShopStart(undefined);
    clearTimeout(timerRef.current);
    setReaction(undefined);
    setBusyLine(undefined);
  };

  /** 꾸미다가 상점의 같은 분류로 바로 간다 */
  const openShop = (start: IShopStart) =>
    onAskDiscard(() => {
      changeMode("shop");
      setShopStart(start);
    });

  const carePetMutation = useCarePetMutation({
    onLevelUp: level => {
      haptic("success");
      toast(`애정 레벨 Lv.${level} 달성! 레벨을 눌러 실타래를 받아 보세요`, "success");
    },
  });
  const sendCare = (action: TPetAction, count = 1) => carePetMutation.mutateAsync({ action, count });

  // 연타를 모으는 중에 화면을 떠나도 센 만큼은 보낸다.
  const { schedule: scheduleRapid, flushNow: flushRapid } = useDebouncedFlush(() => {
    const pending = pendingRef.current;
    pendingRef.current = undefined;
    if (!pending) return;
    sendCare(pending.action, pending.count).catch((error: unknown) => toast(error instanceof Error ? error.message : "돌보지 못했어요", "error"));
  }, RAPID_DEBOUNCE_MS);

  // now는 1초마다 바뀌어서, 돌본 직후에는 방금 받은 loadedAt보다 이르다. 음수로 두면 기다릴 것이 없는 칸까지 1초 남은 것으로 나온다.
  const elapsed = Math.max(0, Math.floor((now - loadedAt) / 1000));
  const waitOf = (action: TPetAction) => Math.max(0, pet.waitSeconds[action] - elapsed);

  const say = (line: string, ms = 1800) => {
    setBusyLine(line);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setBusyLine(undefined), ms);
  };

  const react = (info: IActionInfo) => {
    haptic("light");
    setBusyLine(undefined);
    setReaction({
      info,
      pose: pickPose(info),
      line: pick(info.lines),
      key: Date.now(),
      count: 1,
    });
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setReaction(undefined), info.ms);
  };

  const care = async (info: IActionInfo) => {
    // 반응이 재생되는 동안에는 다른 돌보기를 받지 않는다. 연타하는 돌보기는 같은 버튼만 계속 누를 수 있다.
    if (reaction && reaction.info.action !== info.action) return;
    if (RAPID_ACTIONS.has(info.action)) {
      // 기다림 없는 돌보기는 누를 때마다 바로 반응하고, 서버에는 손을 멈춘 뒤 모아서 한 번만 보낸다.
      haptic("light");
      setBusyLine(undefined);
      const pose = pickPose(info);
      const line = pick(info.lines);
      setReaction(prev => ({ info, pose, line, key: Date.now(), count: (prev?.info.action === info.action ? prev.count : 0) + 1 }));
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setReaction(undefined), info.ms);
      if (pendingRef.current && pendingRef.current.action !== info.action) flushRapid();
      pendingRef.current = {
        action: info.action,
        count: (pendingRef.current?.count ?? 0) + 1,
      };
      if (pendingRef.current.count >= RAPID_MAX) flushRapid();
      else scheduleRapid();
      return;
    }
    if (reaction) return;
    // 개발 모드에서는 남은 시간이 보이거나 게이지가 가득 차도 바로 다시 돌볼 수 있다.
    const refusal = waitOf(info.action) > 0 ? info.busy : gainOf(info.action, pet.stats) === 0 ? info.full : undefined;
    if (refusal && !pet.devMode) {
      haptic("warning");
      say(refusal);
      return;
    }
    react(info);
    try {
      await sendCare(info.action);
    } catch (error) {
      clearTimeout(timerRef.current);
      setReaction(undefined);
      if (error instanceof ApiError && error.status === 409) say(error.message);
      else toast(error instanceof Error ? error.message : "돌보지 못했어요", "error");
    }
  };

  const isFilled = isAllFilled(pet.stats);
  const wasFilledRef = useRef(isFilled);
  // 배가 고프거나 상태를 고른 때에는 그 말이 먼저다.
  const canHint = !partnerMood && !bottomedGaugeOf(pet.stats) && pet.history?.length !== 0;
  const hasHintedRef = useRef(false);
  // 돌보기 반응이 끝난 뒤에 할 말. 겹치지 않게 한 번에 하나만 한다.
  useEffect(() => {
    if (reaction || mode !== "care") return;
    const isJustFilled = isFilled && !wasFilledRef.current;
    wasFilledRef.current = isFilled;
    if (isJustFilled) return say("오늘은 이만하면 충분해, 고마워!", AMBIENT_BUBBLE_MS);
    if (!canHint || hasHintedRef.current) return;
    hasHintedRef.current = true;
    const hint = takePetHint();
    if (hint) say(hint, HINT_BUBBLE_MS);
  }, [mode, isFilled, canHint, reaction]);

  const pat = () => {
    if (mode === "care") void care(ACTIONS.find(info => info.action === "pat")!);
  };

  const sentReplies = pet.mood?.replies ?? [];
  const replyMoodMutation = useReplyPetMoodMutation();
  const replyMood = async (mood: TPetMood, reply: TPetMoodReply) => {
    const { text } = MOOD_REPLIES.find(each => each.reply === reply)!;
    try {
      await replyMoodMutation.mutateAsync({ mood, reply });
      toast(reply === "hug" ? `${josa(partnerName, "을", "를")} ${text}` : `${partnerName}에게 ${text}`, "success");
      if (reply === "hug") {
        const hug = ACTIONS.find(info => info.action === "hug")!;
        // 방금 안아 준 뒤라 기다리는 중이면 돌보기로 세지 않고 안기는 모습만 보여 준다.
        if (waitOf("hug") > 0 && !pet.devMode) react(hug);
        else void care(hug);
      }
    } catch (error) {
      toast(error instanceof Error ? error.message : "답하지 못했어요", error instanceof ApiError && error.status === 409 ? "light" : "error");
    }
    setIsReplying(false);
  };

  // 예전 서버는 상점 정보를 보내지 않아서 모든 옷을 입힐 수 있게 둔다.
  const free = new Set(pet.free ?? []);
  const owned = new Set(pet.owned ?? []);
  const giftOwned = new Set(pet.mine?.owned ?? []);
  // 서버는 지금 저장된 것이면 산 기록이 없어도 다시 저장해 준다. 벗었다가 다시 입힐 수 있게 고르개에도 남긴다.
  const kept = new Set([...wornItemsOf(saved), ...wornColorsOf(saved), ...homeItemsOf(savedHome)]);
  const canWear = (id: string) => !pet.shop || free.has(id) || owned.has(id) || kept.has(id);
  const priceOf = (id: string) => pet.shop?.find(item => item.id === id)?.price ?? 0;
  const triedColors = mode === "dress" ? triedColorsOf(look.draft, canWear) : [];

  const putHome = usePutPartnerHomeMutation();
  const putCharacter = usePutPartnerCharacterMutation();
  const swapGenderMutation = useSwapPetGenderMutation();
  const renameMutation = useRenamePetMutation();
  const checkout = usePetCheckoutMutation();
  const isSaving = putHome.isPending || putCharacter.isPending || swapGenderMutation.isPending || renameMutation.isPending || checkout.isPending;

  /** 돌보기 칸은 스크롤하지 않아서, 꾸미다가 접힌 탭 이름은 돌아갈 때 펼쳐 둔다 */
  const backToCare = () => {
    setMode("care");
    expandTabs();
  };

  const saveHome = async () => {
    try {
      await putHome.mutateAsync(room.draft);
      haptic("success");
      toast(`${partnerName}님 방을 꾸며 줬어요`, "success");
      room.reset(room.draft);
      backToCare();
    } catch (error) {
      toast(error instanceof Error ? error.message : "저장하지 못했어요", "error");
    }
  };

  const save = async () => {
    const character = savableLookOf(look.draft, saved, canWear);
    try {
      if (triedColors.length > 0) await checkout.mutateAsync({ ids: triedColors, character });
      else await putCharacter.mutateAsync(character);
      haptic("success");
      toast(`${partnerName}님을 꾸며 줬어요`, "success");
      look.reset(character);
      setIsUnlocking(false);
      backToCare();
    } catch (error) {
      toast(error instanceof Error ? error.message : "저장하지 못했어요", "error");
    }
  };

  const swapGender = async () => {
    try {
      const result = await swapGenderMutation.mutateAsync();
      look.reset(withGender(sanitizeCharacter(result.character), result.gender));
      setPicks([]);
      haptic("success");
      toast(`${partnerName}님 캐릭터가 ${GENDER_LABELS[result.gender]}로 바뀌었어요`, "success");
      return true;
    } catch (error) {
      toast(error instanceof Error ? error.message : "바꾸지 못했어요", "error");
      return false;
    }
  };

  const rename = async (name: string) => {
    try {
      const result = await renameMutation.mutateAsync(name);
      haptic("success");
      toast(`“${result.name}” 이름을 지어 줬어요`, "success");
      return true;
    } catch (error) {
      toast(error instanceof Error ? error.message : "이름을 바꾸지 못했어요", "error");
      return false;
    }
  };
  // 예전 서버는 renamePrice를 보내지 않아서 그때는 이름 짓기를 숨긴다.
  const canRename = pet.renamePrice !== undefined;
  const openRename = () => {
    haptic("selection");
    setIsRenaming(true);
  };
  useEffect(() => {
    if (asksName && !pet.name && pet.renamePrice === 0) setIsRenaming(true);
  }, [asksName]);

  // 옷과 벽지는 칸마다 하나라서 같은 칸의 다른 것을 고르면 바꿔 담는다. 가구는 여러 개 놓지만 자리가 겹치면 하나만 놓여서 같은 자리끼리 바꿔 담는다.
  const togglePick = (id: string) =>
    setPicks(prev => {
      if (prev.includes(id)) return prev.filter(pick => pick !== id);
      const { slot, part } = splitItem(id);
      const isReplaced = (pick: string) => {
        const other = splitItem(pick);
        return slot === "home" ? other.slot === "home" && isSameFurnitureZone(part, other.part) : other.slot === slot;
      };
      return [...prev.filter(pick => !isReplaced(pick)), id];
    });

  // 서버가 담은 것을 한 번에 사고 입히거나 놓아서, 하나라도 실패하면 아무것도 사지 않는다.
  const buyPicks = async (gift: boolean) => {
    // 응답을 기다리는 동안 새로 담은 것은 남긴다.
    const dropSent = () => setPicks(prev => prev.filter(id => !picks.includes(id)));
    try {
      if (gift) {
        await checkout.mutateAsync({ ids: picks, gift: true });
        haptic("success");
        toast(`${partnerName}님에게 ${picks.length}개를 선물했어요`, "success");
        dropSent();
        return true;
      }
      const clothes = picks.filter(id => !isHomeSlot(splitItem(id).slot));
      const homeItems = picks.filter(id => isHomeSlot(splitItem(id).slot));
      const result = await checkout.mutateAsync({
        ids: picks,
        character: clothes.length > 0 ? clothes.reduce(applyItem, saved) : undefined,
        home: homeItems.length > 0 ? homeItems.reduce(withHomeItem, savedHome) : undefined,
      });
      haptic("success");
      const done = homeItems.length === 0 ? "입혔어요" : clothes.length === 0 ? "방에 놓았어요" : "꾸며 줬어요";
      toast(result.bought > 0 ? `${result.bought}개를 사서 ${done}` : done, "success");
      dropSent();
      return true;
    } catch (error) {
      toast(error instanceof Error ? error.message : "사지 못했어요", "error");
      return false;
    }
  };

  const shopPicks = mode === "shop" ? picks : [];
  const pickedClothes = shopPicks.filter(id => !isHomeSlot(splitItem(id).slot));
  const pickedHome = shopPicks.filter(id => isHomeSlot(splitItem(id).slot));
  const base = mode === "dress" ? look.draft : pickedClothes.reduce(applyItem, saved);
  const home = mode === "home" ? room.draft : pickedHome.reduce(withHomeItem, savedHome);
  // 돌보기 화면에서는 기분에 따라 표정을 짓는다. 외형이나 집 꾸미기로 옮겨도 배고픔, 수면부족, 삐짐 표정은 그대로 둬서 갑자기 웃지 않게 한다.
  const shown = reaction
    ? { ...base, ...reaction.pose }
    : mode === "care"
      ? { ...base, ...(!partnerMood && isCollapsed(pet.stats) ? { collapsed: true } : moodFaceOf(pet.stats, partnerMood)) }
      : { ...base, ...bottomedGaugeOf(pet.stats)?.face };
  const [ambientLine] = useBriefly(
    mode === "home" || pickedHome.length > 0
      ? "우와, 방이 예뻐졌다!"
      : mode === "dress" || pickedClothes.length > 0
        ? "어때, 잘 어울려?"
        : mode === "shop"
          ? "뭐 사 줄 거야?"
          : !partnerMood && isCollapsed(pet.stats)
            ? "흑흑… 아무도 안 돌봐 줘"
            : pet.history?.length === 0 && !partnerMood
              ? "반가워! 배고픈데 밥 줄래?"
              : idleLineOf(pet.stats, partnerMood),
  );
  const bubble = reaction?.line ?? busyLine ?? ambientLine;
  // DraftBar는 저장할 것이 없어도 되돌릴 것이 남아 있으면 떠 있다.
  const hasBar = draftKind !== undefined || (mode === "dress" && look.canUndo) || (mode === "home" && room.canUndo);

  return (
    <>
      <Room
        topBar={topBar}
        fullView={fullView}
        corner={
          <div className="flex flex-col items-center gap-2">
            <MeetButton startAt="partnerHome" partnerAt={pet.meet?.partnerAt} onGo={onAskDiscard} />
            <DoodleButton label="돌보기 통계" onClick={() => setIsStatsOpen(true)}>
              <ChartIcon className="size-8" />
            </DoodleButton>
          </div>
        }
        spec={shown}
        walkMate={walkMate}
        badge={
          partnerMood &&
          pet.mood && (
            // 예전 서버는 답을 받지 않는다. 세 가지를 모두 보냈으면 더 누를 것이 없다.
            <MoodBadge at={pet.mood.at} action="답하기" onClick={pet.mood.replies && sentReplies.length < MOOD_REPLIES.length ? () => setIsReplying(true) : undefined}>
              {partnerMood.label}
            </MoodBadge>
          )
        }
        // 쓰다듬으려고 캐릭터를 누르다 이름표가 눌리지 않게, 이름은 상점의 이름 변경권으로만 바꾼다.
        nameTag={pet.name ? <NameTag name={pet.name} /> : undefined}
        hasBar={hasBar}
        home={home}
        weatherOf="partner"
        label={pet.name ? `${partnerName}의 캐릭터 ${pet.name}` : `${partnerName}의 캐릭터`}
        bubble={bubble}
        reaction={reaction && { action: reaction.info.action, scene: reaction.info.scene, ms: reaction.info.ms, key: reaction.key }}
        tapLabel={`${partnerName} 쓰다듬기`}
        onTap={pat}
        onRub={pat}
        stats={pet.stats}
        staysPut={mode === "dress" || mode === "shop"}
      />

      <PetSheet
        isFull={fullView.isFull}
        bar={
          <>
            <AffectionBar affection={pet.affection} onOpen={onOpenLevel} />
            <Gauges stats={pet.stats} onDrain={onDrain} />
          </>
        }
      >
        <div
          role="tablist"
          aria-label="돌보기와 꾸미기"
          className={cx("flex shrink-0 gap-1 border-y border-line bg-card px-2 transition-[padding] duration-200", isTabsCompact ? "py-0.5" : "py-1")}
        >
          {MODES.map(({ mode: value, label, icon: Icon }) => (
            <IconTab
              key={value}
              label={label}
              isOn={mode === value}
              isCompact={isTabsCompact}
              onClick={() => {
                expandTabs();
                if (value !== mode) onAskDiscard(() => changeMode(value));
              }}
            >
              <Icon className={cx("transition-[width,height] duration-200", isTabsCompact ? "size-6" : "size-8")} />
            </IconTab>
          ))}
        </div>

        {mode === "care" ? (
          <CarePanel stats={pet.stats} playing={reaction && { action: reaction.info.action, count: reaction.count }} waitOf={waitOf} onCare={info => void care(info)} />
        ) : (
          <PanelScroll onScroll={onPanelScroll} hasCategoryBar>
            {mode === "shop" ? (
              <ShopPanel
                spec={saved}
                home={savedHome}
                mine={pet.mine && { spec: withGender(sanitizeCharacter(pet.mine.character), pet.mine.gender), home: sanitizeHome(pet.mine.home) }}
                partnerName={partnerName}
                shop={pet.shop ?? []}
                owned={owned}
                giftOwned={giftOwned}
                points={points}
                picks={picks}
                isBusy={isSaving}
                start={shopStart}
                onToggle={togglePick}
                onBuy={buyPicks}
                onOpenLevel={onOpenLevel}
                rename={canRename ? { price: pet.renamePrice ?? 0, onOpen: openRename } : undefined}
                genderSwap={
                  pet.gender && pet.genderSwapPrice
                    ? {
                        gender: pet.gender,
                        price: pet.genderSwapPrice,
                        onSwap: swapGender,
                      }
                    : undefined
                }
              />
            ) : mode === "home" ? (
              <section>
                <HomeEditor key={gifted.join()} home={room.draft} onChange={room.change} canUse={canWear} gifted={gifted} openShop={pet.shop && openShop} onOurRoom={() => onAskDiscard(() => navigate("/gifts/pet/meet?at=ourRoom"))} />
                <DraftBar history={room} isSaving={isSaving} saveLabel="이렇게 꾸미기" onSave={() => void saveHome()} />
              </section>
            ) : (
              <section>
                <CharacterEditor
                  key={gifted.join()}
                  spec={look.draft}
                  onChange={look.change}
                  canWear={canWear}
                  gifted={gifted}
                  openShop={pet.shop && openShop}
                  hasBackHair={pet.gender !== "male"}
                />
                <DraftBar
                  history={look}
                  isSaving={isSaving}
                  saveLabel={triedColors.length > 0 ? "색 열고 저장하기" : "저장하기"}
                  cost={triedColors.reduce((sum, id) => sum + priceOf(id), 0)}
                  onSave={() => (triedColors.length > 0 ? setIsUnlocking(true) : void save())}
                />
              </section>
            )}
          </PanelScroll>
        )}
      </PetSheet>
      {isUnlocking && triedColors.length > 0 && (
        <UnlockColorsModal
          ids={triedColors}
          priceOf={priceOf}
          points={points}
          isBusy={isSaving}
          onUnlock={() => void save()}
          onOpenLevel={onOpenLevel}
          onClose={() => setIsUnlocking(false)}
        />
      )}
      {isRenaming && (
        <RenameModal
          current={pet.name}
          partnerName={partnerName}
          price={pet.renamePrice ?? 0}
          points={points}
          isBusy={isSaving}
          onSubmit={rename}
          onOpenLevel={onOpenLevel}
          onClose={() => setIsRenaming(false)}
        />
      )}
      {isReplying && partnerMood && pet.mood && (
        <MoodReplyModal
          character={saved}
          info={partnerMood}
          ago={agoOf(pet.mood.at)}
          sent={sentReplies}
          partnerName={partnerName}
          isQuiet={isQuiet}
          isSending={replyMoodMutation.isPending}
          onReply={reply => void replyMood(partnerMood.mood, reply)}
          onClose={() => setIsReplying(false)}
        />
      )}
      {isStatsOpen && (
        <Modal label="돌보기 통계" title={`${partnerName}에게 해 준 돌보기`} onClose={() => setIsStatsOpen(false)}>
          <HistoryList history={pet.history} />
        </Modal>
      )}
    </>
  );
};

/** 캐릭터 머리 위의 이름표 */
const NameTag = ({ name }: { name: string }) => (
  <p className="flex h-6 max-w-40 items-center rounded-full border border-ink/10 bg-white/85 px-2.5 text-[0.78rem] font-bold whitespace-nowrap text-[#2d2b28] shadow-sm backdrop-blur">
    <span className="truncate select-text">{name}</span>
  </p>
);

/** 행동마다 지금까지 한 횟수와 마지막으로 한 때. 한 번도 안 한 행동은 0번으로 보여 주고, doneOnly면 뺀다 */
const HistoryList = ({ history, doneOnly = false }: { history?: IPetHistory[]; doneOnly?: boolean }) => {
  const byAction = new Map((history ?? []).map(item => [item.action, item]));
  return (
    <ul className="divide-y divide-line">
      {ACTIONS.filter(({ action }) => !doneOnly || byAction.has(action)).map(({ action, label, icon }) => {
        const item = byAction.get(action);
        return (
          <li key={action} className="flex items-center gap-3 py-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center [&>svg]:size-9">{icon}</span>
            <span className="min-w-0 flex-1 font-bold">{label}</span>
            <span className="text-right tabular-nums">
              <span className="block font-bold">{item?.count ?? 0}번</span>
              <span className="block text-[0.78rem] text-muted">{item ? agoOf(item.lastAt) : "아직 안 했어요"}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
};

const agoOf = (iso: string) => {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "방금";
  if (minutes < 60) return `${minutes}분 전`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}시간 전`;
  if (minutes < 7 * 24 * 60) return `${Math.floor(minutes / (24 * 60))}일 전`;
  const date = new Date(iso);
  return `${date.getMonth() + 1}월 ${date.getDate()}일`;
};

const withHomeItem = (home: IHome, id: string) => {
  const { slot, part } = splitItem(id);
  return isHomeSlot(slot) ? applyHomeItem(home, slot, part) : home;
};

const GENDER_LABELS: Record<TPetGender, string> = {
  male: "남자",
  female: "여자",
};

/** 여자 캐릭터는 늘 속눈썹이 있고 남자는 없다. 성별을 모르는 예전 서버면 저장된 값을 그대로 쓴다 */
// 고르는 화면의 미리보기. 고르면 서버 petGenderDefaults가 같은 모습을 입힌다.
const GENDER_CHOICES: { gender: TPetGender; spec: ICharacterSpec }[] = [
  {
    gender: "male",
    spec: {
      hair: ["spiky", "#3a312b"],
      top: ["tee", "#ffffff"],
      bottom: ["shorts", "#7f9ccb"],
    },
  },
  {
    gender: "female",
    spec: {
      hair: ["fringe", "#3a312b"],
      back: ["bob"],
      top: ["tee", "#ffffff"],
      bottom: ["skirt", "#7f9ccb"],
      lashes: true,
    },
  },
];

/** 상대 캐릭터를 처음 키울 때 성별을 고른다. 한 번 고르면 성별 교환권으로만 바꿀 수 있다 */
const GenderSetup = ({ partnerName, swapPrice, topBar, onPicked }: { partnerName: string; swapPrice?: number; topBar: ReactNode; onPicked: () => void }) => {
  const toast = useToast();
  const [gender, setGender] = useState<TPetGender>();
  const pickGender = usePickPetGenderMutation();
  const isSaving = pickGender.isPending;
  // 고르면 캐시가 바뀌어 이 화면이 바로 사라져서, mutate의 콜백 대신 끝나기를 기다렸다가 알린다.
  const start = async () => {
    if (!gender) return;
    try {
      await pickGender.mutateAsync(gender);
      haptic("success");
      onPicked();
    } catch (error) {
      toast(error instanceof Error ? error.message : "고르지 못했어요", "error");
    }
  };
  return (
    <section className="flex min-h-0 flex-1 flex-col bg-paper px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      {/* 방 위의 버튼 줄(Room)과 같은 자리, 같은 폭에 둬서 '나'로 옮겨도 버튼이 움직이거나 이름이 잘리지 않게 한다. */}
      <div className="@container -mx-2 flex items-center justify-between">{topBar}</div>
      <div className="flex flex-1 flex-col justify-center">
        <h2 className="text-center text-[1.35rem] font-bold break-keep">{josa(partnerName, "이", "")} 캐릭터를 키워 보세요</h2>
        <p className="mt-1.5 text-center text-[0.9rem] text-balance break-keep text-muted">
          나는 {josa(partnerName, "을", "를")} 키우고, {josa(partnerName, "은", "는")} 나를 키워요
        </p>
        <p className="mt-6 text-center font-bold break-keep">어떤 모습으로 키울까요?</p>
        <div role="radiogroup" aria-label="캐릭터 성별" className="mt-3 grid grid-cols-2 gap-3">
          {GENDER_CHOICES.map(choice => (
            <button
              key={choice.gender}
              type="button"
              role="radio"
              aria-checked={gender === choice.gender}
              onClick={() => {
                haptic("selection");
                setGender(choice.gender);
              }}
              className={cx(
                "flex flex-col items-center rounded-3xl border-2 bg-card pt-3 pb-4 transition-transform active:scale-95",
                gender === choice.gender ? "border-ink" : "border-line",
              )}
            >
              <Character spec={choice.spec} label={`${GENDER_LABELS[choice.gender]} 캐릭터`} size={130} />
              <span className="mt-1 text-[1.05rem] font-bold">{GENDER_LABELS[choice.gender]}</span>
            </button>
          ))}
        </div>
        <p className="mt-4 text-center text-[0.8rem] break-keep text-muted">
          <span className="block">나중에 상점에서 {swapPrice ? `실타래 ${swapPrice.toLocaleString("ko-KR")}개로 ` : ""}바꿀 수 있어요.</span>
          <span className="block">바꾸면 옷과 머리가 기본 모습으로 돌아가요.</span>
        </p>
      </div>
      <Button variant="primary" disabled={!gender || isSaving} onClick={() => void start()} className="h-12 w-full">
        {isSaving ? "준비하는 중" : gender ? `${GENDER_LABELS[gender]}로 키우기` : "성별을 골라 주세요"}
      </Button>
    </section>
  );
};

/** 방 아래 패널. 이 안에서만 스크롤해서 방과 게이지, 모드 탭은 늘 보인다 */
/** 탭 높이가 바뀌는 동안(transition 200ms) 패널 높이도 같이 바뀌어 스크롤 위치가 저절로 움직인다 */
const TABS_RESIZE_MS = 250;

/**
 * 아래 패널을 내리면 모드 탭을 줄여 패널 자리를 넓힌다. 페이지 머리가 창 스크롤로 줄어드는 것과 같은 규칙을 패널 스크롤에 쓴다.
 * expand는 스크롤과 상관없이 바로 펼친다
 */
const usePanelCollapse = () => {
  const [isCompact, setIsCompact] = useState(false);
  const stateRef = useRef(startHeaderCollapse(0));
  const settleUntilRef = useRef(0);
  const onScroll = (event: UIEvent<HTMLElement>) => {
    const panel = event.currentTarget;
    const maxY = panel.scrollHeight - panel.clientHeight;
    // 탭이 줄거나 커지면서 저절로 움직인 것을 위나 아래로 민 것으로 세면, 맨 아래에서 줄자마자 다시 펼쳐진다.
    // 맨 아래에서 튕기는 동안은 끝보다 큰 값이 와서, 그대로 두면 튕김이 끝날 때 위로 민 것으로 센다. 끝 안으로 잘라 둔다.
    if (performance.now() < settleUntilRef.current) {
      stateRef.current = { ...stateRef.current, y: Math.min(Math.max(panel.scrollTop, 0), Math.max(maxY, 0)), travel: 0 };
      return;
    }
    const next = stepHeaderCollapse(stateRef.current, panel.scrollTop, maxY, panel.clientHeight / 2);
    if (next.isCompact !== stateRef.current.isCompact) settleUntilRef.current = performance.now() + TABS_RESIZE_MS;
    stateRef.current = next;
    setIsCompact(next.isCompact);
  };
  const expand = () => {
    if (stateRef.current.isCompact) settleUntilRef.current = performance.now() + TABS_RESIZE_MS;
    stateRef.current = { ...stateRef.current, isCompact: false, travel: 0 };
    setIsCompact(false);
  };
  return [isCompact, onScroll, expand] as const;
};

/** hasCategoryBar면 분류 탭 줄이 맨 위에 붙게 위 여백을 두지 않는다 */
const PanelScroll = ({ children, onScroll, hasCategoryBar = false }: { children: ReactNode; onScroll?: (event: UIEvent<HTMLElement>) => void; hasCategoryBar?: boolean }) => (
  <div
    onScroll={onScroll}
    className={cx("min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-gutter:stable_both-edges] px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-6", !hasCategoryBar && "pt-4")}
  >
    {children}
  </div>
);

/** 하루에 한 번 상대를 부르는 버튼. 상대가 아직 내 캐릭터를 키우지 않으면 키워 달라고 한다 */
const AskPartner = ({ partnerName, asked, isQuiet, isRaised }: { partnerName: string; asked: boolean; isQuiet: boolean; isRaised: boolean }) => {
  const toast = useToast();
  const askPet = useAskPetMutation();
  const ask = async () => {
    try {
      await askPet.mutateAsync();
      haptic("success");
      toast(`${partnerName}에게 ${isRaised ? "같이 놀고 싶다고" : "키워 달라고"} 알렸어요`, "success");
    } catch (error) {
      // 다른 기기에서 먼저 불렀으면 부르기는 이미 된 것이라 실패로 보이지 않게 한다.
      toast(error instanceof Error ? error.message : "부르지 못했어요", error instanceof ApiError && error.status === 409 ? "light" : "error");
    }
  };
  return (
    <div className="mt-4">
      <Button variant="primary" onClick={() => void ask()} disabled={asked || isQuiet || askPet.isPending} className="h-12 w-full">
        {isRaised ? "놀아 달라고 하기" : "나도 키워 달라고 하기"}
      </Button>
      <p className="mt-1.5 text-center text-[0.8rem] break-keep text-muted">
        {asked ? "오늘은 불렀어요. 내일 또 부를 수 있어요" : isQuiet ? "살금살금 모드를 끄면 부를 수 있어요" : `${partnerName}에게 알림이 가요. 하루에 한 번 부를 수 있어요`}
      </p>
    </div>
  );
};

/** 상대가 꾸며 준 것을 알려 주고 하트로 답하는 줄 */
const MakeoverThanks = ({ partnerName, text, isQuiet, onThank }: { partnerName: string; text: string; isQuiet: boolean; onThank: () => void }) => {
  const toast = useToast();
  const thankMakeover = useThankPetMakeoverMutation();
  const thank = async () => {
    try {
      await thankMakeover.mutateAsync();
      haptic("success");
      toast(`${partnerName}에게 고맙다고 전했어요`, "success", <HeartIcon filled className="size-4 text-thread" />);
      onThank();
    } catch (error) {
      toast(error instanceof Error ? error.message : "전하지 못했어요", error instanceof ApiError && error.status === 409 ? "light" : "error");
    }
  };
  return (
    <div className="mb-4 rounded-2xl border border-line bg-card px-4 py-3">
      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1 text-[0.95rem] font-bold text-balance break-keep">
          {josa(partnerName, "이", "가")} {text}
        </p>
        <Button onClick={() => void thank()} disabled={isQuiet || thankMakeover.isPending}>
          <HeartIcon filled className="size-4 text-thread" />
          고마워요
        </Button>
      </div>
      {isQuiet && <p className="mt-1.5 text-[0.8rem] break-keep text-muted">살금살금 모드를 끄면 고맙다고 할 수 있어요</p>}
    </div>
  );
};

// 상대가 바빴던 날에도 내 캐릭터가 배고파하거나 삐지는 몸짓을 하지 않게, 게이지가 바닥나면 방에는 이 값을 넘긴다.
const CALM_STATS: IPet["stats"] = { fullness: 80, energy: 80, happiness: 80 };

/** 상대가 돌보는 내 캐릭터. 나는 돌보거나 꾸밀 수 없고 상태만 본다. 엎어져 울거나 못 받은 돌보기를 세는 대신, 앉아서 기다리다가 상대를 부를 수 있게 한다 */
const MyPetStatus = ({
  character,
  home,
  stats,
  history = [],
  mood,
  asked,
  makeover,
  isQuiet,
  meetAt,
  myName,
  petName,
  affection,
  partnerName,
  topBar,
  fullView,
  onDrain,
  onOpenLevel,
  isEmpty,
}: {
  character: ICharacterSpec;
  home: unknown;
  stats: IPet["stats"];
  history?: IPetHistory[];
  mood?: IPetMood | null;
  /** 오늘 이미 상대를 불렀는지. 예전 서버는 부르기를 몰라서 보내지 않는다 */
  asked?: boolean;
  /** 상대가 꾸며 준 것 가운데 아직 고맙다고 하지 않은 것 */
  makeover?: IPetMakeover;
  /** 살금살금 모드라 알림이 가지 않는다 */
  isQuiet: boolean;
  /** 상대가 만나기에 와 있으면 그 장소 */
  meetAt?: string | null;
  myName: string;
  /** 상대가 지어 준 내 캐릭터 이름 */
  petName?: string | null;
  affection?: IPetAffection;
  partnerName: string;
  topBar: ReactNode;
  fullView: IFullView;
  onDrain?: (gauge: TGaugeKey) => void;
  onOpenLevel: () => void;
  isEmpty: boolean;
}) => {
  const toast = useToast();
  const [isPickingMood, setIsPickingMood] = useState(false);
  const setMood = useSetPetMoodMutation();
  // 고맙다고 한 뒤에도 이 화면을 떠날 때까지는 기뻐한다.
  const [hasThanked, setHasThanked] = useState(false);
  const isDelighted = !!makeover || hasThanked;
  const moodInfo = moodInfoOf(mood?.mood);
  const isLow = !!bottomedGaugeOf(stats);
  const isWaiting = isLow && !moodInfo && !isDelighted;
  const partnerIs = josa(partnerName, "이", "가");
  const [line] = useBriefly(
    makeover
      ? `${partnerIs} ${makeover.text.replace(/어요$/, "다!")}`
      : hasThanked
        ? "히히, 마음에 쏙 들어!"
        : isWaiting
          ? `${partnerIs} 언제 오려나~`
          : history.length === 0 && !moodInfo
            ? `${partnerIs} 나를 키우기 시작했어!`
            : idleLineOf(stats, moodInfo),
  );
  const pickMood = async (next: TPetMood | null) => {
    try {
      await setMood.mutateAsync(next);
      haptic("success");
      // 같은 상태를 다시 고르면 서버가 알림 없이 보이는 시간만 새로 센다.
      toast(!next ? "상태를 지웠어요" : next === mood?.mood ? "지금 상태를 4시간 더 보여 줘요" : `${partnerName}에게 지금 상태를 알려 줬어요`, "success");
      setIsPickingMood(false);
    } catch (error) {
      toast(error instanceof Error ? error.message : "상태를 고르지 못했어요", "error");
    }
  };
  if (isEmpty) {
    return (
      <>
        <Room topBar={topBar} spec={sanitizeCharacter(character)} home={sanitizeHome(home)} weatherOf="mine" label="내 캐릭터" tapLabel="내 캐릭터" stats={stats} isEmpty />
        <PetSheet isFull={false}>
          <PanelScroll>
            <p className="text-[0.9rem] break-keep text-muted">
              {partnerIs} 아직 내 캐릭터를 키우기 전이에요. 시작하면 여기서 어떻게 지내는지 볼 수 있어요.
            </p>
            {asked !== undefined && <AskPartner partnerName={partnerName} asked={asked} isQuiet={isQuiet} isRaised={false} />}
          </PanelScroll>
        </PetSheet>
      </>
    );
  }
  return (
    <>
      <Room
        topBar={topBar}
        fullView={fullView}
        corner={<MeetButton startAt="myHome" partnerAt={meetAt} />}
        spec={isWaiting ? character : { ...character, ...moodFaceOf(stats, moodInfo ?? (isDelighted ? moodInfoOf("happy") : undefined)) }}
        home={sanitizeHome(home)}
        weatherOf="mine"
        label={petName ? `내 캐릭터 ${petName}` : "내 캐릭터"}
        nameTag={petName ? <NameTag name={petName} /> : undefined}
        bubble={line}
        tapLabel="지금 내 상태 고르기"
        onTap={() => setIsPickingMood(true)}
        stats={isLow ? CALM_STATS : stats}
        isWaiting={isWaiting}
        badge={
          <MoodBadge at={mood?.at} onClick={() => setIsPickingMood(true)}>
            {moodInfo?.label ?? "상태 고르기"}
          </MoodBadge>
        }
      />
      <PetSheet
        isFull={fullView.isFull}
        bar={
          <>
            <AffectionBar affection={affection} onOpen={onOpenLevel} />
            <Gauges stats={stats} warnsLow={false} onDrain={onDrain} />
          </>
        }
      >
        <PanelScroll>
          {moodInfo && !!mood?.replies?.length && (
            <div className="mb-4 rounded-2xl border border-line bg-card px-4 py-3">
              <p className="text-[0.85rem] break-keep text-muted">
                {partnerIs} '{moodInfo.label}' 상태를 보고
              </p>
              {MOOD_REPLIES.filter(({ reply }) => mood.replies?.includes(reply)).map(({ reply, text }) => (
                <p key={reply} className="mt-0.5 text-[0.95rem] font-bold break-keep">
                  {text}
                </p>
              ))}
            </div>
          )}
          {makeover && <MakeoverThanks partnerName={partnerName} text={makeover.text} isQuiet={isQuiet} onThank={() => setHasThanked(true)} />}
          <p className="text-[0.9rem] break-keep text-muted">
            {josa(petName || myName, "은", "는")} {partnerIs} 돌보고 꾸며 줘요. 캐릭터를 눌러 지금 상태를 알려 줄 수 있어요.
          </p>
          {asked !== undefined && <AskPartner partnerName={partnerName} asked={asked} isQuiet={isQuiet} isRaised />}
          {history.length > 0 && (
            <>
              <h2 className="mt-5 mb-1 text-[0.95rem] font-bold">{partnerIs} 해 준 돌보기</h2>
              <HistoryList history={history} doneOnly />
            </>
          )}
        </PanelScroll>
      </PetSheet>
      {isPickingMood && (
        <MoodPicker character={character} current={moodInfo?.mood} partnerName={partnerName} onPick={pickMood} isSaving={setMood.isPending} onClose={() => setIsPickingMood(false)} />
      )}
    </>
  );
};

/**
 * 지금 내 기분을 고르는 팝업. 화면 문구에서는 기분을 "상태"라고 부른다. 칸마다 내 캐릭터가 그 기분의 표정을 짓는다.
 * 상대 캐릭터는 눌러서 쓰다듬어서 습관처럼 내 캐릭터를 누르기 쉽다. 칸은 고르기만 하고 알려 주기를 눌러야 저장하고 상대에게 알린다
 */
const MoodPicker = ({
  character,
  current,
  partnerName,
  onPick,
  isSaving,
  onClose,
}: {
  character: ICharacterSpec;
  current?: TPetMood;
  partnerName: string;
  onPick: (mood: TPetMood | null) => Promise<void>;
  isSaving: boolean;
  onClose: () => void;
}) => {
  const [selected, setSelected] = useState(current);
  return (
    <Modal label="지금 내 상태 고르기" title="지금 내 상태를 골라 주세요" onClose={onClose} dismissible={!isSaving}>
      <p className="mb-3 text-[0.85rem] break-keep text-muted">
        고른 상태는 {josa(partnerName, "이", "가")} 키우는 내 캐릭터의 표정과 말로 4시간 동안 보여요. 골라서 알려 주면 {partnerName}에게 알림이 가요.
      </p>
      <div role="radiogroup" aria-label="지금 상태" className="grid grid-cols-4 gap-2">
        {MOODS.map(info => (
          <button
            key={info.mood}
            type="button"
            role="radio"
            aria-checked={selected === info.mood}
            disabled={isSaving}
            onClick={() => {
              haptic("selection");
              setSelected(info.mood);
            }}
            className={cx(
              "flex flex-col items-center rounded-2xl border-2 pt-1 pb-1.5 transition-transform active:scale-95 disabled:opacity-60",
              selected === info.mood ? "border-ink bg-paper" : "border-line bg-card",
            )}
          >
            <Character spec={{ ...character, ...info.face }} label={`${info.label} 표정`} size={64} plain crop={MOOD_CROP} />
            <span className="mt-0.5 text-[0.8rem] leading-tight font-bold whitespace-nowrap">{info.label}</span>
          </button>
        ))}
      </div>
      <div className="mt-4 flex gap-2">
        {current && (
          <Button onClick={() => void onPick(null)} disabled={isSaving} className="h-12 flex-1">
            상태 지우기
          </Button>
        )}
        <Button variant="primary" onClick={() => selected && void onPick(selected)} disabled={!selected || isSaving} className="h-12 flex-[2]">
          {isSaving ? "알려 주는 중" : "알려 주기"}
        </Button>
      </div>
    </Modal>
  );
};

/** 방 왼쪽 아래에 띄우는 지금 기분 표시. 게이지 "기분"과 헷갈리지 않게 "지금 설렘"처럼 쓴다. onClick을 주면 누를 수 있고, action은 누르면 할 일이다 */
const MoodBadge = ({ at, action, onClick, children }: { at?: string; action?: string; onClick?: () => void; children: ReactNode }) => {
  const className = "flex items-center gap-1.5 rounded-full border border-ink/10 bg-white/85 px-3 py-1.5 text-[0.85rem] text-[#2d2b28] shadow-sm backdrop-blur";
  const content = (
    <>
      {/* 좁은 화면에서는 배지가 캐릭터 발을 가려서 상태 이름만 남긴다. 시각은 누르면 열리는 창에도 있다. */}
      <span className={cx("text-[#2d2b28]/70", action && onClick && "max-[359px]:sr-only")}>지금</span>
      <span className="font-bold">{children}</span>
      {at && <span className={cx("text-[0.75rem] text-[#2d2b28]/70", action && onClick && "max-[359px]:sr-only")}>{agoOf(at)}</span>}
      {action && onClick && <span className="ml-0.5 border-l border-[#2d2b28]/20 pl-2 font-bold">{action}</span>}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className={cx(className, TAP_AREA_Y, "active:scale-95")}>
      {content}
    </button>
  ) : (
    <p className={className}>{content}</p>
  );
};

// 애정 경험치 색. 배부름, 기운, 기분 게이지 색과 겹치지 않는 초록이고 AffectionIcon의 잎과 같다.
const XP_GREEN = "#7cc576";

const levelProgressOf = ({ xp, levelXp, nextXp }: IPetAffection) => (nextXp > levelXp ? Math.min(1, Math.max(0, (xp - levelXp) / (nextXp - levelXp))) : 0);

// 경험치 바 테두리. 100 x 10 판에 손으로 그은 듯 위아래 선을 살짝 출렁이게 그리고, 바 크기에 맞춰 늘린다.
const XP_TRACK_PATH = "M1.4 2.4C18 1.2 42 2.8 66 1.8 80 1.3 92 2.1 98.6 2.5 99.5 4.4 99.4 6.3 98.5 8 82 8.9 56 7.7 31 8.5 18 8.8 8 8.2 1.5 7.8.6 6 .6 4.1 1.4 2.4Z";

/**
 * 애정 경험치 바. 다음 레벨까지 얼마나 남았는지 눈으로 세기 쉽게 10칸으로 나눠 긋는다.
 * 말풍선처럼 테두리와 칸 선을 손으로 그은 듯 삐뚤빼뚤하게 그린다
 */
const XpTrack = ({ affection, className }: { affection: IPetAffection; className: string }) => {
  const percent = Math.round(levelProgressOf(affection) * 100);
  const id = `xp${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <div role="meter" aria-label={`애정 레벨 ${affection.level} 경험치`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className={className}>
      <svg viewBox="0 0 100 10" preserveAspectRatio="none" className="block size-full overflow-visible text-ink" aria-hidden>
        <defs>
          <clipPath id={`${id}clip`}>
            <path d={XP_TRACK_PATH} />
          </clipPath>
          <filter id={`${id}wobble`} x="-2%" y="-40%" width="104%" height="180%">
            <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves={2} seed={7} result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale={1.2} xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
        <path d={XP_TRACK_PATH} fill="var(--color-paper)" />
        <g clipPath={`url(#${id}clip)`}>
          <rect x={0} y={0} height={10} width={percent} fill={XP_GREEN} className="transition-[width] duration-700" />
          <path
            d={XP_DIVIDERS}
            stroke="currentColor"
            strokeOpacity={0.3}
            strokeWidth={1.4}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </g>
        <path d={XP_TRACK_PATH} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" vectorEffect="non-scaling-stroke" filter={`url(#${id}wobble)`} />
      </svg>
    </div>
  );
};

// 칸 선 9개. 위아래 끝을 조금씩 엇갈려 손으로 그은 것처럼 기울인다.
const XP_DIVIDERS = Array.from({ length: 9 }, (_, i) => `M${(i + 1) * 10 + (i % 2 ? 0.3 : -0.3)} 0 L${(i + 1) * 10 + (i % 2 ? -0.2 : 0.3)} 10`).join(" ");

/**
 * 방 아래, 게이지 칸 바로 위에 여백 없이 붙는 애정 경험치 바. 바깥 모양은 반듯하게 두고,
 * 채워진 끝과 칸 선만 손으로 그은 듯 삐뚤빼뚤하다. 팝업의 바는 XpTrack처럼 테두리까지 그린다
 */
// 경험치 바 안을 흐르는 물결. 한 마루가 10칸이라 10칸 흘러가면 처음 모양과 같아져서 끊기지 않고 되풀이된다.
const XP_RIPPLE = "M-20 5 q2.5 -1.6 5 0 t5 0 q2.5 -1.6 5 0 t5 0 q2.5 -1.6 5 0 t5 0 q2.5 -1.6 5 0 t5 0 q2.5 -1.6 5 0 t5 0 q2.5 -1.6 5 0 t5 0 q2.5 -1.6 5 0 t5 0 q2.5 -1.6 5 0 t5 0 q2.5 -1.6 5 0 t5 0 q2.5 -1.6 5 0 t5 0 q2.5 -1.6 5 0 t5 0 q2.5 -1.6 5 0 t5 0 q2.5 -1.6 5 0 t5 0 q2.5 -1.6 5 0 t5 0";

/** 누르면 레벨 팝업을 연다. 막대가 얇아서 누르는 자리를 위아래로 넓힌다 */
const AffectionBar = ({ affection, onOpen }: { affection?: IPetAffection; onOpen: () => void }) => {
  const id = `xpbar${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  if (!affection) return null;
  const percent = Math.round(levelProgressOf(affection) * 100);
  const fillPath = `M-2 -1 H${percent} C${percent + 0.5} 3 ${percent - 0.5} 7 ${percent + 0.3} 11 H-2 Z`;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`애정 레벨 ${affection.level}, 경험치 ${percent}%. 눌러서 레벨 보기`}
      className={cx("block h-2.5 w-full shrink-0 border-b border-ink/30 bg-ink/10", TAP_AREA_Y)}
    >
      <svg viewBox="0 0 100 10" preserveAspectRatio="none" className="block size-full text-ink" aria-hidden>
        <defs>
          <filter id={id} x="-2%" y="-20%" width="104%" height="140%">
            <feTurbulence type="fractalNoise" baseFrequency="0.08" numOctaves={2} seed={3} result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale={1.4} xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
        {percent > 0 && (
          <>
            <clipPath id={`${id}fill`}>
              <path d={fillPath} />
            </clipPath>
            <path d={fillPath} fill={XP_GREEN} filter={`url(#${id})`} />
            <g clipPath={`url(#${id}fill)`}>
              <path d={XP_RIPPLE} stroke="#ffffff" strokeOpacity={0.35} strokeWidth={1.5} vectorEffect="non-scaling-stroke" className="motion-safe:animate-[xp-ripple_2.8s_linear_infinite]" />
            </g>
          </>
        )}
        <path d={XP_DIVIDERS} stroke="currentColor" strokeOpacity={0.3} strokeWidth={1.4} strokeLinecap="round" vectorEffect="non-scaling-stroke" filter={`url(#${id})`} />
      </svg>
    </button>
  );
};

/**
 * 나가기 버튼 오른쪽에 묶어 둔 애정 레벨과 내 실타래. 레벨은 레벨 팝업을, 실타래는 실타래 창을 연다.
 * 실타래는 누구 캐릭터를 보든 내 것이다. 받을 보상이 있으면 레벨에 빨간 점을, 기념일이라 경험치가 두 배면 ×2를 단다
 */
const StatusCard = ({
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
    <div className="flex h-10 shrink-0 items-center rounded-full border border-ink/10 bg-white/85 text-[0.85rem] font-bold whitespace-nowrap text-[#2d2b28] shadow-sm backdrop-blur">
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
          <span className="h-4 w-px shrink-0 bg-[#2d2b28]/15" aria-hidden />
        </>
      )}
      <button type="button" onClick={onOpenWallet} aria-label={`내 실타래 ${yarn}개`} className={cx(part, "gap-1 pr-3", level === undefined ? "pl-3" : "pl-2")}>
        <YarnIcon className="size-[18px] shrink-0" />
        <span className="tabular-nums">{yarn}</span>
      </button>
    </div>
  );
};

/** 애정 레벨 팝업. 돌보는 사람(canClaim)은 레벨마다 실타래 보상을 받는다. 받은 보상도 빼지 않고 연하게 남겨서 깬 레벨이 보이게 한다 */
const AffectionModal = ({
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
    if (list && first) list.scrollTop = first.offsetTop - 4;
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
              <ul className="divide-y divide-line">
                {rewards.map(reward => {
                  const isReached = reward.level <= affection.level;
                  return (
                    <li
                      key={reward.level}
                      data-first-open={reward.level === firstOpenLevel || undefined}
                      className={cx("flex items-center gap-3 py-2.5", reward.claimed && "opacity-40")}
                    >
                      <span className={cx("w-12 shrink-0 font-bold tabular-nums", !isReached && "text-muted")}>Lv.{reward.level}</span>
                      <span className="flex flex-1 items-center gap-1 font-bold tabular-nums">
                        <YarnIcon />
                        {format(reward.points)}
                        {reward.bonus && <span className="ml-1 rounded-full bg-[#7cc576] px-1.5 text-[0.72rem] leading-[1.15rem] text-white">3배</span>}
                      </span>
                      {reward.claimed ? (
                        <span className="flex items-center gap-1 text-[0.8rem] font-bold">
                          <ClaimedIcon className="size-6" />
                          받았어요
                        </span>
                      ) : isReached ? (
                        <Button variant="primary" onClick={() => void claim(reward.level)} disabled={isClaiming} className="h-9 px-4">
                          받기
                        </Button>
                      ) : (
                        <PadlockIcon className="size-9" />
                      )}
                    </li>
                  );
                })}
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

/** 레벨 보상을 받으면 띄우는 팝업. 운영자가 실타래를 보냈을 때 뜨는 팝업(GiftWatcher)과 같은 모양이다 */
const LevelRewardReceived = ({ points, levels, onClose }: { points: number; levels: number[]; onClose: () => void }) => (
  <Modal label="받은 실타래" onClose={onClose}>
    <div className="flex animate-[gift-open_320ms_ease-out] flex-col items-center pt-2 text-center">
      <YarnIcon className="my-4 size-24" />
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

/** 레벨 팝업에서 여는 놀이 방법. 돌보기와 게이지, 애정 레벨과 보상이 어떻게 이어지는지 알려 준다. 손짓은 캐릭터가 하루에 하나씩 말로도 알려 준다(petHints.ts) */
const PetGuide = ({ partnerName, onClose }: { partnerName: string; onClose: () => void }) => (
  <Modal label="놀이 방법" title="연인 키우기는 이렇게 해요" onClose={onClose}>
    <ul className="space-y-2.5 text-[0.9rem] break-keep">
      <li>캐릭터를 누르거나 머리를 문지르면 쓰다듬어요. 볼을 잡아당기거나, 집어 들었다가 놓거나, 던지며 놀 수도 있어요.</li>
      <li>방바닥을 누르면 캐릭터가 걸어오고, 가구를 누르면 가구마다 다르게 움직여요. 카메라를 누르면 방을 화면 가득 볼 수 있어요.</li>
      <li>아래 돌보기로 배부름, 기운, 기분 게이지를 채워요. 게이지는 시간이 지나면 조금씩 줄어요.</li>
      <li>게이지를 채운 만큼 애정 경험치가 쌓여서 레벨이 올라요. 레벨마다 실타래 보상을 받아요.</li>
      <li>받은 실타래로 상점에서 {partnerName}님 캐릭터의 옷과 방을 사서 꾸며 줄 수 있어요.</li>
      <li>
        오른쪽 위 &#39;나&#39;를 누르면 {partnerName}님이 키우는 내 캐릭터를 볼 수 있어요. 내 캐릭터는 {partnerName}님만 돌보고 꾸밀 수 있어요.
      </li>
    </ul>
    <Button variant="primary" onClick={onClose} className="mt-5 h-12 w-full">
      알겠어요
    </Button>
  </Modal>
);

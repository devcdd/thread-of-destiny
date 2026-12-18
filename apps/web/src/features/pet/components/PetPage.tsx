import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type UIEvent } from "react";
import { flushSync } from "react-dom";
import { ApiError } from "@/shared/api/client";
import { type TPetGender, type IPet, type IPetAffection, type IPetHistory, type IPetMood, type TPetAction, type TPetMood } from "@/features/pet/api";
import { type IMe } from "@/shared/api/types";
import { haptic } from "@/shared/lib/haptics";
import { startHeaderCollapse, stepHeaderCollapse } from "@/shared/lib/headerCollapse";
import { josa } from "@/shared/lib/josa";
import {
  useBuyCharacterItemMutation,
  useCarePetMutation,
  useClaimPetLevelRewardMutation,
  useDrainPetGaugeMutation,
  usePetCheckoutMutation,
  usePickPetGenderMutation,
  usePutPartnerCharacterMutation,
  usePutPartnerHomeMutation,
  useRenamePetMutation,
  useSetPetMoodMutation,
  useSwapPetGenderMutation,
} from "@/features/pet/mutations";
import { useMapWeather } from "@/features/map/queries";
import { usePet } from "@/features/pet/queries";
import { goBackOr } from "@/shared/ui/PageHeader";
import { usePageScrollLock } from "@/shared/lib/pageScrollLock";
import { navigate, setLeaveGuard, useRoute, type TPetTab } from "@/app/router";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { LoadState } from "@/shared/ui/LoadState";
import { useToast } from "@/shared/ui/Toast";
import { storage } from "@/shared/lib/storage";
import { Button, cx, HeartIcon, Modal, TAP_AREA_Y, YarnIcon } from "@/shared/ui/ui";
import { CharacterPlaceholder, Character, sanitizeCharacter, withGender } from "./Character";
import { GAUGES, PET_STAT_LOW, type TGaugeKey } from "@/features/pet/gauges";
import { CharacterEditor } from "./CharacterEditor";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { AffectionIcon, ClaimedIcon, PadlockIcon, CareIcon, CookieIcon, HangerIcon, HouseIcon, HugIcon, LoveIcon, MoonIcon, PatIcon, RiceBallIcon, ShirtIcon, ChartIcon, DoodleButton, DoorIcon, FloatMark, ShopIcon, SingIcon, WalkIcon, type TFloatMark } from "./PetIcons";
import { HomeEditor } from "./HomeEditor";
import { IconTab } from "./IconTab";
import { bottomedGaugeOf, isCollapsed, moodFaceOf, MOODS, moodInfoOf, type IMoodInfo } from "@/features/pet/mood";
import { applyHomeItem, isSameFurnitureZone, isSameHome, sanitizeHome, type IHome } from "@/features/pet/home";
import { Scenery, sceneFillOf, type TScene } from "./Scenery";
import { FloatingBar } from "./FloatingBar";
import { RenameModal } from "./RenameModal";
import { ShopPanel } from "./ShopPanel";
import { applyItem, isHomeSlot, isSameLook, splitItem } from "@/features/pet/wardrobe";
import { useNow } from "@/shared/hooks/useNow";
import { useDebouncedFlush } from "@/shared/hooks/useDebouncedFlush";

const goBack = goBackOr("/gifts");

interface IActionInfo {
  action: TPetAction;
  label: string;
  icon: ReactNode;
  /** 돌보는 동안 잠깐 바꿔 입히는 얼굴과 손. 여럿이면 그중 하나를 고른다 */
  poses: Partial<ICharacterSpec>[];
  /** 캐릭터에 거는 CSS 애니메이션 */
  motion: string;
  /** 캐릭터 둘레로 떠오르는 것 */
  floats: TFloatMark[];
  lines: string[];
  ms: number;
  scene?: TScene;
  /** 쿨다운 중에 누르면 하는 말. 서버 petBusyMessages와 같다 */
  busy: string;
  /** 이 돌보기가 올리는 게이지. 서버 petStatsOf와 같다 */
  raises: TGaugeKey;
}

const EMPTY_HANDS = { left: undefined, right: undefined, both: undefined };

const ACTIONS: IActionInfo[] = [
  {
    action: "feed",
    raises: "fullness",
    label: "밥 주기",
    icon: <RiceBallIcon />,
    poses: ["onigiri", "gimbap", "ricebowl", "burger", "pizza", "sandwich", "drumstick", "dumpling", "noodles", "tteok"].map(food => ({
      ...EMPTY_HANDS,
      right: [food],
      mouth: "open",
      eyes: "smile",
    })),
    motion: "animate-[pet-chomp_0.5s_ease-in-out_4]",
    floats: ["sparkle", "sparkleOutline", "sparkle"],
    lines: ["냠냠, 맛있다!", "배불러~", "이거 최고!", "밥 먹으니 힘난다!", "잘 먹겠습니다!"],
    ms: 2200,
    busy: "아직 배불러요",
  },
  {
    action: "snack",
    raises: "fullness",
    label: "간식 주기",
    icon: <CookieIcon />,
    poses: ["donut", "lollipop", "fishbread", "cookie", "cupcake", "candy", "strawberry", "chocolate", "pudding", "icepop"].map(food => ({
      ...EMPTY_HANDS,
      right: [food],
      mouth: "open",
      eyes: "big",
    })),
    motion: "animate-[pet-chomp_0.4s_ease-in-out_4]",
    floats: ["sparkle", "note", "sparkle"],
    lines: ["와, 간식이다!", "달콤해~", "하나 더 없어?", "바삭바삭!", "이건 비밀 간식이야"],
    ms: 2000,
    busy: "간식은 조금 있다가요",
  },
  {
    action: "sleep",
    raises: "energy",
    label: "재우기",
    icon: <MoonIcon />,
    // 잘 때는 모자를 벗기고 늘 같은 줄무늬 잠옷으로 갈아입혀 침대에 눕힌다.
    poses: [
      {
        ...EMPTY_HANDS,
        hat: undefined,
        top: ["stripe", "#a9c8ef", "#ffffff"],
        bottom: ["pants", "#a9c8ef"],
        eyes: "smile",
        mouth: "flat",
      },
    ],
    motion: "",
    floats: ["sleep", "sleepSmall", "sleep"],
    lines: ["쿨쿨…", "음냐음냐…", "잘 자…", "꿈에서 만나…", "드르렁…"],
    ms: 4200,
    scene: "night",
    busy: "아직 졸리지 않아요",
  },
  {
    action: "walk",
    raises: "happiness",
    label: "산책가기",
    icon: <WalkIcon />,
    poses: [{ ...EMPTY_HANDS, eyes: "smile", mouth: "open" }],
    motion: "animate-[pet-walk_3.6s_ease-in-out_1]",
    floats: ["flower", "note", "flower"],
    lines: ["바람 시원하다!", "같이 걸으니까 좋아", "저기 꽃 핀 것 좀 봐", "날씨 최고야!", "손 잡고 걷자"],
    ms: 3800,
    scene: "park",
    busy: "방금 다녀왔어요",
  },
  {
    action: "hug",
    raises: "happiness",
    label: "안아주기",
    icon: <HugIcon />,
    poses: [{ ...EMPTY_HANDS, both: ["heart"], eyes: "smile", mouth: "open" }],
    motion: "animate-[poke-jelly-y_0.7s_ease-out_2]",
    floats: ["heart", "heart", "heart", "heart"],
    lines: ["따뜻해!", "나도 꼭!", "보고 싶었어", "조금만 더 안아 줘", "포근해~"],
    ms: 2200,
    busy: "조금만 천천히요",
  },
  {
    action: "pat",
    raises: "happiness",
    label: "쓰다듬기",
    icon: <PatIcon />,
    poses: [{ eyes: "smile", mouth: "cat" }],
    motion: "animate-[pet-tilt_0.6s_ease-in-out_3]",
    floats: ["note", "sparkleOutline", "note"],
    lines: ["헤헤, 좋아", "더 해 줘!", "기분 좋아~", "간지러워!", "스르르 졸려…"],
    ms: 2000,
    busy: "조금만 천천히요",
  },
  {
    action: "sing",
    raises: "happiness",
    label: "노래 불러주기",
    icon: <SingIcon />,
    // 노래는 내가 부르고 캐릭터는 의자에 앉아 듣는다. 음표는 화면 아래, 부르는 사람 쪽에서 올라온다.
    poses: [{ ...EMPTY_HANDS, eyes: "smile", mouth: "smile" }],
    motion: "animate-[pet-tilt_1.4s_ease-in-out_2]",
    floats: ["note", "notes", "note", "notes", "note"],
    lines: ["노래 좋다~", "목소리 예뻐!", "한 곡 더 불러 줘!", "앙코르! 앙코르!", "이 노래 내 최애야"],
    ms: 3000,
    scene: "stage",
    busy: "목이 조금 쉬었어요",
  },
  {
    action: "love",
    raises: "happiness",
    label: "사랑해",
    icon: <LoveIcon />,
    poses: [{ ...EMPTY_HANDS, both: ["heart"], eyes: "smile", mouth: "cat" }],
    motion: "animate-[poke-jelly-y_0.7s_ease-out_2]",
    floats: ["heart", "heart", "heart", "heart", "heart"],
    lines: ["나도 사랑해!", "헤헤, 알아~", "나도 나도!", "더 많이 사랑해!", "부끄러워…"],
    ms: 2400,
    scene: "love",
    busy: "조금만 천천히요",
  },
];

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

const modeOfTab = (tab: TPetTab | undefined): TMode => (tab === "look" ? "dress" : tab === "home" ? "home" : "care");

const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)]!;

// 같은 음식이 두 번 연달아 나오지 않게 행동마다 직전 것을 빼고 고른다.
const lastPoses = new Map<TPetAction, Partial<ICharacterSpec>>();
const pickPose = (info: IActionInfo) => {
  const pose = pick(info.poses.length > 1 ? info.poses.filter(item => item !== lastPoses.get(info.action)) : info.poses);
  lastPoses.set(info.action, pose);
  return pose;
};

/** 가장 모자란 게이지로 평소 한마디를 고른다. 주인이 고른 기분이 있으면 엎어졌을 때 말고는 그 기분의 말을 한다 */
const idleLineOf = (stats: IPet["stats"], mood?: IMoodInfo) => {
  if (isCollapsed(stats)) return "흑흑… 아무도 안 돌봐 줘";
  if (mood) return mood.line;
  const bottomed = bottomedGaugeOf(stats);
  if (bottomed) return bottomed.line;
  const lowest = Math.min(stats.fullness, stats.energy, stats.happiness);
  if (lowest >= 60) return "오늘도 좋은 하루!";
  if (lowest === stats.fullness) return "배고파…";
  if (lowest === stats.energy) return "졸려…";
  return "심심해…";
};



// 말풍선이 모자를 가려서, 돌보기 반응이 아닌 평소 말은 잠깐만 보여 준다.
const AMBIENT_BUBBLE_MS = 3000;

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

const formatWait = (seconds: number) => (seconds >= 3600 ? `${Math.ceil(seconds / 3600)}시간 뒤` : `${Math.max(1, Math.ceil(seconds / 60))}분 뒤`);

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
  // 예전 서버는 내 캐릭터(mine)를 보내지 않아서 그때는 스위치를 숨긴다.
  const mine = pet?.mine;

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
    return () => {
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

  const status = pet && <StatusCard level={affection?.level} points={pet.points ?? 0} hasReward={hasReward} isFever={!!affection?.fever} onClick={openLevel} />;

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
                "grid max-w-24 grid-cols-[minmax(0,1fr)] rounded-full px-3 py-1.5 text-[0.85rem]",
                TAP_AREA_Y,
                value === "partner" ? "min-w-0" : "shrink-0",
                view === value ? "bg-[#2d2b28] font-bold text-white" : "text-[#2d2b28]/60",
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
    <main className="mx-auto flex h-dvh max-w-3xl flex-col overflow-hidden">
      <h1 className="sr-only">{view === "mine" ? "내 캐릭터" : `${pet?.name || partnerName} 키우기`}</h1>
      {pet && view === "mine" && mine ? (
        <MyPetStatus
          character={withGender(sanitizeCharacter(mine.character), mine.gender)}
          isEmpty={mine.gender == null}
          home={mine.home}
          stats={mine.stats}
          history={mine.history}
          mood={mine.mood}
          myName={me.user.nickname}
          petName={mine.name}
          affection={mine.affection}
          partnerName={partnerName}
          topBar={topBar}
          onDrain={pet.devMode ? gauge => void drain("mine", gauge) : undefined}
          onOpenLevel={openLevel}
        />
      ) : pet && pet.gender === null ? (
        <GenderSetup partnerName={partnerName} topBar={topBar} onPicked={() => setAsksName(true)} />
      ) : pet ? (
        <PetGame
          pet={pet}
          loadedAt={petQuery.dataUpdatedAt}
          partnerName={partnerName}
          topBar={topBar}
          onDrain={pet.devMode ? gauge => void drain("partner", gauge) : undefined}
          onDraftChange={setDraftKind}
          onAskDiscard={askDiscard}
          asksName={asksName}
          onOpenLevel={openLevel}
          startTab={startTab}
        />
      ) : (
        // 앱 탭바와 가장자리 스와이프가 꺼진 화면이라, 불러오는 동안이나 실패했을 때도 나가기 버튼을 둔다.
        <section className="flex min-h-0 flex-1 flex-col bg-paper px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <div className="flex items-center justify-between">{topBar}</div>
          <LoadState query={petQuery} className="my-auto py-16" />
        </section>
      )}
      {isLevelOpen && affection && (
        <AffectionModal affection={affection} partnerName={partnerName} canClaim={canClaim} onClaim={claimReward} isClaiming={claimLevelReward.isPending} onClose={() => setIsLevelOpen(false)} />
      )}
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
}

/** loadedAt은 pet을 받은 시각이다. 서버가 준 남은 초를 이 시각부터 화면에서 센다 */
const PetGame = ({
  pet,
  loadedAt,
  partnerName,
  topBar,
  onDrain,
  onDraftChange,
  onAskDiscard,
  asksName,
  onOpenLevel,
  startTab,
}: {
  pet: IPet;
  loadedAt: number;
  partnerName: string;
  topBar: ReactNode;
  onDrain?: (gauge: TGaugeKey) => void;
  /** 저장하지 않은 것이 생기거나 없어질 때마다 부른다 */
  onDraftChange: (kind: TDraftKind | undefined) => void;
  /** 저장하지 않은 것이 있으면 버릴지 묻고, 버리거나 없으면 next를 부른다 */
  onAskDiscard: (next: () => void) => void;
  /** 성별을 막 골라서 이름이 없으면 이름 짓기를 연다 */
  asksName: boolean;
  onOpenLevel: () => void;
  /** 주소의 ?tab=. 받은 선물을 꾸미러 갈 때 그 꾸미기 탭을 바로 펼친다 */
  startTab?: TPetTab;
}) => {
  const toast = useToast();
  const saved = withGender(sanitizeCharacter(pet.character), pet.gender);
  // 상대가 키우는 내 캐릭터. 산책 갈 때 옆에서 같이 걷는다. 아직 성별을 고르지 않았으면 혼자 간다.
  const walkMate = pet.mine?.gender ? withGender(sanitizeCharacter(pet.mine.character), pet.mine.gender) : undefined;
  const partnerMood = moodInfoOf(pet.mood?.mood);
  const [mode, setMode] = useState<TMode>(modeOfTab(startTab));
  const [isTabsCompact, onPanelScroll, expandTabs] = usePanelCollapse();
  const [picks, setPicks] = useState<string[]>([]);
  const [isStatsOpen, setIsStatsOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(() => !hasSeenPetGuide());
  const [draft, setDraft] = useState<ICharacterSpec>(saved);
  const savedHome = sanitizeHome(pet.home);
  const [homeDraft, setHomeDraft] = useState<IHome>(savedHome);
  const [reaction, setReaction] = useState<IReaction>();
  const [busyLine, setBusyLine] = useState<string>();
  const now = useNow();
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pendingRef = useRef<{ action: TPetAction; count: number }>(undefined);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const draftKind: TDraftKind | undefined =
    mode === "dress" && !isSameLook(draft, saved)
      ? "look"
      : mode === "home" && !isSameHome(homeDraft, savedHome)
        ? "home"
        : mode === "shop" && picks.length > 0
          ? "picks"
          : undefined;
  useEffect(() => onDraftChange(draftKind), [draftKind]);
  useEffect(() => () => onDraftChange(undefined), []);
  // 이 화면에 있는 동안 선물 팝업에서 꾸미러 가기를 누르면 주소의 탭만 바뀐다.
  const [shownTab, setShownTab] = useState(startTab);
  if (startTab !== shownTab) {
    setShownTab(startTab);
    if (startTab) {
      setMode(modeOfTab(startTab));
      setDraft(saved);
      setHomeDraft(savedHome);
      setPicks([]);
    }
  }

  const changeMode = (value: TMode) => {
    setMode(value);
    setDraft(saved);
    setHomeDraft(savedHome);
    setPicks([]);
    clearTimeout(timerRef.current);
    setReaction(undefined);
    setBusyLine(undefined);
  };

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

  const waitOf = (action: TPetAction) => Math.max(0, pet.waitSeconds[action] - Math.floor((now - loadedAt) / 1000));

  const say = (line: string) => {
    setBusyLine(line);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setBusyLine(undefined), 1800);
  };

  const care = async (info: IActionInfo) => {
    // 반응이 재생되는 동안에는 다른 돌보기를 받지 않는다. 연타하는 돌보기는 같은 버튼만 계속 누를 수 있다.
    if (reaction && reaction.info.action !== info.action) return;
    if (RAPID_ACTIONS.has(info.action)) {
      // 기다림 없는 돌보기는 누를 때마다 바로 반응하고, 서버에는 손을 멈춘 뒤 모아서 한 번만 보낸다.
      haptic("light");
      setBusyLine(undefined);
      setReaction({
        info,
        pose: pickPose(info),
        line: pick(info.lines),
        key: Date.now(),
      });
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
    // 개발 모드에서는 남은 시간이 보여도 바로 다시 돌볼 수 있다.
    if (waitOf(info.action) > 0 && !pet.devMode) {
      haptic("warning");
      say(info.busy);
      return;
    }
    haptic("light");
    setBusyLine(undefined);
    setReaction({
      info,
      pose: pickPose(info),
      line: pick(info.lines),
      key: Date.now(),
    });
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setReaction(undefined), info.ms);
    try {
      await sendCare(info.action);
    } catch (error) {
      clearTimeout(timerRef.current);
      setReaction(undefined);
      if (error instanceof ApiError && error.status === 409) say(error.message);
      else toast(error instanceof Error ? error.message : "돌보지 못했어요", "error");
    }
  };

  // 예전 서버는 상점 정보를 보내지 않아서 모든 옷을 입힐 수 있게 둔다.
  const free = new Set(pet.free ?? []);
  const owned = new Set(pet.owned ?? []);
  const giftOwned = new Set(pet.mine?.owned ?? []);
  const canWear = (id: string) => !pet.shop || free.has(id) || owned.has(id);

  const putHome = usePutPartnerHomeMutation();
  const putCharacter = usePutPartnerCharacterMutation();
  const swapGenderMutation = useSwapPetGenderMutation();
  const renameMutation = useRenamePetMutation();
  const checkout = usePetCheckoutMutation();
  // 색 열기는 외형 저장 버튼을 막지 않는다.
  const unlockItem = useBuyCharacterItemMutation();
  const isSaving = putHome.isPending || putCharacter.isPending || swapGenderMutation.isPending || renameMutation.isPending || checkout.isPending;

  const saveHome = async () => {
    try {
      await putHome.mutateAsync(homeDraft);
      haptic("success");
      toast(`${partnerName}님 방을 꾸며 줬어요`, "success");
      setMode("care");
    } catch (error) {
      toast(error instanceof Error ? error.message : "저장하지 못했어요", "error");
    }
  };

  const save = async () => {
    try {
      await putCharacter.mutateAsync(draft);
      haptic("success");
      toast(`${partnerName}님을 꾸며 줬어요`, "success");
      setMode("care");
    } catch (error) {
      toast(error instanceof Error ? error.message : "저장하지 못했어요", "error");
    }
  };

  const swapGender = async () => {
    try {
      const result = await swapGenderMutation.mutateAsync();
      setDraft(withGender(sanitizeCharacter(result.character), result.gender));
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

  // 외형에서 잠긴 색을 연다. 입히는 것은 외형 저장 때 같이 한다.
  const unlockColor = async (id: string) => {
    try {
      await unlockItem.mutateAsync(id);
      haptic("success");
      toast("색을 열었어요. 저장해야 입혀져요", "success");
      return true;
    } catch (error) {
      toast(error instanceof Error ? error.message : "열지 못했어요", "error");
      return false;
    }
  };

  // 서버가 담은 것을 한 번에 사고 입히거나 놓아서, 하나라도 실패하면 아무것도 사지 않는다.
  const buyPicks = async (gift: boolean) => {
    try {
      if (gift) {
        await checkout.mutateAsync({ ids: picks, gift: true });
        haptic("success");
        toast(`${partnerName}님에게 ${picks.length}개를 선물했어요`, "success");
        setPicks([]);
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
      toast(result.bought > 0 ? `${result.bought}개를 사서 꾸며 줬어요` : `${partnerName}님을 꾸며 줬어요`, "success");
      setPicks([]);
      return true;
    } catch (error) {
      toast(error instanceof Error ? error.message : "사지 못했어요", "error");
      return false;
    }
  };

  // 이미 산 것은 선물로만 담겨서 상대 캐릭터에 입혀 보지 않는다.
  const shopPicks = mode === "shop" ? picks.filter(id => !owned.has(id)) : [];
  const pickedClothes = shopPicks.filter(id => !isHomeSlot(splitItem(id).slot));
  const pickedHome = shopPicks.filter(id => isHomeSlot(splitItem(id).slot));
  const base = mode === "dress" ? draft : pickedClothes.reduce(applyItem, saved);
  const home = mode === "home" ? homeDraft : pickedHome.reduce(withHomeItem, savedHome);
  // 돌보기 화면에서는 기분에 따라 표정을 짓는다. 외형이나 집 꾸미기로 옮겨도 배고픔, 수면부족, 삐짐 표정은 그대로 둬서 갑자기 웃지 않게 한다.
  const shown = reaction
    ? { ...base, ...reaction.pose }
    : mode === "care"
      ? { ...base, ...moodFaceOf(pet.stats, partnerMood) }
      : { ...base, ...bottomedGaugeOf(pet.stats)?.face };
  const [ambientLine] = useBriefly(
    mode === "home" || pickedHome.length > 0
      ? "우와, 방이 예뻐졌다!"
      : mode === "dress" || pickedClothes.length > 0
        ? "어때, 잘 어울려?"
        : mode === "shop"
          ? "뭐 사 줄 거야?"
          : idleLineOf(pet.stats, partnerMood),
  );
  const bubble = reaction?.line ?? busyLine ?? ambientLine;

  return (
    <>
      <Room
        topBar={topBar}
        corner={
          <DoodleButton label="돌보기 통계" onClick={() => setIsStatsOpen(true)}>
            <ChartIcon className="size-8" />
          </DoodleButton>
        }
        spec={shown}
        walkMate={walkMate}
        badge={partnerMood && pet.mood && <MoodBadge at={pet.mood.at}>{partnerMood.label}</MoodBadge>}
        // 쓰다듬으려고 캐릭터를 누르다 이름표가 눌리지 않게, 이름은 상점의 이름 변경권으로만 바꾼다.
        nameTag={pet.name ? <NameTag name={pet.name} /> : undefined}
        home={home}
        weatherOf="partner"
        label={pet.name ? `${partnerName}의 캐릭터 ${pet.name}` : `${partnerName}의 캐릭터`}
        bubble={bubble}
        reaction={reaction}
        tapLabel={`${partnerName} 쓰다듬기`}
        onTap={() => mode === "care" && void care(ACTIONS.find(info => info.action === "pat")!)}
      />

      <AffectionBar affection={pet.affection} onOpen={onOpenLevel} />
      <Gauges stats={pet.stats} onDrain={onDrain} />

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
        // 돌보기 칸은 스크롤하지 않는다. 앱은 위아래 안전 영역만큼 패널이 낮아져서 남은 높이에 맞춰 두 줄을 늘이거나 줄이고, 큰 화면에서는 16rem까지만 늘린다.
        // 칸끼리 1px 선만 두고 붙인다. 선은 칸 사이 gap으로 비치는 배경색이다.
        <div className="flex min-h-0 flex-1 flex-col pb-[env(safe-area-inset-bottom)]">
          <ul className="grid max-h-[16rem] min-h-0 flex-1 grid-cols-4 grid-rows-2 gap-px overflow-hidden border-b border-line bg-line">
            {ACTIONS.map(info => {
              const wait = waitOf(info.action);
              const isBlocked = reaction !== undefined && reaction.info.action !== info.action;
              return (
                <li key={info.action} className="min-h-0 bg-card">
                  <button
                    type="button"
                    disabled={isBlocked}
                    onClick={() => void care(info)}
                    className={cx(
                      "relative flex size-full flex-col items-center justify-center px-1 pt-2 pb-1.5 transition-opacity hover:bg-paper active:bg-paper disabled:pointer-events-none disabled:opacity-35",
                      wait > 0 && "opacity-55",
                    )}
                  >
                    <GaugeHint gauge={info.raises} className="absolute top-1.5 right-2" />
                    <span className="flex transition-transform [button:active_&]:scale-90">{info.icon}</span>
                    {/* "노래 불러주기"처럼 긴 이름은 두 줄로 꺾여서, 모든 카드가 두 줄 높이를 잡는다. */}
                    <span className="mt-1 flex h-[2.4em] items-center text-center text-[0.82rem] leading-tight font-bold break-keep">{info.label}</span>
                    {/* 남은 시간이 없을 때도 줄 높이를 잡아 둬서 카드 높이가 바뀌지 않게 한다. */}
                    <span className="h-4 text-[0.75rem] leading-4 text-muted tabular-nums">{wait > 0 ? formatWait(wait) : ""}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <PanelScroll onScroll={onPanelScroll}>
          {mode === "shop" ? (
            <ShopPanel
              spec={saved}
              home={savedHome}
              mine={pet.mine && { spec: withGender(sanitizeCharacter(pet.mine.character), pet.mine.gender), home: sanitizeHome(pet.mine.home) }}
              partnerName={partnerName}
              shop={pet.shop ?? []}
              owned={owned}
              giftOwned={giftOwned}
              points={pet.points ?? 0}
              picks={picks}
              isBusy={isSaving}
              onToggle={togglePick}
              onBuy={buyPicks}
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
              <HomeEditor home={homeDraft} onChange={setHomeDraft} canUse={canWear} />
              {pet.shop && (
                <p className="mt-3 flex items-center gap-1 text-[0.8rem] text-muted">
                  <HangerIcon className="size-4" />
                  상점에서 사면 여기에 생겨요
                </p>
              )}
              <FloatingBar>
                <DraftActions isDirty={draftKind === "home"} isSaving={isSaving} saveLabel="이렇게 꾸미기" onRevert={() => setHomeDraft(savedHome)} onSave={() => void saveHome()} />
              </FloatingBar>
            </section>
          ) : (
            <section>
              <CharacterEditor
                spec={draft}
                onChange={setDraft}
                canWear={canWear}
                hasBackHair={pet.gender !== "male"}
                unlock={
                  pet.shop
                    ? {
                        points: pet.points ?? 0,
                        priceOf: id => pet.shop?.find(item => item.id === id)?.price ?? 0,
                        onUnlock: unlockColor,
                      }
                    : undefined
                }
              />
              {pet.shop && (
                <p className="mt-3 flex items-center gap-1 text-[0.8rem] text-muted">
                  <HangerIcon className="size-4" />
                  상점에서 산 옷과 소품이 여기에 나와요. 잠긴 색은 눌러서 열 수 있어요
                </p>
              )}
              <FloatingBar>
                <DraftActions isDirty={draftKind === "look"} isSaving={isSaving} saveLabel="저장하기" onRevert={() => setDraft(saved)} onSave={() => void save()} />
              </FloatingBar>
            </section>
          )}
        </PanelScroll>
      )}
      {/* 이름 짓기가 먼저 떠 있으면 닫은 뒤에 띄운다. */}
      {isGuideOpen && !isRenaming && (
        <PetGuide
          partnerName={partnerName}
          onClose={() => {
            markPetGuideSeen();
            setIsGuideOpen(false);
          }}
        />
      )}
      {isRenaming && (
        <RenameModal
          current={pet.name}
          partnerName={partnerName}
          price={pet.renamePrice ?? 0}
          points={pet.points ?? 0}
          isBusy={isSaving}
          onSubmit={rename}
          onClose={() => setIsRenaming(false)}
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

/** 외형과 집 꾸미기 아래에 떠 있는 되돌리기와 저장. 고친 것이 없으면 둘 다 끈다 */
const DraftActions = ({ isDirty, isSaving, saveLabel, onRevert, onSave }: { isDirty: boolean; isSaving: boolean; saveLabel: string; onRevert: () => void; onSave: () => void }) => (
  <>
    <Button onClick={onRevert} disabled={!isDirty || isSaving} className="h-12 flex-1">
      되돌리기
    </Button>
    <Button variant="primary" onClick={onSave} disabled={!isDirty || isSaving} className="h-12 flex-[2]">
      {isSaving ? "저장하는 중" : saveLabel}
    </Button>
  </>
);

/** 캐릭터 머리 위의 이름표. onClick이 있으면 눌러서 이름을 짓거나 바꾼다. 이름이 없으면 placeholder를 보여 준다 */
const NameTag = ({ name }: { name: string }) => (
  <p className="flex h-6 max-w-40 items-center rounded-full border border-ink/10 bg-white/85 px-2.5 text-[0.78rem] font-bold whitespace-nowrap text-[#2d2b28] shadow-sm backdrop-blur">
    <span className="truncate select-text">{name}</span>
  </p>
);

/** 행동마다 지금까지 한 횟수와 마지막으로 한 때. 한 번도 안 한 행동도 0번으로 보여 준다 */
const HistoryList = ({ history }: { history?: IPetHistory[] }) => {
  const byAction = new Map((history ?? []).map(item => [item.action, item]));
  return (
    <ul className="divide-y divide-line">
      {ACTIONS.map(({ action, label, icon }) => {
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
const GenderSetup = ({ partnerName, topBar, onPicked }: { partnerName: string; topBar: ReactNode; onPicked: () => void }) => {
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
      <div className="flex items-center justify-between">{topBar}</div>
      <div className="flex flex-1 flex-col justify-center">
        <h2 className="text-center text-[1.35rem] font-bold break-keep">{josa(partnerName, "이", "")} 캐릭터를 키워 보세요</h2>
        <p className="mt-1.5 text-center text-[0.9rem] break-keep text-muted">연인의 성별대로 골라 보세요</p>
        <div role="radiogroup" aria-label="캐릭터 성별" className="mt-6 grid grid-cols-2 gap-3">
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
        <p className="mt-4 text-center text-[0.8rem] break-keep text-muted">고른 성별은 나중에 상점의 성별 교환권으로 바꿀 수 있어요</p>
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

const PanelScroll = ({ children, onScroll }: { children: ReactNode; onScroll?: (event: UIEvent<HTMLElement>) => void }) => (
  <div onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-gutter:stable_both-edges] px-4 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-6">
    {children}
  </div>
);

/** 상대가 돌보는 내 캐릭터. 나는 돌보거나 꾸밀 수 없고 상태만 본다 */
const MyPetStatus = ({
  character,
  home,
  stats,
  history,
  mood,
  myName,
  petName,
  affection,
  partnerName,
  topBar,
  onDrain,
  onOpenLevel,
  isEmpty,
}: {
  character: ICharacterSpec;
  home: unknown;
  stats: IPet["stats"];
  history?: IPetHistory[];
  mood?: IPetMood | null;
  myName: string;
  /** 상대가 지어 준 내 캐릭터 이름 */
  petName?: string | null;
  affection?: IPetAffection;
  partnerName: string;
  topBar: ReactNode;
  onDrain?: (gauge: TGaugeKey) => void;
  onOpenLevel: () => void;
  isEmpty: boolean;
}) => {
  const toast = useToast();
  const [isPickingMood, setIsPickingMood] = useState(false);
  const setMood = useSetPetMoodMutation();
  const moodInfo = moodInfoOf(mood?.mood);
  const [line] = useBriefly(idleLineOf(stats, moodInfo));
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
        <Room topBar={topBar} spec={sanitizeCharacter(character)} home={sanitizeHome(home)} weatherOf="mine" label="내 캐릭터" tapLabel="내 캐릭터" isEmpty />
        <PanelScroll>
          <p className="text-[0.9rem] break-keep text-muted">
            {josa(partnerName, "이", "가")} 아직 내 캐릭터의 성별을 고르지 않았어요. 고르면 여기서 상태를 볼 수 있어요.
          </p>
        </PanelScroll>
      </>
    );
  }
  return (
    <>
      <Room
        topBar={topBar}
        spec={{ ...character, ...moodFaceOf(stats, moodInfo) }}
        home={sanitizeHome(home)}
        weatherOf="mine"
        label={petName ? `내 캐릭터 ${petName}` : "내 캐릭터"}
        nameTag={petName ? <NameTag name={petName} /> : undefined}
        bubble={line}
        tapLabel="지금 내 상태 고르기"
        onTap={() => setIsPickingMood(true)}
        badge={
          <MoodBadge at={mood?.at} onClick={() => setIsPickingMood(true)}>
            {moodInfo?.label ?? "상태 고르기"}
          </MoodBadge>
        }
      />
      <AffectionBar affection={affection} onOpen={onOpenLevel} />
      <Gauges stats={stats} onDrain={onDrain} />
      <PanelScroll>
        <p className="text-[0.9rem] break-keep text-muted">
          {josa(petName || myName, "은", "는")} {josa(partnerName, "이", "가")} 돌보고 꾸며 줘요. 캐릭터를 눌러 지금 상태를 알려 줄 수 있어요.
        </p>
        <h2 className="mt-4 mb-1 text-[0.95rem] font-bold">{josa(partnerName, "이", "가")} 해 준 돌보기</h2>
        <HistoryList history={history} />
      </PanelScroll>
      {isPickingMood && (
        <MoodPicker character={character} current={moodInfo?.mood} partnerName={partnerName} onPick={pickMood} isSaving={setMood.isPending} onClose={() => setIsPickingMood(false)} />
      )}
    </>
  );
};

// 얼굴 둘레만 잘라서 작은 칸에서도 표정이 잘 보이게 한다. 모자 윗부분은 잘린다.
const MOOD_CROP = "20 6 160 150";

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

/** 방 왼쪽 아래에 띄우는 지금 기분 표시. 게이지 "기분"과 헷갈리지 않게 "지금 설렘"처럼 쓴다. onClick을 주면 눌러서 기분을 고른다 */
const MoodBadge = ({ at, onClick, children }: { at?: string; onClick?: () => void; children: ReactNode }) => {
  const className = "flex items-center gap-1.5 rounded-full border border-ink/10 bg-white/85 px-3 py-1.5 text-[0.85rem] text-[#2d2b28] shadow-sm backdrop-blur";
  const content = (
    <>
      <span className="text-[#2d2b28]/60">지금</span>
      <span className="font-bold">{children}</span>
      {at && <span className="text-[0.75rem] text-[#2d2b28]/50">{agoOf(at)}</span>}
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
 * 나가기 버튼 오른쪽에 붙이는 애정 레벨과 내 실타래. 알약 하나에 가로로 나란히 넣는다.
 * 실타래는 누구 캐릭터를 보든 내 것이다. 누르면 레벨 팝업을 연다. 받을 보상이 있으면 빨간 점을, 기념일이라 경험치가 두 배면 ×2를 단다
 */
const StatusCard = ({
  level,
  points,
  hasReward,
  isFever,
  onClick,
}: {
  level?: number;
  points: number;
  hasReward: boolean;
  isFever: boolean;
  onClick: () => void;
}) => {
  const yarn = points.toLocaleString("ko-KR");
  const rows = (
    <>
      {level !== undefined && (
        <>
          <span className="flex items-center gap-0.5">
            <AffectionIcon className="size-7 shrink-0" />
            <span className="tabular-nums">Lv.{level}</span>
            {isFever && <span className="ml-0.5 rounded-full px-1.5 text-[0.68rem] leading-4 text-white" style={{ background: XP_GREEN }}>×2</span>}
          </span>
          <span className="h-4 w-px shrink-0 bg-[#2d2b28]/15" aria-hidden />
        </>
      )}
      <span className="flex items-center gap-1">
        <YarnIcon className="size-[18px] shrink-0" />
        <span className="tabular-nums">{yarn}</span>
      </span>
      {hasReward && <span className="absolute -top-0.5 -right-0.5 size-3 rounded-full border-2 border-white bg-thread" />}
    </>
  );
  const className = "relative flex h-10 shrink-0 items-center gap-2 rounded-full border border-ink/10 bg-white/85 pr-3 pl-1.5 text-[0.85rem] font-bold whitespace-nowrap text-[#2d2b28] shadow-sm backdrop-blur";
  if (level === undefined) return <p className={className} aria-label={`내 실타래 ${yarn}개`}>{rows}</p>;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`애정 레벨 ${level}${isFever ? ", 오늘은 경험치 두 배" : ""}${hasReward ? ", 받을 보상이 있어요" : ""}, 내 실타래 ${yarn}개`}
      className={cx(className, TAP_AREA_Y, "active:scale-95")}
    >
      {rows}
    </button>
  );
};

/** 애정 레벨 팝업. 돌보는 사람(canClaim)은 레벨마다 실타래 보상을 받는다. 받은 보상도 빼지 않고 연하게 남겨서 깬 레벨이 보이게 한다 */
const AffectionModal = ({
  affection,
  partnerName,
  canClaim,
  onClaim,
  isClaiming,
  onClose,
}: {
  affection: IPetAffection;
  partnerName: string;
  canClaim: boolean;
  onClaim: (level?: number) => Promise<number>;
  isClaiming: boolean;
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

/** 돌보기 칸에 게이지 막대와 같은 색 점과 이름을 달아, 어떤 돌보기가 어느 게이지를 올리는지 잇는다 */
const GaugeHint = ({ gauge, className }: { gauge: TGaugeKey; className?: string }) => {
  const { label, color } = GAUGES.find(each => each.key === gauge)!;
  return (
    <span className={cx("flex items-center gap-1 text-[0.75rem] leading-none font-bold text-muted", className)}>
      <span className="size-2 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
      <span aria-hidden>{label}+</span>
      <span className="sr-only">, {label}이 올라요</span>
    </span>
  );
};

/** 처음 온 사람에게 한 번 띄우는 안내. 돌보기와 게이지, 애정 레벨과 보상이 어떻게 이어지는지 알려 준다 */
const PetGuide = ({ partnerName, onClose }: { partnerName: string; onClose: () => void }) => (
  <Modal label="연인 키우기 안내" title="연인 키우기는 이렇게 해요" onClose={onClose}>
    <ul className="space-y-2.5 text-[0.9rem] break-keep">
      <li>캐릭터를 누르면 쓰다듬어요.</li>
      <li>아래 돌보기로 배부름, 기운, 기분 게이지를 채워요. 게이지는 시간이 지나면 조금씩 줄어요.</li>
      <li>게이지를 채운 만큼 애정 경험치가 쌓여서 레벨이 올라요. 레벨마다 실타래 보상을 받아요. 왼쪽 위 레벨 표시나 방 아래 초록 막대를 누르면 볼 수 있어요.</li>
      <li>받은 실타래로 상점에서 {partnerName}님 캐릭터의 옷과 방을 사서 꾸며 줄 수 있어요.</li>
    </ul>
    <Button variant="primary" onClick={onClose} className="mt-5 h-12 w-full">
      알겠어요
    </Button>
  </Modal>
);

const PET_GUIDE_KEY = "tod.petGuideSeen";
const hasSeenPetGuide = () => storage.get(PET_GUIDE_KEY) === "true";
const markPetGuideSeen = () => storage.set(PET_GUIDE_KEY, "true");

/** 이름, 얇은 막대, 숫자를 한 줄에 둬서 방 아래 세로 자리를 적게 쓴다. onDrain은 개발 서버에서만 준다 */
const Gauges = ({ stats, onDrain }: { stats: IPet["stats"]; onDrain?: (gauge: TGaugeKey) => void }) => (
  <section className="grid shrink-0 grid-cols-3 gap-3 px-4 py-2 text-[0.75rem]">
    {GAUGES.map(({ key, label, color, bottom }) => {
      const isLow = stats[key] <= PET_STAT_LOW;
      return (
        <div key={key} className="flex min-w-0 items-center gap-1.5">
          <span className={cx("shrink-0 font-bold whitespace-nowrap", isLow && "text-thread")}>{isLow ? bottom : label}</span>
          <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-ink/10" role="meter" aria-label={label} aria-valuenow={stats[key]} aria-valuemin={0} aria-valuemax={100}>
            {/* 0이어도 색이 조금 보여야 어느 게이지인지 알아서 최소 폭을 둔다. */}
            <div className={cx("h-full min-w-1.5 rounded-full transition-[width] duration-700", isLow && "bg-thread")} style={{ width: `${stats[key]}%`, background: isLow ? undefined : color }} />
          </div>
          {onDrain ? (
            <button type="button" onClick={() => onDrain(key)} disabled={stats[key] <= 0} aria-label={`${label} 0으로`} className="shrink-0 rounded border border-dashed border-line px-1 text-[0.68rem] tabular-nums disabled:opacity-40">
              {stats[key]}
            </button>
          ) : (
            <span className={cx("shrink-0 tabular-nums", isLow ? "font-bold text-thread" : "text-muted")}>{stats[key]}</span>
          )}
        </div>
      );
    })}
  </section>
);

/** 캐릭터가 사는 방. 돌보는 동안에는 reaction에 맞춰 움직이고, 산책하면 공원으로, 재우면 밤으로 바뀐다 */
const Room = ({
  topBar,
  corner,
  spec,
  walkMate,
  home,
  label,
  bubble,
  reaction,
  tapLabel,
  onTap,
  badge,
  nameTag,
  isEmpty = false,
  weatherOf,
}: {
  /** 창밖에 누구 날씨를 보일지. 각자 캐릭터 방은 그 사람이 있는 곳의 날씨다 */
  weatherOf?: "mine" | "partner";
  /** 방 위에 띄우는 나가기 버튼과 전환 스위치 */
  topBar: ReactNode;
  /** 방 오른쪽 아래에 띄우는 버튼 */
  corner?: ReactNode;
  spec: ICharacterSpec;
  /** 산책할 때 옆에서 같이 걷는 캐릭터 */
  walkMate?: ICharacterSpec;
  home: IHome;
  label: string;
  /** 없으면 말풍선을 숨긴다 */
  bubble?: string;
  reaction?: IReaction;
  tapLabel: string;
  onTap?: () => void;
  /** 방 왼쪽 아래에 띄우는 지금 기분 표시 */
  badge?: ReactNode;
  /** 캐릭터 머리 위에 띄우는 이름표 */
  nameTag?: ReactNode;
  /** 아직 성별을 고르지 않아 캐릭터 대신 점선 실루엣을 둔다 */
  isEmpty?: boolean;
}) => {
  const isSleeping = reaction?.info.action === "sleep";
  const isListening = reaction?.info.action === "sing";
  const scene: TScene = reaction?.info.scene ?? "room";
  const weather = useMapWeather(undefined, undefined);
  const mate = reaction?.info.action === "walk" && !isEmpty ? walkMate : undefined;
  // 둘이 걸을 때는 캐릭터를 왼쪽으로 비켜 세우고 오른쪽에 같이 걷는 캐릭터를 둔다.
  const centerX = mate ? "left-[calc(50%-58px)]" : "left-1/2";
  return (
    <section
      className={cx(
        // 화면 맨 위(노치 영역 포함)까지 채운다. 낮은 화면에서는 방을 줄이는데, 그림을 아래에 붙여 두어서 천장 쪽이 먼저 잘린다.
        "relative h-[calc(min(390px,max(250px,100dvh-460px))+env(safe-area-inset-top))] shrink-0 overflow-hidden border-b border-line transition-[filter] duration-700",
        isSleeping && "brightness-[0.62]",
      )}
      style={{ background: sceneFillOf(scene, home) }}
    >
      <Scenery scene={scene} home={home} weather={weatherOf && weather?.[weatherOf]} bleed className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2" />
      {isListening && <ListeningChair />}
      {/* 캐릭터 그림판 아래 여백만큼 올려서 그림자 가운데가 신발 바닥에 오게 한다. */}
      {!isSleeping && !isListening && !isEmpty && <span className={cx("absolute bottom-[31px] h-4 w-28 -translate-x-1/2 rounded-[50%] bg-black/10", centerX)} />}
      {mate && <span className="absolute bottom-[31px] left-[calc(50%+58px)] h-3.5 w-24 -translate-x-1/2 rounded-[50%] bg-black/10" />}
      <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">{topBar}</div>
      {/* 캐릭터 머리 바로 위에 이름표를 붙이고 그 위에 말풍선을 띄운다. 방이 낮으면 위쪽 버튼과 겹치지 않게 아래로 내려온다. */}
      {/* 잘 때와 엎어졌을 때는 낮아진 머리 쪽으로 옮긴다. 산책할 때는 둘이 나란히 걸어서 이름표가 누구 것인지 헷갈리지 않게 숨긴다. */}
      <div
        className={cx(
          "absolute z-[1] flex -translate-x-1/2 flex-col items-center gap-2.5",
          isSleeping
            ? "bottom-[140px] left-[calc(50%-50px)]"
            : isListening
              ? "bottom-[min(236px,calc(100%-6.75rem-env(safe-area-inset-top)))] left-1/2"
              : spec.collapsed
                ? cx("bottom-[118px]", centerX)
                : cx("bottom-[min(212px,calc(100%-6.75rem-env(safe-area-inset-top)))]", centerX),
        )}
      >
        {/* 산책할 때는 캐릭터와 같은 움직임으로 말풍선도 따라가게 한다. */}
        <div key={reaction?.key ?? "idle"} className={reaction?.info.action === "walk" ? reaction.info.motion : undefined}>
          {bubble && <DoodleBubble key={bubble} text={bubble} />}
        </div>
        {nameTag && !mate && !isEmpty && nameTag}
      </div>
      {isEmpty ? (
        <span className="absolute bottom-[30px] left-1/2 -translate-x-1/2">
          <CharacterPlaceholder label={`${label}, 아직 성별을 고르지 않았어요`} size={190} />
        </span>
      ) : isSleeping ? (
        <SleepingInBed spec={spec} label={label} />
      ) : (
        <button type="button" aria-label={tapLabel} onClick={onTap} disabled={!onTap} className={cx("absolute -translate-x-1/2", centerX, isListening ? "bottom-[54px]" : "bottom-[30px]")}>
          <Character
            key={reaction?.key ?? "idle"}
            spec={spec}
            collapsed={spec.collapsed}
            label={label}
            size={190}
            // 엎어져 있을 때는 들썩이지 않고 가만히 있는다.
            className={cx("origin-bottom", reaction ? reaction.info.motion : !spec.collapsed && "animate-[character-bob_2.4s_ease-in-out_infinite]")}
          />
        </button>
      )}
      {mate && reaction && (
        <span className="pointer-events-none absolute bottom-[30px] left-[calc(50%+58px)] -translate-x-1/2">
          {/* 반 박자 늦게 따라 걸어서 둘이 나란히 걷는 것처럼 보이게 한다. 산책 반응 시간(ms) 안에 끝나도록 지연을 짧게 둔다. */}
          <Character
            key={reaction.key}
            spec={{ ...mate, ...reaction.pose }}
            label="같이 산책하는 내 캐릭터"
            size={170}
            className={cx("origin-bottom", reaction.info.motion)}
            style={{ animationDelay: "0.15s" }}
          />
        </span>
      )}
      {badge && <div className="absolute bottom-3 left-3 z-10">{badge}</div>}
      {corner && <div className="absolute right-3 bottom-3 z-10">{corner}</div>}
      {reaction &&
        reaction.info.floats.map((mark, i) => (
          <span
            key={`${reaction.key}-${i}`}
            className={cx(
              "pointer-events-none absolute font-bold opacity-0",
              isListening ? "bottom-1 text-[1.8rem] animate-[note-rise_2.4s_ease-out_forwards]" : "text-[1.4rem] animate-[like-float_1.6s_ease-out_forwards]",
            )}
            style={
              {
                left: isListening ? `${[6, 80, 18, 90, 30][i % 5]}%` : `${36 + i * 8}%`,
                top: isListening ? undefined : `${isSleeping ? 30 : 45}%`,
                color: reaction.info.action === "hug" || reaction.info.action === "love" ? "#e8695a" : isSleeping ? "#ffffff" : isListening ? ["#f3a6b8", "#8fb4e3", "#b9a4e6", "#f6cf5f", "#9ccf9a"][i % 5] : "#f5a55a",
                animationDelay: `${i * (isListening ? 0.4 : 0.25)}s`,
                "--drift": `${(i - (reaction.info.floats.length - 1) / 2) * 14}px`,
              } as CSSProperties
            }
          >
            <FloatMark kind={mark} />
          </span>
        ))}
    </section>
  );
};

/** 손그림 테두리를 두른 말풍선. 꼬리는 아래 가운데에서 캐릭터 머리를 가리킨다 */
const DoodleBubble = ({ text }: { text: string }) => {
  const id = `bubble${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <p className="relative -rotate-2 px-4 pt-1.5 pb-2 text-[0.95rem] font-bold whitespace-nowrap text-[#2d2b28] motion-safe:animate-[gift-open_250ms_ease-out]">
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden>
        <defs>
          <filter id={id} x="-10%" y="-20%" width="120%" height="160%">
            <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves={2} seed={7} result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale={2.4} xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
        <path
          d="M8 2.6C30 1.2 70 1.4 92 2.8c5 .4 7 3 7.2 9 .3 7 .3 13-.4 19-.6 4.6-3 6.6-8 6.8-9 .3-20 .4-31 .3L52 46l-1.6-8.2C34 38 18 38 8.6 37.4 3.4 37 1.2 35 .9 30 .5 23 .6 16 1 10.4 1.4 5 3.4 2.9 8 2.6Z"
          fill="#ffffff"
          stroke="#2d2b28"
          strokeWidth={2.6}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          filter={`url(#${id})`}
        />
      </svg>
      <span className="relative">{text}</span>
    </p>
  );
};

/**
 * 침대를 옆에서 본 잠자는 모습. 천장을 보고 누운 옆얼굴을 베개에 올리고 몸은 이불로 덮는다.
 * 캐릭터 파츠는 정면 그림뿐이라 옆얼굴은 머리 색과 피부색만 가져와 따로 그린다
 */
const SleepingInBed = ({ spec, label }: { spec: ICharacterSpec; label: string }) => {
  const hair = spec.hair[1] ?? "#3a312b";
  const skin = spec.skin ?? "#ffe3cf";
  return (
    <div role="img" aria-label={`${label}, 자는 중`} className="pointer-events-none absolute bottom-3 left-1/2 h-[150px] w-[300px] -translate-x-1/2">
      <svg viewBox="0 0 300 150" className="absolute inset-0 size-full overflow-visible" fill="none" stroke="#2d2b28" strokeWidth={4} strokeLinejoin="round" strokeLinecap="round">
        <path d="M14 132 C12 90 12 50 16 26 C18 12 44 10 48 26 C51 50 50 90 50 132 Z" fill="#c9966b" />
        <path d="M40 88 C110 84 220 84 290 88 C294 100 294 112 290 122 C220 126 110 126 40 122 Z" fill="#ffffff" />
        <path d="M42 122 L42 140 M286 122 L286 140" strokeWidth={6} />
        <path d="M50 80 C54 64 122 62 128 78 C132 90 120 96 88 96 C60 96 46 92 50 80 Z" fill="#fdfbf7" />
        {/* 정수리는 머리판 쪽, 얼굴은 위를 본다. 뒤통수와 정수리를 머리카락이 덮는다. */}
        <circle cx={92} cy={58} r={28} fill={skin} />
        <path d="M66 70 C58 50 66 30 86 28 C96 27 102 30 104 34 C92 36 84 44 82 56 C80 66 74 72 66 70 Z" fill={hair} />
        <path d="M64 68 C62 78 70 86 82 86 C90 86 96 84 100 80 C90 82 80 80 72 74 Z" fill={hair} />
        <circle cx={90} cy={62} r={5.5} fill={skin} strokeWidth={3} />
        <path d="M100 42 Q106 46 112 42" strokeWidth={3.4} />
        <path d="M118 36 C121 34 123 36 121 39" strokeWidth={3} />
        <ellipse cx={110} cy={52} rx={5.5} ry={3.4} fill="#ffb3b8" stroke="none" />
        <path d="M117 48 q2.6 1 3.4 3.4" strokeWidth={2.6} />
      </svg>
      <svg viewBox="0 0 300 150" className="absolute inset-0 size-full overflow-visible" fill="none" stroke="#2d2b28" strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" aria-hidden>
        {/* 이불 밑으로 몸과 발끝이 볼록하게 보인다. */}
        <path d="M114 78 C130 60 160 62 190 66 C220 70 236 64 252 60 C266 56 280 62 288 72 C296 88 296 106 292 120 C220 126 160 126 112 122 C104 106 104 90 114 78 Z" fill="#f7b2c4" />
        <path d="M116 86 C160 76 230 74 292 80" stroke="#ffffff" strokeWidth={5} opacity={0.8} />
        <g fill="#ffffff" stroke="none" opacity={0.75}>
          <circle cx={146} cy={102} r={4} />
          <circle cx={186} cy={112} r={4} />
          <circle cx={226} cy={98} r={4} />
          <circle cx={264} cy={110} r={4} />
        </g>
      </svg>
    </div>
  );
};

/** 노래를 들을 때 앉는 의자. 등받이와 앉는 판은 캐릭터 뒤에 두어 다리가 앞으로 내려와 보이게 한다 */
const ListeningChair = () => (
  <svg
    viewBox="0 0 150 160"
    className="pointer-events-none absolute bottom-[24px] left-1/2 w-[150px] -translate-x-1/2 overflow-visible"
    fill="none"
    stroke="#2d2b28"
    strokeWidth={4}
    strokeLinejoin="round"
    strokeLinecap="round"
    aria-hidden
  >
    <ellipse cx={75} cy={156} rx={64} ry={6} fill="#000000" fillOpacity={0.1} stroke="none" />
    <path d="M36 104 L33 154 M114 104 L117 154 M50 104 L49 140 M100 104 L101 140" strokeWidth={5} />
    <path d="M30 92 C28 60 30 30 36 16 C44 6 106 6 114 16 C120 30 122 60 120 92 Z" fill="#c9966b" />
    <path d="M50 26 C66 20 84 20 100 26" stroke="#ffffff" strokeOpacity={0.5} strokeWidth={4} />
    <path d="M18 92 C40 86 110 86 132 92 C134 97 134 101 132 106 C110 109 40 109 18 106 C16 101 16 97 18 92 Z" fill="#f7b2c4" />
  </svg>
);


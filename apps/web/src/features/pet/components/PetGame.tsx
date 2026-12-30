import { useEffect, useRef, useState, type ReactNode } from "react";
import { ApiError } from "@/shared/api/client";
import type { IPet, TPetAction, TPetMood, TPetMoodReply } from "@/features/pet/api";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { useCarePetMutation, usePetCheckoutMutation, usePutPartnerCharacterMutation, usePutPartnerHomeMutation, useRenamePetMutation, useReplyPetMoodMutation, useSwapPetGenderMutation } from "@/features/pet/mutations";
import { dropQueryParam, navigate, type TPetTab } from "@/app/router";
import { useToast } from "@/shared/ui/Toast";
import { Modal } from "@/shared/ui/ui";
import { agoOf } from "@/features/pet/ago";
import { sanitizeCharacter, withGender } from "./Character";
import { gainOf, isAllFilled } from "@/features/pet/careRules";
import type { TGaugeKey } from "@/features/pet/gauges";
import { CharacterEditor } from "./CharacterEditor";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { CareIcon, HouseIcon, ShirtIcon, ChartIcon, DoodleButton, ShopIcon } from "./PetIcons";
import { ACTIONS, CarePanel, type IActionInfo } from "./CarePanel";
import { Gauges } from "./Gauges";
import { GENDER_LABELS } from "./GenderSetup";
import { HistoryList } from "./HistoryList";
import { HomeEditor } from "./HomeEditor";
import { AcquiredSplash, type IAcquired } from "./shop/AcquiredSplash";
import { MoodBadge } from "./MoodBadge";
import { MoodReplyModal } from "./MoodReplyModal";
import { NameTag } from "./NameTag";
import { UnlockColorsModal } from "./UnlockColorsModal";
import { MeetButton } from "./MeetButton";
import { ModePanel } from "./ModePanel";
import { bottomedGaugeOf, isCollapsed, MOOD_REPLIES, moodFaceOf, moodInfoOf } from "@/features/pet/mood";
import { useDraftHistory } from "@/features/pet/draftHistory";
import { savableLookOf, triedColorsOf } from "@/features/pet/lookTabs";
import { takePetHint } from "@/features/pet/petHints";
import { AMBIENT_BUBBLE_MS, idleLineOf, useBriefly } from "@/features/pet/petLines";
import { applyHomeItem, homeItemsOf, isSameFurnitureZone, isSameHome, sanitizeHome, type IHome } from "@/features/pet/home";
import type { IFullView } from "@/features/pet/useFullView";
import { PetSheet } from "./PetSheet";
import { Room } from "./Room";
import { DraftBar } from "./DraftBar";
import { RenameModal } from "./RenameModal";
import { ShopPanel, type IShopStart } from "./ShopPanel";
import { applyItem, isHomeSlot, isSameLook, splitItem, wornColorsOf, wornItemsOf } from "@/features/pet/wardrobe";
import { useNow } from "@/shared/hooks/useNow";
import { useDebouncedFlush } from "@/shared/hooks/useDebouncedFlush";
import { AffectionBar } from "./XpTrack";

type TMode = "care" | "dress" | "home" | "shop";

/** 저장하지 않은 것. 외형이나 방을 고쳤거나 상점에서 담은 것이 있다 */
export type TDraftKind = "look" | "home" | "picks";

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

/** 상점에서 사 준 것을 입거나 방에 놓았을 때 하는 말 */
const BOUGHT_LINES = ["우와, 마음에 쏙 들어!", "나 주는 거야? 고마워!", "아껴서 잘 쓸게!"];
// 손짓을 알려 주는 말은 처음 보는 말이라 조금 더 둔다.
const HINT_BUBBLE_MS = 4500;

const RAPID_ACTIONS = new Set<TPetAction>(["hug", "pat", "love"]);
const RAPID_DEBOUNCE_MS = 700;
// 서버 maxCareCount와 같다. 다 차면 기다리지 않고 바로 보낸다.
const RAPID_MAX = 30;

interface IReaction {
  info: IActionInfo;
  pose: Partial<ICharacterSpec>;
  line: string;
  key: number;
  /** 반응이 끝나기 전에 이어서 누른 횟수 */
  count: number;
}

/** loadedAt은 pet을 받은 시각이다. 서버가 준 남은 초를 이 시각부터 화면에서 센다 */
export const PetGame = ({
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
  onLevelUp,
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
  onLevelUp: (level: number) => void;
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
      onLevelUp(level);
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

  const backToCare = () => setMode("care");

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
    if (!pet.gender) return false;
    try {
      const result = await swapGenderMutation.mutateAsync(pet.gender === "male" ? "female" : "male");
      look.reset(withGender(sanitizeCharacter(result.character), result.gender));
      setPicks([]);
      haptic("success");
      toast(`${partnerName}님 캐릭터가 ${GENDER_LABELS[result.gender]}로 바뀌었어요`, "success");
      return true;
    } catch (error) {
      // 이미 바뀌어 있으면 창을 닫는다. 열어 두면 다시 눌러서 원래 성별로 되돌리며 값을 또 치른다.
      const isSettled = error instanceof ApiError && error.status === 409;
      toast(error instanceof Error ? error.message : "바꾸지 못했어요", isSettled ? "light" : "error");
      return isSettled;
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

  const [acquired, setAcquired] = useState<IAcquired>();
  const mineLook = pet.mine && { spec: withGender(sanitizeCharacter(pet.mine.character), pet.mine.gender), home: sanitizeHome(pet.mine.home) };
  // 서버가 담은 것을 한 번에 사고 입히거나 놓아서, 하나라도 실패하면 아무것도 사지 않는다.
  const buyPicks = async (gift: boolean) => {
    // 응답을 기다리는 동안 새로 담은 것은 남긴다.
    const dropSent = () => setPicks(prev => prev.filter(id => !picks.includes(id)));
    try {
      if (gift) {
        await checkout.mutateAsync({ ids: picks, gift: true });
        haptic("success");
        setAcquired({ ids: picks, isGift: true, caption: `${partnerName}님에게 ${picks.length}개를 선물했어요`, key: Date.now() });
        dropSent();
        return true;
      }
      const clothes = picks.filter(id => !isHomeSlot(splitItem(id).slot));
      const homeItems = picks.filter(id => isHomeSlot(splitItem(id).slot));
      const bought = picks.filter(id => !owned.has(id));
      const result = await checkout.mutateAsync({
        ids: picks,
        character: clothes.length > 0 ? clothes.reduce(applyItem, saved) : undefined,
        home: homeItems.length > 0 ? homeItems.reduce(withHomeItem, savedHome) : undefined,
      });
      haptic("success");
      const done = homeItems.length === 0 ? "입혔어요" : clothes.length === 0 ? "방에 놓았어요" : "꾸며 줬어요";
      if (result.bought > 0) {
        setAcquired({ ids: bought, isGift: false, caption: `${result.bought}개를 사서 ${done}`, key: Date.now() });
        say(pick(BOUGHT_LINES), AMBIENT_BUBBLE_MS);
      } else toast(done, "success");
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
        <ModePanel
          modes={MODES}
          mode={mode}
          onPick={value => {
            // 저장이 끝나면 돌보기로 돌아가서, 그사이 옮겨 간 탭에서 하던 일이 끊긴다.
            if (value !== mode && !isSaving) onAskDiscard(() => changeMode(value));
          }}
          isScrollable={mode !== "care"}
        >
          {mode === "care" ? (
            <CarePanel stats={pet.stats} playing={reaction && { action: reaction.info.action, count: reaction.count }} waitOf={waitOf} onCare={info => void care(info)} />
          ) : mode === "shop" ? (
            <ShopPanel
              spec={saved}
              home={savedHome}
              mine={mineLook}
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
        </ModePanel>
      </PetSheet>
      {acquired && <AcquiredSplash {...acquired} {...((acquired.isGift && mineLook) || { spec: saved, home: savedHome })} key={acquired.key} onClose={() => setAcquired(undefined)} />}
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

const withHomeItem = (home: IHome, id: string) => {
  const { slot, part } = splitItem(id);
  return isHomeSlot(slot) ? applyHomeItem(home, slot, part) : home;
};

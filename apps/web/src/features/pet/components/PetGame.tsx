import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ApiError } from "@/shared/api/client";
import type { IPet, TPetAction, TPetMood, TPetMoodReply } from "@/features/pet/api";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { usePetCheckoutMutation, usePutPartnerCharacterMutation, usePutPartnerHomeMutation, useRenamePetMutation, useReplyPetMoodMutation, useSwapPetGenderMutation } from "@/features/pet/mutations";
import { dropQueryParam, navigate, type TPetTab } from "@/app/router";
import { useToast } from "@/shared/ui/Toast";
import { agoOf } from "@/features/pet/ago";
import { sanitizeCharacter, withGender } from "./Character";
import { ACTIONS } from "@/features/pet/careActions";
import { CARE_RULES, isAllFilled } from "@/features/pet/careRules";
import type { TGaugeKey } from "@/features/pet/gauges";
import { CharacterEditor } from "./CharacterEditor";
import { BackIcon, DoodleButton } from "./PetIcons";
import { CareDock } from "./CareDock";
import { CareRail, type TCareTray } from "./CareRail";
import { GENDER_LABELS } from "./GenderSetup";
import { HomeEditor } from "./HomeEditor";
import { AcquiredSplash, type IAcquired } from "./shop/AcquiredSplash";
import { MoodBadge } from "./MoodBadge";
import { MoodReplyModal } from "./MoodReplyModal";
import { NameTag } from "./NameTag";
import { LookCheckoutModal } from "./LookCheckoutModal";
import { ModeFrame } from "./ModeFrame";
import { bottomedGaugeOf, isCollapsed, MOOD_REPLIES, moodFaceOf, moodInfoOf } from "@/features/pet/mood";
import { useDraftHistory } from "@/features/pet/draftHistory";
import { hidesHair, savableLookOf, triedClothesOf, triedColorsOf, withHairShown } from "@/features/pet/lookTabs";
import { takePetHint } from "@/features/pet/petHints";
import { homeItemsOf, sanitizeHome } from "@/features/pet/home";
import type { IFullView } from "@/features/pet/useFullView";
import type { TScene } from "@/features/pet/painter";
import { furnishedOf, homeOrderOf, inOldSpots, isSameFurnished, withHomeItem, type IFurnishedHome } from "@/features/pet/room/homePlan";
import { petSound } from "@/features/pet/sound/player";
import { useSheetPhase } from "@/features/pet/sheetPhase";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";
import { cx } from "@/shared/ui/ui";
import { Room } from "./Room";
import { DraftBar } from "./DraftBar";
import { RenameModal } from "./RenameModal";
import { ShopPanel, type IShopStart } from "./ShopPanel";
import { TaskSheet } from "./TaskSheet";
import { applyItem, isHomeSlot, isSameLook, itemLabelOf, splitItem, wornColorsOf, wornItemsOf } from "@/features/pet/wardrobe";
import { pick, useCare } from "@/features/pet/useCare";
import { useHudTray } from "@/features/pet/useHudTray";
import { AMBIENT_BUBBLE_MS, useCareTalk } from "@/features/pet/useIdleTalk";

/** care는 방이 화면을 다 채우는 평소 화면이고, home은 그 위를 꾸미기 화면이 덮는다. 나머지는 방 아래에 고르개가 붙는 모드다 */
type TMode = "care" | "dress" | "home" | "shop";

/** 저장하지 않은 것. 외형이나 방을 고쳤거나 상점에서 담은 것이 있다 */
export type TDraftKind = "look" | "home" | "picks";

/** 방 아래에 고르개가 붙는 모드. room은 그때의 방 높이다 */
const MODES: {
  mode: Exclude<TMode, "care" | "home">;
  label: string;
  room: string;
}[] = [
  { mode: "dress", label: "외형", room: "calc(clamp(13rem,60dvh - 7.4rem,27rem) + env(safe-area-inset-top))" },
  { mode: "shop", label: "상점", room: "calc(clamp(11rem,29dvh,18rem) + env(safe-area-inset-top))" },
];

/** 방이 통째로 다른 곳으로 바뀌는 장면. 그동안은 아래 돌보기 버튼을 치워서 장면을 가리지 않는다 */
const AWAY_SCENES = new Set<TScene | undefined>(["night", "park", "stage"]);

const modeOfTab = (tab: TPetTab | undefined): TMode => (tab === "look" ? "dress" : (tab ?? "care"));

/** 상점에서 사 준 것을 입거나 방에 놓았을 때 하는 말 */
const BOUGHT_LINES = ["우와, 마음에 쏙 들어!", "나 주는 거야? 고마워!", "아껴서 잘 쓸게!"];
// 손짓을 알려 주는 말은 처음 보는 말이라 조금 더 둔다.
const HINT_BUBBLE_MS = 4500;

/** loadedAt은 pet을 받은 시각이다. 서버가 준 남은 초를 이 시각부터 화면에서 센다 */
export const PetGame = ({
  myId,
  pet,
  loadedAt,
  partnerName,
  isQuiet,
  topBar,
  wallet,
  fullView,
  onDrain,
  onDraftChange,
  onAskDiscard,
  asksName,
  points,
  onOpenLevel,
  onOpenGuide,
  onOpenRecord,
  onLevelUp,
  startTab,
  startItems = [],
}: {
  myId: string;
  pet: IPet;
  loadedAt: number;
  partnerName: string;
  /** 살금살금 모드라 알림이 가지 않는다 */
  isQuiet: boolean;
  /** 돌보기 화면의 위 버튼 줄 */
  topBar: ReactNode;
  /** 외형과 상점에서 오른쪽 위에 두는 실타래 */
  wallet: ReactNode;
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
  onOpenGuide: () => void;
  onOpenRecord: () => void;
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
  const [isTasksOpen, setIsTasksOpen] = useState(false);
  const [wanted, setWanted] = useState<TPetAction>();
  const [isReplying, setIsReplying] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [acquired, setAcquired] = useState<IAcquired>();
  const [shopDone, setShopDone] = useState<{ text: string; isHome: boolean }>();
  const [isLookBuying, setIsLookBuying] = useState(false);
  const look = useDraftHistory(saved, isSameLook);
  const [showsHair, setShowsHair] = useState(false);
  const savedHome = furnishedOf(sanitizeHome(pet.home), pet.homeItems);
  const knowsSpots = pet.homeItems !== undefined;
  const room = useDraftHistory(savedHome, isSameFurnished);
  const { reaction, gain, stats, busyLine, waitOf, say, react, care, clear: clearCare } = useCare({ pet, loadedAt, onLevelUp });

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
      setShopDone(undefined);
    }
  }

  // 주소에 탭이 남아 있으면 다음에 받은 선물의 꾸미러 가기가 같은 주소라서 듣지 않는다.
  useEffect(() => {
    if (!startTab) return;
    clearCare();
    dropQueryParam("tab");
    dropQueryParam("item");
  }, [startTab]);

  const tray = useHudTray<TCareTray>();
  if (wanted && tray.open !== CARE_RULES[wanted].gauge) setWanted(undefined);
  const wantCare = (action: TPetAction) => {
    const { gauge } = CARE_RULES[action];
    if (tray.open !== gauge) tray.toggle(gauge);
    setWanted(action);
  };
  const changeMode = (value: TMode) => {
    setMode(value);
    tray.close();
    look.reset(saved);
    room.reset(savedHome);
    setPicks([]);
    setShopStart(undefined);
    setShopDone(undefined);
    setShowsHair(false);
    clearCare();
    fullView.close();
  };

  /** 꾸미다가 상점의 같은 분류로 바로 간다 */
  const openShop = (start: IShopStart) =>
    onAskDiscard(() => {
      changeMode("shop");
      setShopStart(start);
    });

  const isFilled = isAllFilled(pet.stats);
  const wasFilledRef = useRef(isFilled);
  // 이름을 짓는 창이 덮고 있으면 알려 준 손짓을 못 보고 지나간다.
  const isNaming = isRenaming || (asksName && !pet.name);
  // 배가 고프거나 상태를 고른 때에는 그 말이 먼저다.
  const canHint = !isNaming && !partnerMood && !bottomedGaugeOf(pet.stats) && pet.history?.length !== 0;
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
  const prices = new Map(pet.shop?.map(({ id, price }) => [id, price]));
  const priceOf = (id: string) => prices.get(id) ?? 0;
  const triedColors = mode === "dress" ? triedColorsOf(look.draft, canWear) : [];
  const triedClothes = mode === "dress" ? triedClothesOf(look.draft, canWear) : [];
  const triedItems = [...triedClothes, ...triedColors];

  const putHome = usePutPartnerHomeMutation();
  const putCharacter = usePutPartnerCharacterMutation();
  const swapGenderMutation = useSwapPetGenderMutation();
  const renameMutation = useRenamePetMutation();
  const checkout = usePetCheckoutMutation();
  const isSaving = putHome.isPending || putCharacter.isPending || swapGenderMutation.isPending || renameMutation.isPending || checkout.isPending;

  const backToCare = () => setMode("care");
  const isCare = mode === "care";
  const isDecorating = mode === "home";
  const goTo = (value: TMode) => {
    haptic("selection");
    // 저장이 끝나면 돌보기로 돌아가서, 그사이 옮겨 간 모드에서 하던 일이 끊긴다.
    if (value !== mode && !isSaving) onAskDiscard(() => changeMode(value));
  };
  // 꾸미기 화면은 Esc를 스스로 받는다.
  useEscapeKey(() => goTo("care"), !isCare && !isDecorating);
  const backButton = (
    <DoodleButton label="돌보기로 돌아가기" onClick={() => goTo("care")}>
      <BackIcon className="size-7" />
    </DoodleButton>
  );
  // 외형과 상점의 미리 보기는 방이 아니라 캐릭터를 크게 잡는다.
  const isFitting = mode === "dress" || mode === "shop";
  const phase = useSheetPhase(isFitting);
  const homePhase = useSheetPhase(isDecorating);
  // 시트가 내려가는 동안에는 방금까지 보던 모드를 그대로 그린다.
  const [lastMode, setLastMode] = useState(mode);
  if (isFitting && mode !== lastMode) setLastMode(mode);
  const panelMode = isFitting ? mode : lastMode;
  const panel = phase === "closed" ? undefined : MODES.find(each => each.mode === panelMode);

  const saveHome = async () => {
    try {
      const sent = room.draft;
      const saved = await putHome.mutateAsync(homeOrderOf(sent, knowsSpots));
      haptic("success");
      petSound.play("save");
      // 화면을 연 뒤에 서버가 예전 버전으로 돌아가면 좌표는 버리고 저장한다.
      if (knowsSpots && saved.homeItems === undefined) toast("놓은 자리는 저장하지 못했어요. 가구를 원래 자리로 돌려놓았어요", "light");
      else toast(`${partnerName}님 방을 꾸며 줬어요`, "success");
      say("우와, 방이 예뻐졌다!", AMBIENT_BUBBLE_MS);
      if (room.settle(sent)) backToCare();
    } catch (error) {
      toast(error instanceof Error ? error.message : "저장하지 못했어요", "error");
    }
  };

  const save = async () => {
    const character = savableLookOf(look.draft, saved, canWear);
    try {
      if (triedItems.length > 0) await checkout.mutateAsync({ ids: triedItems, character });
      else await putCharacter.mutateAsync(character);
      haptic("success");
      petSound.play(triedItems.length > 0 ? "acquire" : "save");
      if (triedClothes.length > 0) {
        setAcquired({ ids: triedClothes, isGift: false, caption: `${triedClothes.length}개를 사서 입혔어요`, key: Date.now() });
        say(pick(BOUGHT_LINES), AMBIENT_BUBBLE_MS);
      } else toast(`${partnerName}님을 꾸며 줬어요`, "success");
      const isDone = look.settle(look.draft, character);
      setIsLookBuying(false);
      // 돌보기에서는 획득 장면이 캐릭터를 덮는다. 상점에서 산 것처럼 새로 입은 모습이 보이는 외형에 남는다.
      if (isDone && triedClothes.length === 0) backToCare();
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
      petSound.play("save");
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
      petSound.play("save");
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

  // 옷과 벽지는 칸마다 하나라서 같은 칸의 다른 것을 고르면 바꿔 담는다. 가구는 여러 개 놓는다.
  const togglePick = (id: string) => {
    setShopDone(undefined);
    setPicks(prev => {
      if (prev.includes(id)) return prev.filter(pick => pick !== id);
      const { slot } = splitItem(id);
      return [...prev.filter(pick => slot === "home" || splitItem(pick).slot !== slot), id];
    });
  };

  /** 상점에서 담은 방 상품까지 놓아 본 집 */
  const withPicks = (ids: string[]): IFurnishedHome => {
    const next = ids.reduce((home, id) => {
      const { slot, part } = splitItem(id);
      return isHomeSlot(slot) ? withHomeItem(home, slot, part) : home;
    }, savedHome);
    return knowsSpots ? next : inOldSpots(next);
  };
  const mineLook = pet.mine && { spec: withGender(sanitizeCharacter(pet.mine.character), pet.mine.gender), home: sanitizeHome(pet.mine.home) };
  // 서버가 담은 것을 한 번에 사고 입히거나 놓아서, 하나라도 실패하면 아무것도 사지 않는다.
  const buyPicks = async (gift: boolean) => {
    // 응답을 기다리는 동안 새로 담은 것은 남긴다.
    const dropSent = () => setPicks(prev => prev.filter(id => !picks.includes(id)));
    try {
      if (gift) {
        await checkout.mutateAsync({ ids: picks, gift: true });
        haptic("success");
        petSound.play("gift");
        setAcquired({ ids: picks, isGift: true, caption: `${partnerName}님에게 ${picks.length}개를 선물했어요`, key: Date.now() });
        dropSent();
        return true;
      }
      const clothes = picks.filter(id => !isHomeSlot(splitItem(id).slot));
      const homePicks = picks.filter(id => isHomeSlot(splitItem(id).slot));
      const bought = picks.filter(id => !owned.has(id));
      const result = await checkout.mutateAsync({
        ids: picks,
        character: clothes.length > 0 ? clothes.reduce(applyItem, saved) : undefined,
        ...(homePicks.length > 0 && homeOrderOf(withPicks(homePicks), knowsSpots)),
      });
      haptic("success");
      petSound.play(result.bought > 0 ? "acquire" : "save");
      const done = homePicks.length === 0 ? "입혔어요" : clothes.length === 0 ? "방에 놓았어요" : "꾸며 줬어요";
      if (result.bought > 0) {
        setAcquired({ ids: bought, isGift: false, caption: `${result.bought}개를 사서 ${done}`, key: Date.now() });
        say(pick(BOUGHT_LINES), AMBIENT_BUBBLE_MS);
      }
      setShopDone({ text: `${josa(picks.length === 1 ? itemLabelOf(picks[0]!) : `${picks.length}개`, "을", "를")} ${done}`, isHome: clothes.length === 0 });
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
  // 머리를 고르는 동안에는 덮고 있는 모자를 벗은 모습으로 보여 준다. 고른 외형에서 벗기는 것은 아니다.
  const isHatOff = mode === "dress" && showsHair && hidesHair(look.draft);
  const base = isHatOff ? withHairShown(look.draft) : mode === "dress" ? look.draft : pickedClothes.reduce(applyItem, saved);
  const home = isDecorating ? room.draft : withPicks(pickedHome);
  // 돌보기 화면에서는 기분에 따라 표정을 짓는다. 외형이나 집 꾸미기로 옮겨도 배고픔, 수면부족, 삐짐 표정은 그대로 둬서 갑자기 웃지 않게 한다.
  const shown = reaction
    ? { ...base, ...reaction.pose }
    : mode === "care"
      ? { ...base, ...(!partnerMood && isCollapsed(pet.stats) ? { collapsed: true } : moodFaceOf(pet.stats, partnerMood)) }
      : { ...base, ...bottomedGaugeOf(pet.stats)?.face };
  const ambientLine = useCareTalk(pet, {
    override: pickedHome.length > 0 || (mode === "shop" && shopDone?.isHome) ? "우와, 방이 예뻐졌다!" : isHatOff ? "모자는 잠깐 벗어 볼게!" : mode === "dress" || pickedClothes.length > 0 || (mode === "shop" && shopDone) ? "어때, 잘 어울려?" : mode === "shop" ? "뭐 사 줄 거야?" : undefined,
    // 처음 만난 인사를 이름 짓는 창 뒤에서 하고 지나가지 않게 기다린다.
    isBusy: !!(reaction || busyLine) || isNaming,
    canChat: isCare,
  });
  const bubble = reaction?.line ?? busyLine ?? ambientLine;
  const roomHeight = panel?.room;
  const playing = reaction && { action: reaction.info.action, count: reaction.count };

  return (
    <div className="contents" style={roomHeight ? ({ "--room": roomHeight } as CSSProperties) : undefined}>
      {/* 눕힌 화면에서는 외형과 상점이 오른쪽에 서서(PetSheet), 방을 남은 왼쪽에 둔다. */}
      <div className={cx("contents", isFitting && phase !== "opening" && "lying:absolute lying:inset-y-0 lying:right-80 lying:left-0 lying:block lying:[--room:100%]")}>
        <Room
          isWide={!isFitting}
          isCovered={isDecorating}
          isShrinking={phase === "opening"}
          isDockHidden={AWAY_SCENES.has(reaction?.info.scene)}
          topBar={
            isFitting ? (
              <>
                {backButton}
                {wallet}
              </>
            ) : (
              topBar
            )
          }
          fullView={fullView}
          rail={
            <CareRail
              pet={pet}
              tray={tray}
              onGo={onAskDiscard}
              onDecorate={goTo}
              onTour={() => {
                haptic("light");
                fullView.open();
              }}
              onOpenTasks={() => {
                haptic("selection");
                setIsTasksOpen(true);
              }}
              onOpenRecord={onOpenRecord}
            />
          }
          dock={
            <CareDock
              stats={stats}
              playing={playing}
              waitOf={waitOf}
              wanted={wanted}
              onCare={info => {
                setWanted(undefined);
                void care(info);
              }}
              tray={tray}
              onDrain={onDrain}
            />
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
          // 외형과 상점에서는 이름표가 입혀 본 모자를 덮어서 숨긴다.
          nameTag={pet.name && !isFitting ? <NameTag name={pet.name} /> : undefined}
          home={home}
          weatherOf="partner"
          label={pet.name ? `${partnerName}의 캐릭터 ${pet.name}` : `${partnerName}의 캐릭터`}
          bubble={bubble}
          reaction={reaction && { action: reaction.info.action, scene: reaction.info.scene, ms: reaction.info.ms, key: reaction.key }}
          gain={gain}
          tapLabel={`${partnerName} 쓰다듬기`}
          onTap={pat}
          onRub={pat}
          stats={stats}
          staysPut={mode === "dress" || mode === "shop"}
        />
      </div>

      {panel && phase !== "closed" && (
        <ModeFrame label={panel.label} phase={phase}>
          {panel.mode === "shop" ? (
            <ShopPanel
              myId={myId}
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
              // 획득 장면의 설명이 막대 위에 겹친다.
              done={acquired ? undefined : shopDone?.text}
              onToggle={togglePick}
              onBuy={buyPicks}
              onSee={() => {
                haptic("selection");
                changeMode("care");
                // 손짓을 알려 주는 말이 산 것을 두고 하는 말을 덮는다.
                hasHintedRef.current = true;
                say(pick(BOUGHT_LINES), AMBIENT_BUBBLE_MS);
              }}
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
          ) : (
            <section>
              <CharacterEditor
                key={gifted.join()}
                spec={look.draft}
                onChange={look.change}
                onHair={setShowsHair}
                canWear={canWear}
                priceOf={id => prices.get(id)}
                gifted={gifted}
                hasBackHair={pet.gender !== "male"}
                mineHeight={mineLook?.spec.height}
              />
              <DraftBar
                history={look}
                isSaving={isSaving}
                saveLabel={triedClothes.length > 0 ? "사서 입히기" : triedColors.length > 0 ? "색 열고 저장하기" : "저장하기"}
                cost={triedItems.reduce((sum, id) => sum + priceOf(id), 0)}
                onSave={() => (triedItems.length > 0 ? setIsLookBuying(true) : void save())}
              />
            </section>
          )}
        </ModeFrame>
      )}
      {homePhase !== "closed" && (
        <HomeEditor
          phase={homePhase}
          key={gifted.join()}
          history={room}
          knowsSpots={knowsSpots}
          canUse={canWear}
          gifted={gifted}
          isSaving={isSaving}
          openShop={pet.shop && openShop}
          onOurRoom={() => onAskDiscard(() => navigate("/gifts/pet/meet?at=ourRoom"))}
          onSave={() => void saveHome()}
          onClose={() => goTo("care")}
        />
      )}
      {acquired && <AcquiredSplash {...acquired} {...((acquired.isGift && mineLook) || { spec: saved, home: savedHome })} key={acquired.key} onClose={() => setAcquired(undefined)} />}
      {isLookBuying && triedItems.length > 0 && (
        <LookCheckoutModal
          clothes={triedClothes}
          colors={triedColors}
          spec={look.draft}
          home={savedHome}
          priceOf={priceOf}
          points={points}
          isBusy={isSaving}
          onConfirm={() => void save()}
          onOpenLevel={onOpenLevel}
          onClose={() => setIsLookBuying(false)}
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
      {isTasksOpen && <TaskSheet partnerName={partnerName} mateAt={pet.meet?.partnerAt} onGo={onAskDiscard} onCare={wantCare} onOpenGuide={onOpenGuide} onClose={() => setIsTasksOpen(false)} />}
    </div>
  );
};

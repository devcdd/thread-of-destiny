import { useMutation } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { navigate, setLeaveGuard } from "@/app/router";
import { daysCaptionOf, DEFAULT_CAPTION, frameTextOf, type ICaption } from "@/features/booth/caption";
import { moveItem } from "@/features/booth/clothesline";
import { loadPreviewFonts, loadTypefaces } from "@/features/booth/fonts";
import { drawFrame, FRAMES, type IFrame, type IFrameSlot, type IFrameTone, type TLayoutId } from "@/features/booth/frames";
import { filterEngine } from "@/features/booth/glFilter";
import { createSheetKeeper } from "@/features/booth/keeper";
import { clearBoothDraft, loadBoothDraft, loadSavedDraft, saveBoothDraft, type IFoundDraft } from "@/features/booth/draft";
import { jamDraftStartOf, jamSlotIdsOf, jamStartOf } from "@/features/booth/jam";
import { countOf, fillCells, firstLayoutOf, MAX_PICKS, otherLayoutsOf, type ILayoutChoice, type TCutCount } from "@/features/booth/layouts";
import { DEFAULT_FILTER, gradeOf, type IFilterChoice } from "@/features/booth/looks";
import { useDeleteBoothDraftMutation, useKeepBoothSheetMutation, usePostBoothToDiaryMutation, useSaveBoothDraftMutation, useSaveBoothImageMutation, useSaveJamDraftMutation } from "@/features/booth/mutations";
import { useBoothJams, useBoothPresets, useBoothSheets } from "@/features/booth/queries";
import { loadImage, photoToneOf, readLocalPhoto, releaseBoothImages, useGradedPhotos, type IBoothPhoto } from "@/features/booth/photos";
import { DEFAULT_PLACEMENT, panBy, upscaleOf, zoomTo, type IPlacement } from "@/features/booth/placement";
import { BOOTH_SHEET_PRICE } from "@/features/booth/price";
import { editStartOf, presetStartOf, recipeOf, reopenStepOf, withoutMissing, type IBoothRecipe, type IBoothStart, type TBoothStep } from "@/features/booth/recipe";
import { EXPORT_LONG_SIDE, renderSheet, type ISheet } from "@/features/booth/render";
import type { ISheetZoom } from "@/features/booth/sheetZoom";
import { useGifts } from "@/features/gifts/queries";
import { ApiError } from "@/shared/api/client";
import type { IMe } from "@/shared/api/types";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import { useLeaveConfirm } from "@/shared/hooks/useLeaveConfirm";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { hasPremiumLevel } from "@/shared/lib/premium";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { useToast } from "@/shared/ui/Toast";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { LoadState } from "@/shared/ui/LoadState";
import { Button, usePinnedScreen } from "@/shared/ui/ui";
import { BoothPriceModal } from "./BoothPriceModal";
import { DoneStep } from "./DoneStep";
import { FilterStep } from "./FilterStep";
import { FrameStep } from "./FrameStep";
import { GatherStep } from "./GatherStep";
import { LayoutStep } from "./LayoutStep";
import { PlaceStep } from "./PlaceStep";
import { Sheet } from "./Sheet";

type TStep = TBoothStep;

const STEPS: { id: TStep; title: string }[] = [
  { id: "gather", title: "사진 담기" },
  { id: "layout", title: "모양 고르기" },
  { id: "place", title: "자리 맞추기" },
  { id: "filter", title: "필터 고르기" },
  { id: "frame", title: "프레임 꾸미기" },
  { id: "done", title: "완성" },
];

const goBack = goBackOr("/gifts/booth");

const SOLID = FRAMES.find(frame => frame.id === "solid") ?? FRAMES[0]!;

/** 보정을 다시 칠하는 미리보기의 긴 변. 휴대폰 화면 폭의 3배 해상도에서 2배쯤 키워도 흐리지 않다 */
const PREVIEW_SIDE = 1000;

/** 꾸미기 시작할 때 본 같이 찍기 */
interface IJamBase {
  slots: string[];
  /** 그때 있던 임시 저장의 savedAt */
  savedAt?: string;
}

/** 슬라이더를 끄는 동안 사진을 매번 다시 칠하지 않게 손을 멈춘 뒤의 값만 넘긴다 */
const useSettled = <T,>(value: T, ms: number) => {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
};

const replaceAt = <T,>(list: T[], index: number, value: T) => list.map((each, i) => (i === index ? value : each));

const swapAt = <T,>(list: T[], a: number, b: number) => list.map((each, i) => (i === a ? list[b]! : i === b ? list[a]! : each));

/**
 * 인생네컷처럼 사진을 골라 프레임에 넣어 한 장으로 만드는 화면. 사진 담기, 배열, 자리 맞추기, 필터, 프레임, 완성 순서로 간다.
 * 머리의 뒤로 가기는 앞 단계로 돌아가고, 첫 단계에서는 화면을 나간다. 그 뒤 단계에서는 나가기 버튼으로 바로 나간다.
 * 나갈 때 담은 사진이 있으면 임시 저장할지 묻는다. 혼자 만들던 것은 이 기기에, 같이 찍기는 서버에 남겨 두 사람이 이어서 꾸민다. 완성한 네컷은 바로 보관함에 넣는다.
 * 보관함에 새 네컷이 생기는 완성은 실타래가 들어서, 모자라면 완성하지 않고 알린다. 저장하기와 끄적끄적에 올리기도 보관함에 넣은 뒤에 한다.
 * start를 주면 그 상태에서 시작하고, seed를 주면 첫 완성이 보관함의 그 네컷을 바꾼다. jam을 주면 보관함에 넣을 때 그 같이 찍기를 닫는다.
 * jamBase는 꾸미기 시작할 때 본 그 같이 찍기고, savedId는 이어 만드는 임시 저장이다.
 * isPreset이면 start는 저장한 세팅이라, 배열을 직접 바꾸기 전까지 사진을 더 담아도 세팅의 배열을 지킨다
 */
const BoothEditor = ({ me, start, seed, jam, jamBase, savedId, isPreset = false }: { me: IMe; start?: IBoothStart; seed?: string; jam?: string; jamBase?: IJamBase; savedId?: string; isPreset?: boolean }) => {
  const toast = useToast();
  const [step, setStep] = useState<TStep>(start?.step ?? "gather");
  const [picks, setPicks] = useState<IBoothPhoto[]>(start?.picks ?? []);
  // 사진을 읽는 동안 담은 사진이 바뀔 수 있어서, 다 읽은 뒤 남은 자리를 셀 때 최신 값을 본다.
  const picksRef = useLatestRef(picks);
  const [localPhotos, setLocalPhotos] = useState<IBoothPhoto[]>(start?.localPhotos ?? []);
  const [isReading, setIsReading] = useState(false);
  const [count, setCount] = useState<TCutCount>(start ? countOf(start.layout) : 4);
  const [layout, setLayout] = useState<TLayoutId>(start?.layout ?? "s4");
  const [presetLayout, setPresetLayout] = useState(isPreset ? start?.layout : undefined);
  const [cells, setCells] = useState<(IBoothPhoto | null)[]>(start?.cells ?? []);
  const [places, setPlaces] = useState<IPlacement[]>(start?.places ?? []);
  const [selected, setSelected] = useState(0);
  const [isSwapping, setIsSwapping] = useState(false);
  const [filter, setFilter] = useState<IFilterChoice>(start?.filter ?? DEFAULT_FILTER);
  const [frameId, setFrameId] = useState(start?.frameId ?? SOLID.id);
  const [tone, setTone] = useState(start?.tone ?? 0);
  const [caption, setCaption] = useState<ICaption>(start?.caption ?? DEFAULT_CAPTION);
  const [photoTones, setPhotoTones] = useState<IFrameTone[]>([]);
  const [isKept, setIsKept] = useState(false);
  const print = useMutation({ mutationFn: renderSheet });
  const save = useSaveBoothImageMutation();
  const post = usePostBoothToDiaryMutation();
  const keep = useKeepBoothSheetMutation();
  const [isFinishing, setIsFinishing] = useState(false);
  const points = useGifts().data?.points;
  const [isShort, setIsShort] = useState(false);
  // 사진 담기로 돌아가거나 같은 사진으로 하나 더 만들면 startOver로 새 네컷이 되고, 앞 단계에서 고쳐 다시 완성한 것은 보관함의 그 네컷을 바꾼다.
  // 인화한 저장본마다 만든 방법. 보관함에 넣을 때 같이 보낸다.
  const recipesRef = useRef(new WeakMap<Blob, IBoothRecipe | undefined>());
  const [keeper] = useState(() => createSheetKeeper((blob, replaces) => keep.mutateAsync({ blob, replaces, recipe: recipesRef.current.get(blob), jam }), seed));
  const saveLocal = useSaveBoothDraftMutation(me.user.id);
  const saveShared = useSaveJamDraftMutation();
  const removeSaved = useDeleteBoothDraftMutation(me.user.id);
  // 보관함에 넣은 뒤 이어서 만드는 것은 새 네컷이라 임시 저장도 새로 남긴다.
  const savedIdRef = useRef(savedId);
  // 나가기로 정한 뒤에 저절로 남기면 지운 것이 되살아난다.
  const isLeavingRef = useRef(false);
  const isOverwritingRef = useRef(false);
  const uploadedRef = useRef(new Map<string, IBoothPhoto>());
  const saveForLater = async () => {
    // 완성한 것을 보관함에 넣는 중이면 끝나기를 기다리고, 들어갔으면 남길 것이 없다.
    const seedNow = await keeper.target();
    const { hasDraft: isLeft, state } = draftRef.current;
    if (!isLeft) return;
    const saveHere = async () => {
      await saveLocal.mutateAsync({ ...state, seed: seedNow, savedId: savedIdRef.current });
      toast("임시 저장했어요. 네컷 보관함에서 이어서 만들 수 있어요");
    };
    if (jam) {
      try {
        await saveShared.mutateAsync({ jam, state, slots: jamBase?.slots ?? [], base: jamBase?.savedAt, force: isOverwritingRef.current, uploaded: uploadedRef.current });
        void clearBoothDraft(me.user.id);
        toast("임시 저장했어요. 두 사람 모두 이어서 꾸밀 수 있어요");
      } catch (reason) {
        if (reason instanceof ApiError && reason.status === 409) isOverwritingRef.current = true;
        // 이미 완성했거나 그만둔 같이 찍기에는 남길 곳이 없어서 이 기기에 남긴다.
        if (!(reason instanceof ApiError && reason.status === 404)) throw reason;
        await saveHere();
      }
    } else await saveHere();
    isLeavingRef.current = true;
  };
  const [askLeave, leaveDialog] = useLeaveConfirm(picks.length > 0 && !isKept, {
    title: "만들던 네컷을 임시 저장할까요?",
    description: jam ? "임시 저장하면 두 사람 누구나 이어서 꾸밀 수 있어요. 저장하지 않으면 이번에 꾸민 것이 사라져요." : "임시 저장하면 이 기기의 네컷 보관함에서 이어서 만들 수 있어요. 저장하지 않으면 이번에 만든 것이 사라져요.",
    confirmLabel: "임시 저장",
    onSave: saveForLater,
    onDiscard: () => {
      isLeavingRef.current = true;
      void clearBoothDraft(me.user.id);
    },
  });

  useEffect(loadPreviewFonts, []);
  // 고른 글꼴로 이어 만들거나 다시 꾸미면 글꼴 단계 전에도 그 글꼴로 그려야 한다.
  useEffect(() => {
    if (caption.font.ko || caption.font.en) loadTypefaces();
  }, [caption.font.ko, caption.font.en]);
  // 가져온 사진은 기기 메모리에 들고 있는 주소라 화면을 떠날 때 놓아준다.
  const localUrlsRef = useRef(new Set((start?.localPhotos ?? []).map(photo => photo.src)));
  const isMountedRef = useRef(false);
  useEffect(() => {
    const urls = localUrlsRef.current;
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      releaseBoothImages();
      // 개발 모드의 StrictMode는 떠나지 않고도 정리를 한 번 불러서, 정말 떠났을 때만 놓아준다.
      setTimeout(() => !isMountedRef.current && urls.forEach(url => URL.revokeObjectURL(url)));
    };
  }, []);

  const [resultUrl, setResultUrl] = useState<string>();
  useEffect(() => {
    if (!print.data) return setResultUrl(undefined);
    const url = URL.createObjectURL(print.data);
    setResultUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [print.data]);

  // 다시 꾸미는 네컷은 처음 만든 날의 날짜와 함께한 날 수를 그대로 쓴다.
  const day = start?.day ?? me.today;
  const daysText = daysCaptionOf(me.couple?.startedOn, day);
  const text = frameTextOf({ mine: me.user.nickname, partner: me.partner?.nickname ?? "" }, day, caption, daysText);
  const frameOf = (base: IFrame): IFrame => (base.id === SOLID.id && photoTones.length > 0 ? { ...base, tones: [...base.tones, ...photoTones] } : base);
  const frame = frameOf(FRAMES.find(each => each.id === frameId) ?? SOLID);
  const safeTone = tone < frame.tones.length ? tone : 0;

  const filled = cells.filter((cell): cell is IBoothPhoto => cell !== null);
  const rest = picks.filter(pick => !cells.some(cell => cell?.key === pick.key));
  const ordered = [...filled, ...rest];
  const settledFilter = useSettled(filter, 160);
  const srcOf = useGradedPhotos(filled, gradeOf(settledFilter), PREVIEW_SIDE);
  const canFilter = useMemo(() => filterEngine() !== undefined, []);

  const cellKeys = filled.map(cell => cell.key).join(",");
  useEffect(() => {
    let isCurrent = true;
    const unique = [...new Map(filled.map(cell => [cell.key, cell])).values()].slice(0, 6);
    void Promise.all(unique.map((photo, i) => photoToneOf(photo, `${i + 1}번 사진 색`).catch(() => undefined))).then(
      tones => isCurrent && setPhotoTones(tones.filter((each): each is NonNullable<typeof each> => each !== undefined)),
    );
    return () => {
      isCurrent = false;
    };
    // 칸에 든 사진이 바뀔 때만 다시 뽑는다.
  }, [cellKeys]);

  const sheetOf = (next?: Partial<ISheet>): ISheet => ({
    frame,
    layout,
    tone: safeTone,
    text,
    cells: filled,
    places,
    grade: gradeOf(filter),
    ...next,
  });
  const keepSheet = (blob: Blob) => keeper.keep(blob, () => setIsKept(true));
  const printSheet = (sheet: ISheet) => {
    setIsKept(false);
    const recipe = recipeOf({ layout: sheet.layout, cells: sheet.cells, places: sheet.places, filter, frameId, tone: sheet.tone, caption, day });
    print.mutate(sheet, {
      onSuccess: blob => {
        recipesRef.current.set(blob, recipe);
        keepSheet(blob).catch(reason => toast(errorText(reason), "error"));
      },
    });
  };
  const startOver = () => {
    keeper.startOver();
    setIsKept(false);
  };
  // 실타래 수를 아직 못 받았으면 막지 않고 서버가 가리게 둔다.
  const canAfford = () => points === undefined || points >= BOOTH_SHEET_PRICE;
  const finishPrice = keeper.makesNew() ? BOOTH_SHEET_PRICE : 0;

  // 만들던 것을 기기에 남겨서 앱이 꺼져도 이어 만든다. 보관함에 넣으면 버릴 것이 없어서 지운다.
  const hasDraft = picks.length > 0 && !isKept;
  const draftRef = useLatestRef({ hasDraft, state: { step, picks, localPhotos, layout, cells, places, filter, frameId, tone, caption, day: start?.day } });
  const saveDraft = async () => {
    const seedNow = await keeper.target();
    // 바꿀 네컷을 기다리는 사이 보관함에 넣었으면 남기지 않는다.
    if (draftRef.current.hasDraft && !isLeavingRef.current) await saveBoothDraft(me.user.id, { ...draftRef.current.state, seed: seedNow, jam, savedId: savedIdRef.current });
  };
  useEffect(() => {
    if (!hasDraft) return;
    const timer = setTimeout(() => void saveDraft(), 500);
    return () => clearTimeout(timer);
  }, [hasDraft, step, picks, localPhotos, layout, cells, places, filter, frameId, tone, caption]);
  useEffect(() => {
    const flush = () => document.visibilityState === "hidden" && draftRef.current.hasDraft && void saveDraft();
    document.addEventListener("visibilitychange", flush);
    return () => document.removeEventListener("visibilitychange", flush);
  }, []);
  useEffect(() => {
    if (!isKept) return;
    void clearBoothDraft(me.user.id);
    if (savedIdRef.current) removeSaved.mutate(savedIdRef.current);
    savedIdRef.current = undefined;
  }, [isKept]);

  const stepIndex = STEPS.findIndex(each => each.id === step);
  const handleBack = () => {
    setIsSwapping(false);
    if (stepIndex > 1) setStep(STEPS[stepIndex - 1]!.id);
    else if (stepIndex === 1) {
      startOver();
      setStep("gather");
    } else askLeave(goBack);
  };

  const toggle = (photo: IBoothPhoto) => {
    if (picks.some(pick => pick.key === photo.key)) {
      setPicks(picks.filter(pick => pick.key !== photo.key));
      haptic("selection");
    } else if (picks.length < MAX_PICKS) {
      setPicks([...picks, photo]);
      haptic("selection");
    } else toast(`${MAX_PICKS}장까지 담을 수 있어요`, "warning");
  };

  const readFiles = async (files: File[]) => {
    setIsReading(true);
    const read: IBoothPhoto[] = [];
    let failure: unknown;
    for (const file of files) {
      try {
        read.push(await readLocalPhoto(file));
      } catch (reason) {
        failure = reason;
      }
    }
    setIsReading(false);
    if (failure) toast(errorText(failure), "error");
    if (read.length === 0) return;
    read.forEach(photo => localUrlsRef.current.add(photo.src));
    setLocalPhotos(old => [...read, ...old]);
    const room = MAX_PICKS - picksRef.current.length;
    setPicks(old => [...old, ...read].slice(0, MAX_PICKS));
    if (!failure && read.length > room) toast(room > 0 ? `${MAX_PICKS}장까지라 ${room}장만 담았어요. 나머지는 가져온 사진에 있어요` : `${MAX_PICKS}장을 다 담아서 가져온 사진에만 넣었어요`, "warning");
  };

  // 배열을 바꾸러 가거나 사진을 더 담고 와도 칸에 다시 든 사진은 맞춰 둔 자리와 크기, 반전을 그대로 쓴다.
  const placesFor = (nextCells: (IBoothPhoto | null)[]) => {
    const placed = new Map(cells.flatMap((cell, i) => (cell ? [[cell.key, places[i] ?? DEFAULT_PLACEMENT] as const] : [])));
    return nextCells.map(cell => (cell && placed.get(cell.key)) || DEFAULT_PLACEMENT);
  };

  const startPlacing = (nextLayout: TLayoutId) => {
    const nextCells = fillCells(nextLayout, ordered.length ? ordered : picks);
    setCells(nextCells);
    setPlaces(placesFor(nextCells));
    setSelected(0);
    setIsSwapping(false);
  };

  const gatherMore = () => {
    startOver();
    setPicks(ordered.length ? ordered : picks);
    setIsSwapping(false);
    setStep("gather");
  };

  const tapCell = (index: number) => {
    if (isSwapping && index !== selected) {
      setCells(swapAt(cells, selected, index));
      setPlaces(swapAt(places, selected, index));
      setIsSwapping(false);
      haptic("light");
    }
    setSelected(index);
  };

  const panCell = (index: number, dx: number, dy: number, slot: IFrameSlot) => {
    const photo = cells[index];
    if (!photo) return;
    setPlaces(old => replaceAt(old, index, panBy(slot, photo, old[index] ?? DEFAULT_PLACEMENT, dx, dy)));
  };

  const placeAt = (update: (place: IPlacement) => IPlacement, index = selected) => setPlaces(old => replaceAt(old, index, update(old[index] ?? DEFAULT_PLACEMENT)));

  const textKey = JSON.stringify(text);
  const slots = useMemo(
    () => {
      const drawn = drawFrame(frame, layout, { tone: safeTone, text, uid: "u" });
      return { list: drawn.slots, exportScale: EXPORT_LONG_SIDE / Math.max(drawn.w, drawn.h), isGray: drawn.photo === "gray" };
    },
    // text는 매번 새 객체라 내용으로 만든 열쇠만 본다.
    [frame, layout, safeTone, textKey],
  );
  const selectedPhoto = cells[selected];
  const selectedSlot = slots.list[selected];
  const upscale = selectedPhoto && selectedSlot ? upscaleOf(selectedSlot, selectedPhoto, places[selected] ?? DEFAULT_PLACEMENT, slots.exportScale) : 1;

  const mainSheet = (isEditable: boolean, zoom?: ISheetZoom) => (
    <Sheet
      frame={frame}
      layout={layout}
      tone={safeTone}
      text={text}
      cells={cells}
      places={places}
      srcOf={srcOf}
      showsHoles
      zoom={zoom}
      selected={isEditable ? selected : undefined}
      onCellTap={isEditable ? tapCell : undefined}
      onCellPan={isEditable ? panCell : undefined}
      onCellZoom={isEditable ? (index, zoom) => placeAt(place => zoomTo(place, zoom), index) : undefined}
      onCellReset={
        isEditable
          ? index => {
              placeAt(place => ({ ...DEFAULT_PLACEMENT, flip: place.flip }), index);
              haptic("light");
            }
          : undefined
      }
      className="drop-shadow-[0_6px_18px_rgba(45,43,40,0.16)]"
    />
  );

  const again = (choice: ILayoutChoice) => {
    if (!canAfford()) return setIsShort(true);
    const nextCells = fillCells(choice.id, ordered);
    const nextPlaces = placesFor(nextCells);
    setLayout(choice.id);
    setCount(choice.count);
    setCells(nextCells);
    setPlaces(nextPlaces);
    keeper.startOver();
    printSheet(sheetOf({ layout: choice.id, cells: nextCells.filter((cell): cell is IBoothPhoto => cell !== null), places: nextPlaces }));
  };

  const saveResult = () => {
    const blob = print.data;
    if (!blob) return;
    save.mutate({ blob, keep: () => keepSheet(blob) }, {
      onSuccess: message => {
        setIsKept(true);
        if (message) toast(message);
      },
      onError: reason => toast(errorText(reason), "error"),
    });
  };

  const postResult = () => {
    const blob = print.data;
    if (!blob) return;
    post.mutate(
      { blob, day: me.today, isSuper: hasPremiumLevel(me.user, "super"), keep: () => keepSheet(blob) },
      {
        onSuccess: () => {
          setIsKept(true);
          // 다 올린 네컷은 버릴 것이 없어서, 끄적끄적으로 옮기기 전에 묻지 않게 먼저 푼다.
          setLeaveGuard(undefined);
          toast("오늘 끄적끄적에 사진을 올렸어요");
          navigate(`/?day=${me.today}&write=1`);
        },
        onError: reason => toast(errorText(reason), "error"),
      },
    );
  };

  const finish = () => {
    if (!print.data) return;
    setIsFinishing(true);
    keepSheet(print.data).then(
      () => {
        // 보관함에 넣어서 버릴 것이 없으니, 나가기 전에 묻지 않게 먼저 푼다.
        setLeaveGuard(undefined);
        goBack();
      },
      reason => {
        setIsFinishing(false);
        toast(errorText(reason), "error");
      },
    );
  };

  return (
    <main className="fixed inset-x-0 top-0 flex h-[calc(100dvh-var(--kb,0px))] flex-col bg-paper pt-[max(0.75rem,env(safe-area-inset-top))]">
      <PageHeader
        end={
          step === "done" ? (
            <Button variant="primary" disabled={!print.data || print.isPending || isFinishing} onClick={finish}>
              {isFinishing ? "넣는 중" : "완료"}
            </Button>
          ) : step === "gather" ? undefined : (
            <>
              {step === "place" && (
                <Button variant="ghost" size="sm" onClick={() => setStep("layout")}>
                  모양 바꾸기
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={() => askLeave(goBack)}>
                나가기
              </Button>
            </>
          )
        }
      >
        <BackTitle title={STEPS[stepIndex]!.title} onBack={handleBack} />
        <span className="shrink-0 text-[0.85rem] text-muted tabular-nums" aria-label={`${STEPS.length}단계 중 ${stepIndex + 1}단계`}>
          {stepIndex + 1}/{STEPS.length}
        </span>
      </PageHeader>
      {step === "gather" && (
        <GatherStep
          picks={picks}
          localPhotos={localPhotos}
          isReading={isReading}
          onToggle={toggle}
          onReorder={(from, to) => setPicks(old => moveItem(old, from, to))}
          onRemove={index => setPicks(old => old.filter((_, i) => i !== index))}
          onFiles={files => void readFiles(files)}
          preset={presetLayout}
          onNext={reach => {
            setCount(reach);
            if (countOf(layout) !== reach) setLayout(firstLayoutOf(reach));
            setStep("layout");
          }}
        />
      )}
      {step === "layout" && (
        <LayoutStep
          picks={picks}
          count={count}
          layout={layout}
          frame={frame}
          tone={safeTone}
          text={text}
          onCount={(nextCount, nextLayout) => {
            setCount(nextCount);
            setLayout(nextLayout);
            setPresetLayout(undefined);
          }}
          onLayout={next => {
            setLayout(next);
            setPresetLayout(undefined);
          }}
          onMore={gatherMore}
          onNext={() => {
            startPlacing(layout);
            setStep("place");
          }}
        />
      )}
      {step === "place" && (
        <PlaceStep
          sheet={mainSheet(true)}
          cells={cells}
          places={places}
          rest={rest}
          selected={selected}
          upscale={upscale}
          isSwapping={isSwapping}
          onZoom={zoom => placeAt(place => zoomTo(place, zoom))}
          onFlip={() => placeAt(place => ({ ...place, flip: !place.flip }))}
          onSwapToggle={() => setIsSwapping(!isSwapping)}
          onTakeOut={() => {
            setCells(replaceAt(cells, selected, null));
            setPlaces(replaceAt(places, selected, DEFAULT_PLACEMENT));
          }}
          onUseRest={photo => {
            setCells(replaceAt(cells, selected, photo));
            setPlaces(replaceAt(places, selected, DEFAULT_PLACEMENT));
          }}
          onMore={gatherMore}
          onNext={() => setStep("filter")}
        />
      )}
      {step === "filter" && filled[0] && (
        <FilterStep
          pages={cells.flatMap((photo, index) => {
            const slot = slots.list[index];
            return photo && slot ? [{ index, photo, slot, place: places[index] ?? DEFAULT_PLACEMENT }] : [];
          })}
          selected={selected}
          isGray={slots.isGray}
          srcOf={srcOf}
          onSelect={setSelected}
          filter={filter}
          isAvailable={canFilter}
          onChange={setFilter}
          onNext={() => setStep("frame")}
        />
      )}
      {step === "frame" && (
        <FrameStep
          sheet={zoom => mainSheet(false, zoom)}
          frame={frame}
          tone={safeTone}
          layout={layout}
          text={text}
          cells={filled}
          places={places}
          srcOf={srcOf}
          caption={caption}
          daysText={daysText}
          frameOf={frameOf}
          onFrame={id => {
            setFrameId(id);
            setTone(0);
          }}
          onTone={setTone}
          onCaption={setCaption}
          price={finishPrice}
          onNext={() => {
            if (finishPrice > 0 && !canAfford()) return setIsShort(true);
            setStep("done");
            printSheet(sheetOf());
          }}
        />
      )}
      {step === "done" && (
        <DoneStep
          imageUrl={print.isPending ? undefined : resultUrl}
          error={print.isError ? errorText(print.error) : undefined}
          others={otherLayoutsOf(layout, ordered.length)}
          price={BOOTH_SHEET_PRICE}
          thumbOf={choice => (
            <Sheet
              frame={frame}
              layout={choice.id}
              tone={safeTone}
              text={text}
              cells={fillCells(choice.id, ordered)}
              srcOf={srcOf}
              max={choice.id === "s4" ? { w: 32, h: 96 } : { w: 64, h: 96 }}
            />
          )}
          isPosting={post.isPending}
          isSaving={save.isPending}
          onRetry={() => printSheet(sheetOf())}
          onAgain={again}
          onPost={postResult}
          onSave={saveResult}
        />
      )}
      {isShort && points !== undefined && <BoothPriceModal price={BOOTH_SHEET_PRICE} points={points} onClose={() => setIsShort(false)} />}
      {leaveDialog}
    </main>
  );
};

const photoExists = (photo: IBoothPhoto) => loadImage(photo.src).then(
  () => true,
  () => false,
);

/**
 * 네컷 만들기. editId를 주면 보관함의 그 네컷을 만든 방법으로 다시 꾸민다. 그사이 지운 사진은 칸을 비워 두고 연다.
 * 내가 만든 네컷은 고친 것으로 바꾸고, 상대가 만든 네컷은 그대로 두고 새로 넣는다. jamId를 주면 다 찬 같이 찍기를 칸 순서대로 꾸민다.
 * 같이 찍기에 임시 저장한 것이 있으면 거기서부터 잇는다. presetId를 주면 저장한 세팅으로 사진 담기부터 새로 만들고, draftId를 주면 이 기기에 임시 저장한 것을 이어 만든다. 다 없으면 기기에 남긴 만들던 것이 있는지 보고 이어 만들지 묻는다
 */
export const BoothPage = ({ me, editId, jamId, presetId, draftId }: { me: IMe; editId?: string; jamId?: string; presetId?: string; draftId?: string }) => {
  usePinnedScreen();
  const toast = useToast();
  const sheetsQuery = useBoothSheets();
  const jamsQuery = useBoothJams(Boolean(jamId));
  const presetsQuery = useBoothPresets(Boolean(presetId));
  const [jam, setJam] = useState<string>();
  const [jamBase, setJamBase] = useState<IJamBase>();
  const [savedId, setSavedId] = useState<string>();
  const sheet = editId ? sheetsQuery.data?.find(each => each.id === editId) : undefined;
  // undefined면 아직 정하는 중이고 null이면 처음부터 만든다.
  const [start, setStart] = useState<IBoothStart | null | undefined>(undefined);
  const [seed, setSeed] = useState<string>();
  const [draft, setDraft] = useState<IFoundDraft>();
  const isLoaded = Boolean(sheetsQuery.data);
  useEffect(() => {
    if (editId || jamId || presetId || draftId) return;
    let isCurrent = true;
    void loadBoothDraft(me.user.id).then(found => {
      if (!isCurrent) return;
      if (found) setDraft(found);
      else setStart(null);
    });
    return () => {
      isCurrent = false;
    };
  }, []);
  // 확인 창은 이어 만들기를 누른 뒤에도 onClose를 불러서, 무엇을 골랐는지 들고 있다가 닫힐 때 정한다.
  const isResumingRef = useRef(false);
  const resumeDraft = (found: IFoundDraft) => {
    setSeed(found.seed);
    setJam(found.jam);
    setSavedId(found.savedId);
    setStart(found.start);
    setDraft(undefined);
  };
  const dropDraft = (shouldForget: boolean) => {
    draft?.start.localPhotos?.forEach(photo => URL.revokeObjectURL(photo.src));
    if (shouldForget) void clearBoothDraft(me.user.id);
    setDraft(undefined);
    setStart(null);
  };
  useEffect(() => {
    if (!editId || start !== undefined || !isLoaded) return;
    const planned = sheet && editStartOf(sheet);
    if (!planned) {
      toast("다시 꾸밀 수 없는 네컷이라 새로 만들어요", "warning");
      setStart(null);
      return;
    }
    let isCurrent = true;
    void withoutMissing(planned, photoExists).then(({ start: ready, missing }) => {
      if (!isCurrent) return;
      if (missing > 0) toast(`지워진 사진 ${missing}장은 빼고 열었어요`, "warning");
      else if (sheet.authorId !== me.user.id) toast("상대가 만든 네컷은 그대로 두고 새로 넣어요");
      setSeed(sheet.authorId === me.user.id ? sheet.id : undefined);
      setStart(ready);
    });
    return () => {
      isCurrent = false;
    };
  }, [start, isLoaded]);

  useEffect(() => {
    if (!draftId || start !== undefined || !isLoaded) return;
    let isCurrent = true;
    void loadSavedDraft(me.user.id, draftId).then(async found => {
      if (!found) {
        if (!isCurrent) return;
        toast("이미 완성했거나 지운 임시 저장이라 새로 만들어요", "warning");
        setStart(null);
        return;
      }
      const { start: ready, missing } = await withoutMissing(found.start, photoExists);
      if (!isCurrent) {
        found.start.localPhotos?.forEach(photo => URL.revokeObjectURL(photo.src));
        return;
      }
      if (missing > 0) toast(`지워진 사진 ${missing}장은 빼고 열었어요`, "warning");
      setSavedId(draftId);
      // 바꿀 네컷을 그사이 지웠으면 새로 넣는 것이라 실타래가 드는 것을 미리 보여 준다.
      setSeed(sheetsQuery.data?.some(each => each.id === found.seed) ? found.seed : undefined);
      setStart({ ...ready, step: reopenStepOf(ready) });
    });
    return () => {
      isCurrent = false;
    };
  }, [start, isLoaded]);

  const jams = jamsQuery.data;
  useEffect(() => {
    if (!jamId || start !== undefined || !jams) return;
    const found = jams.find(each => each.id === jamId);
    const planned = found && jamStartOf(found);
    if (found && !planned) {
      navigate(`/gifts/booth/jam/${jamId}`, { replace: true });
      return;
    }
    if (!planned) toast("이미 완성했거나 그만둔 같이 찍기라 새로 만들어요", "warning");
    setJam(planned ? jamId : undefined);
    if (!found || !planned) return setStart(null);
    setJamBase({ slots: jamSlotIdsOf(found), savedAt: found.draft?.savedAt });
    const saved = jamDraftStartOf(found);
    if (!saved) return setStart(planned);
    let isCurrent = true;
    void withoutMissing(saved, photoExists).then(({ start: ready, missing }) => {
      if (!isCurrent) return;
      if (missing > 0) toast(`지워진 사진 ${missing}장은 빼고 열었어요`, "warning");
      setStart({ ...ready, step: reopenStepOf(ready) });
    });
    return () => {
      isCurrent = false;
    };
  }, [start, jams]);

  const presets = presetsQuery.data;
  useEffect(() => {
    if (!presetId || start !== undefined || !presets) return;
    const planned = presetStartOf(presets.find(each => each.id === presetId)?.style);
    if (!planned) toast("지운 세팅이라 처음부터 만들어요", "warning");
    setStart(planned ?? null);
  }, [start, presets]);

  if (start === undefined) {
    const waiting = editId || draftId ? sheetsQuery : jamId ? jamsQuery : presetId ? presetsQuery : undefined;
    return (
      <main className="fixed inset-x-0 top-0 flex h-dvh flex-col bg-paper pt-[max(0.75rem,env(safe-area-inset-top))]">
        <PageHeader>
          <BackTitle title={editId ? "다시 꾸미기" : jamId ? "같이 찍기" : "네컷 만들기"} onBack={goBack} />
        </PageHeader>
        {!waiting ? null : !waiting.data ? <LoadState query={waiting} /> : presetId ? null : <p className="py-16 text-center text-muted">사진을 불러오는 중이에요</p>}
        {draft && (
          <ConfirmDialog
            title="만들던 네컷이 있어요"
            description={`${draft.start.picks.length}장을 담아 둔 채로 멈췄어요. 이어서 만들까요?`}
            confirmLabel="이어 만들기"
            cancelLabel="새로 만들기"
            tone="neutral"
            onConfirm={() => {
              isResumingRef.current = true;
            }}
            onCancel={() => dropDraft(true)}
            onClose={() => (isResumingRef.current ? resumeDraft(draft) : dropDraft(false))}
          />
        )}
      </main>
    );
  }
  return <BoothEditor me={me} start={start ?? undefined} seed={seed} jam={jam} jamBase={jamBase} savedId={savedId} isPreset={Boolean(presetId && start)} />;
};

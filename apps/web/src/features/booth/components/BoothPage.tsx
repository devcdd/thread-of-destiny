import { useMutation } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { navigate, setLeaveGuard } from "@/app/router";
import { daysCaptionOf, DEFAULT_CAPTION, frameTextOf, type ICaption } from "@/features/booth/caption";
import { moveItem } from "@/features/booth/clothesline";
import { loadPreviewFonts } from "@/features/booth/fonts";
import { FRAMES, type IFrame, type IFrameSlot, type IFrameTone, type TLayoutId } from "@/features/booth/frames";
import { filterEngine } from "@/features/booth/glFilter";
import { countOf, fillCells, firstLayoutOf, MAX_PICKS, otherLayoutsOf, type ILayoutChoice, type TCutCount } from "@/features/booth/layouts";
import { DEFAULT_FILTER, gradeOf, type IFilterChoice } from "@/features/booth/looks";
import type { IBoothSheet } from "@/features/booth/api";
import { useKeepBoothSheetMutation, usePostBoothToDiaryMutation, useSaveBoothImageMutation } from "@/features/booth/mutations";
import { photoToneOf, readLocalPhoto, useGradedPhotos, type IBoothPhoto } from "@/features/booth/photos";
import { DEFAULT_PLACEMENT, panBy, zoomTo, type IPlacement } from "@/features/booth/placement";
import { renderSheet, type ISheet } from "@/features/booth/render";
import type { IMe } from "@/shared/api/types";
import { useLeaveConfirm } from "@/shared/hooks/useLeaveConfirm";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { hasPremiumLevel } from "@/shared/lib/premium";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { useToast } from "@/shared/ui/Toast";
import { Button, usePinnedScreen } from "@/shared/ui/ui";
import { DoneStep } from "./DoneStep";
import { FilterStep } from "./FilterStep";
import { FrameStep } from "./FrameStep";
import { GatherStep } from "./GatherStep";
import { LayoutStep } from "./LayoutStep";
import { PlaceStep } from "./PlaceStep";
import { Sheet } from "./Sheet";

type TStep = "gather" | "layout" | "place" | "filter" | "frame" | "done";

const STEPS: { id: TStep; title: string }[] = [
  { id: "gather", title: "사진 담기" },
  { id: "layout", title: "배열 고르기" },
  { id: "place", title: "자리 맞추기" },
  { id: "filter", title: "필터 고르기" },
  { id: "frame", title: "프레임 꾸미기" },
  { id: "done", title: "완성" },
];

const goBack = goBackOr("/gifts/booth");

const SOLID = FRAMES.find(frame => frame.id === "solid") ?? FRAMES[0]!;

/** 보정을 다시 칠하는 미리보기의 긴 변. 휴대폰 화면 폭의 3배 해상도에서 2배쯤 키워도 흐리지 않다 */
const PREVIEW_SIDE = 1000;

const LEAVE_TEXT = { title: "만들던 네컷을 버릴까요?", description: "이 화면을 나가면 담은 사진과 꾸민 것이 사라져요." };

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
 * 머리의 뒤로 가기는 앞 단계로 돌아가고, 첫 단계에서 담은 사진이 있으면 버릴지 묻고 나간다. 완성한 네컷은 바로 보관함에 넣는다
 */
export const BoothPage = ({ me }: { me: IMe }) => {
  usePinnedScreen();
  const toast = useToast();
  const [step, setStep] = useState<TStep>("gather");
  const [picks, setPicks] = useState<IBoothPhoto[]>([]);
  const [localPhotos, setLocalPhotos] = useState<IBoothPhoto[]>([]);
  const [isReading, setIsReading] = useState(false);
  const [count, setCount] = useState<TCutCount>(4);
  const [layout, setLayout] = useState<TLayoutId>("s4");
  const [cells, setCells] = useState<(IBoothPhoto | null)[]>([]);
  const [places, setPlaces] = useState<IPlacement[]>([]);
  const [selected, setSelected] = useState(0);
  const [isSwapping, setIsSwapping] = useState(false);
  const [filter, setFilter] = useState<IFilterChoice>(DEFAULT_FILTER);
  const [frameId, setFrameId] = useState(SOLID.id);
  const [tone, setTone] = useState(0);
  const [caption, setCaption] = useState<ICaption>(DEFAULT_CAPTION);
  const [photoTones, setPhotoTones] = useState<IFrameTone[]>([]);
  const [isKept, setIsKept] = useState(false);
  const print = useMutation({ mutationFn: renderSheet });
  const save = useSaveBoothImageMutation();
  const post = usePostBoothToDiaryMutation();
  const keep = useKeepBoothSheetMutation();
  const [isFinishing, setIsFinishing] = useState(false);
  // 지금 보이는 네컷을 보관함에 넣는 중이거나 넣은 것. 실패하면 비워서 완료나 저장을 누를 때 다시 넣는다.
  const keptRef = useRef<{ blob: Blob; promise: Promise<IBoothSheet> } | undefined>(undefined);
  // 다시 완성하면 바꿀 보관함의 네컷. 완성한 뒤 앞 단계로 돌아가 고친 것은 같은 네컷으로 보고, 사진 담기로 돌아가거나 같은 사진으로 하나 더 만들면 새로 넣는다.
  const replaceRef = useRef<string | undefined>(undefined);
  const [askLeave, leaveDialog] = useLeaveConfirm(picks.length > 0 && !isKept, undefined, LEAVE_TEXT);

  useEffect(loadPreviewFonts, []);
  // 가져온 사진은 기기 메모리에 들고 있는 주소라 화면을 떠날 때 놓아준다.
  const localUrlsRef = useRef(new Set<string>());
  useEffect(() => {
    const urls = localUrlsRef.current;
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, []);

  const [resultUrl, setResultUrl] = useState<string>();
  useEffect(() => {
    if (!print.data) return setResultUrl(undefined);
    const url = URL.createObjectURL(print.data);
    setResultUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [print.data]);

  const daysText = daysCaptionOf(me.couple?.startedOn, me.today);
  const text = frameTextOf({ mine: me.user.nickname, partner: me.partner?.nickname ?? "" }, me.today, caption, daysText);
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
  const keepSheet = (blob: Blob) => {
    if (keptRef.current?.blob === blob) return keptRef.current.promise;
    const promise = keep.mutateAsync({ blob, replaces: replaceRef.current });
    const entry = { blob, promise };
    keptRef.current = entry;
    promise.then(
      sheet => {
        if (keptRef.current !== entry) return;
        replaceRef.current = sheet.id;
        setIsKept(true);
      },
      () => {
        if (keptRef.current === entry) keptRef.current = undefined;
      },
    );
    return promise;
  };
  const printSheet = (sheet: ISheet) => {
    setIsKept(false);
    print.mutate(sheet, { onSuccess: blob => keepSheet(blob).catch(reason => toast(errorText(reason), "error")) });
  };
  const startOver = () => {
    replaceRef.current = undefined;
    setIsKept(false);
  };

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
    setPicks(old => [...old, ...read].slice(0, MAX_PICKS));
  };

  const startPlacing = (nextLayout: TLayoutId) => {
    const nextCells = fillCells(nextLayout, ordered.length ? ordered : picks);
    setCells(nextCells);
    setPlaces(nextCells.map(() => DEFAULT_PLACEMENT));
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

  const placeAt = (update: (place: IPlacement) => IPlacement) => setPlaces(old => replaceAt(old, selected, update(old[selected] ?? DEFAULT_PLACEMENT)));

  const mainSheet = (isEditable: boolean) => (
    <Sheet
      frame={frame}
      layout={layout}
      tone={safeTone}
      text={text}
      cells={cells}
      places={places}
      srcOf={srcOf}
      showsHoles
      selected={isEditable ? selected : undefined}
      onCellTap={isEditable ? tapCell : undefined}
      onCellPan={isEditable ? panCell : undefined}
      className="drop-shadow-[0_6px_18px_rgba(45,43,40,0.16)]"
    />
  );

  const again = (choice: ILayoutChoice) => {
    const nextCells = fillCells(choice.id, ordered);
    const nextPlaces = nextCells.map(() => DEFAULT_PLACEMENT);
    setLayout(choice.id);
    setCount(choice.count);
    setCells(nextCells);
    setPlaces(nextPlaces);
    replaceRef.current = undefined;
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
    if (!print.data) return;
    post.mutate(
      { blob: print.data, day: me.today, isSuper: hasPremiumLevel(me.user, "super") },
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
          step === "place" ? (
            <Button variant="ghost" size="sm" onClick={() => setStep("layout")}>
              배열 바꾸기
            </Button>
          ) : step === "done" ? (
            <Button variant="primary" disabled={!print.data || print.isPending || isFinishing} onClick={finish}>
              {isFinishing ? "넣는 중" : "완료"}
            </Button>
          ) : undefined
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
          onFiles={files => void readFiles(files)}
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
          }}
          onLayout={setLayout}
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
          sheet={mainSheet(false)}
          sample={filled[Math.min(selected, filled.length - 1)] ?? filled[0]}
          filter={filter}
          isAvailable={canFilter}
          onChange={setFilter}
          onNext={() => setStep("frame")}
        />
      )}
      {step === "frame" && (
        <FrameStep
          sheet={mainSheet(false)}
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
          onNext={() => {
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
      {leaveDialog}
    </main>
  );
};

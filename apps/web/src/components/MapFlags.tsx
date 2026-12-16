import { useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { FLAG_MARKS, type IMapFlag, type IPlace, type TFlagMark, type TPlantFlag } from "../api";
import { PALETTE, PALETTE_NAMES } from "../colors";
import { haptic } from "../haptics";
import { continueHeading } from "../heading";
import type { IKakaoMap, IKakaoMaps } from "../kakaoMap";
import type { TNudge } from "../mapPairs";
import { navigate } from "../router";
import { ConfirmDialog } from "./ConfirmDialog";
import { LinkedNote } from "./LinkedNote";
import { BucketIcon } from "./decide/BucketIcon";
import { FoodBookIcon } from "./foods/FoodBookIcon";
import type { ILatLng } from "../api";
import { FLAG_MARK_ICONS, FlagMark, MyLocationDot } from "./mapMarkers";
import { PlacePreview } from "./PlacePreview";
import { PlaceSearch, type IPlaceSearchMemo, type IPlaceSearchProps } from "./PlaceSearch";
import { FlagIcon, SneakerIcon, VisitedMarkIcon, type TIcon } from "./TravelIcons";
import type { TFoodEatenFilter } from "../foods";
import { Button, CheckIcon, CloseIcon, cx, Modal } from "./ui";

// 서버 server/map_flags.go의 flagNameMaxRunes와 같아야 한다.
const FLAG_NAME_MAX = 40;
// 서버 map_flags.go의 flagMemoMaxRunes와 같아야 한다.
const FLAG_MEMO_MAX = 200;
const MEMO_FIELD = "w-full resize-none rounded-xl border border-line bg-card px-3 py-2 text-[0.9rem] leading-snug outline-none placeholder:text-muted/70 focus:border-ink/40";

/** 지도에 겹쳐 띄울 것. travel은 상대방 찾아가기, flag는 깃발 꽂기, food는 장소를 붙인 먹도감 음식이다 */
export type TMapLayer = "travel" | "flag" | "food";

export const MAP_LAYERS: readonly TMapLayer[] = ["travel", "flag", "food"];

export type TMapLayers = Record<TMapLayer, boolean>;

const errorText = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));

const LAYERS: { id: TMapLayer; label: string }[] = [
  { id: "travel", label: "상대방 찾아가기" },
  { id: "flag", label: "깃발 꽂기" },
  { id: "food", label: "먹도감" },
];

const LAYER_ICONS: Record<TMapLayer, TIcon> = { travel: SneakerIcon, flag: FlagIcon, food: FoodBookIcon };

const CheckBox = ({ isOn }: { isOn: boolean }) => (
  <span aria-hidden className={cx("flex size-5 shrink-0 items-center justify-center rounded-md border-2", isOn ? "border-ink bg-ink text-card" : "border-line")}>
    {isOn && <CheckIcon className="size-3.5" />}
  </span>
);

const ChevronDownIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 12 12" aria-hidden className={className}>
    <path d="M3 4.5 6 7.5l3-3" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const POPOVER_CLASS = "w-48 rounded-2xl bg-card p-1.5 text-ink shadow-[0_4px_16px_rgb(0_0_0/0.25)]";
// 아이콘 선이 검정이라 어두운 테마에서도 보이게 밝은 바탕을 깐다.
const ROUND_BUTTON_CLASS = "relative size-12 rounded-full bg-[#fff6ec] shadow-[0_2px_8px_rgb(0_0_0/0.25)] active:opacity-60";

export interface ILayerFilterOption {
  id: string;
  Icon: TIcon;
  label: string;
  count: number;
}

/** 레이어 한 줄 밑에 펼쳐 고르는 거르기. 고른 것 중 하나라도 맞는 것만 보여 주고, 아무것도 안 골랐으면 모두 보여 준다 */
export interface ILayerFilter {
  options: readonly ILayerFilterOption[];
  picked: readonly string[];
  onToggle: (id: string) => void;
  onClear: () => void;
}

/**
 * 지도 오른쪽 위의 동그란 버튼. 안에 찾아가기, 깃발, 먹도감 아이콘을 작게 박아 두고, 누르면 아래로 팝오버를 펼쳐 하나씩 켜고 끈다.
 * 거르기가 있는 줄은 오른쪽 화살표로 그 밑을 펼쳐 고른다. 여러 개 켜면 겹쳐 본다. 실이 없으면 찾아가기는 빼고 보여 준다
 */
export const MapLayerToggle = ({
  layers,
  shown,
  filters,
  onToggle,
}: {
  layers: TMapLayers;
  shown: readonly TMapLayer[];
  filters: Partial<Record<TMapLayer, ILayerFilter>>;
  onToggle: (layer: TMapLayer) => void;
}) => {
  const [isOpen, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<readonly TMapLayer[]>([]);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, isOpen, () => setOpen(false));
  const items = LAYERS.filter(({ id }) => shown.includes(id));
  const onLabels = items.filter(({ id }) => layers[id]).map(({ label }) => label);
  const isFiltering = (id: TMapLayer) => layers[id] && (filters[id]?.picked.length ?? 0) > 0;
  const hasFilterRow = items.some(({ id }) => filters[id]);
  const open = () => {
    // 거르는 중인 줄은 펼친 채로 열어서 무엇으로 거르는지 바로 보이게 한다.
    setExpanded(items.filter(({ id }) => isFiltering(id)).map(({ id }) => id));
    setOpen(true);
  };
  return (
    <div ref={ref} data-map-block className="absolute top-[max(0.75rem,env(safe-area-inset-top))] right-3 z-20 flex flex-col items-end gap-2">
      <button
        type="button"
        aria-label={`지도에 보일 것, ${onLabels.join(", ")} 켜짐${items.some(({ id }) => isFiltering(id)) ? ", 거르는 중" : ""}`}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={() => (isOpen ? setOpen(false) : open())}
        className={cx(ROUND_BUTTON_CLASS, "flex items-center justify-center", items.some(({ id }) => isFiltering(id)) && "ring-2 ring-[#2d2b28] ring-inset")}
      >
        {/* 셋이면 위에 둘, 아래에 하나로 놓인다. 꺼 둔 것은 흐리게 둬서 닫혀 있어도 무엇을 보는지 보인다. */}
        <span className="flex w-[38px] flex-wrap justify-center">
          {items.map(({ id }) => {
            const Icon = LAYER_ICONS[id];
            return <Icon key={id} className={cx("size-[19px]", !layers[id] && "opacity-35")} />;
          })}
        </span>
      </button>
      {isOpen && (
        <div role="dialog" aria-label="지도에 보일 것" className={cx(POPOVER_CLASS, "w-60 origin-top-right animate-[popover-in_180ms_ease-out] motion-reduce:animate-none")}>
          {items.map(({ id, label }) => {
            const Icon = LAYER_ICONS[id];
            const filter = filters[id];
            const isExpanded = filter !== undefined && expanded.includes(id);
            return (
              <div key={id}>
                <div className={cx("flex items-center rounded-xl", layers[id] && "bg-paper")}>
                  <button
                    type="button"
                    aria-pressed={layers[id]}
                    onClick={() => onToggle(id)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 py-1.5 pl-2 text-left text-[0.9rem] font-bold active:opacity-60"
                  >
                    <Icon className="size-6 shrink-0" />
                    <span className="min-w-0 flex-1">{label}</span>
                    <CheckBox isOn={layers[id]} />
                  </button>
                  {filter ? (
                    <button
                      type="button"
                      aria-label={`${label} 거르기`}
                      aria-expanded={isExpanded}
                      onClick={() => setExpanded(previous => (previous.includes(id) ? previous.filter(other => other !== id) : [...previous, id]))}
                      className="relative mx-1 flex size-8 shrink-0 items-center justify-center rounded-full text-muted active:bg-line"
                    >
                      <ChevronDownIcon className={cx("size-3.5 transition-transform duration-200 motion-reduce:transition-none", isExpanded && "rotate-180")} />
                      {isFiltering(id) && <span aria-hidden className="absolute top-1 right-1 size-2 rounded-full bg-[#2d2b28]" />}
                    </button>
                  ) : (
                    hasFilterRow && <span aria-hidden className="mx-1 size-8 shrink-0" />
                  )}
                </div>
                {filter && (
                  // 높이를 grid 줄로 0에서 내용만큼 늘려서, 높이를 몰라도 펼치는 모습이 부드럽다.
                  <div
                    inert={!isExpanded}
                    className={cx("grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none", isExpanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}
                  >
                    <div className="overflow-hidden">
                      <div className="flex flex-col py-1 pl-6">
                        {filter.options.map(option => {
                          const isPicked = filter.picked.includes(option.id);
                          return (
                            <button
                              key={option.id}
                              type="button"
                              aria-pressed={isPicked}
                              onClick={() => {
                                filter.onToggle(option.id);
                                // 꺼 둔 레이어를 거르면 거른 결과가 보이게 켠다.
                                if (!layers[id]) onToggle(id);
                              }}
                              className="flex items-center gap-2 rounded-lg px-2 py-1 text-left text-[0.85rem] font-bold active:opacity-60"
                            >
                              <option.Icon className="size-4 shrink-0" />
                              <span className="min-w-0 flex-1">{option.label}</span>
                              <span className="text-[0.8rem] font-normal text-muted tabular-nums">{option.count}</span>
                              <span aria-hidden className="flex size-5 shrink-0 items-center justify-center">
                                {isPicked && <CheckIcon className="size-4" />}
                              </span>
                            </button>
                          );
                        })}
                        {filter.picked.length > 0 && (
                          <button type="button" onClick={filter.onClear} className="rounded-lg px-2 py-1 text-left text-[0.8rem] text-muted active:opacity-60">
                            모두 보기
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

// 갔던 곳은 먹도감의 같이 먹은 음식처럼 초록 테두리로 칠한다(mapMarkers의 FlagMark와 같다).
const VISITED_RING = "border-2 border-[#4a9a52] bg-[#dcefd6]";

export const FOOD_EATEN_LABELS: Record<TFoodEatenFilter, string> = { eaten: "먹은 것", uneaten: "안 먹은 것" };

// 지도의 먹도감 마커처럼 먹은 것은 초록 체크로, 안 먹은 것은 점선 동그라미로 그린다.
const UneatenMarkIcon: TIcon = ({ className }) => <span aria-hidden className={cx("block rounded-full border-2 border-dashed border-ink/40 bg-[#fff6ec]", className)} />;

export const FOOD_EATEN_ICONS: Record<TFoodEatenFilter, TIcon> = { eaten: VisitedMarkIcon, uneaten: UneatenMarkIcon };

export const FLAG_MARK_LABELS: Record<TFlagMark, string> = { visited: "갔던 곳", star: "가보고 싶은 곳", heart: "좋았던 곳" };

/** 고른 표시 중 하나라도 단 깃발만 남긴다. 아무것도 안 골랐으면 모두 둔다 */
export const matchesFlagFilter = (flag: IMapFlag, filter: readonly TFlagMark[]) => filter.length === 0 || filter.some(mark => flag.marks?.includes(mark));

/** 열려 있는 동안 ref 바깥을 누르면 닫는다 */
export const useDismiss = (ref: RefObject<HTMLElement | null>, isOpen: boolean, onClose: () => void) => {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!isOpen) return;
    const dismiss = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) closeRef.current();
    };
    document.addEventListener("pointerdown", dismiss, true);
    return () => document.removeEventListener("pointerdown", dismiss, true);
  }, [ref, isOpen]);
};

/** 카카오 JavaScript 지도 위의 깃발. 누르면 이름을 띄우거나 감춘다 */
export const FlagMarker = ({
  maps,
  map,
  flag,
  color,
  isSelected,
  nudge,
  onPress,
}: {
  maps: IKakaoMaps;
  map: IKakaoMap;
  flag: IMapFlag;
  color: string;
  isSelected: boolean;
  /** 같은 자리의 먹도감과 묶였을 때 비켜 놓는 거리(px) */
  nudge: TNudge | undefined;
  onPress: (flag: IMapFlag) => void;
}) => {
  const [holder] = useState(() => document.createElement("div"));
  const { lat, lng } = flag;
  useEffect(() => {
    // 이름을 띄운 깃발은 다른 깃발에 가리지 않게 올린다. 그래도 두 사람 사진과 가는 수단보다는 밑이다.
    const overlay = new maps.CustomOverlay({ map, position: new maps.LatLng(lat, lng), content: holder, xAnchor: 0.5, yAnchor: 0.5, zIndex: isSelected ? 1 : 0, clickable: true });
    return () => overlay.setMap(null);
  }, [maps, map, holder, lat, lng, isSelected]);
  return createPortal(
    <button
      type="button"
      aria-label={`${flag.name} 깃발`}
      aria-pressed={isSelected}
      onClick={() => onPress(flag)}
      className="block active:opacity-60"
      style={nudge && { transform: `translate(${nudge.x}px, ${nudge.y}px)` }}
    >
      <FlagMark name={flag.name} color={color} marks={flag.marks} hasBucket={Boolean(flag.bucket)} isSelected={isSelected} isPaired={nudge !== undefined} />
    </button>,
    holder,
  );
};

/** 깃발을 누르면 지도 아래쪽에 뜨는 카드. 이름을 눌러 고치고, 색을 고르거나 뽑는다 */
export const FlagCard = ({
  flag,
  color,
  onColor,
  onRename,
  onMemo,
  onMarks,
  onRemove,
  onClose,
}: {
  flag: IMapFlag;
  /** 지금 그려지는 색. 고른 색이 없으면 꽂은 사람의 색이다 */
  color: string;
  /** 색을 바꾼다. 실패하면 던져서 카드가 이유를 보여 주게 한다 */
  onColor: (flag: IMapFlag, color: string) => Promise<void>;
  /** 이름을 고친다. 실패하면 던져서 카드가 이유를 보여 주게 한다 */
  onRename: (flag: IMapFlag, name: string) => Promise<void>;
  /** 메모를 고친다. 빈 문자열이면 지운다. 실패하면 던진다 */
  onMemo: (flag: IMapFlag, memo: string) => Promise<void>;
  /** 단 표시를 통째로 바꾼다. 실패하면 던진다 */
  onMarks: (flag: IMapFlag, marks: TFlagMark[]) => Promise<void>;
  onRemove: (flag: IMapFlag) => Promise<void>;
  onClose: () => void;
}) => {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [isRemoving, setRemoving] = useState(false);
  // 고치는 중인 이름. undefined면 이름을 글자로 보여 준다.
  const [draftName, setDraftName] = useState<string>();
  // 고치는 중인 메모. undefined면 메모를 글자로 보여 준다.
  const [draftMemo, setDraftMemo] = useState<string>();
  const memo = flag.memo ?? "";
  const run = async (task: () => Promise<void>) => {
    setIsBusy(true);
    setError(undefined);
    try {
      await task();
      haptic("light");
    } catch (reason) {
      haptic("error");
      setError(errorText(reason));
    } finally {
      setIsBusy(false);
    }
  };
  const pick = (next: string) => {
    if (next !== color) void run(() => onColor(flag, next));
  };
  const marks = flag.marks ?? [];
  const toggleMark = (mark: TFlagMark) => {
    const next = marks.includes(mark) ? marks.filter(candidate => candidate !== mark) : FLAG_MARKS.filter(candidate => candidate === mark || marks.includes(candidate));
    void run(() => onMarks(flag, next));
  };
  const saveName = () => {
    const name = draftName?.trim();
    if (!name || name === flag.name) {
      setDraftName(undefined);
      return;
    }
    void run(async () => {
      await onRename(flag, name);
      setDraftName(undefined);
    });
  };
  const saveMemo = () => {
    const next = draftMemo?.trim() ?? "";
    if (next === memo) {
      setDraftMemo(undefined);
      return;
    }
    void run(async () => {
      await onMemo(flag, next);
      setDraftMemo(undefined);
    });
  };
  return (
    <>
      <section
        data-map-block
        aria-label={`${flag.name} 깃발`}
        className="absolute right-3 bottom-[4.25rem] z-10 w-[min(19rem,calc(100%-1.5rem))] rounded-2xl bg-card p-3 text-ink shadow-[0_4px_16px_rgb(0_0_0/0.25)]"
      >
        <div className="flex items-start gap-2.5">
          {/* 아이콘 선이 검정이라 어두운 테마의 카드 위에서도 보이게 밝은 바탕을 깐다. */}
          <span className={cx("flex size-10 shrink-0 items-center justify-center rounded-full", marks.includes("visited") ? VISITED_RING : "bg-[#fff6ec]")}>
            <FlagIcon color={color} className="size-7" />
          </span>
          <span className="min-w-0 flex-1 pt-0.5 leading-tight">
            {draftName === undefined ? (
              <button
                type="button"
                aria-label={`${flag.name} 이름 고치기`}
                onClick={() => {
                  setError(undefined);
                  setDraftName(flag.name);
                }}
                // 눌러서 고칠 수 있는 이름인 것을 점선 밑줄로 알린다.
                className="block max-w-full truncate text-left font-bold underline decoration-ink/30 decoration-dotted underline-offset-4 active:opacity-60"
              >
                {flag.name}
              </button>
            ) : (
              <form
                className="flex items-center gap-1"
                onSubmit={event => {
                  event.preventDefault();
                  saveName();
                }}
              >
                <input
                  autoFocus
                  aria-label="깃발 이름"
                  value={draftName}
                  maxLength={FLAG_NAME_MAX}
                  enterKeyHint="done"
                  disabled={isBusy}
                  onChange={event => setDraftName(event.target.value)}
                  onKeyDown={event => {
                    if (event.key === "Escape") setDraftName(undefined);
                  }}
                  className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-card px-2.5 font-bold outline-none focus:border-ink/40"
                />
                <Button type="submit" size="sm" variant="primary" disabled={isBusy || !draftName.trim()}>
                  저장
                </Button>
              </form>
            )}
            {flag.address && flag.address !== flag.name && <span className="mt-0.5 block truncate text-[0.8rem] text-muted">{flag.address}</span>}
          </span>
          <button type="button" aria-label="닫기" onClick={onClose} className="-mt-1 -mr-1 flex size-9 shrink-0 items-center justify-center rounded-full text-muted active:opacity-60">
            <CloseIcon />
          </button>
        </div>
        {draftMemo === undefined ? (
          <button
            type="button"
            aria-label={memo ? "메모 고치기" : "메모 남기기"}
            onClick={() => {
              setError(undefined);
              setDraftMemo(memo);
            }}
            className={cx(
              "mt-2.5 block w-full rounded-xl px-3 py-2 text-left text-[0.85rem] leading-snug break-keep whitespace-pre-line active:opacity-60",
              memo ? "bg-paper text-ink" : "border border-dashed border-line text-muted",
            )}
          >
            {memo || "+ 메모 남기기"}
          </button>
        ) : (
          <form
            className="mt-2.5 flex flex-col gap-1.5"
            onSubmit={event => {
              event.preventDefault();
              saveMemo();
            }}
          >
            <textarea
              autoFocus
              aria-label="깃발 메모"
              value={draftMemo}
              rows={3}
              maxLength={FLAG_MEMO_MAX}
              disabled={isBusy}
              placeholder="두 사람 다 볼 수 있어요"
              onChange={event => setDraftMemo(event.target.value)}
              onKeyDown={event => {
                if (event.key === "Escape") setDraftMemo(undefined);
              }}
              className={MEMO_FIELD}
            />
            <span className="flex justify-end gap-1.5">
              <Button size="sm" variant="ghost" disabled={isBusy} onClick={() => setDraftMemo(undefined)}>
                취소
              </Button>
              <Button type="submit" size="sm" variant="primary" disabled={isBusy}>
                저장
              </Button>
            </span>
          </form>
        )}
        {flag.bucket && (
          <LinkedNote icon={<BucketIcon className="size-[1.15rem]" />} kind="버킷리스트" name={flag.bucket.title} className="mt-2.5" onOpen={() => navigate("/decide/bucket")} />
        )}
        <div role="group" aria-label="깃발 표시" className="mt-2.5 grid grid-cols-3 gap-1.5">
          {FLAG_MARKS.map(mark => {
            const Icon = FLAG_MARK_ICONS[mark];
            const isOn = marks.includes(mark);
            return (
              <button
                key={mark}
                type="button"
                aria-pressed={isOn}
                disabled={isBusy}
                onClick={() => toggleMark(mark)}
                className={cx(
                  "flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[0.75rem] font-bold transition-colors active:opacity-60",
                  isOn ? "bg-paper text-ink shadow-[inset_0_0_0_1.5px_var(--color-ink)]" : "text-muted",
                )}
              >
                <Icon className={cx("size-6", !isOn && "opacity-45")} />
                {FLAG_MARK_LABELS[mark]}
              </button>
            );
          })}
        </div>
        <div role="radiogroup" aria-label="깃발 색" className="mt-3 flex justify-between px-0.5">
          {PALETTE.map(swatch => (
            <button
              key={swatch}
              type="button"
              role="radio"
              aria-checked={swatch === color}
              aria-label={PALETTE_NAMES[swatch]}
              disabled={isBusy}
              onClick={() => void pick(swatch)}
              className={cx("size-7 rounded-full transition-transform active:scale-90", swatch === color && "ring-2 ring-ink ring-offset-2 ring-offset-card")}
              style={{ background: swatch }}
            />
          ))}
        </div>
        {error && <p className="mt-2 text-[0.85rem] text-thread">{error}</p>}
        <div className="mt-3 flex justify-end">
          <Button variant="ghost" size="sm" disabled={isBusy} onClick={() => setRemoving(true)}>
            깃발 뽑기
          </Button>
        </div>
      </section>
      {isRemoving && (
        <ConfirmDialog
          title="깃발을 뽑을까요?"
          description={`"${flag.name}" 깃발이 두 사람의 지도에서 사라져요.${flag.bucket ? " 버킷리스트에 붙인 위치도 같이 빠져요." : ""}`}
          confirmLabel="뽑기"
          workingLabel="뽑는 중"
          onConfirm={() => onRemove(flag)}
          onClose={() => setRemoving(false)}
        />
      )}
    </>
  );
};

/** 카카오 JavaScript 지도 위의 내 위치 점. 위치가 바뀌면 오버레이를 다시 만들지 않고 옮긴다 */
export const MyLocationMarker = ({ maps, map, at, heading, color }: { maps: IKakaoMaps; map: IKakaoMap; at: ILatLng; heading: number | undefined; color?: string }) => {
  const [holder] = useState(() => document.createElement("div"));
  const overlayRef = useRef<ReturnType<typeof makeOverlay>>(undefined);
  const makeOverlay = (point: ILatLng) => new maps.CustomOverlay({ map, position: new maps.LatLng(point.lat, point.lng), content: holder, zIndex: 1 });
  const atRef = useRef(at);
  atRef.current = at;
  useEffect(() => {
    const overlay = makeOverlay(atRef.current);
    overlayRef.current = overlay;
    return () => overlay.setMap(null);
    // 지도가 바뀔 때만 새로 만들고, 위치는 아래에서 옮긴다.
  }, [maps, map, holder]);
  useEffect(() => {
    overlayRef.current?.setPosition(new maps.LatLng(at.lat, at.lng));
  }, [maps, at.lat, at.lng]);
  // 359도에서 1도로 넘어갈 때 부채꼴이 거꾸로 한 바퀴 돌지 않게 앞 각도에 이어 붙인다.
  const turnedRef = useRef<number>(undefined);
  const turned = heading === undefined ? undefined : continueHeading(turnedRef.current, heading);
  useEffect(() => {
    turnedRef.current = turned;
  }, [turned]);
  return createPortal(<MyLocationDot heading={turned} color={color} />, holder);
};

interface IFlagDialogProps {
  flags: IMapFlag[];
  colorOf: (flag: IMapFlag) => string;
  /** 내 색. 꽂을 때 색을 고르지 않으면 이 색을 따른다 */
  myColor: string;
  /** 꽂을 때 처음 골라 둘 색. 빈 문자열이면 내 색이다 */
  plantColor: string;
  /** 깃발을 꽂는다. 실패하면 던져서 팝업이 이유를 보여 주게 한다 */
  onPlant: (flag: TPlantFlag) => Promise<void>;
  onRemove: (flag: IMapFlag) => Promise<void>;
  /** 꽂아 둔 깃발을 골랐다. 지도가 그 자리로 간다 */
  onShow: (flag: IMapFlag) => void;
  onClose: () => void;
  near: IPlaceSearchProps["near"];
  nearStatus: IPlaceSearchProps["nearStatus"];
  onAskNear: () => void;
}

/** 깃발 꽂기 팝업. 주소나 장소를 찾아 고르고, 이름을 고쳐서 꽂는다. 꽂아 둔 깃발을 보고 뽑는 것도 여기서 한다 */
export const FlagDialog = ({ flags, colorOf, myColor, plantColor, onPlant, onRemove, onShow, onClose, near, nearStatus, onAskNear }: IFlagDialogProps) => {
  const [query, setQuery] = useState("");
  const [memo] = useState<IPlaceSearchMemo>(() => ({ query: "" }));
  const [picked, setPicked] = useState<IPlace>();
  const [name, setName] = useState("");
  const [color, setColor] = useState(plantColor);
  const [flagMemo, setFlagMemo] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [removing, setRemoving] = useState<IMapFlag>();

  const run = async (task: () => Promise<void>) => {
    setIsBusy(true);
    setError(undefined);
    try {
      await task();
    } catch (reason) {
      haptic("error");
      setError(errorText(reason));
    } finally {
      setIsBusy(false);
    }
  };
  const pick = (place: IPlace) => {
    setError(undefined);
    setPicked(place);
    setName(place.label.slice(0, FLAG_NAME_MAX));
  };
  const plant = (place: IPlace) => run(() => onPlant({ name: name.trim(), address: place.address, lat: place.lat, lng: place.lng, color, memo: flagMemo.trim() }));
  // 내 색은 비워 보내야 나중에 내 색을 바꿔도 깃발이 따라 바뀐다. 팔레트에 같은 색이 있으면 한 번만 보인다.
  const swatches = [{ value: "", hex: myColor, label: "내 색" }, ...PALETTE.filter(hex => hex !== myColor).map(hex => ({ value: hex, hex, label: PALETTE_NAMES[hex] }))];

  if (picked) {
    return (
      <Modal label="깃발 꽂기" title="깃발 꽂기" dismissible={false} onClose={onClose}>
        <form
          onSubmit={event => {
            event.preventDefault();
            if (name.trim()) void plant(picked);
          }}
        >
          <p className="font-bold break-keep">{picked.label}</p>
          {picked.address && picked.address !== picked.label && <p className="text-[0.85rem] break-keep text-muted">{picked.address}</p>}
          <PlacePreview at={picked} label={picked.label} className="mt-2.5" />
          <label className="mt-4 block text-[0.85rem] text-muted" htmlFor="flag-name">
            깃발 이름
          </label>
          <input
            id="flag-name"
            value={name}
            maxLength={FLAG_NAME_MAX}
            enterKeyHint="done"
            placeholder="지도에 보일 이름"
            onChange={event => setName(event.target.value)}
            className="mt-1 h-12 w-full rounded-xl border border-line bg-card px-4 outline-none placeholder:text-muted/70 focus:border-ink/40"
          />
          <p className="mt-1.5 text-[0.8rem] break-keep text-muted">우리만의 이름으로 바꿔도 돼요. 꽂은 깃발은 상대 지도에도 보여요.</p>
          <label className="mt-4 block text-[0.85rem] text-muted" htmlFor="flag-memo">
            메모 <span className="text-muted/70">안 적어도 돼요</span>
          </label>
          <textarea
            id="flag-memo"
            value={flagMemo}
            rows={2}
            maxLength={FLAG_MEMO_MAX}
            placeholder="예: 다음에 꼭 같이 가 보기"
            onChange={event => setFlagMemo(event.target.value)}
            className={cx("mt-1", MEMO_FIELD)}
          />
          <p className="mt-4 flex items-center gap-1.5 text-[0.85rem] text-muted">
            깃발 색
            <FlagIcon color={color || myColor} className="size-5" />
          </p>
          <div role="radiogroup" aria-label="깃발 색" className="mt-1.5 flex flex-wrap gap-2.5">
            {swatches.map(swatch => (
              <button
                key={swatch.value || "mine"}
                type="button"
                role="radio"
                aria-checked={swatch.value === color}
                aria-label={swatch.label}
                disabled={isBusy}
                onClick={() => setColor(swatch.value)}
                className={cx(
                  "size-7 rounded-full transition-transform active:scale-90",
                  swatch.value === color && "ring-2 ring-ink ring-offset-2 ring-offset-card",
                )}
                style={{ background: swatch.hex }}
              />
            ))}
          </div>
          {error && <p className="mt-2 text-[0.85rem] text-thread">{error}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <Button disabled={isBusy} onClick={() => setPicked(undefined)}>
              다시 찾기
            </Button>
            <Button type="submit" variant="primary" disabled={isBusy || !name.trim()}>
              꽂기
            </Button>
          </div>
        </form>
      </Modal>
    );
  }

  return (
    <>
      <Modal label="깃발 꽂기" title="깃발 꽂기" dismissible={!query} onClose={onClose}>
        <PlaceSearch near={near} nearStatus={nearStatus} onAskNear={onAskNear} onPick={pick} onQueryChange={setQuery} memo={memo}>
          <p className="mt-5 text-[0.85rem] text-muted">{flags.length > 0 ? `꽂아 둔 깃발 ${flags.length}개` : "찾은 곳을 고르면 지도에 깃발을 꽂아요. 꽂은 깃발은 상대 지도에도 보여요."}</p>
          {flags.length > 0 && (
            <ul className="mt-1 flex flex-col">
              {flags.map(flag => (
                <li key={flag.id} className="flex items-center gap-1">
                  <button type="button" onClick={() => onShow(flag)} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl py-1.5 pr-1 text-left active:bg-line">
                    {/* 아이콘 선이 검정이라 어두운 테마의 카드 위에서도 보이게 밝은 바탕을 깐다. */}
                    <span className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-[#fff6ec]">
                      <FlagIcon color={colorOf(flag)} className="size-7" />
                      {flag.bucket && <BucketIcon className="absolute -right-1 -bottom-1 size-[1.15rem]" />}
                    </span>
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate font-bold">{flag.name}</span>
                      {flag.address && flag.address !== flag.name && <span className="block truncate text-[0.8rem] text-muted">{flag.address}</span>}
                    </span>
                  </button>
                  <Button variant="ghost" size="sm" aria-label={`${flag.name} 깃발 뽑기`} onClick={() => setRemoving(flag)}>
                    뽑기
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </PlaceSearch>
      </Modal>
      {removing && (
        <ConfirmDialog
          title="깃발을 뽑을까요?"
          description={`"${removing.name}" 깃발이 두 사람의 지도에서 사라져요.${removing.bucket ? " 버킷리스트에 붙인 위치도 같이 빠져요." : ""}`}
          confirmLabel="뽑기"
          workingLabel="뽑는 중"
          onConfirm={() => onRemove(removing)}
          onClose={() => setRemoving(undefined)}
        />
      )}
    </>
  );
};

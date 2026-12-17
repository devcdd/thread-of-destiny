import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ILatLng } from "@/shared/api/types";
import type { IMapFlag, TFlagMark } from "@/features/map/api";
import { continueHeading } from "@/features/map/heading";
import type { IKakaoMap, IKakaoMaps } from "@/shared/lib/kakaoMap";
import type { TFoodEatenFilter } from "@/features/foods/foods";
import { MyLocationDot } from "./mapMarkers";
import { FilterIcon, FlagIcon, SneakerIcon, VisitedMarkIcon, type TIcon } from "./TravelIcons";
import { FoodBookIcon } from "@/features/foods/components/FoodBookIcon";
import { ScheduleDoodleIcon } from "@/features/calendar/components/ScheduleDoodleIcon";
import { CheckIcon, cx } from "@/shared/ui/ui";
import { DoodleButton } from "@/features/pet/components/PetIcons";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import { useDismiss } from "@/shared/hooks/useDismiss";
import type { IUser } from "@/shared/api/types";

/** 지도에 겹쳐 띄울 것. travel은 상대방 찾아가기, flag는 깃발 꽂기, food는 장소를 붙인 먹도감 음식, schedule은 장소를 고른 일정이다 */
export type TMapLayer = "travel" | "flag" | "food" | "schedule";

export const MAP_LAYERS: readonly TMapLayer[] = ["travel", "flag", "food", "schedule"];

export type TMapLayers = Record<TMapLayer, boolean>;

const LAYERS: { id: TMapLayer; label: string }[] = [
  { id: "travel", label: "상대방 찾아가기" },
  { id: "flag", label: "깃발 꽂기" },
  { id: "food", label: "먹도감" },
  { id: "schedule", label: "일정" },
];

const LAYER_ICONS: Record<TMapLayer, TIcon> = { travel: SneakerIcon, flag: FlagIcon, food: FoodBookIcon, schedule: ScheduleDoodleIcon };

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
 * 지도 검색창 오른쪽의 거르기 버튼. 누르면 아래로 팝오버를 펼쳐 찾아가기, 깃발, 먹도감, 일정을 하나씩 켜고 끈다.
 * 버튼 아래 가장자리에 켜 둔 것의 아이콘을 뱃지로 겹쳐 달아서 지금 무엇을 보는지 보여 준다.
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
      <div className="relative">
        <DoodleButton
          label={`지도에 보일 것, ${onLabels.join(", ")} 켜짐${items.some(({ id }) => isFiltering(id)) ? ", 거르는 중" : ""}`}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          onClick={() => (isOpen ? setOpen(false) : open())}
          className="size-10!"
        >
          <FilterIcon className="size-6" />
        </DoodleButton>
        {onLabels.length > 0 && (
          // 버튼 이름에 켜 둔 것이 이미 들어 있어서 화면 읽기에서는 뺀다. 누르는 것은 아래 버튼이 받는다.
          <span
            aria-hidden
            className="pointer-events-none absolute -bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-px rounded-full border-[1.5px] border-[#2d2b28] bg-white px-0.5 py-px"
          >
            {items
              .filter(({ id }) => layers[id])
              .map(({ id }) => {
                const Icon = LAYER_ICONS[id];
                return (
                  <span key={id} className="relative">
                    <Icon className="size-3.5" />
                    {isFiltering(id) && <span className="absolute -top-px -right-px size-1.5 rounded-full bg-[#2d2b28]" />}
                  </span>
                );
              })}
          </span>
        )}
      </div>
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

export const FOOD_EATEN_LABELS: Record<TFoodEatenFilter, string> = { eaten: "먹은 것", uneaten: "안 먹은 것" };

// 먹은 것은 초록 체크로, 안 먹은 것은 점선 동그라미로 그린다.
const UneatenMarkIcon: TIcon = ({ className }) => <span aria-hidden className={cx("block rounded-full border-2 border-dashed border-ink/40 bg-[#fff6ec]", className)} />;

export const FOOD_EATEN_ICONS: Record<TFoodEatenFilter, TIcon> = { eaten: VisitedMarkIcon, uneaten: UneatenMarkIcon };

export const FLAG_MARK_LABELS: Record<TFlagMark, string> = { visited: "갔던 곳", star: "가보고 싶은 곳", heart: "좋았던 곳" };

/** 고른 표시 중 하나라도 단 깃발만 남긴다. 아무것도 안 골랐으면 모두 둔다 */
export const matchesFlagFilter = (flag: IMapFlag, filter: readonly TFlagMark[]) => filter.length === 0 || filter.some(mark => flag.marks?.includes(mark));

/** 카카오 JavaScript 지도 위의 기기 위치 마커. 위치가 바뀌면 오버레이를 다시 만들지 않고 옮긴다 */
export const MyLocationMarker = ({
  maps,
  map,
  at,
  heading,
  color,
  user,
}: {
  maps: IKakaoMaps;
  map: IKakaoMap;
  at: ILatLng;
  heading: number | undefined;
  color?: string;
  user?: Pick<IUser, "nickname" | "avatarUrl">;
}) => {
  const [holder] = useState(() => document.createElement("div"));
  const overlayRef = useRef<ReturnType<typeof makeOverlay>>(undefined);
  // GPS 위치는 지금 그 사람이 있는 곳이라 핀, 수단, 만남 표시(zIndex 4)보다 위에 둔다.
  const makeOverlay = (point: ILatLng) => new maps.CustomOverlay({ map, position: new maps.LatLng(point.lat, point.lng), content: holder, zIndex: 5 });
  const atRef = useLatestRef(at);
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
  return createPortal(<MyLocationDot heading={turned} color={color} user={user} />, holder);
};

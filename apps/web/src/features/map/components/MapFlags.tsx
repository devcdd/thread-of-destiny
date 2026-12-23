import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ILatLng } from "@/shared/api/types";
import type { TFlagMark } from "@/features/map/api";
import type { TAutoVisited } from "@/features/map/mapPlaces";
import { continueHeading } from "@/features/map/heading";
import type { IKakaoMap, IKakaoMaps } from "@/shared/lib/kakaoMap";
import type { TFoodEatenFilter } from "@/features/foods/foods";
import { MyLocationDot } from "./mapMarkers";
import { FlagIcon, ThreadIcon, VisitedMarkIcon, type TIcon } from "./TravelIcons";
import { FoodBookIcon } from "@/features/foods/components/FoodBookIcon";
import { PlayBookIcon } from "@/features/plays/components/PlayBookIcon";
import type { TPlaySeenFilter } from "@/features/plays/plays";
import { ScheduleDoodleIcon } from "@/features/calendar/components/ScheduleDoodleIcon";
import { Button, CheckIcon, cx, TAP_AREA_Y } from "@/shared/ui/ui";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import { useDismiss } from "@/shared/hooks/useDismiss";
import type { IUser } from "@/shared/api/types";

/** 지도에 겹쳐 띄울 것. travel은 운명의 실과 그 위를 가는 찾아가기, flag는 깃발 꽂기, food는 장소를 붙인 먹도감 음식, play는 장소를 붙인 놀도감 작품, schedule은 장소를 고른 일정이다 */
export type TMapLayer = "travel" | "flag" | "food" | "play" | "schedule";

export const MAP_LAYERS: readonly TMapLayer[] = ["travel", "flag", "food", "play", "schedule"];

export type TMapLayers = Record<TMapLayer, boolean>;

const LAYERS: { id: TMapLayer; label: string }[] = [
  // 끄면 실이 통째로 사라져서 찾아가기라고 부르지 않는다. 그 이름은 수단을 고르는 버튼에 적는다.
  { id: "travel", label: "운명의 실" },
  { id: "flag", label: "깃발" },
  { id: "food", label: "먹도감" },
  { id: "play", label: "놀도감" },
  { id: "schedule", label: "일정" },
];

const LAYER_ICONS: Record<TMapLayer, TIcon> = { travel: ThreadIcon, flag: FlagIcon, food: FoodBookIcon, play: PlayBookIcon, schedule: ScheduleDoodleIcon };

const ChevronDownIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 12 12" aria-hidden className={className}>
    <path d="M3 4.5 6 7.5l3-3" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const HideIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden className={className}>
    <path d="M3 12c3-5 6-7 9-7s6 2 9 7c-3 5-6 7-9 7s-6-2-9-7Z" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" />
    <path d="M4.5 19.5 19.5 4.5" stroke="#e8695a" strokeWidth={2} strokeLinecap="round" />
  </svg>
);

const POPOVER_WIDTH = 208;

const LIST_ROW = "flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-[0.85rem] font-bold active:opacity-60";

export interface ILayerFilterOption {
  id: string;
  Icon: TIcon;
  label: string;
  count: number;
}

/** 칩을 눌러 여는 거르기. 고른 것 중 하나라도 맞는 것만 보여 주고, 아무것도 안 골랐으면 모두 보여 준다 */
export interface ILayerFilter {
  options: readonly ILayerFilterOption[];
  picked: readonly string[];
  onToggle: (id: string) => void;
  onClear: () => void;
  /** 거를 것이 아직 없을 때 거르기 대신 보여 줄 안내 */
  guide?: { label: string; text: string; action: string; onAction: () => void };
  /** 거르기 아래에 두는 설정 줄 */
  setting?: { Icon: TIcon; label: string; onPress: () => void };
}

const listLabel = (label: string, filter: ILayerFilter | undefined) => filter?.guide?.label ?? `${label} 거르기`;

/** 거르는 중이면 칩 이름을 고른 것으로 바꾼다. 하나면 그 이름, 여럿이면 레이어 이름 뒤에 개수를 붙인다 */
const chipLabel = (label: string, filter: ILayerFilter | undefined) => {
  const picked = filter?.picked ?? [];
  if (picked.length === 1) return filter?.options.find(option => option.id === picked[0])?.label ?? label;
  return picked.length > 1 ? `${label} ${picked.length}` : label;
};

/**
 * 지도 검색창 아래에 늘어놓는 운명의 실, 깃발, 먹도감, 일정 칩. 꺼진 칩은 누르면 켜고, 켜진 칩은 누르면 끈다.
 * 거르기가 있는 칩은 켜져 있을 때 누르면 거르기 목록이나 안내를 열고, 끄기는 그 목록 맨 아래에 둔다. 이을 실이 없으면 운명의 실은 빼고 보여 준다.
 * dots에 든 칩은 꺼 둔 동안 놓치는 것이 있다는 빨간 점을 달고, 그 값을 점의 설명으로 읽어 준다
 */
export const MapLayerChips = ({
  layers,
  shown,
  filters,
  dots = {},
  onToggle,
}: {
  layers: TMapLayers;
  shown: readonly TMapLayer[];
  filters: Partial<Record<TMapLayer, ILayerFilter>>;
  dots?: Partial<Record<TMapLayer, string>>;
  onToggle: (layer: TMapLayer) => void;
}) => {
  const [opened, setOpened] = useState<{ id: TMapLayer; left: number }>();
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, opened !== undefined, () => setOpened(undefined), { escape: true });
  const items = LAYERS.filter(({ id }) => shown.includes(id));
  const openedFilter = opened && layers[opened.id] ? filters[opened.id] : undefined;
  const openedLabel = LAYERS.find(({ id }) => id === opened?.id)?.label ?? "";

  const press = (id: TMapLayer, chip: HTMLElement) => {
    if (layers[id] && filters[id]) {
      if (opened?.id === id) {
        setOpened(undefined);
        return;
      }
      // 칩 줄은 옆으로 넘어가서 목록이 잘리지 않게 줄 밖에 두고, 칩 왼쪽에 맞추되 오른쪽 끝은 넘지 않게 한다.
      const box = ref.current?.getBoundingClientRect();
      const rect = chip.getBoundingClientRect();
      const left = box ? Math.max(0, Math.min(rect.left - box.left, box.width - POPOVER_WIDTH)) : 0;
      setOpened({ id, left });
      return;
    }
    setOpened(undefined);
    onToggle(id);
  };

  return (
    <div ref={ref} className="relative">
      <div
        data-map-block
        onScroll={() => setOpened(undefined)}
        // 칩의 누르는 자리를 위아래로 넓힌 만큼 줄에 여백을 둬서 가로 스크롤이 넓힌 자리를 자르지 않게 한다.
        className="-mx-3 -my-1 flex w-[calc(100%+1.5rem)] gap-1 overflow-x-auto px-3 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {items.map(({ id, label }) => {
          const Icon = LAYER_ICONS[id];
          const filter = filters[id];
          const isOn = layers[id];
          const isFiltering = isOn && (filter?.picked.length ?? 0) > 0;
          const opensList = isOn && filter !== undefined;
          const name = chipLabel(label, filter);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={opensList ? undefined : isOn}
              aria-haspopup={opensList ? "dialog" : undefined}
              aria-expanded={opensList ? opened?.id === id : undefined}
              aria-label={opensList ? `${listLabel(label, filter)}${isFiltering ? `, ${name}만 보는 중` : ""}` : undefined}
              onClick={event => press(id, event.currentTarget)}
              // 바탕이 늘 흰색이라 어두운 테마에서도 글씨는 어둡게 쓴다.
              className={cx(
                "flex h-7 shrink-0 items-center gap-0.5 rounded-full border-[1.5px] pr-2.5 pl-1 text-[0.75rem] font-bold whitespace-nowrap shadow-[0_1px_2px_rgb(0_0_0/0.18)] active:scale-95",
                TAP_AREA_Y,
                isOn ? "border-[#2d2b28] text-[#2d2b28]" : "border-dashed border-[#8a857c] bg-white/70 text-[#5f5b55]",
                isOn && (isFiltering ? "bg-[#dbe7fd]" : "bg-white"),
                opensList && "pr-1.5",
              )}
            >
              <Icon className={cx("size-4 shrink-0", !isOn && "opacity-45")} />
              {name}
              {opensList && <ChevronDownIcon className={cx("size-2.5 transition-transform duration-200 motion-reduce:transition-none", opened?.id === id && "rotate-180")} />}
              {dots[id] && <span role="img" aria-label={dots[id]} className="absolute -top-1 -right-0.5 size-2.5 rounded-full bg-thread ring-2 ring-white" />}
            </button>
          );
        })}
      </div>
      {opened && openedFilter && (
        <div
          data-map-block
          role="dialog"
          aria-label={listLabel(openedLabel, openedFilter)}
          style={{ left: opened.left, width: POPOVER_WIDTH }}
          className="absolute top-full mt-1 origin-top-left animate-[popover-in_180ms_ease-out] rounded-2xl bg-card p-1.5 text-ink shadow-[0_4px_16px_rgb(0_0_0/0.25)] motion-reduce:animate-none"
        >
          {openedFilter.guide && (
            <div className="px-2 pt-1 pb-1.5">
              <p className="text-[0.85rem] leading-snug break-keep">{openedFilter.guide.text}</p>
              <Button
                size="sm"
                variant="primary"
                className="mt-2"
                onClick={() => {
                  setOpened(undefined);
                  openedFilter.guide?.onAction();
                }}
              >
                {openedFilter.guide.action}
              </Button>
            </div>
          )}
          {openedFilter.options.map(option => {
            const isPicked = openedFilter.picked.includes(option.id);
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={isPicked}
                onClick={() => openedFilter.onToggle(option.id)}
                className={LIST_ROW}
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
          {openedFilter.picked.length > 0 && (
            <button type="button" onClick={openedFilter.onClear} className="w-full rounded-lg px-2 py-1 text-left text-[0.8rem] text-muted active:opacity-60">
              모두 보기
            </button>
          )}
          <div className="mt-1 border-t border-line pt-1">
            {openedFilter.setting && (
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => {
                  setOpened(undefined);
                  openedFilter.setting?.onPress();
                }}
                className={LIST_ROW}
              >
                <openedFilter.setting.Icon className="size-4 shrink-0" />
                {openedFilter.setting.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setOpened(undefined);
                onToggle(opened.id);
              }}
              className={LIST_ROW}
            >
              <HideIcon className="size-4 shrink-0" />
              지도에서 숨기기
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const FOOD_EATEN_LABELS: Record<TFoodEatenFilter, string> = { eaten: "먹은 것", uneaten: "안 먹은 것" };

// 먹었거나 본 것은 초록 체크로, 아직인 것은 점선 동그라미로 그린다.
const NotYetMarkIcon: TIcon = ({ className }) => <span aria-hidden className={cx("block rounded-full border-2 border-dashed border-ink/40 bg-[#fff6ec]", className)} />;

export const FOOD_EATEN_ICONS: Record<TFoodEatenFilter, TIcon> = { eaten: VisitedMarkIcon, uneaten: NotYetMarkIcon };

export const PLAY_SEEN_ICONS: Record<TPlaySeenFilter, TIcon> = { seen: VisitedMarkIcon, unseen: NotYetMarkIcon };

export const FLAG_MARK_LABELS: Record<TFlagMark, string> = { visited: "갔던 곳", star: "가보고 싶은 곳", heart: "좋았던 곳" };

export const AUTO_VISITED_HINTS: Record<TAutoVisited, string> = {
  food: "같이 먹은 음식이 있어서 갔던 곳이에요",
  play: "놀도감에 같이 본 것이 있어서 갔던 곳이에요",
  bucket: "이은 버킷리스트를 체크해서 갔던 곳이에요",
};

/** 고른 표시 중 하나라도 단 자리만 남긴다. 아무것도 안 골랐으면 모두 둔다. marks는 shownMarksOf로 얻은 것을 넘긴다 */
export const matchesFlagFilter = (marks: readonly TFlagMark[], filter: readonly TFlagMark[]) => filter.length === 0 || filter.some(mark => marks.includes(mark));

/** 카카오 JavaScript 지도 위의 기기 위치 마커. 위치가 바뀌면 오버레이를 다시 만들지 않고 옮긴다 */
export const MyLocationMarker = ({
  maps,
  map,
  at,
  heading,
  color,
  user,
  onPress,
}: {
  maps: IKakaoMaps;
  map: IKakaoMap;
  at: ILatLng;
  heading: number | undefined;
  color?: string;
  user?: Pick<IUser, "nickname" | "avatarUrl">;
  onPress: () => void;
}) => {
  const [holder] = useState(() => document.createElement("div"));
  const overlayRef = useRef<ReturnType<typeof makeOverlay>>(undefined);
  // GPS 위치는 지금 그 사람이 있는 곳이라 핀, 수단, 만남 표시(zIndex 4)보다 위에 둔다.
  const makeOverlay = (point: ILatLng) => new maps.CustomOverlay({ map, position: new maps.LatLng(point.lat, point.lng), content: holder, zIndex: 5, clickable: true });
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
  return createPortal(
    // 점은 크기가 0이고 그림이 밖으로 삐져나와 있어도, 그림을 누르면 버튼이 눌린다.
    <button type="button" aria-label={user ? `${user.nickname}의 지금 위치로 옮기기` : "지금 위치로 옮기기"} onClick={onPress} className="block active:opacity-60">
      <MyLocationDot heading={turned} color={color} user={user} />
    </button>,
    holder,
  );
};

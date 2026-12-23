import { useEffect, useRef, type ComponentType } from "react";
import type { IPlace } from "@/shared/api/types";
import type { TPositionStatus } from "@/features/map/myPosition";
import { hasPlaceMarks, placeMarksOf, type IPlaceMarks, type IPlaceMarkSources, type TPlaceMarkKind } from "@/features/map/placeMarks";
import { useMapState } from "@/features/map/queries";
import { useFoods } from "@/features/foods/queries";
import { usePlays } from "@/features/plays/queries";
import { PlayBookIcon } from "@/features/plays/components/PlayBookIcon";
import { useSchedulePlaces } from "@/features/calendar/queries";
import { PULLED_FLAG, PULLED_RING } from "./mapMarkers";
import { FlagIcon, LocateIcon } from "./TravelIcons";
import { BucketIcon } from "@/features/bucket/components/BucketIcon";
import { FoodBookIcon } from "@/features/foods/components/FoodBookIcon";
import { ScheduleDoodleIcon } from "@/features/calendar/components/ScheduleDoodleIcon";
import { cx } from "@/shared/ui/ui";

export const formatPlaceDistance = (meters: number) => (meters < 1000 ? `${meters}m` : `${(meters / 1000).toFixed(meters < 10_000 ? 1 : 0)}km`);

const EMPTY: Required<IPlaceMarkSources> = { flags: [], foods: [], plays: [], schedules: [] };

/** 찾은 곳에 이미 등록한 것을 알리려고 두 사람이 등록한 깃발, 먹도감 음식, 놀도감 작품, 장소 붙은 일정을 모은다 */
const usePlaceMarkSources = (): IPlaceMarkSources => {
  const flags = useMapState().data?.flags;
  const foods = useFoods().data?.items;
  const plays = usePlays().data?.items;
  const schedules = useSchedulePlaces(true).data;
  return { flags: flags ?? EMPTY.flags, foods: foods ?? EMPTY.foods, plays: plays ?? EMPTY.plays, schedules: schedules ?? EMPTY.schedules };
};

const MARK_KINDS: { key: TPlaceMarkKind; label: string; Icon: ComponentType<{ className?: string }> }[] = [
  { key: "flags", label: "깃발", Icon: FlagIcon },
  { key: "schedules", label: "일정", Icon: ScheduleDoodleIcon },
  { key: "foods", label: "먹도감", Icon: FoodBookIcon },
  { key: "plays", label: "놀도감", Icon: PlayBookIcon },
  { key: "buckets", label: "버킷리스트", Icon: BucketIcon },
];

/**
 * 찾은 곳에 이미 등록한 것을 종류와 개수로 작게 알린다. 아이콘 선이 검정이라 어두운 테마에서도 보이게 밝은 바탕에 어두운 글씨로 쓴다.
 * 모두 지도에서 뽑아 둔 것이면 맨 앞에 점선 칩으로 알린다
 */
export const PlaceMarkChips = ({ marks, className }: { marks: IPlaceMarks; className?: string }) => (
  <span className={cx("mt-1 flex flex-wrap gap-1", className)}>
    {marks.isPulled && <span className="inline-flex items-center rounded-full border border-dashed border-[#8a857c] bg-[#fff6ec] px-1.5 text-[0.7rem] leading-tight text-[#5c554b]">뽑아 둔 곳</span>}
    {MARK_KINDS.filter(({ key }) => marks[key] > 0).map(({ key, label, Icon }) => (
      <span key={key} className="inline-flex items-center gap-0.5 rounded-full bg-[#fff6ec] py-px pr-1.5 pl-0.5 text-[0.7rem] leading-tight text-[#5c554b]">
        <Icon className="size-3.5 shrink-0" />
        {label} <span className="font-bold tabular-nums">{marks[key]}</span>
      </span>
    ))}
  </span>
);

/** 내 주변부터 찾는지 알리거나, 아직 위치가 없으면 위치를 받게 묻는 줄 */
export const PlaceNearHint = ({ hasNear, nearStatus, onAskNear, className }: { hasNear: boolean; nearStatus: TPositionStatus; onAskNear: () => void; className?: string }) => {
  if (hasNear) {
    return (
      <p className={cx("flex items-center gap-1 text-[0.8rem] text-muted", className)}>
        <LocateIcon className="size-4" />내 주변부터 찾아요
      </p>
    );
  }
  if (nearStatus === "denied" || nearStatus === "unsupported") return null;
  return (
    <button
      type="button"
      disabled={nearStatus === "pending"}
      onClick={onAskNear}
      className={cx("flex items-center gap-1 text-[0.8rem] text-muted underline-offset-2 hover:text-ink hover:underline disabled:opacity-60", className)}
    >
      <LocateIcon className="size-4" />
      {nearStatus === "pending" ? "내 위치를 찾는 중" : nearStatus === "failed" ? "내 위치를 못 찾았어요. 다시 찾기" : "내 주변부터 찾기"}
    </button>
  );
};

/**
 * 장소 검색 결과 목록. 고를 곳마다 이미 등록한 깃발, 일정, 먹도감, 놀도감, 버킷리스트가 몇 개인지 같이 보여 준다. 지도에서 뽑아 둔 것만 있는 곳은 앞에 점선 깃발을 단다.
 * boxed는 폼 안의 칸에서 쓰는 테두리 상자이고, 결과가 많아도 위의 검색창이 밀려나지 않게 상자 안에서 굴린다
 */
export const PlaceResults = ({
  places,
  onPick,
  variant = "boxed",
  disabled,
  className,
}: {
  places: IPlace[];
  onPick: (place: IPlace) => void;
  variant?: "boxed" | "plain";
  disabled?: boolean;
  className?: string;
}) => {
  const sources = usePlaceMarkSources();
  const listRef = useRef<HTMLUListElement>(null);
  // 다시 찾으면 굴려 둔 자리가 남지 않게 맨 위로 올린다.
  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
  }, [places]);
  const isBoxed = variant === "boxed";
  return (
    <ul
      ref={listRef}
      className={cx(
        "flex flex-col",
        isBoxed && "max-h-[min(24rem,45dvh)] overflow-y-auto overscroll-contain [scrollbar-gutter:stable] rounded-xl border border-line bg-card",
        className,
      )}
    >
      {places.length === 0 && (
        <li className={cx("py-3 text-[0.9rem] break-keep text-muted", isBoxed && "px-4")}>
          찾는 곳이 없어요
          <span className="mt-0.5 block text-[0.8rem]">가게 이름으로 안 나오면 동 이름이나 도로명 주소로 찾아 보세요.</span>
        </li>
      )}
      {places.map(place => {
        const marks = placeMarksOf(place, sources);
        return (
          <li key={`${place.label}-${place.lat}-${place.lng}`} className="border-b border-line last:border-b-0">
            <button
              type="button"
              disabled={disabled}
              onClick={() => onPick(place)}
              className={cx("flex w-full items-center gap-2 py-2.5 text-left", isBoxed ? "px-4 hover:bg-paper active:bg-paper" : "active:bg-line")}
            >
              {marks.isPulled && (
                <span aria-hidden className={cx("flex size-8 shrink-0 items-center justify-center rounded-full", PULLED_RING)}>
                  <FlagIcon className={cx("size-6", PULLED_FLAG)} />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className={cx("block truncate", !isBoxed && "font-bold")}>{place.label}</span>
                {place.address && place.address !== place.label && <span className="block truncate text-[0.8rem] text-muted">{place.address}</span>}
                {hasPlaceMarks(marks) && <PlaceMarkChips marks={marks} />}
              </span>
              {place.distanceM !== undefined && <span className="shrink-0 text-[0.8rem] text-muted tabular-nums">{formatPlaceDistance(place.distanceM)}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
};

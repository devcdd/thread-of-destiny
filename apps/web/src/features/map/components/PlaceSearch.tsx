import { useEffect, useRef, useState, type ReactNode } from "react";
import { searchPlaces, shownFlags } from "@/features/map/api";
import { type ILatLng, type IPlace } from "@/shared/api/types";
import { haptic } from "@/shared/lib/haptics";
import type { TPositionStatus } from "@/features/map/myPosition";
import { hasPlaceMarks, placeMarksOf, summarizeNames, type IPlaceMarks } from "@/features/map/placeMarks";
import { useFoods } from "@/features/foods/queries";
import { useMapState } from "@/features/map/queries";
import { FlagIcon, LocateIcon } from "./TravelIcons";
import { BucketIcon } from "@/features/bucket/components/BucketIcon";
import { FoodBookIcon } from "@/features/foods/components/FoodBookIcon";
import { Button } from "@/shared/ui/ui";
import { errorText } from "@/shared/lib/errorText";
import { useLatestRef } from "@/shared/hooks/useLatestRef";

const QUERY_MAX = 60;

export const formatPlaceDistance = (meters: number) => (meters < 1000 ? `${meters}m` : `${(meters / 1000).toFixed(meters < 10_000 ? 1 : 0)}km`);

/** 검색창을 닫았다 다시 열어도 찾던 말과 결과를 이어 보이게 부모가 들고 있는 자리 */
export interface IPlaceSearchMemo {
  query: string;
  places?: IPlace[];
}

export interface IPlaceSearchProps {
  /** 기기 위치. 있으면 가게 이름을 가까운 순으로 찾는다 */
  near: ILatLng | undefined;
  nearStatus: TPositionStatus;
  /** 위치 권한을 묻고 받기 시작한다 */
  onAskNear: () => void;
  onPick: (place: IPlace) => void;
  onQueryChange?: (query: string) => void;
  autoFocus?: boolean;
  memo?: IPlaceSearchMemo;
  /** 아직 찾지 않았을 때 결과 자리에 보일 것 */
  children?: ReactNode;
}

// 아이콘 선이 검정이라 어두운 테마에서도 보이게 밝은 바탕에 어두운 글씨로 쓴다.
const MARK_CHIP = "inline-flex min-w-0 items-center gap-0.5 rounded-full bg-[#fff6ec] py-px pr-1.5 pl-0.5 text-[0.7rem] leading-tight text-[#5c554b]";

/** 찾은 곳에 이미 꽂아 둔 깃발, 담아 둔 먹도감 음식, 그것들과 이은 버킷리스트를 작게 알린다 */
export const PlaceMarkChips = ({ marks }: { marks: IPlaceMarks }) => (
  <span className="mt-1 flex flex-wrap gap-1">
    {marks.flag && (
      <span className={MARK_CHIP}>
        <FlagIcon className="size-3.5 shrink-0" />
        깃발
      </span>
    )}
    {marks.foods.length > 0 && (
      <span className={MARK_CHIP}>
        <FoodBookIcon className="size-3.5 shrink-0" />
        <span className="sr-only">먹도감</span>
        <span className="max-w-28 truncate">{summarizeNames(marks.foods.map(food => food.name))}</span>
      </span>
    )}
    {marks.buckets.length > 0 && (
      <span className={MARK_CHIP}>
        <BucketIcon className="size-3.5 shrink-0" />
        <span className="sr-only">버킷리스트</span>
        <span className="max-w-28 truncate">{summarizeNames(marks.buckets.map(bucket => bucket.title))}</span>
      </span>
    )}
  </span>
);

/**
 * 주소나 장소 이름을 찾아 하나를 고르는 칸. 다른 form 안에 넣어도 되게 form을 쓰지 않고 Enter를 직접 받는다.
 * 기기 위치를 알면 "세븐일레븐"처럼 여러 곳에 있는 가게를 가까운 순으로 보여 준다
 */
export const PlaceSearch = ({ near, nearStatus, onAskNear, onPick, onQueryChange, autoFocus, memo, children }: IPlaceSearchProps) => {
  const [query, setQuery] = useState(memo?.query ?? "");
  const [places, setPlaces] = useState(memo?.places);
  useEffect(() => {
    if (memo) Object.assign(memo, { query, places });
  }, [memo, query, places]);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();
  const flags = shownFlags(useMapState().data?.flags);
  const foods = useFoods().data?.items ?? [];
  const listRef = useRef<HTMLUListElement>(null);
  // 다시 찾으면 굴려 둔 자리가 남지 않게 맨 위로 올린다.
  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
  }, [places]);
  const searchedRef = useRef<string>(memo?.places ? memo.query.trim() : undefined);
  const nearRef = useLatestRef(near);

  const search = async (text: string) => {
    setIsBusy(true);
    setError(undefined);
    try {
      setPlaces(await searchPlaces(text, nearRef.current));
      searchedRef.current = text;
    } catch (reason) {
      haptic("error");
      setError(errorText(reason));
    } finally {
      setIsBusy(false);
    }
  };
  const submit = () => {
    const text = query.trim();
    if (text && !isBusy) void search(text);
  };

  // 찾은 뒤에 위치를 허락했으면 같은 말로 가까운 순으로 다시 찾는다.
  const hasNear = near !== undefined;
  useEffect(() => {
    if (hasNear && searchedRef.current) void search(searchedRef.current);
  }, [hasNear]);

  const canAskNear = !hasNear && nearStatus !== "denied" && nearStatus !== "unsupported";

  return (
    <div>
      <div className="flex gap-2">
        <input
          type="search"
          autoFocus={autoFocus}
          value={query}
          maxLength={QUERY_MAX}
          enterKeyHint="search"
          placeholder={hasNear ? "가게 이름이나 주소" : "주소나 장소 이름"}
          onChange={event => {
            setQuery(event.target.value);
            onQueryChange?.(event.target.value);
          }}
          onKeyDown={event => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            submit();
          }}
          className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-card px-4 outline-none placeholder:text-muted/70 focus:border-ink/40"
        />
        <Button variant="primary" size="lg" disabled={isBusy || !query.trim()} onClick={submit}>
          찾기
        </Button>
      </div>
      {hasNear ? (
        <p className="mt-1.5 flex items-center gap-1 text-[0.8rem] text-muted">
          <LocateIcon className="size-4" />내 주변부터 찾아요
        </p>
      ) : (
        canAskNear && (
          <button
            type="button"
            disabled={nearStatus === "pending"}
            onClick={onAskNear}
            className="mt-1.5 flex items-center gap-1 text-[0.8rem] text-muted underline-offset-2 hover:text-ink hover:underline disabled:opacity-60"
          >
            <LocateIcon className="size-4" />
            {nearStatus === "pending" ? "내 위치를 찾는 중" : "내 주변부터 찾기"}
          </button>
        )
      )}
      {error && <p className="mt-2 text-[0.85rem] text-thread">{error}</p>}
      {places ? (
        // 결과가 많아도 검색창과 버튼이 밀려나지 않게 목록 안에서 굴린다.
        <ul ref={listRef} className="mt-2 flex max-h-[min(24rem,45dvh)] flex-col overflow-y-auto overscroll-contain [scrollbar-gutter:stable] rounded-xl border border-line">
          {places.length === 0 && <li className="px-4 py-3 text-[0.9rem] text-muted">찾는 곳이 없어요</li>}
          {places.map(place => {
            const marks = placeMarksOf(place, flags, foods);
            return (
              <li key={`${place.label}-${place.lat}-${place.lng}`} className="border-b border-line last:border-b-0">
                <button type="button" onClick={() => onPick(place)} className="flex w-full items-center gap-2 px-4 py-2.5 text-left hover:bg-paper active:bg-paper">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{place.label}</span>
                    {place.address && place.address !== place.label && <span className="block truncate text-[0.8rem] text-muted">{place.address}</span>}
                    {hasPlaceMarks(marks) && <PlaceMarkChips marks={marks} />}
                  </span>
                  {place.distanceM !== undefined && <span className="shrink-0 text-[0.8rem] text-muted tabular-nums">{formatPlaceDistance(place.distanceM)}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        children
      )}
    </div>
  );
};

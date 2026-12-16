import { useEffect, useRef, useState, type ReactNode } from "react";
import { searchPlaces, type ILatLng, type IPlace } from "../api";
import { haptic } from "../haptics";
import type { TPositionStatus } from "../myPosition";
import { LocateIcon } from "./TravelIcons";
import { Button } from "./ui";

const QUERY_MAX = 60;

const errorText = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));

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
  const listRef = useRef<HTMLUListElement>(null);
  // 다시 찾으면 굴려 둔 자리가 남지 않게 맨 위로 올린다.
  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
  }, [places]);
  const searchedRef = useRef<string>(memo?.places ? memo.query.trim() : undefined);
  const nearRef = useRef(near);
  nearRef.current = near;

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
        <ul ref={listRef} className="mt-2 flex max-h-60 flex-col overflow-y-auto overscroll-contain [scrollbar-gutter:stable] rounded-xl border border-line">
          {places.length === 0 && <li className="px-4 py-3 text-[0.9rem] text-muted">찾는 곳이 없어요</li>}
          {places.map(place => (
            <li key={`${place.label}-${place.lat}-${place.lng}`} className="border-b border-line last:border-b-0">
              <button type="button" onClick={() => onPick(place)} className="flex w-full items-center gap-2 px-4 py-2.5 text-left hover:bg-paper active:bg-paper">
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{place.label}</span>
                  {place.address && place.address !== place.label && <span className="block truncate text-[0.8rem] text-muted">{place.address}</span>}
                </span>
                {place.distanceM !== undefined && <span className="shrink-0 text-[0.8rem] text-muted tabular-nums">{formatPlaceDistance(place.distanceM)}</span>}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        children
      )}
    </div>
  );
};

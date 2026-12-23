import { useEffect, useState, type ReactNode } from "react";
import { type ILatLng, type IPlace } from "@/shared/api/types";
import type { TPositionStatus } from "@/features/map/myPosition";
import { usePlaceSearch } from "@/features/map/usePlaceSearch";
import { PlaceNearHint, PlaceResults } from "./PlaceResults";
import { Button } from "@/shared/ui/ui";

// 서버 location.go의 locationQueryMaxRunes와 같아야 한다.
export const PLACE_QUERY_MAX = 60;

export interface IPlaceSearchProps {
  /** 기기 위치. 있으면 가게 이름을 가까운 순으로 찾는다 */
  near?: ILatLng;
  nearStatus?: TPositionStatus;
  /** 위치 권한을 묻고 받기 시작한다. 없으면 내 주변부터 찾기를 두지 않는다 */
  onAskNear?: () => void;
  onPick: (place: IPlace) => void;
  onQueryChange?: (query: string) => void;
  autoFocus?: boolean;
  /** 검색창에 미리 채워 둘 말 */
  initialQuery?: string;
  placeholder?: string;
  /** 결과를 누를 수 없게 막는다. 고른 곳을 저장하는 중에 쓴다 */
  disabled?: boolean;
  /** 찾기를 누르지 않아도 바깥에서 찾게 할 말. 바뀔 때마다 찾고, 찾기가 끝나면 실패했어도 onSearchedFor를 부른다 */
  searchFor?: string;
  onSearchedFor?: (query: string) => void;
  /** 찾은 결과 바로 위에 두는 안내 */
  note?: ReactNode;
}

/**
 * 주소나 장소 이름을 찾아 하나를 고르는 칸. 다른 form 안에 넣어도 되게 form을 쓰지 않고 Enter를 직접 받는다.
 * 기기 위치를 알면 "세븐일레븐"처럼 여러 곳에 있는 가게를 가까운 순으로 보여 준다
 */
export const PlaceSearch = ({
  near,
  nearStatus = "idle",
  onAskNear,
  onPick,
  onQueryChange,
  autoFocus,
  initialQuery = "",
  placeholder,
  disabled,
  searchFor,
  onSearchedFor,
  note,
}: IPlaceSearchProps) => {
  const [query, setQuery] = useState(initialQuery);
  const { results, isBusy, error, hasNear, search } = usePlaceSearch({ near });

  useEffect(() => {
    if (searchFor) void search(searchFor).then(() => onSearchedFor?.(searchFor));
  }, [searchFor]);

  const submit = () => {
    const text = query.trim();
    if (text) void search(text);
  };

  return (
    <div>
      <div className="flex gap-2">
        <input
          type="search"
          autoFocus={autoFocus}
          value={query}
          maxLength={PLACE_QUERY_MAX}
          enterKeyHint="search"
          placeholder={placeholder ?? (hasNear ? "가게 이름이나 주소" : "주소나 장소 이름")}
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
      {onAskNear && <PlaceNearHint hasNear={hasNear} nearStatus={nearStatus} onAskNear={onAskNear} className="mt-1.5" />}
      {error && <p className="mt-2 text-[0.85rem] text-thread">{error}</p>}
      {note}
      {results && <PlaceResults places={results} onPick={onPick} disabled={disabled} className="mt-2" />}
    </div>
  );
};

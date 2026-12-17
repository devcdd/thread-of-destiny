import { useEffect, useRef, useState } from "react";
import { searchPlaces } from "@/features/map/api";
import { useMyPosition } from "@/features/map/myPosition";
import { formatPlaceDistance } from "@/features/map/components/PlaceSearch";
import type { ILatLng, IPlace } from "@/shared/api/types";
import { haptic } from "@/shared/lib/haptics";
import { errorText } from "@/shared/lib/errorText";
import { cx } from "@/shared/ui/ui";

/** 장소 칸을 만진 뒤에만 기기 위치를 받게 따로 둔다. 이미 허락한 기기에서만 조용히 받는다 */
const NearPosition = ({ onPosition }: { onPosition: (position: ILatLng | undefined) => void }) => {
  const { position } = useMyPosition();
  useEffect(() => {
    onPosition(position);
  }, [position?.lat, position?.lng]);
  return null;
};

/**
 * 일정의 장소 칸. 글로 적어도 되고, 엔터를 누르면 지도 검색처럼 주소와 장소를 찾아 아래에 보여 준다.
 * 고르면 그 이름을 칸에 채운다. 일정에는 좌표 없이 이름만 남는다
 */
export const ScheduleLocationField = ({ value, maxLength, className, onChange }: { value: string; maxLength: number; className: string; onChange: (value: string) => void }) => {
  const [isTouched, setTouched] = useState(false);
  const [results, setResults] = useState<IPlace[]>();
  const [searched, setSearched] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();
  const nearRef = useRef<ILatLng>(undefined);
  const text = value.trim();

  const search = async () => {
    if (!text || isBusy) return;
    setIsBusy(true);
    setError(undefined);
    try {
      setResults(await searchPlaces(text, nearRef.current));
      setSearched(text);
    } catch (reason) {
      haptic("error");
      setError(errorText(reason));
    } finally {
      setIsBusy(false);
    }
  };
  // 찾은 뒤에 글을 고치면 그 결과는 더 맞지 않아서 감춘다.
  const shownResults = results && searched === text ? results : undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <input
        type="search"
        value={value}
        maxLength={maxLength}
        enterKeyHint="search"
        placeholder="장소"
        onFocus={() => setTouched(true)}
        onChange={event => onChange(event.target.value)}
        onKeyDown={event => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          // 일정 폼이 엔터로 저장되지 않게 막고 장소를 찾는다.
          event.preventDefault();
          void search();
        }}
        className={cx(className, "[&::-webkit-search-cancel-button]:hidden")}
      />
      {isTouched && <NearPosition onPosition={position => (nearRef.current = position)} />}
      {isBusy && <p className="px-1 text-[0.85rem] text-muted">찾는 중이에요</p>}
      {error && <p className="px-1 text-[0.85rem] text-thread">{error}</p>}
      {shownResults && (
        <ul className="flex max-h-[min(20rem,40dvh)] flex-col overflow-y-auto overscroll-contain rounded-xl border border-line bg-card">
          {shownResults.length === 0 && <li className="px-4 py-3 text-[0.9rem] text-muted">찾는 곳이 없어요</li>}
          {shownResults.map(place => (
            <li key={`${place.label}-${place.lat}-${place.lng}`} className="border-b border-line last:border-b-0">
              <button
                type="button"
                onClick={() => {
                  haptic("soft");
                  onChange(place.label.slice(0, maxLength));
                  setResults(undefined);
                }}
                className="flex w-full items-center gap-2 px-4 py-2.5 text-left hover:bg-paper active:bg-paper"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{place.label}</span>
                  {place.address && place.address !== place.label && <span className="block truncate text-[0.8rem] text-muted">{place.address}</span>}
                </span>
                {place.distanceM !== undefined && <span className="shrink-0 text-[0.8rem] text-muted tabular-nums">{formatPlaceDistance(place.distanceM)}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

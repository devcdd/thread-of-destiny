import { useEffect, useRef, useState } from "react";
import { searchPlaces } from "@/features/map/api";
import { useMyPosition } from "@/features/map/myPosition";
import { formatPlaceDistance } from "@/features/map/components/PlaceSearch";
import { FlagIcon } from "@/features/map/components/TravelIcons";
import type { ILatLng, IPlace } from "@/shared/api/types";
import { haptic } from "@/shared/lib/haptics";
import { errorText } from "@/shared/lib/errorText";
import { Button, cx } from "@/shared/ui/ui";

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
 * 고르면 그 이름을 칸에 채우고 좌표도 같이 남겨서 지도에 일정이 뜬다. 그 뒤 글을 고치면 고른 곳과 달라져서 좌표를 뺀다
 */
export const ScheduleLocationField = ({
  value,
  place,
  replant,
  maxLength,
  className,
  onChange,
}: {
  value: string;
  place: IPlace | null;
  /** 지도에서 뽑은 장소면 준다. 지도에 보인다는 안내 대신 다시 꽂기 버튼을 둔다 */
  replant?: { onClick: () => void; isPending: boolean };
  maxLength: number;
  className: string;
  onChange: (value: string, place: IPlace | null) => void;
}) => {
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
        onChange={event => onChange(event.target.value, null)}
        onKeyDown={event => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          // 일정 폼이 엔터로 저장되지 않게 막고 장소를 찾는다.
          event.preventDefault();
          void search();
        }}
        className={cx(className, "[&::-webkit-search-cancel-button]:hidden")}
      />
      {place &&
        (replant ? (
          <p className="flex items-center gap-1 px-1 text-[0.8rem] text-muted">
            <FlagIcon className="size-4 shrink-0" />
            <span className="min-w-0 flex-1 truncate">지도에서 뽑은 장소라 지도에는 안 보여요</span>
            <Button size="sm" disabled={replant.isPending} onClick={replant.onClick}>
              다시 꽂기
            </Button>
          </p>
        ) : (
          <p className="flex items-center gap-1 px-1 text-[0.8rem] text-muted">
            <FlagIcon className="size-4 shrink-0" />
            <span className="min-w-0 truncate">지도에도 이 자리에 보여요{place.address && ` · ${place.address}`}</span>
          </p>
        ))}
      {isTouched && <NearPosition onPosition={position => (nearRef.current = position)} />}
      {isBusy && <p className="px-1 text-[0.85rem] text-muted">찾는 중이에요</p>}
      {error && <p className="px-1 text-[0.85rem] text-thread">{error}</p>}
      {shownResults && (
        <ul className="flex max-h-[min(20rem,40dvh)] flex-col overflow-y-auto overscroll-contain rounded-xl border border-line bg-card">
          {shownResults.length === 0 && <li className="px-4 py-3 text-[0.9rem] text-muted">찾는 곳이 없어요</li>}
          {shownResults.map(found => (
            <li key={`${found.label}-${found.lat}-${found.lng}`} className="border-b border-line last:border-b-0">
              <button
                type="button"
                onClick={() => {
                  haptic("soft");
                  onChange(found.label.slice(0, maxLength), { label: found.label, address: found.address, lat: found.lat, lng: found.lng });
                  setResults(undefined);
                }}
                className="flex w-full items-center gap-2 px-4 py-2.5 text-left hover:bg-paper active:bg-paper"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{found.label}</span>
                  {found.address && found.address !== found.label && <span className="block truncate text-[0.8rem] text-muted">{found.address}</span>}
                </span>
                {found.distanceM !== undefined && <span className="shrink-0 text-[0.8rem] text-muted tabular-nums">{formatPlaceDistance(found.distanceM)}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

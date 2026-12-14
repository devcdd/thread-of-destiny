import { useState } from "react";
import { clearMyLocation, searchPlaces, setMyLocation, type IPlace } from "../api";
import { formatDistance } from "../distance";
import { haptic } from "../haptics";
import { Button, cx } from "./ui";

// 두 줄의 장소 이름이 같은 자리에서 시작하게 이름 칸의 폭을 맞춘다.
const WHO = "w-14 shrink-0 truncate text-[0.85rem] text-muted";

const errorText = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));

/** 설정의 내 위치 칸. 주소나 장소를 찾아 고르면 저장하고, 상대가 등록한 위치와 두 사람 사이 거리를 같이 보여 준다 */
export const LocationSetting = ({
  label,
  partnerLabel,
  distanceKm,
  partnerName,
  onChange,
}: {
  label: string | undefined;
  partnerLabel: string | undefined;
  distanceKm: number | null | undefined;
  partnerName: string | undefined;
  onChange: () => void;
}) => {
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<IPlace[]>();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();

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
  const search = () => run(async () => setPlaces(await searchPlaces(query.trim())));
  const choose = (place: IPlace) =>
    run(async () => {
      await setMyLocation(place);
      haptic("success");
      setQuery("");
      setPlaces(undefined);
      onChange();
    });
  const clear = () =>
    run(async () => {
      await clearMyLocation();
      onChange();
    });

  return (
    <>
      <p className="text-[0.8rem] break-keep text-muted">
        운명의 실 길이(직선거리)를 재는 데 쓰여요. 주로 있는 곳을 등록해 주세요! 등록한 곳은 상대에게도 보여요.
      </p>
      {label && (
        <div className="mt-3 flex items-center gap-2">
          {partnerName && <span className={WHO}>나</span>}
          <p className="min-w-0 flex-1 truncate font-bold">{label}</p>
          <Button variant="ghost" size="sm" disabled={isBusy} onClick={() => void clear()}>
            지우기
          </Button>
        </div>
      )}
      {partnerName && partnerLabel && (
        <div className={cx("flex items-center gap-2", label ? "mt-1" : "mt-3")}>
          <span className={WHO}>{partnerName}</span>
          <p className="min-w-0 flex-1 truncate font-bold">{partnerLabel}</p>
        </div>
      )}
      {partnerName && (
        <p className="mt-2.5 text-[0.85rem] text-muted">
          {distanceKm != null ? (
            <>
              운명의 실 <span className="font-bold text-thread">{formatDistance(distanceKm)}</span>
            </>
          ) : label ? (
            `${partnerName}님도 위치를 등록하면 거리가 보여요`
          ) : null}
        </p>
      )}
      <form
        className="mt-3 flex gap-2"
        onSubmit={event => {
          event.preventDefault();
          if (query.trim()) void search();
        }}
      >
        <input
          value={query}
          maxLength={60}
          enterKeyHint="search"
          placeholder={label ? "다른 곳으로 바꾸기" : "주소나 장소 이름"}
          onChange={event => setQuery(event.target.value)}
          className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-card px-4 outline-none placeholder:text-muted/70 focus:border-ink/40"
        />
        <Button type="submit" variant="primary" size="lg" disabled={isBusy || !query.trim()}>
          찾기
        </Button>
      </form>
      {places && (
        <ul className="mt-2 flex max-h-60 flex-col overflow-y-auto [scrollbar-gutter:stable] rounded-xl border border-line">
          {places.length === 0 && <li className="px-4 py-3 text-[0.9rem] text-muted">찾는 곳이 없어요</li>}
          {places.map(place => (
            <li key={`${place.label}-${place.lat}-${place.lng}`} className="border-b border-line last:border-b-0">
              <button type="button" disabled={isBusy} onClick={() => void choose(place)} className="w-full px-4 py-2.5 text-left hover:bg-paper">
                <span className="block truncate">{place.label}</span>
                {place.address && place.address !== place.label && <span className="block truncate text-[0.8rem] text-muted">{place.address}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-2 text-[0.85rem] text-thread">{error}</p>}
    </>
  );
};

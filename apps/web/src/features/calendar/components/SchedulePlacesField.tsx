import { useState } from "react";
import type { ISchedulePlace } from "@/features/calendar/api";
import { PlaceFieldSearch } from "@/features/map/components/PlaceField";
import { PlacePreview } from "@/features/map/components/PlacePreview";
import { haptic } from "@/shared/lib/haptics";
import { Button, cx, TAP_AREA_Y } from "@/shared/ui/ui";
import { PLACES_MAX, writtenPlace } from "@/features/calendar/scheduleForm";

const isPicked = (place: ISchedulePlace): place is ISchedulePlace & { lat: number; lng: number } => place.lat !== null && place.lng !== null;

const isSameSpot = (a: ISchedulePlace, b: ISchedulePlace) => a.label === b.label && a.lat === b.lat && a.lng === b.lng;

/**
 * 일정의 장소 칸. 하루에 여러 곳을 들르는 일정이라 장소를 적은 순서대로 여러 개 둔다.
 * 지도 미리보기는 자리를 많이 차지해서 한 번에 하나만 펴고, 장소 이름을 누르면 그 장소로 바꿔 편다
 */
export const SchedulePlacesField = ({
  places,
  onChange,
  onReplant,
  onPendingChange,
}: {
  places: ISchedulePlace[];
  onChange: (places: ISchedulePlace[]) => void;
  /** 검색칸에 적어 두고 아직 고르지 않은 글. 검색칸을 닫으면 빈 글로 알린다 */
  onPendingChange: (text: string) => void;
  /** 지도에서 뽑은 채 저장된 장소를 다시 꽂는다. 저장하지 않고 바로 꽂는다 */
  onReplant: { run: (placeId: string, onDone: () => void) => void; pendingId?: string };
}) => {
  const [isSearching, setIsSearching] = useState(false);
  const [previewIndex, setPreviewIndex] = useState<number>();
  const [replantedIds, setReplantedIds] = useState<string[]>([]);
  const closeSearch = () => {
    setIsSearching(false);
    onPendingChange("");
  };
  const add = (place: ISchedulePlace) => {
    closeSearch();
    if (places.some(each => isSameSpot(each, place))) {
      haptic("warning");
      return;
    }
    haptic("soft");
    onChange([...places, place]);
    if (isPicked(place)) setPreviewIndex(places.length);
  };
  const remove = (index: number) => {
    onChange(places.filter((_, each) => each !== index));
    setPreviewIndex(open => (open === undefined || open === index ? undefined : open > index ? open - 1 : open));
  };
  const preview = previewIndex === undefined ? undefined : places[previewIndex];
  const hasNewPicked = places.some(place => !place.id && isPicked(place));
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[0.9rem] font-bold">
        장소 <span className="font-normal text-muted">안 골라도 돼요{places.length > 0 && ` · ${places.length}곳`}</span>
      </span>
      {places.length > 0 && (
        <ol className="flex flex-col gap-1.5">
          {places.map((place, index) => {
            const isHidden = Boolean(place.id && place.mapHidden && !replantedIds.includes(place.id));
            const note = !isPicked(place) ? "글로만 적어서 지도에는 안 보여요" : isHidden ? "지도에서 뽑은 장소라 지도에는 안 보여요" : undefined;
            return (
              <li key={place.id ?? `${place.label}-${place.lat}-${place.lng}`} className="flex items-center gap-2 rounded-xl border border-line bg-card py-1.5 pr-1.5 pl-2">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-paper text-[0.75rem] font-bold tabular-nums">{index + 1}</span>
                <button
                  type="button"
                  disabled={!isPicked(place)}
                  aria-expanded={isPicked(place) ? previewIndex === index : undefined}
                  aria-label={isPicked(place) ? `${place.label} 지도 미리보기 ${previewIndex === index ? "접기" : "펴기"}` : undefined}
                  onClick={() => setPreviewIndex(open => (open === index ? undefined : index))}
                  className="min-w-0 flex-1 text-left leading-tight disabled:cursor-default"
                >
                  <span className={cx("block truncate font-bold", previewIndex === index && "underline decoration-ink/30 underline-offset-4")}>{place.label}</span>
                  {place.address && place.address !== place.label && <span className="mt-0.5 block truncate text-[0.8rem] text-muted">{place.address}</span>}
                  {note && <span className="mt-0.5 block truncate text-[0.75rem] text-muted">{note}</span>}
                </button>
                {isHidden && place.id && (
                  <Button
                    size="sm"
                    disabled={onReplant.pendingId === place.id}
                    onClick={() => {
                      const placeId = place.id;
                      if (placeId) onReplant.run(placeId, () => setReplantedIds(ids => [...ids, placeId]));
                    }}
                  >
                    다시 꽂기
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => remove(index)}>
                  빼기
                </Button>
              </li>
            );
          })}
        </ol>
      )}
      {preview && isPicked(preview) && <PlacePreview at={preview} label={preview.label} className="h-36" />}
      {isSearching ? (
        <PlaceFieldSearch
          initialQuery=""
          onPick={picked => add({ label: picked.label, address: picked.address, lat: picked.lat, lng: picked.lng })}
          onWrite={value => add(writtenPlace(value))}
          onCancel={closeSearch}
          onQueryChange={onPendingChange}
        />
      ) : (
        places.length < PLACES_MAX && (
          <button
            type="button"
            onClick={() => setIsSearching(true)}
            className={cx(
              "flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-line text-[0.9rem] text-muted hover:border-ink/40 hover:text-ink",
              places.length > 0 ? cx("h-10", TAP_AREA_Y) : "h-12",
            )}
          >
            <span className="text-[1.2rem] leading-none">+</span>
            {places.length > 0 ? "장소 더하기" : "장소 찾기"}
          </button>
        )
      )}
      {hasNewPicked && !isSearching && <p className="text-[0.8rem] break-keep text-muted">저장하면 지도에서 새로 고른 장소에 일정이 보여요.</p>}
    </div>
  );
};

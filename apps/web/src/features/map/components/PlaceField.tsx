import { useState } from "react";
import type { IPlace } from "@/shared/api/types";
import { haptic } from "@/shared/lib/haptics";
import { useMyPosition } from "@/features/map/myPosition";
import { PlacePreview } from "./PlacePreview";
import { PlaceSearch } from "./PlaceSearch";
import { Button } from "@/shared/ui/ui";

/** 고르지 않아도 되는 장소 한 곳. 처음에는 버튼만 두고, 누르면 그때 장소 검색창을 펴고 기기 위치를 받는다 */
export const PlaceField = ({
  label,
  place,
  hint,
  replant,
  onShowOnMap,
  onChange,
}: {
  label: string;
  place: IPlace | null;
  /** 고른 장소 밑에 덧붙이는 안내 */
  hint?: string;
  /** 지도에서 뽑은 장소면 준다. 지도 버튼 대신 다시 꽂기 버튼을 둔다 */
  replant?: { onClick: () => void; isPending: boolean };
  onShowOnMap: (() => void) | undefined;
  onChange: (place: IPlace | null) => void;
}) => {
  const [isSearching, setIsSearching] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[0.9rem] font-bold">
        {label} <span className="font-normal text-muted">안 골라도 돼요</span>
      </span>
      {isSearching ? (
        <PlaceFieldSearch
          onPick={next => {
            haptic("soft");
            onChange(next);
            setIsSearching(false);
          }}
          onCancel={() => setIsSearching(false)}
        />
      ) : place ? (
        <div className="rounded-xl border border-line bg-card p-2">
          <div className="flex items-center gap-2 pl-2">
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate font-bold">{place.label}</span>
              {place.address && place.address !== place.label && <span className="mt-0.5 block truncate text-[0.8rem] text-muted">{place.address}</span>}
            </span>
            {replant ? (
              <Button size="sm" disabled={replant.isPending} onClick={replant.onClick}>
                다시 꽂기
              </Button>
            ) : (
              onShowOnMap && (
                <Button size="sm" onClick={onShowOnMap}>
                  지도
                </Button>
              )
            )}
            <Button size="sm" onClick={() => setIsSearching(true)}>
              바꾸기
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onChange(null)}>
              빼기
            </Button>
          </div>
          {replant && <p className="mt-1 pl-2 text-[0.8rem] text-muted">지도에서 뽑은 장소라 지도에는 안 보여요</p>}
          <PlacePreview at={place} label={place.label} className="mt-2 h-36" />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIsSearching(true)}
          className="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-dashed border-line text-[0.9rem] text-muted hover:border-ink/40 hover:text-ink"
        >
          <span className="text-[1.2rem] leading-none">+</span>
          장소 찾기
        </button>
      )}
      {hint && !isSearching && <p className="text-[0.8rem] break-keep text-muted">{hint}</p>}
    </div>
  );
};

/** 검색창을 펼 때만 기기 위치를 받게 따로 둔다. 이미 허락했으면 바로 가까운 순으로 찾는다 */
const PlaceFieldSearch = ({ onPick, onCancel }: { onPick: (place: IPlace) => void; onCancel: () => void }) => {
  const { position, status, request } = useMyPosition();
  return (
    <div className="flex flex-col gap-1.5">
      <PlaceSearch autoFocus near={position} nearStatus={status} onAskNear={() => void request()} onPick={onPick} />
      <Button size="sm" variant="ghost" className="self-end" onClick={onCancel}>
        그만 찾기
      </Button>
    </div>
  );
};

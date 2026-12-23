import { useEffect, useRef, useState } from "react";
import type { IPlace } from "@/shared/api/types";
import { haptic } from "@/shared/lib/haptics";
import { useMyPosition } from "@/features/map/myPosition";
import type { IPendingPlace } from "@/features/map/pendingPlace";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import { PlacePreview } from "./PlacePreview";
import { PlaceSearch } from "./PlaceSearch";
import { Button } from "@/shared/ui/ui";

/** 검색으로 장소를 찾지 못해도 글로만 적어 둘 수 있는 칸에서 준다. 글로만 적은 곳은 좌표가 없어서 지도에 띄우지 않는다 */
export interface IPlaceFieldText {
  value: string;
  maxLength: number;
  onChange: (value: string) => void;
}

/** 고르지 않아도 되는 장소 한 곳. 처음에는 버튼만 두고, 누르면 그때 장소 검색창을 펴고 기기 위치를 받는다 */
export const PlaceField = ({
  label,
  place,
  text,
  hint,
  replant,
  pending,
  pendingNote,
  onShowOnMap,
  onChange,
}: {
  label: string;
  place: IPlace | null;
  text?: IPlaceFieldText;
  /** 고른 장소 밑에 덧붙이는 안내 */
  hint?: string;
  /** 지도에서 뽑은 장소면 준다. 지도 버튼 대신 다시 꽂기 버튼을 둔다 */
  replant?: { onClick: () => void; isPending: boolean };
  /** 적기만 하고 고르지 않은 채 저장하려는 것을 알려면 준다 */
  pending?: IPendingPlace;
  /** 찾아 준 것에서도 고르지 않고 저장하면 어떻게 되는지 알리는 말 */
  pendingNote?: string;
  onShowOnMap?: () => void;
  onChange: (place: IPlace | null) => void;
}) => {
  const [isSearching, setIsSearching] = useState(false);
  const writtenText = !place && text?.value.trim() ? text.value : undefined;
  const remove = () => {
    onChange(null);
    text?.onChange("");
  };
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[0.9rem] font-bold">
        {label} {!place && !writtenText && <span className="font-normal text-muted">안 골라도 돼요</span>}
      </span>
      {isSearching ? (
        <PlaceFieldSearch
          initialQuery={writtenText ?? ""}
          onPick={next => {
            haptic("soft");
            onChange(next);
            setIsSearching(false);
          }}
          onWrite={
            text &&
            (value => {
              haptic("soft");
              onChange(null);
              text.onChange(value.slice(0, text.maxLength));
              setIsSearching(false);
            })
          }
          onCancel={() => setIsSearching(false)}
          pending={pending}
          pendingNote={pendingNote}
        />
      ) : place || writtenText ? (
        <div className="rounded-xl border border-line bg-card p-2">
          <div className="flex items-center gap-2 pl-2">
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate font-bold">{place?.label ?? writtenText}</span>
              {place?.address && place.address !== place.label && <span className="mt-0.5 block truncate text-[0.8rem] text-muted">{place.address}</span>}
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
            <Button size="sm" variant="ghost" onClick={remove}>
              빼기
            </Button>
          </div>
          {replant && <p className="mt-1 pl-2 text-[0.8rem] text-muted">지도에서 뽑은 장소라 지도에는 안 보여요</p>}
          {place ? (
            <PlacePreview at={place} label={place.label} className="mt-2 h-36" />
          ) : (
            <p className="mt-1 pl-2 text-[0.8rem] break-keep text-muted">찾은 장소가 아니라 글로만 적어서 지도에는 안 보여요</p>
          )}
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
export const PlaceFieldSearch = ({
  initialQuery,
  onPick,
  onWrite,
  onCancel,
  onQueryChange,
  pending,
  pendingNote,
}: {
  initialQuery: string;
  onPick: (place: IPlace) => void;
  /** 주면 찾는 말을 장소 없이 글로만 적는 버튼을 둔다 */
  onWrite: ((value: string) => void) | undefined;
  onCancel: () => void;
  onQueryChange?: (query: string) => void;
  pending?: IPendingPlace;
  pendingNote?: string;
}) => {
  const { position, status, request } = useMyPosition();
  const [query, setQuery] = useState(initialQuery);
  const written = query.trim();
  const rootRef = useRef<HTMLDivElement>(null);
  const isAsking = pending?.isAsking ?? false;
  const changeQuery = (value: string) => {
    setQuery(value);
    onQueryChange?.(value);
    pending?.onQueryChange(value);
  };
  // 고르거나 그만 찾으면 이 칸이 사라져서, 적던 말이 남아 다음 저장을 막지 않게 비운다.
  const pendingRef = useLatestRef(pending);
  useEffect(() => () => pendingRef.current?.onQueryChange(""), [pendingRef]);
  // 저장 버튼은 창 맨 아래에 있어서, 찾은 것이 화면 밖에 펼쳐지지 않게 이 칸으로 올라온다.
  useEffect(() => {
    if (isAsking) rootRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [isAsking]);
  return (
    <div ref={rootRef} className="flex flex-col gap-1.5">
      <PlaceSearch
        autoFocus
        initialQuery={initialQuery}
        near={position}
        nearStatus={status}
        onAskNear={() => void request()}
        onPick={onPick}
        onQueryChange={changeQuery}
        searchFor={pending?.searchFor}
        onSearchedFor={pending?.onSearchedFor}
        note={
          isAsking && (
            <p role="status" className="mt-2 text-[0.85rem] break-keep">
              어느 곳인지 골라 주세요. <span className="text-muted">{pendingNote}</span>
            </p>
          )
        }
      />
      <div className="flex items-center justify-end gap-1.5">
        {onWrite && written && (
          <Button size="sm" className="max-w-[70%]" onClick={() => onWrite(written)}>
            <span className="min-w-0 truncate">“{written}” 이대로 적기</span>
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={onCancel}>
          그만 찾기
        </Button>
      </div>
    </div>
  );
};

import { useEffect, useRef, useState } from "react";
import type { IPlace } from "@/shared/api/types";
import { haptic } from "@/shared/lib/haptics";
import { useMyPosition } from "@/features/map/myPosition";
import type { IPendingPlace } from "@/features/map/pendingPlace";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import { PlacePreview } from "./PlacePreview";
import { PlaceSearch } from "./PlaceSearch";
import { AddBox, FormField } from "@/shared/ui/form";
import { Button, ChevronIcon } from "@/shared/ui/ui";

/** 고르지 않아도 되는 장소 한 곳. 비어 있으면 이름을 적은 AddBox만 두고, 누르면 그때 장소 검색창을 펴고 기기 위치를 받는다 */
export const PlaceField = ({
  label,
  place,
  hint,
  replant,
  pending,
  pendingNote,
  onShowOnMap,
  onChange,
}: {
  label: string;
  place: IPlace | null;
  /** 고른 장소 밑에 덧붙이는 안내 */
  hint?: string;
  /** 지도에서 뽑은 장소면 준다. 지도로 가는 대신 다시 꽂기 버튼을 둔다 */
  replant?: { onClick: () => void; isPending: boolean };
  /** 적기만 하고 고르지 않은 채 저장하려는 것을 알려면 준다 */
  pending?: IPendingPlace;
  /** 찾아 준 것에서도 고르지 않고 저장하면 어떻게 되는지 알리는 말 */
  pendingNote?: string;
  onShowOnMap?: () => void;
  onChange: (place: IPlace | null) => void;
}) => {
  const [isSearching, setIsSearching] = useState(false);
  // 누른 버튼이 사라지면서 초점을 잃지 않게, 한 번이라도 누른 뒤에는 새로 그리는 버튼이나 칸이 초점을 이어받는다.
  const [isTouched, setIsTouched] = useState(false);
  const search = () => {
    setIsTouched(true);
    setIsSearching(true);
  };
  if (!place && !isSearching) {
    const addBox = <AddBox label={label} autoFocus={isTouched} onClick={search} />;
    if (!hint) return addBox;
    return (
      <div className="flex flex-col gap-1.5">
        {addBox}
        <p className="text-[0.8rem] break-keep text-muted">{hint}</p>
      </div>
    );
  }
  const shown = isSearching || !place ? undefined : place;
  const name = shown && (
    <span className="min-w-0 flex-1 leading-tight break-keep">
      <span className="line-clamp-2 font-bold">{shown.label}</span>
      {shown.address && shown.address !== shown.label && <span className="mt-0.5 line-clamp-2 text-[0.8rem] text-muted">{shown.address}</span>}
    </span>
  );
  return (
    <FormField
      label={label}
      note={!isSearching && hint}
      takesFocus={isTouched && !isSearching}
      action={
        shown && (
          <Button size="sm" variant="ghost" aria-label={`${label} 바꾸기`} onClick={search}>
            바꾸기
          </Button>
        )
      }
      onRemove={
        shown &&
        (() => {
          setIsTouched(true);
          onChange(null);
        })
      }
    >
      {shown ? (
        <div className="rounded-xl border border-line bg-card p-2">
          {onShowOnMap && !replant ? (
            <button type="button" aria-label={`${shown.label} 지도에서 보기`} onClick={onShowOnMap} className="flex min-h-11 w-full items-center gap-2 pl-2 text-left active:opacity-60">
              {name}
              <span className="flex shrink-0 items-center text-[0.85rem] text-muted">
                지도
                <ChevronIcon direction="right" />
              </span>
            </button>
          ) : (
            <div className="flex min-h-11 items-center px-2">{name}</div>
          )}
          {replant && (
            <div className="mt-1 flex items-center gap-2 pl-2">
              <p className="min-w-0 flex-1 text-[0.8rem] leading-snug break-keep text-muted">지도에서 뽑은 장소라 지도에는 안 보여요</p>
              <Button size="sm" disabled={replant.isPending} onClick={replant.onClick}>
                다시 꽂기
              </Button>
            </div>
          )}
          <PlacePreview at={shown} label={shown.label} className="mt-2 h-32" />
        </div>
      ) : (
        <PlaceFieldSearch
          initialQuery=""
          onPick={next => {
            haptic("soft");
            onChange(next);
            setIsSearching(false);
          }}
          onWrite={undefined}
          onCancel={() => setIsSearching(false)}
          pending={pending}
          pendingNote={pendingNote}
        />
      )}
    </FormField>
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

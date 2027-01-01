import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { type ILatLng, type IPlace } from "@/shared/api/types";
import { useRecentPlaceSearches } from "@/shared/lib/settings";
import type { TPositionStatus } from "@/features/map/myPosition";
import { usePlaceSearch } from "@/features/map/usePlaceSearch";
import { autoVisitedBy, isPlaceDone, placeAddress, placeName, placeOf, recentFirst, type IMapPlace } from "@/features/map/mapPlaces";
import { Doodle, DoodleButton, DoorIcon, INK } from "@/features/pet/components/PetIcons";
import { AUTO_VISITED_HINTS } from "./MapFlags";
import { PlaceBadge } from "./MapPlaces";
import { PlaceNearHint, PlaceResults } from "./PlaceResults";
import { PLACE_QUERY_MAX } from "./PlaceSearch";
import { VisitedMarkIcon } from "./TravelIcons";
import { BackIcon, CloseIcon, cx, TAP_AREA_Y } from "@/shared/ui/ui";

const TOP = "top-[max(0.75rem,env(safe-area-inset-top))]";

const SearchIcon = () => (
  <Doodle className="size-6">
    <circle cx="20.6" cy="20.4" r="11" fill="#fffdf8" strokeWidth={3} />
    <path d="M28.8 29l9.4 9.6" strokeWidth={4.4} />
  </Doodle>
);

const ClearIcon = () => (
  <Doodle className="size-5">
    <path d="M14.6 14.2c6.4 6.2 12.6 12.8 18.8 19.4M33.6 14.6c-6.6 6-12.8 12.4-19 19" strokeWidth={4} />
  </Doodle>
);

// 나가기 버튼의 DoodleBlob이 칸 높이의 7.5%쯤을 위아래로 비우고 그려져서, 검색창도 같은 자리에 선을 그어야 두 테두리 위아래가 맞는다.
const BAR_HEIGHT = 40;
const BAR_TOP = 3;
const BAR_BOTTOM = 36.2;

/** 폭에 맞춰 삐뚤빼뚤한 알약 테두리를 그린다. 늘려 그리면 선 굵기와 흔들림이 같이 늘어나서 폭마다 길을 새로 만든다 */
const pillPath = (width: number) => {
  const r = (BAR_BOTTOM - BAR_TOP) / 2;
  const mid = BAR_TOP + r;
  const k = r * 0.56;
  const left = 3 + r;
  const right = width - 3 - r;
  const span = right - left;
  return [
    `M${left + 0.6} ${BAR_TOP + 0.6}`,
    `C${left + span * 0.33} ${BAR_TOP - 0.6} ${left + span * 0.66} ${BAR_TOP + 1} ${right} ${BAR_TOP + 0.2}`,
    `C${right + k} ${BAR_TOP + 0.2} ${width - 3.4} ${mid - k} ${width - 3.4} ${mid + 0.2}`,
    `C${width - 3.4} ${mid + k} ${right + k} ${BAR_BOTTOM} ${right - 1} ${BAR_BOTTOM}`,
    `C${right - span * 0.33} ${BAR_BOTTOM + 0.6} ${left + span * 0.33} ${BAR_BOTTOM - 0.8} ${left + 1} ${BAR_BOTTOM - 0.4}`,
    `C${left - k} ${BAR_BOTTOM - 0.4} 3.2 ${mid + k} 3.2 ${mid - 0.2}`,
    `C3.2 ${mid - k} ${left - k} ${BAR_TOP + 0.4} ${left + 0.6} ${BAR_TOP + 0.6}Z`,
  ].join(" ");
};

/** 검색창 바탕. 나가기 버튼과 같은 흰 바탕, 검은 손그림 선, 흔들림 필터를 쓴다 */
const DoodlePill = () => {
  const ref = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(0);
  const id = `pill${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  useLayoutEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    // 칸 높이는 글꼴과 글자 크기 설정을 따라 바뀐다. 폭을 BAR_HEIGHT 기준으로 바꿔 둬야 테두리가 칸보다 좁아지거나 낮아지지 않는다.
    const measure = () => {
      const box = svg.getBoundingClientRect();
      if (box.height > 0) setWidth((box.width / box.height) * BAR_HEIGHT);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);
  return (
    <svg ref={ref} aria-hidden className="absolute inset-0 size-full overflow-visible" viewBox={`0 0 ${Math.max(width, BAR_HEIGHT)} ${BAR_HEIGHT}`}>
      <defs>
        <filter id={id} x="-2%" y="-10%" width="104%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves={2} seed={4} result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale={1.6} xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
      {width > 0 && <path d={pillPath(width)} fill="#ffffff" stroke={INK} strokeWidth={1.9} strokeLinejoin="round" filter={`url(#${id})`} />}
    </svg>
  );
};

const matchesQuery = (place: IMapPlace, text: string) => {
  const key = text.replace(/\s/g, "").toLowerCase();
  return [placeName(place), placeAddress(place)].some(value => value.replace(/\s/g, "").toLowerCase().includes(key));
};

export interface IMapSearchProps {
  myId: string;
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  /** 검색창을 닫아도 고른 곳의 이름이 남아 있게 부모가 들고 있는 찾는 말 */
  query: string;
  onQueryChange: (query: string) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  /** 뒤로 가기 버튼. 지도 맞추기와 앱의 지도 로고 자리가 이 줄의 아래 끝을 쓴다 */
  barRef: RefObject<HTMLDivElement | null>;
  /** 지도에 등록한 모든 자리 */
  places: IMapPlace[];
  /** 지도에서 뽑아 둔 것만 있는 자리. 등록한 곳 아래에 점선 깃발로 보여 주고, 고르면 검색에서 찾은 곳처럼 지도에 더하기 창으로 넘긴다 */
  pulledPlaces: IMapPlace[];
  colorOf: (place: IMapPlace) => string;
  onShow: (place: IMapPlace) => void;
  /** 등록한 곳 줄의 갔던 곳 버튼. 깃발의 갔던 곳 표시를 켜고 끈다. 저절로 갔던 곳이 된 자리는 끄지 않고 까닭을 알린다 */
  onToggleVisited: (place: IMapPlace) => void;
  isMarking: boolean;
  onPick: (place: IPlace) => void;
  onBack: () => void;
  /** 기기 위치. 있으면 가게 이름을 가까운 순으로 찾는다 */
  near: ILatLng | undefined;
  nearStatus: TPositionStatus;
  onAskNear: () => void;
  /** 검색창 아래에 붙이는 줄. 검색 화면을 열면 가려서 숨긴다 */
  children?: ReactNode;
}

/**
 * 지도 맨 위의 검색창. 누르면 그 자리에 둔 채 아래로 검색 화면을 깔고, 최근에 찾은 말과 등록한 곳을 보여 준다.
 * 서버가 사람마다 찾는 횟수를 막아서 입력할 때마다 찾지 않고 Enter나 돋보기 버튼으로 찾는다. 그 전에는 등록한 곳 중 맞는 것만 추려 보여 준다
 */
export const MapSearch = ({ myId, isOpen, onOpen, onClose, query, onQueryChange, inputRef, barRef, places, pulledPlaces, colorOf, onShow, onToggleVisited, isMarking, onPick, onBack, near, nearStatus, onAskNear, children }: IMapSearchProps) => {
  const recent = useRecentPlaceSearches(myId);
  const { results, searched, isBusy, error, hasNear, search, clear } = usePlaceSearch({ near, onSearched: recent.remember });
  const listRef = useRef<HTMLDivElement>(null);
  // 검색 화면 전체가 굴러가서, 다시 찾으면 목록이 아니라 이 화면을 맨 위로 올린다.
  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
  }, [results]);
  const searchFor = (text: string) => {
    onQueryChange(text);
    void search(text);
  };

  const close = () => {
    inputRef.current?.blur();
    onClose();
  };
  const pick = (place: IPlace) => {
    onQueryChange(place.label);
    close();
    onPick(place);
  };
  const show = (place: IMapPlace) => {
    onQueryChange(placeName(place));
    close();
    onShow(place);
  };

  const text = query.trim();
  const shownResults = results && searched === text ? results : undefined;
  const matched = recentFirst(text ? places.filter(place => matchesQuery(place, text)) : places);
  const matchedPulled = recentFirst(text ? pulledPlaces.filter(place => matchesQuery(place, text)) : pulledPlaces);

  return (
    <>
      {/* 아래 줄까지 감싸서, 앱의 지도 로고와 지도 맞추기가 아래 줄 밑을 쓴다. */}
      <div ref={barRef} data-map-logo className={cx("absolute right-3 left-3 z-30 flex flex-col gap-1", TOP)}>
        <div data-map-block className="flex items-center gap-2">
          <DoodleButton label={isOpen ? "검색 닫기" : "나가기"} onClick={isOpen ? close : onBack} className="size-10! shrink-0 text-[#2d2b28]">
            {isOpen ? <BackIcon /> : <DoorIcon className="size-7" />}
          </DoodleButton>
          {/* 바탕이 늘 흰색이라 어두운 테마에서도 글씨는 어둡게 쓴다. */}
          <div className="relative flex h-10 min-w-0 flex-1 items-center gap-1 pr-2 pl-5 text-[#2d2b28] drop-shadow-sm">
            <DoodlePill />
            <input
              ref={inputRef}
              type="search"
              value={query}
              maxLength={PLACE_QUERY_MAX}
              enterKeyHint="search"
              aria-label="장소 찾기"
              placeholder={isOpen ? (hasNear ? "가게 이름이나 주소" : "주소나 장소 이름") : "장소나 주소를 찾아보세요"}
              onFocus={() => {
                if (!isOpen) onOpen();
              }}
              onChange={event => onQueryChange(event.target.value)}
              onKeyDown={event => {
                if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                event.preventDefault();
                void search(text);
              }}
              // 손그림 알약 안에 네모난 포커스 고리가 생기지 않게 끈다. 검색 화면이 열리는 것으로 포커스가 보인다.
              className="relative h-full min-w-0 flex-1 bg-transparent font-bold outline-none placeholder:font-normal placeholder:text-[#8a857c] focus-visible:shadow-none [&::-webkit-search-cancel-button]:hidden"
            />
            {query ? (
              <span className="relative flex shrink-0 items-center gap-1">
                {/* 키보드의 검색 키를 모르는 사람도 찾을 수 있게, 아직 이 말로 찾지 않았으면 돋보기를 둔다. */}
                {isOpen && text && searched !== text && (
                  <button
                    type="button"
                    aria-label="찾기"
                    disabled={isBusy}
                    onClick={() => {
                      inputRef.current?.blur();
                      void search(text);
                    }}
                    className={cx("flex size-8 items-center justify-center rounded-full active:scale-90 disabled:opacity-50", TAP_AREA_Y)}
                  >
                    <SearchIcon />
                  </button>
                )}
                <button
                  type="button"
                  aria-label="찾는 말 지우기"
                  onClick={() => {
                    onQueryChange("");
                    clear();
                    if (isOpen) inputRef.current?.focus();
                  }}
                  className={cx("flex size-8 items-center justify-center rounded-full active:scale-90", TAP_AREA_Y)}
                >
                  <ClearIcon />
                </button>
              </span>
            ) : (
              <span aria-hidden className="relative flex size-8 shrink-0 items-center justify-center">
                <SearchIcon />
              </span>
            )}
          </div>
        </div>
        {!isOpen && children}
      </div>
      {isOpen && (
        // 앱 지도는 웹뷰 아래에 있어서, 지도를 덮는 화면이라는 것을 aria-modal로 알려 손짓을 지도로 넘기지 않게 한다.
        <div
          data-map-block
          role="dialog"
          aria-modal
          aria-label="장소 찾기"
          className="absolute inset-0 z-20 flex flex-col bg-paper pt-[calc(max(0.75rem,env(safe-area-inset-top))+3.25rem)]"
        >
          <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6">
            <PlaceNearHint hasNear={hasNear} nearStatus={nearStatus} onAskNear={onAskNear} />
            {error && <p className="mt-2 text-[0.85rem] text-thread">{error}</p>}
            {isBusy && !shownResults && <p className="mt-4 text-[0.9rem] text-muted">찾는 중이에요</p>}
            {shownResults ? (
              <PlaceResults places={shownResults} onPick={pick} variant="plain" className="mt-2" />
            ) : (
              <>
                {!text && recent.searches.length > 0 && (
                  <section className="mt-5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-[0.85rem] font-bold text-muted">최근 찾은 말</h2>
                      <button type="button" onClick={recent.clear} className={cx("py-1 text-[0.8rem] text-muted active:opacity-60", TAP_AREA_Y)}>
                        모두 지우기
                      </button>
                    </div>
                    {/* 누르는 자리를 위아래로 넓힌 만큼 줄 사이를 띄워 윗줄과 겹치지 않게 한다. */}
                    <ul className="mt-2 flex flex-wrap gap-x-1.5 gap-y-3">
                      {recent.searches.map(word => (
                        <li key={word} className="flex items-center rounded-full border border-line bg-card text-[0.85rem]">
                          <button type="button" onClick={() => searchFor(word)} className={cx("py-1 pl-3 active:opacity-60", TAP_AREA_Y)}>
                            <span className="block max-w-48 truncate">{word}</span>
                          </button>
                          <button
                            type="button"
                            aria-label={`${word} 지우기`}
                            onClick={() => recent.forget(word)}
                            className={cx("flex size-7 items-center justify-center text-muted [&_svg]:size-3.5", TAP_AREA_Y)}
                          >
                            <CloseIcon />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {text && <p className="mt-4 text-[0.85rem] break-keep text-muted">입력을 마치고 돋보기나 키보드의 검색을 누르면 주소와 장소를 찾아요.</p>}
                {matched.length > 0 ? (
                  <section className="mt-5">
                    <h2 className="text-[0.85rem] font-bold text-muted">{text ? "등록한 곳 중 맞는 곳" : `등록한 곳 ${places.length}곳`}</h2>
                    <ul className="mt-1 flex flex-col">
                      {matched.map(place => {
                        const address = placeAddress(place);
                        const title = placeName(place);
                        const isDone = isPlaceDone(place);
                        const autoVisited = autoVisitedBy(place);
                        return (
                          <li key={place.key} className="flex items-center">
                            <button type="button" onClick={() => show(place)} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl py-1.5 pr-1 text-left active:bg-line">
                              <PlaceBadge place={place} color={colorOf(place)} />
                              <span className="min-w-0 flex-1 leading-tight">
                                <span className="block truncate font-bold">{title}</span>
                                {address && address !== title && <span className="block truncate text-[0.8rem] text-muted">{address}</span>}
                              </span>
                            </button>
                            <button
                              type="button"
                              aria-label={autoVisited ? `${title}: ${AUTO_VISITED_HINTS[autoVisited]}` : `${title} 갔던 곳 표시`}
                              aria-pressed={isDone}
                              disabled={isMarking}
                              onClick={() => onToggleVisited(place)}
                              className="flex size-11 shrink-0 items-center justify-center rounded-full active:opacity-60"
                            >
                              <VisitedMarkIcon className={cx("size-6", !isDone && "opacity-30 grayscale")} />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ) : (
                  !text && (
                    <p className="mt-5 text-[0.85rem] break-keep text-muted">
                      찾은 곳을 고르면 깃발을 꽂거나 먹도감에 추가하고 버킷리스트에 담을 수 있어요. 등록한 곳은 상대 지도에도 보여요.
                    </p>
                  )
                )}
                {matchedPulled.length > 0 && (
                  <section className="mt-5">
                    <h2 className="text-[0.85rem] font-bold text-muted">{text ? "뽑아 둔 곳 중 맞는 곳" : `뽑아 둔 곳 ${pulledPlaces.length}곳`}</h2>
                    <ul className="mt-1 flex flex-col">
                      {matchedPulled.map(place => {
                        const address = placeAddress(place);
                        const title = placeName(place);
                        return (
                          <li key={place.key}>
                            <button
                              type="button"
                              onClick={() => pick(placeOf(place))}
                              className="flex w-full items-center gap-2.5 rounded-xl py-1.5 pr-1 text-left active:bg-line"
                            >
                              <PlaceBadge place={place} color={colorOf(place)} />
                              <span className="min-w-0 flex-1 leading-tight">
                                <span className="block truncate font-bold">{title}</span>
                                {address && address !== title && <span className="block truncate text-[0.8rem] text-muted">{address}</span>}
                              </span>
                              <span className="shrink-0 pr-2 text-[0.8rem] text-muted">다시 꽂기</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
};

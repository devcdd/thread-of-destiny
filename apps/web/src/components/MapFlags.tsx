import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { searchPlaces, type IMapFlag, type IPlace } from "../api";
import { PALETTE, PALETTE_NAMES } from "../colors";
import { haptic } from "../haptics";
import type { IKakaoMap, IKakaoMaps } from "../kakaoMap";
import { ConfirmDialog } from "./ConfirmDialog";
import { Doodle } from "./character/PetIcons";
import type { ILatLng } from "../api";
import { FlagMark, MyLocationDot } from "./mapMarkers";
import { FLAG_FOOT, FlagIcon } from "./TravelIcons";
import { Button, CloseIcon, cx, Modal } from "./ui";

// 서버 server/map_flags.go의 flagNameMaxRunes와 같아야 한다.
const FLAG_NAME_MAX = 40;

/** 지도에 겹쳐 띄울 것. travel은 상대방 찾아가기, flag는 깃발 꽂기다 */
export type TMapLayer = "travel" | "flag";

export type TMapLayers = Record<TMapLayer, boolean>;

const errorText = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));

const LAYERS: { id: TMapLayer; label: string }[] = [
  { id: "travel", label: "상대방 찾아가기" },
  { id: "flag", label: "깃발 꽂기" },
];

/** 스위치의 찾아가기 쪽 아이콘. 구불구불한 빨간 실 */
const ThreadIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M5 27C8 18 12 18 15 24S22 32 25 25 32 16 35 23 41 31 44 21" stroke="#d2453b" strokeWidth={3.6} />
  </Doodle>
);

/** 지도 오른쪽 위에서 찾아가기와 깃발 꽂기를 하나씩 켜고 끄는 아이콘 두 개짜리 스위치. 둘 다 켜면 겹쳐 본다 */
export const MapLayerToggle = ({ layers, onToggle }: { layers: TMapLayers; onToggle: (layer: TMapLayer) => void }) => (
  <div
    data-map-block
    role="group"
    aria-label="지도에 보일 것"
    // 아이콘 선이 검정이라 어두운 테마에서도 보이게 밝은 바탕을 깐다.
    className="absolute top-[max(0.75rem,env(safe-area-inset-top))] right-3 z-10 flex gap-0.5 rounded-full bg-[#fff6ec] p-1 shadow-[0_2px_8px_rgb(0_0_0/0.25)]"
  >
    {LAYERS.map(({ id, label }) => (
      <button
        key={id}
        type="button"
        aria-label={label}
        aria-pressed={layers[id]}
        onClick={() => onToggle(id)}
        className={cx("flex size-10 items-center justify-center rounded-full transition-colors active:opacity-60", layers[id] ? "bg-[#f6cf5f]" : "opacity-55")}
      >
        {id === "travel" ? <ThreadIcon className="size-8" /> : <FlagIcon className="size-8" />}
      </button>
    ))}
  </div>
);

/** 카카오 JavaScript 지도 위의 깃발. 누르면 이름을 띄우거나 감춘다 */
export const FlagMarker = ({
  maps,
  map,
  flag,
  color,
  isSelected,
  onPress,
}: {
  maps: IKakaoMaps;
  map: IKakaoMap;
  flag: IMapFlag;
  color: string;
  isSelected: boolean;
  onPress: (flag: IMapFlag) => void;
}) => {
  const [holder] = useState(() => document.createElement("div"));
  const { lat, lng } = flag;
  useEffect(() => {
    // 이름을 띄운 깃발은 다른 깃발에 가리지 않게 올린다. 그래도 두 사람 사진과 가는 수단보다는 밑이다.
    const overlay = new maps.CustomOverlay({ map, position: new maps.LatLng(lat, lng), content: holder, xAnchor: FLAG_FOOT.x, yAnchor: FLAG_FOOT.y, zIndex: isSelected ? 1 : 0, clickable: true });
    return () => overlay.setMap(null);
  }, [maps, map, holder, lat, lng, isSelected]);
  return createPortal(
    <button type="button" aria-label={`${flag.name} 깃발`} aria-pressed={isSelected} onClick={() => onPress(flag)} className="block active:opacity-60">
      <FlagMark name={flag.name} color={color} isSelected={isSelected} />
    </button>,
    holder,
  );
};

/** 깃발을 누르면 지도 아래쪽에 뜨는 카드. 색을 고르거나 뽑는다 */
export const FlagCard = ({
  flag,
  color,
  onColor,
  onRemove,
  onClose,
}: {
  flag: IMapFlag;
  /** 지금 그려지는 색. 고른 색이 없으면 꽂은 사람의 색이다 */
  color: string;
  /** 색을 바꾼다. 실패하면 던져서 카드가 이유를 보여 주게 한다 */
  onColor: (flag: IMapFlag, color: string) => Promise<void>;
  onRemove: (flag: IMapFlag) => Promise<void>;
  onClose: () => void;
}) => {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [isRemoving, setRemoving] = useState(false);
  const pick = async (next: string) => {
    if (next === color) return;
    setIsBusy(true);
    setError(undefined);
    try {
      await onColor(flag, next);
      haptic("light");
    } catch (reason) {
      haptic("error");
      setError(errorText(reason));
    } finally {
      setIsBusy(false);
    }
  };
  return (
    <>
      <section
        data-map-block
        aria-label={`${flag.name} 깃발`}
        className="absolute right-3 bottom-[4.25rem] z-10 w-[min(19rem,calc(100%-1.5rem))] rounded-2xl bg-card p-3 text-ink shadow-[0_4px_16px_rgb(0_0_0/0.25)]"
      >
        <div className="flex items-start gap-2.5">
          {/* 아이콘 선이 검정이라 어두운 테마의 카드 위에서도 보이게 밝은 바탕을 깐다. */}
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#fff6ec]">
            <FlagIcon color={color} className="size-7" />
          </span>
          <span className="min-w-0 flex-1 pt-0.5 leading-tight">
            <span className="block truncate font-bold">{flag.name}</span>
            {flag.address && flag.address !== flag.name && <span className="mt-0.5 block truncate text-[0.8rem] text-muted">{flag.address}</span>}
          </span>
          <button type="button" aria-label="닫기" onClick={onClose} className="-mt-1 -mr-1 flex size-9 shrink-0 items-center justify-center rounded-full text-muted active:opacity-60">
            <CloseIcon />
          </button>
        </div>
        <div role="radiogroup" aria-label="깃발 색" className="mt-3 flex justify-between px-0.5">
          {PALETTE.map(swatch => (
            <button
              key={swatch}
              type="button"
              role="radio"
              aria-checked={swatch === color}
              aria-label={PALETTE_NAMES[swatch]}
              disabled={isBusy}
              onClick={() => void pick(swatch)}
              className={cx("size-7 rounded-full transition-transform active:scale-90", swatch === color && "ring-2 ring-ink ring-offset-2 ring-offset-card")}
              style={{ background: swatch }}
            />
          ))}
        </div>
        {error && <p className="mt-2 text-[0.85rem] text-thread">{error}</p>}
        <div className="mt-3 flex justify-end">
          <Button variant="ghost" size="sm" disabled={isBusy} onClick={() => setRemoving(true)}>
            깃발 뽑기
          </Button>
        </div>
      </section>
      {isRemoving && (
        <ConfirmDialog
          title="깃발을 뽑을까요?"
          description={`"${flag.name}" 깃발이 두 사람의 지도에서 사라져요.`}
          confirmLabel="뽑기"
          workingLabel="뽑는 중"
          onConfirm={() => onRemove(flag)}
          onClose={() => setRemoving(false)}
        />
      )}
    </>
  );
};

/** 카카오 JavaScript 지도 위의 내 위치 점. 위치가 바뀌면 오버레이를 다시 만들지 않고 옮긴다 */
export const MyLocationMarker = ({ maps, map, at, heading, color }: { maps: IKakaoMaps; map: IKakaoMap; at: ILatLng; heading: number | undefined; color?: string }) => {
  const [holder] = useState(() => document.createElement("div"));
  const overlayRef = useRef<ReturnType<typeof makeOverlay>>(undefined);
  const makeOverlay = (point: ILatLng) => new maps.CustomOverlay({ map, position: new maps.LatLng(point.lat, point.lng), content: holder, zIndex: 1 });
  const atRef = useRef(at);
  atRef.current = at;
  useEffect(() => {
    const overlay = makeOverlay(atRef.current);
    overlayRef.current = overlay;
    return () => overlay.setMap(null);
    // 지도가 바뀔 때만 새로 만들고, 위치는 아래에서 옮긴다.
  }, [maps, map, holder]);
  useEffect(() => {
    overlayRef.current?.setPosition(new maps.LatLng(at.lat, at.lng));
  }, [maps, at.lat, at.lng]);
  return createPortal(<MyLocationDot heading={heading} color={color} />, holder);
};

interface IFlagDialogProps {
  flags: IMapFlag[];
  colorOf: (flag: IMapFlag) => string;
  /** 깃발을 꽂는다. 실패하면 던져서 팝업이 이유를 보여 주게 한다 */
  onPlant: (flag: Pick<IMapFlag, "name" | "address" | "lat" | "lng">) => Promise<void>;
  onRemove: (flag: IMapFlag) => Promise<void>;
  /** 꽂아 둔 깃발을 골랐다. 지도가 그 자리로 간다 */
  onShow: (flag: IMapFlag) => void;
  onClose: () => void;
}

/** 깃발 꽂기 팝업. 주소나 장소를 찾아 고르고, 이름을 고쳐서 꽂는다. 꽂아 둔 깃발을 보고 뽑는 것도 여기서 한다 */
export const FlagDialog = ({ flags, colorOf, onPlant, onRemove, onShow, onClose }: IFlagDialogProps) => {
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<IPlace[]>();
  const [picked, setPicked] = useState<IPlace>();
  const [name, setName] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [removing, setRemoving] = useState<IMapFlag>();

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
  const pick = (place: IPlace) => {
    setError(undefined);
    setPicked(place);
    setName(place.label.slice(0, FLAG_NAME_MAX));
  };
  const plant = (place: IPlace) => run(() => onPlant({ name: name.trim(), address: place.address, lat: place.lat, lng: place.lng }));

  if (picked) {
    return (
      <Modal label="깃발 꽂기" title="깃발 꽂기" dismissible={false} onClose={onClose}>
        <form
          onSubmit={event => {
            event.preventDefault();
            if (name.trim()) void plant(picked);
          }}
        >
          <p className="font-bold break-keep">{picked.label}</p>
          {picked.address && picked.address !== picked.label && <p className="text-[0.85rem] break-keep text-muted">{picked.address}</p>}
          <label className="mt-4 block text-[0.85rem] text-muted" htmlFor="flag-name">
            깃발 이름
          </label>
          <input
            id="flag-name"
            value={name}
            maxLength={FLAG_NAME_MAX}
            enterKeyHint="done"
            placeholder="지도에 보일 이름"
            onChange={event => setName(event.target.value)}
            className="mt-1 h-12 w-full rounded-xl border border-line bg-card px-4 outline-none placeholder:text-muted/70 focus:border-ink/40"
          />
          <p className="mt-1.5 text-[0.8rem] break-keep text-muted">우리만의 이름으로 바꿔도 돼요. 꽂은 깃발은 상대 지도에도 보여요.</p>
          {error && <p className="mt-2 text-[0.85rem] text-thread">{error}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <Button disabled={isBusy} onClick={() => setPicked(undefined)}>
              다시 찾기
            </Button>
            <Button type="submit" variant="primary" disabled={isBusy || !name.trim()}>
              꽂기
            </Button>
          </div>
        </form>
      </Modal>
    );
  }

  return (
    <>
      <Modal label="깃발 꽂기" title="깃발 꽂기" dismissible={!query} onClose={onClose}>
        <form
          className="flex gap-2"
          onSubmit={event => {
            event.preventDefault();
            if (query.trim()) void search();
          }}
        >
          <input
            value={query}
            maxLength={60}
            enterKeyHint="search"
            placeholder="주소나 장소 이름"
            onChange={event => setQuery(event.target.value)}
            className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-card px-4 outline-none placeholder:text-muted/70 focus:border-ink/40"
          />
          <Button type="submit" variant="primary" size="lg" disabled={isBusy || !query.trim()}>
            찾기
          </Button>
        </form>
        {error && <p className="mt-2 text-[0.85rem] text-thread">{error}</p>}
        {places && (
          <ul className="mt-2 flex flex-col rounded-xl border border-line">
            {places.length === 0 && <li className="px-4 py-3 text-[0.9rem] text-muted">찾는 곳이 없어요</li>}
            {places.map(place => (
              <li key={`${place.label}-${place.lat}-${place.lng}`} className="border-b border-line last:border-b-0">
                <button type="button" onClick={() => pick(place)} className="w-full px-4 py-2.5 text-left hover:bg-paper active:bg-paper">
                  <span className="block truncate">{place.label}</span>
                  {place.address && place.address !== place.label && <span className="block truncate text-[0.8rem] text-muted">{place.address}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
        {!places && (
          <>
            <p className="mt-5 text-[0.85rem] text-muted">{flags.length > 0 ? `꽂아 둔 깃발 ${flags.length}개` : "찾은 곳을 고르면 지도에 깃발을 꽂아요. 꽂은 깃발은 상대 지도에도 보여요."}</p>
            {flags.length > 0 && (
              <ul className="mt-1 flex flex-col">
                {flags.map(flag => (
                  <li key={flag.id} className="flex items-center gap-1">
                    <button type="button" onClick={() => onShow(flag)} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl py-1.5 pr-1 text-left active:bg-line">
                      {/* 아이콘 선이 검정이라 어두운 테마의 카드 위에서도 보이게 밝은 바탕을 깐다. */}
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#fff6ec]">
                        <FlagIcon color={colorOf(flag)} className="size-7" />
                      </span>
                      <span className="min-w-0 flex-1 leading-tight">
                        <span className="block truncate font-bold">{flag.name}</span>
                        {flag.address && flag.address !== flag.name && <span className="block truncate text-[0.8rem] text-muted">{flag.address}</span>}
                      </span>
                    </button>
                    <Button variant="ghost" size="sm" aria-label={`${flag.name} 깃발 뽑기`} onClick={() => setRemoving(flag)}>
                      뽑기
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Modal>
      {removing && (
        <ConfirmDialog
          title="깃발을 뽑을까요?"
          description={`"${removing.name}" 깃발이 두 사람의 지도에서 사라져요.`}
          confirmLabel="뽑기"
          workingLabel="뽑는 중"
          onConfirm={() => onRemove(removing)}
          onClose={() => setRemoving(undefined)}
        />
      )}
    </>
  );
};

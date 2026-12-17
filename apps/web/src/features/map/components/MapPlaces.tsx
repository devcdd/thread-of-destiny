import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FLAG_MARKS, type IMapFlag, type TFlagMark, type TPlantFlag } from "@/features/map/api";
import { type IPlace } from "@/shared/api/types";
import { PALETTE, PALETTE_NAMES } from "@/shared/lib/colors";
import { formatEatenDay } from "@/features/foods/foods";
import { haptic } from "@/shared/lib/haptics";
import type { IKakaoMap, IKakaoMaps } from "@/shared/lib/kakaoMap";
import { isPlaceDone, metersBetween, PAIR_METERS, placeAddress, placeName, placeOf, type IMapPlace, type TPlacedFood } from "@/features/map/mapPlaces";
import { navigate } from "@/app/router";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { FLAG_MARK_LABELS } from "./MapFlags";
import { FLAG_MARK_ICONS, PlaceMark } from "./mapMarkers";
import { PlacePreview } from "./PlacePreview";
import { PlaceSearch, type IPlaceSearchMemo, type IPlaceSearchProps } from "./PlaceSearch";
import { FlagIcon, type TIcon } from "./TravelIcons";
import { BucketIcon } from "@/features/bucket/components/BucketIcon";
import { FoodBookIcon } from "@/features/foods/components/FoodBookIcon";
import { Button, ChevronIcon, CloseIcon, cx, Modal } from "@/shared/ui/ui";
import { errorText } from "@/shared/lib/errorText";

// 서버 server/map_flags.go의 flagNameMaxRunes와 같아야 한다.
const FLAG_NAME_MAX = 40;
// 서버 map_flags.go의 flagMemoMaxRunes와 같아야 한다.
const FLAG_MEMO_MAX = 200;
const MEMO_FIELD = "w-full resize-none rounded-xl border border-line bg-card px-3 py-2 text-[0.9rem] leading-snug outline-none placeholder:text-muted/70 focus:border-ink/40";
// 지도 마커(mapMarkers의 PlaceMark)와 같은 초록 테두리다.
const DONE_RING = "border-2 border-[#4a9a52] bg-[#dcefd6]";

/** 카카오 JavaScript 지도 위의 한 자리. 누르면 카드를 띄우거나 닫는다 */
export const PlaceMarker = ({
  maps,
  map,
  place,
  color,
  isSelected,
  onPress,
}: {
  maps: IKakaoMaps;
  map: IKakaoMap;
  place: IMapPlace;
  color: string;
  isSelected: boolean;
  onPress: (place: IMapPlace) => void;
}) => {
  const [holder] = useState(() => document.createElement("div"));
  const { lat, lng } = place;
  useEffect(() => {
    // 이름을 띄운 것은 다른 깃발에 가리지 않게 올린다. 그래도 두 사람 사진과 가는 수단보다는 밑이다.
    const overlay = new maps.CustomOverlay({ map, position: new maps.LatLng(lat, lng), content: holder, xAnchor: 0.5, yAnchor: 0.5, zIndex: isSelected ? 1 : 0, clickable: true });
    return () => overlay.setMap(null);
  }, [maps, map, holder, lat, lng, isSelected]);
  const name = placeName(place);
  return createPortal(
    <button type="button" aria-label={`${name} 깃발`} aria-pressed={isSelected} onClick={() => onPress(place)} className="block active:opacity-60">
      <PlaceMark name={name} color={color} isDone={isPlaceDone(place)} hasFood={place.foods.length > 0} hasBucket={place.buckets.length > 0} isSelected={isSelected} />
    </button>,
    holder,
  );
};

/** 목록과 카드에서 그 자리를 알리는 작은 깃발. 지도 마커처럼 붙은 것을 오른쪽 아래에 단다 */
const PlaceBadge = ({ place, color }: { place: IMapPlace; color: string }) => (
  // 아이콘 선이 검정이라 어두운 테마의 카드 위에서도 보이게 밝은 바탕을 깐다.
  <span className={cx("relative flex size-10 shrink-0 items-center justify-center rounded-full", isPlaceDone(place) ? DONE_RING : "bg-[#fff6ec]")}>
    <FlagIcon color={color} className="size-7" />
    {(place.foods.length > 0 || place.buckets.length > 0) && (
      <span className="absolute -right-1.5 -bottom-1 flex">
        {place.foods.length > 0 && <FoodBookIcon className="size-[1.15rem]" />}
        {place.buckets.length > 0 && <BucketIcon className={cx("size-[1.15rem]", place.foods.length > 0 && "-ml-2")} />}
      </span>
    )}
  </span>
);

/** 깃발 카드에 붙은 먹도감 음식과 버킷리스트 한 줄. 둘이 나란히 놓여서 높이와 아이콘 자리를 같은 틀로 맞춘다 */
const PlaceLinkRow = ({ thumb, title, detail, onOpen }: { thumb: ReactNode; title: string; detail: string; onOpen: () => void }) => (
  <button type="button" onClick={onOpen} className="flex w-full items-center gap-2 rounded-xl bg-paper py-1.5 pr-1.5 pl-1.5 text-left text-[0.85rem] active:opacity-60">
    {thumb}
    <span className="min-w-0 flex-1 leading-tight">
      <span className="block truncate font-bold">{title}</span>
      <span className="mt-0.5 block truncate text-[0.75rem] text-muted">{detail}</span>
    </span>
    <span className="shrink-0 text-muted">
      <ChevronIcon direction="right" />
    </span>
  </button>
);

// 아이콘 선이 검정이라 어두운 테마에서도 보이게 밝은 바탕을 깐다.
const LinkIcon = ({ children }: { children: ReactNode }) => <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#fff6ec]">{children}</span>;

const FoodRow = ({ food, today, onOpen }: { food: TPlacedFood; today: string; onOpen: () => void }) => (
  <PlaceLinkRow
    thumb={
      food.photo ? (
        <img src={food.photo.thumbUrl} alt="" className="size-9 shrink-0 rounded-lg object-cover" />
      ) : (
        <LinkIcon>
          <FoodBookIcon className="size-7" />
        </LinkIcon>
      )
    }
    title={food.name}
    detail={food.eatenOn ? `${formatEatenDay(food.eatenOn, today)}에 같이 먹음` : "아직 못 먹음"}
    onOpen={onOpen}
  />
);

/**
 * 지도의 깃발을 누르면 아래쪽에 뜨는 카드. 그 자리의 깃발과 먹도감 음식, 버킷리스트를 한데 보여 주고, 아직 없는 것만 더 담는다.
 * 음식에만 장소를 붙인 자리는 아직 깃발이 없어서, 이름이나 메모, 표시, 색을 처음 남길 때 부모가 깃발을 꽂는다
 */
export const PlaceCard = ({
  place,
  color,
  today,
  onColor,
  onRename,
  onMemo,
  onMarks,
  onRemove,
  onOpenFood,
  onAddFood,
  onAddBucket,
  onClose,
}: {
  place: IMapPlace;
  /** 지금 그려지는 색. 고른 색이 없으면 꽂은 사람의 색이다 */
  color: string;
  today: string;
  /** 아래 넷은 실패하면 던져서 카드가 이유를 보여 주게 한다 */
  onColor: (place: IMapPlace, color: string) => Promise<void>;
  onRename: (place: IMapPlace, name: string) => Promise<void>;
  /** 빈 문자열이면 메모를 지운다 */
  onMemo: (place: IMapPlace, memo: string) => Promise<void>;
  /** 단 표시를 통째로 바꾼다 */
  onMarks: (place: IMapPlace, marks: TFlagMark[]) => Promise<void>;
  onRemove: (flag: IMapFlag) => Promise<void>;
  onOpenFood: (food: TPlacedFood) => void;
  onAddFood: (place: IMapPlace) => void;
  onAddBucket: (place: IMapPlace) => void;
  onClose: () => void;
}) => {
  const { flag } = place;
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [isRemoving, setRemoving] = useState(false);
  // 고치는 중인 이름과 메모. undefined면 글자로 보여 준다.
  const [draftName, setDraftName] = useState<string>();
  const [draftMemo, setDraftMemo] = useState<string>();
  const name = placeName(place);
  const address = placeAddress(place);
  const memo = flag?.memo ?? "";
  const marks = flag?.marks ?? [];
  const run = async (task: () => Promise<void>) => {
    setIsBusy(true);
    setError(undefined);
    try {
      await task();
      haptic("light");
    } catch (reason) {
      haptic("error");
      setError(errorText(reason));
    } finally {
      setIsBusy(false);
    }
  };
  const toggleMark = (mark: TFlagMark) => {
    const next = marks.includes(mark) ? marks.filter(candidate => candidate !== mark) : FLAG_MARKS.filter(candidate => candidate === mark || marks.includes(candidate));
    void run(() => onMarks(place, next));
  };
  const saveName = () => {
    const next = draftName?.trim();
    if (!next || next === name) {
      setDraftName(undefined);
      return;
    }
    void run(async () => {
      await onRename(place, next);
      setDraftName(undefined);
    });
  };
  const saveMemo = () => {
    const next = draftMemo?.trim() ?? "";
    if (next === memo) {
      setDraftMemo(undefined);
      return;
    }
    void run(async () => {
      await onMemo(place, next);
      setDraftMemo(undefined);
    });
  };
  // 서버는 깃발 하나에 버킷리스트 하나만 이어서, 이미 이은 깃발에 또 담으면 같은 자리에 깃발이 하나 더 꽂힌다.
  const canAddBucket = !flag?.bucket;
  // 이미 담은 음식은 카드에서 열어 고치면 돼서, 같은 자리에 먹도감을 또 만들지 않는다.
  const canAddFood = place.foods.length === 0;
  return (
    <>
      <section
        data-map-block
        aria-label={`${name} 깃발`}
        // 음식이 여럿이라 길어지면 위쪽 버튼을 덮지 않게 카드 안에서 굴린다.
        className="absolute right-3 bottom-[4.25rem] z-10 max-h-[calc(100%-9rem)] w-[min(19rem,calc(100%-1.5rem))] overflow-y-auto overscroll-contain rounded-2xl bg-card p-3 text-ink shadow-[0_4px_16px_rgb(0_0_0/0.25)]"
      >
        <div className="flex items-start gap-2.5">
          <PlaceBadge place={place} color={color} />
          <span className="min-w-0 flex-1 pt-0.5 leading-tight">
            {draftName === undefined ? (
              <button
                type="button"
                aria-label={`${name} 이름 고치기`}
                onClick={() => {
                  setError(undefined);
                  setDraftName(name);
                }}
                // 눌러서 고칠 수 있는 이름인 것을 점선 밑줄로 알린다.
                className="block max-w-full truncate text-left font-bold underline decoration-ink/30 decoration-dotted underline-offset-4 active:opacity-60"
              >
                {name}
              </button>
            ) : (
              <form
                className="flex items-center gap-1"
                onSubmit={event => {
                  event.preventDefault();
                  saveName();
                }}
              >
                <input
                  autoFocus
                  aria-label="깃발 이름"
                  value={draftName}
                  maxLength={FLAG_NAME_MAX}
                  enterKeyHint="done"
                  disabled={isBusy}
                  onChange={event => setDraftName(event.target.value)}
                  onKeyDown={event => {
                    if (event.key === "Escape") setDraftName(undefined);
                  }}
                  className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-card px-2.5 font-bold outline-none focus:border-ink/40"
                />
                <Button type="submit" size="sm" variant="primary" disabled={isBusy || !draftName.trim()}>
                  저장
                </Button>
              </form>
            )}
            {address && address !== name && <span className="mt-0.5 block truncate text-[0.8rem] text-muted">{address}</span>}
          </span>
          <button type="button" aria-label="닫기" onClick={onClose} className="-mt-1 -mr-1 flex size-9 shrink-0 items-center justify-center rounded-full text-muted active:opacity-60">
            <CloseIcon />
          </button>
        </div>
        {draftMemo === undefined ? (
          <button
            type="button"
            aria-label={memo ? "메모 고치기" : "메모 남기기"}
            onClick={() => {
              setError(undefined);
              setDraftMemo(memo);
            }}
            className={cx(
              "mt-2.5 block w-full rounded-xl px-3 py-2 text-left text-[0.85rem] leading-snug break-keep whitespace-pre-line active:opacity-60",
              memo ? "bg-paper text-ink" : "border border-dashed border-line text-muted",
            )}
          >
            {memo || "+ 메모 남기기"}
          </button>
        ) : (
          <form
            className="mt-2.5 flex flex-col gap-1.5"
            onSubmit={event => {
              event.preventDefault();
              saveMemo();
            }}
          >
            <textarea
              autoFocus
              aria-label="깃발 메모"
              value={draftMemo}
              rows={3}
              maxLength={FLAG_MEMO_MAX}
              disabled={isBusy}
              placeholder="두 사람 다 볼 수 있어요"
              onChange={event => setDraftMemo(event.target.value)}
              onKeyDown={event => {
                if (event.key === "Escape") setDraftMemo(undefined);
              }}
              className={MEMO_FIELD}
            />
            <span className="flex justify-end gap-1.5">
              <Button size="sm" variant="ghost" disabled={isBusy} onClick={() => setDraftMemo(undefined)}>
                취소
              </Button>
              <Button type="submit" size="sm" variant="primary" disabled={isBusy}>
                저장
              </Button>
            </span>
          </form>
        )}
        {(place.foods.length > 0 || place.buckets.length > 0) && (
          <div className="mt-2.5 flex flex-col gap-1.5">
            {place.foods.map(food => (
              <FoodRow key={food.id} food={food} today={today} onOpen={() => onOpenFood(food)} />
            ))}
            {place.buckets.map(bucket => (
              <PlaceLinkRow
                key={bucket.id}
                thumb={
                  <LinkIcon>
                    <BucketIcon className="size-7" />
                  </LinkIcon>
                }
                title={bucket.title}
                detail="버킷리스트"
                onOpen={() => navigate("/decide/bucket")}
              />
            ))}
          </div>
        )}
        <div role="group" aria-label="깃발 표시" className="mt-2.5 grid grid-cols-3 gap-1.5">
          {FLAG_MARKS.map(mark => {
            const Icon = FLAG_MARK_ICONS[mark];
            const isOn = marks.includes(mark);
            return (
              <button
                key={mark}
                type="button"
                aria-pressed={isOn}
                disabled={isBusy}
                onClick={() => toggleMark(mark)}
                className={cx(
                  "flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[0.75rem] font-bold transition-colors active:opacity-60",
                  isOn ? "bg-paper text-ink shadow-[inset_0_0_0_1.5px_var(--color-ink)]" : "text-muted",
                )}
              >
                <Icon className={cx("size-6", !isOn && "opacity-45")} />
                {FLAG_MARK_LABELS[mark]}
              </button>
            );
          })}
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
              onClick={() => {
                if (swatch !== color) void run(() => onColor(place, swatch));
              }}
              className={cx("size-7 rounded-full transition-transform active:scale-90", swatch === color && "ring-2 ring-ink ring-offset-2 ring-offset-card")}
              style={{ background: swatch }}
            />
          ))}
        </div>
        {error && <p className="mt-2 text-[0.85rem] text-thread">{error}</p>}
        <div className="mt-3 flex items-center gap-1.5">
          <Button size="sm" aria-label={canAddFood ? "이 자리의 음식을 먹도감에 담기" : "이미 먹도감에 담은 자리예요"} disabled={isBusy || !canAddFood} onClick={() => onAddFood(place)} className="disabled:opacity-50">
            + 먹도감
          </Button>
          <Button size="sm" aria-label={canAddBucket ? "이 자리를 버킷리스트에 담기" : "이미 버킷리스트에 담은 자리예요"} disabled={isBusy || !canAddBucket} onClick={() => onAddBucket(place)} className="disabled:opacity-50">
            + 버킷리스트
          </Button>
          {flag && (
            <Button variant="ghost" size="sm" className="ml-auto" disabled={isBusy} onClick={() => setRemoving(true)}>
              깃발 뽑기
            </Button>
          )}
        </div>
      </section>
      {isRemoving && flag && (
        <ConfirmDialog
          title="깃발을 뽑을까요?"
          description={[
            `"${flag.name}" 깃발이 두 사람의 지도에서 사라져요.`,
            flag.bucket && "버킷리스트에 붙인 위치도 같이 빠져요.",
            place.foods.length > 0 && "먹도감 음식은 이 자리에 그대로 남아요.",
          ]
            .filter(Boolean)
            .join(" ")}
          confirmLabel="뽑기"
          workingLabel="뽑는 중"
          onConfirm={() => onRemove(flag)}
          onClose={() => setRemoving(false)}
        />
      )}
    </>
  );
};

const ADD_CHOICES: { kind: "flag" | "food" | "bucket"; label: string; hint: string; Icon: TIcon }[] = [
  { kind: "flag", label: "깃발 꽂기", hint: "이름과 메모를 적어 지도에 꽂아요", Icon: FlagIcon },
  { kind: "food", label: "먹도감에 담기", hint: "여기서 먹었거나 먹고 싶은 음식을 담아요", Icon: FoodBookIcon },
  { kind: "bucket", label: "버킷리스트에 담기", hint: "같이 가 보고 싶은 곳으로 담아요", Icon: BucketIcon },
];

interface IPlaceDialogProps {
  /** 지도에 등록한 모든 자리. 꺼 두거나 걸러 둔 것도 들어 있다 */
  places: IMapPlace[];
  colorOf: (place: IMapPlace) => string;
  /** 내 색. 꽂을 때 색을 고르지 않으면 이 색을 따른다 */
  myColor: string;
  /** 꽂을 때 처음 골라 둘 색. 빈 문자열이면 내 색이다 */
  plantColor: string;
  /** 깃발을 꽂는다. 실패하면 던져서 팝업이 이유를 보여 주게 한다 */
  onPlant: (flag: TPlantFlag) => Promise<void>;
  /** 고른 장소를 채운 먹도감 창을 연다 */
  onAddFood: (place: IPlace) => void;
  /** 고른 장소를 채운 버킷리스트 창을 연다 */
  /** hasFood는 고른 자리에 먹도감 음식이 이미 있는지다 */
  onAddBucket: (place: IPlace, hasFood: boolean) => void;
  /** 등록해 둔 자리를 골랐다. 지도가 그 자리로 간다 */
  onShow: (place: IMapPlace) => void;
  onClose: () => void;
  near: IPlaceSearchProps["near"];
  nearStatus: IPlaceSearchProps["nearStatus"];
  onAskNear: () => void;
}

/**
 * 지도에 더하기 팝업. 장소부터 찾아 고른 뒤에 깃발을 꽂을지, 먹도감이나 버킷리스트에 담을지 고른다.
 * 아직 찾지 않았을 때는 등록해 둔 자리를 보여 주고, 고르면 지도가 그리로 간다
 */
export const PlaceDialog = ({ places, colorOf, myColor, plantColor, onPlant, onAddFood, onAddBucket, onShow, onClose, near, nearStatus, onAskNear }: IPlaceDialogProps) => {
  const [query, setQuery] = useState("");
  const [memo] = useState<IPlaceSearchMemo>(() => ({ query: "" }));
  const [picked, setPicked] = useState<IPlace>();
  const [isPlanting, setPlanting] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState(plantColor);
  const [flagMemo, setFlagMemo] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();

  const pick = (place: IPlace) => {
    setError(undefined);
    setPicked(place);
    setName(place.label.slice(0, FLAG_NAME_MAX));
  };
  const plant = async (place: IPlace) => {
    setIsBusy(true);
    setError(undefined);
    try {
      await onPlant({ name: name.trim(), address: place.address, lat: place.lat, lng: place.lng, color, memo: flagMemo.trim() });
    } catch (reason) {
      haptic("error");
      setError(errorText(reason));
    } finally {
      setIsBusy(false);
    }
  };

  if (picked && isPlanting) {
    // 내 색은 비워 보내야 나중에 내 색을 바꿔도 깃발이 따라 바뀐다. 팔레트에 같은 색이 있으면 한 번만 보인다.
    const swatches = [{ value: "", hex: myColor, label: "내 색" }, ...PALETTE.filter(hex => hex !== myColor).map(hex => ({ value: hex, hex, label: PALETTE_NAMES[hex] }))];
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
          <label className="mt-4 block text-[0.85rem] text-muted" htmlFor="flag-memo">
            메모 <span className="text-muted/70">안 적어도 돼요</span>
          </label>
          <textarea
            id="flag-memo"
            value={flagMemo}
            rows={2}
            maxLength={FLAG_MEMO_MAX}
            placeholder="예: 다음에 꼭 같이 가 보기"
            onChange={event => setFlagMemo(event.target.value)}
            className={cx("mt-1", MEMO_FIELD)}
          />
          <p className="mt-4 flex items-center gap-1.5 text-[0.85rem] text-muted">
            깃발 색
            <FlagIcon color={color || myColor} className="size-5" />
          </p>
          <div role="radiogroup" aria-label="깃발 색" className="mt-1.5 flex flex-wrap gap-2.5">
            {swatches.map(swatch => (
              <button
                key={swatch.value || "mine"}
                type="button"
                role="radio"
                aria-checked={swatch.value === color}
                aria-label={swatch.label}
                disabled={isBusy}
                onClick={() => setColor(swatch.value)}
                className={cx("size-7 rounded-full transition-transform active:scale-90", swatch.value === color && "ring-2 ring-ink ring-offset-2 ring-offset-card")}
                style={{ background: swatch.hex }}
              />
            ))}
          </div>
          {error && <p className="mt-2 text-[0.85rem] text-thread">{error}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <Button disabled={isBusy} onClick={() => setPlanting(false)}>
              뒤로
            </Button>
            <Button type="submit" variant="primary" disabled={isBusy || !name.trim()}>
              꽂기
            </Button>
          </div>
        </form>
      </Modal>
    );
  }

  if (picked) {
    // 이미 등록한 자리를 다시 찾았으면 있는 것을 알리고, 겹치는 것은 고르지 못하게 뺀다.
    const here = places
      .map(place => ({ place, meters: metersBetween(picked, place) }))
      .filter(({ meters }) => meters <= PAIR_METERS)
      .sort((a, b) => a.meters - b.meters)[0]?.place;
    const choices = ADD_CHOICES.filter(({ kind }) => (kind === "flag" ? !here?.flag : kind === "bucket" ? !here?.flag?.bucket : !here?.foods.length));
    const choose = (kind: (typeof ADD_CHOICES)[number]["kind"]) => {
      if (kind === "flag") setPlanting(true);
      else if (kind === "food") onAddFood(picked);
      // 깃발이 있는 자리는 깃발 좌표를 그대로 보내야 서버가 새로 꽂지 않고 그 깃발과 잇는다.
      else onAddBucket(here?.flag ? placeOf(here) : picked, Boolean(here?.foods.length));
    };
    return (
      <Modal label="지도에 더하기" title="지도에 더하기" dismissible={false} onClose={onClose}>
        <p className="font-bold break-keep">{picked.label}</p>
        {picked.address && picked.address !== picked.label && <p className="text-[0.85rem] break-keep text-muted">{picked.address}</p>}
        <PlacePreview at={picked} label={picked.label} className="mt-2.5 h-36" />
        {here && (
          <button type="button" onClick={() => onShow(here)} className="mt-3 flex w-full items-center gap-2.5 rounded-xl bg-paper py-2 pr-2 pl-2 text-left active:opacity-60">
            <PlaceBadge place={here} color={colorOf(here)} />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block text-[0.8rem] text-muted">이미 등록한 곳이에요</span>
              <span className="block truncate font-bold">{placeName(here)}</span>
            </span>
            <span className="shrink-0 text-[0.85rem] text-muted">지도에서 보기</span>
          </button>
        )}
        <div className="mt-3 flex flex-col gap-1">
          {choices.map(({ kind, label, hint, Icon }) => (
            <button key={kind} type="button" onClick={() => choose(kind)} className="flex items-center gap-3 rounded-xl border border-line py-2 pr-2 pl-2 text-left active:bg-paper">
              {/* 아이콘 선이 검정이라 어두운 테마의 카드 위에서도 보이게 밝은 바탕을 깐다. */}
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#fff6ec]">
                <Icon className="size-7" />
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block font-bold">{label}</span>
                <span className="mt-0.5 block text-[0.8rem] break-keep text-muted">{hint}</span>
              </span>
              <span className="shrink-0 text-muted">
                <ChevronIcon direction="right" />
              </span>
            </button>
          ))}
        </div>
        <div className="mt-4 flex justify-end">
          <Button onClick={() => setPicked(undefined)}>다시 찾기</Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal label="지도에 더하기" title="지도에 더하기" dismissible={!query} onClose={onClose}>
      <PlaceSearch near={near} nearStatus={nearStatus} onAskNear={onAskNear} onPick={pick} onQueryChange={setQuery} memo={memo}>
        <p className="mt-5 text-[0.85rem] break-keep text-muted">
          {places.length > 0 ? `등록한 곳 ${places.length}곳` : "찾은 곳을 고르면 깃발을 꽂거나 먹도감, 버킷리스트에 담을 수 있어요. 등록한 곳은 상대 지도에도 보여요."}
        </p>
        {places.length > 0 && (
          <ul className="mt-1 flex max-h-[min(24rem,45dvh)] flex-col overflow-y-auto overscroll-contain [scrollbar-gutter:stable]">
            {places.map(place => {
              const address = placeAddress(place);
              const title = placeName(place);
              return (
                <li key={place.key}>
                  <button type="button" onClick={() => onShow(place)} className="flex w-full min-w-0 items-center gap-2.5 rounded-xl py-1.5 pr-1 text-left active:bg-line">
                    <PlaceBadge place={place} color={colorOf(place)} />
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate font-bold">{title}</span>
                      {address && address !== title && <span className="block truncate text-[0.8rem] text-muted">{address}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </PlaceSearch>
    </Modal>
  );
};

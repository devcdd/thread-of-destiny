import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { createFood, deleteFood, deleteFoodPhoto, updateFood, uploadFoodPhoto, type IFoodItem, type IMe, type IPlace, type TFoodCategory } from "../../api";
import {
  cleanFoodName,
  countFoods,
  filterFoods,
  foodNameKey,
  formatEatenDay,
  formatFoodNo,
  hasFoodNamed,
  numberFoods,
  searchFoods,
  sortFoods,
  suggestFoods,
  type INumberedFood,
  type TFoodFilter,
} from "../../foods";
import { haptic } from "../../haptics";
import { heicToJpeg, isHeicFile } from "../../heic";
import { josa } from "../../josa";
import { useMyPosition } from "../../myPosition";
import { queryKeys, useFoods } from "../../queries";
import { navigate } from "../../router";
import { FOOD_PHOTO_SIDE, shrinkPhoto } from "../../resizePhoto";
import { ImageViewer } from "../ImageViewer";
import { PlacePreview } from "../PlacePreview";
import { PlaceSearch } from "../PlaceSearch";
import { BackTitle, goBackOr, PageHeader } from "../PageHeader";
import { PHOTO_ACCEPT, PHOTO_MAX_BYTES } from "../Photos";
import { useToast } from "../Toast";
import { useFoodSort } from "../../settings";
import { FoodCategorySelect } from "./FoodCategorySelect";
import { FoodPicker } from "./FoodPicker";
import { ConfettiIcon } from "../character/PetIcons";
import { Button, cx, DateInput, Modal, Segmented } from "../ui";

// 서버의 foodNameMaxRunes, foodMemoMaxRunes와 맞춘다.
const NAME_MAX = 30;
const MEMO_MAX = 100;

const goBack = goBackOr("/gifts");

const errorText = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));

interface IColors {
  mine: string;
  partner: string;
}

/** 두 사람이 먹고 싶은 음식을 직접 담고, 같이 먹으면 먹은 날과 사진으로 칸을 채우는 도감 */
export const FoodDex = ({ me, colors }: { me: IMe; colors: IColors }) => {
  const foodsQuery = useFoods();
  const items = foodsQuery.data?.items;
  const error = foodsQuery.error?.message;
  const [filter, setFilter] = useState<TFoodFilter>("all");
  const [sort, setSort] = useFoodSort();
  const [query, setQuery] = useState("");
  // undefined면 닫혀 있고, null이면 새로 담고, 음식이면 그 음식을 고친다.
  const [editing, setEditing] = useState<IFoodItem | null>();
  const [isPicking, setIsPicking] = useState(false);
  const partnerName = me.partner?.nickname ?? "상대";
  const numbered = useMemo(() => items && numberFoods(items), [items]);
  const counts = countFoods(items ?? []);
  const filtered = numbered && filterFoods(numbered, filter);
  const shown = filtered && sortFoods(searchFoods(filtered, query), sort);

  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader
        end={
          <Button variant="primary" onClick={() => setEditing(null)}>
            새 음식
          </Button>
        }
      >
        <BackTitle title="먹도감" onBack={goBack} />
      </PageHeader>
      {error && <p className="mt-4 text-center text-thread">{error}</p>}
      {numbered === undefined && !error && <p className="animate-[fade-in_200ms_400ms_both] py-16 text-center text-muted">불러오는 중</p>}
      {numbered && shown && (
        <>
          <Progress eaten={counts.eaten} total={counts.total} wish={counts.wish} partnerName={partnerName} />
          {counts.total > 0 && (
            <div className="mt-4">
              <div className="flex items-center gap-2">
                <Segmented
                  options={[
                    { id: "all", label: `전체 ${counts.total}` },
                    { id: "eaten", label: `먹은 음식 ${counts.eaten}` },
                    { id: "wish", label: `먹을 음식 ${counts.wish}` },
                  ]}
                  value={filter}
                  onChange={setFilter}
                />
                <Button size="sm" className="ml-auto" onClick={() => setIsPicking(true)}>
                  랜덤 뽑기
                </Button>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="search"
                  value={query}
                  enterKeyHint="search"
                  placeholder="음식 이름이나 메모로 찾기"
                  onChange={event => setQuery(event.target.value)}
                  className="h-10 min-w-0 flex-1 rounded-full border border-line bg-card px-4 text-[0.95rem] outline-none placeholder:text-muted/70 focus:border-ink/40"
                />
                <Segmented
                  options={[
                    { id: "oldest", label: "등록순" },
                    { id: "newest", label: "최신순" },
                  ]}
                  value={sort}
                  onChange={setSort}
                />
              </div>
            </div>
          )}
          {counts.total > 0 && shown.length === 0 && query.trim() !== "" && filtered.length > 0 && (
            <p className="py-16 text-center break-keep text-muted">“{query.trim()}”에 맞는 음식이 없어요.</p>
          )}
          {counts.total > 0 && filtered.length === 0 && (
            <p className="py-16 text-center break-keep text-muted">
              {filter === "eaten" ? "아직 같이 먹은 음식이 없어요." : "담아 둔 음식을 다 먹었어요."}
            </p>
          )}
          <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {shown.map(food => (
              <li key={food.id}>
                <FoodCard
                  food={food}
                  today={me.today}
                  authorColor={food.authorId === me.user.id ? colors.mine : colors.partner}
                  authorLabel={food.authorId === me.user.id ? "내가 담음" : `${josa(partnerName, "이", "가")} 담음`}
                  onOpen={() => setEditing(food)}
                />
              </li>
            ))}
          </ul>
        </>
      )}
      {isPicking && numbered && (
        <FoodPicker
          items={numbered}
          onOpen={food => {
            setIsPicking(false);
            setEditing(food);
          }}
          onClose={() => setIsPicking(false)}
        />
      )}
      {editing !== undefined && (
        // 비슷한 음식을 눌러 다른 음식으로 넘어가면 적던 내용을 버리고 새로 연다.
        <FoodEditor
          key={editing?.id ?? "new"}
          item={editing}
          items={numbered ?? []}
          today={me.today}
          onOpen={setEditing}
          onClose={() => setEditing(undefined)}
        />
      )}
    </main>
  );
};

const Progress = ({ eaten, total, wish, partnerName }: { eaten: number; total: number; wish: number; partnerName: string }) => {
  const caption =
    total === 0
      ? `${josa(partnerName, "과", "와")} 먹고 싶은 음식을 하나씩 담아 봐요.`
      : wish === 0
        ? "담아 둔 음식을 다 먹었어요. 새로 담아 볼까요?"
        : `아직 못 먹은 음식이 ${wish}개 남았어요.`;
  return (
    <section className="mt-1 rounded-3xl border border-line bg-card px-5 py-4">
      <p className="flex items-baseline gap-1.5">
        <span className="font-bold">같이 먹은 음식</span>
        <span className="ml-auto text-[1.4rem] leading-none font-bold tabular-nums">{eaten}</span>
        <span className="text-muted tabular-nums">/ {total}</span>
      </p>
      <div
        role="progressbar"
        aria-label="먹도감을 채운 정도"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={eaten}
        className="mt-3 h-2 overflow-hidden rounded-full bg-line"
      >
        <div className="h-full rounded-full bg-thread transition-[width] duration-300" style={{ width: `${total === 0 ? 0 : (eaten / total) * 100}%` }} />
      </div>
      <p className="mt-2.5 text-[0.85rem] break-keep text-muted">{caption}</p>
    </section>
  );
};

const FoodCard = ({
  food,
  today,
  authorColor,
  authorLabel,
  onOpen,
}: {
  food: INumberedFood;
  today: string;
  authorColor: string;
  authorLabel: string;
  onOpen: () => void;
}) => {
  const isEaten = food.eatenOn !== null;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cx(
        "flex size-full flex-col rounded-2xl border p-1.5 text-left hover:border-ink/30 active:opacity-60",
        isEaten ? "border-line bg-card" : "border-dashed border-ink/20",
      )}
    >
      <span className="flex items-center justify-between px-1 pb-1">
        <span className="font-sans text-[0.7rem] text-muted tabular-nums">{formatFoodNo(food.no)}</span>
        <span aria-hidden className="size-1.5 rounded-full" style={{ background: authorColor }} />
        <span className="sr-only">{authorLabel}</span>
      </span>
      <span className={cx("flex aspect-square items-center justify-center overflow-hidden rounded-xl", isEaten ? "bg-[#4a9a52]/10" : "bg-ink/4")}>
        {food.photo ? (
          // 아직 안 먹은 음식은 사진이 있어도 흐리게 두어 빈칸처럼 보이게 한다.
          <img src={food.photo.thumbUrl} alt="" loading="lazy" className={cx("size-full object-cover", !isEaten && "opacity-30 grayscale")} />
        ) : isEaten ? (
          <span aria-hidden className="-rotate-6 rounded-full bg-[#4a9a52] px-2.5 py-0.5 text-[0.8rem] font-bold whitespace-nowrap text-white">
            완료
          </span>
        ) : (
          <span aria-hidden className="text-[2rem] leading-none font-bold text-muted/30">
            ?
          </span>
        )}
      </span>
      <span className={cx("mt-1.5 line-clamp-2 px-1 text-[0.85rem] leading-snug font-bold break-keep", !isEaten && "text-muted")}>{food.name}</span>
      <span className="mt-auto truncate px-1 pt-0.5 pb-0.5 text-[0.72rem] text-muted">{food.eatenOn ? formatEatenDay(food.eatenOn, today) : "아직 못 먹음"}</span>
    </button>
  );
};

const FIELD = "h-12 rounded-xl border border-line bg-card px-4 outline-none placeholder:text-muted/70 focus:border-ink/40";

/** 이름을 치는 동안 보여 주는, 이미 담은 비슷한 음식. 누르면 그 음식을 연다 */
const SimilarFoods = ({ foods, name, today, onOpen }: { foods: INumberedFood[]; name: string; today: string; onOpen: (food: INumberedFood) => void }) => (
  <ul aria-label="이미 담은 비슷한 음식" className="overflow-hidden rounded-xl border border-line">
    {foods.map(food => (
      <li key={food.id} className="border-b border-line last:border-b-0">
        <button
          type="button"
          onClick={() => onOpen(food)}
          className="flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-ink/4 active:opacity-60"
        >
          <span className="shrink-0 font-sans text-[0.7rem] text-muted tabular-nums">{formatFoodNo(food.no)}</span>
          <span className={cx("min-w-0 flex-1 truncate text-[0.9rem] font-bold", foodNameKey(food.name) === foodNameKey(name) && "text-thread")}>
            {food.name}
          </span>
          <span className="shrink-0 text-[0.75rem] text-muted">{food.eatenOn ? formatEatenDay(food.eatenOn, today) : "아직 못 먹음"}</span>
        </button>
      </li>
    ))}
  </ul>
);

/**
 * item이 null이면 새로 담고, 있으면 고치거나 지운다. 사진은 저장을 눌러야 올라가거나 빠진다.
 * 지도 화면도 먹도감 카드의 수정하기로 이 창을 띄운다. 그때는 onShowPlace로 지도 안에서 그 자리로 간다
 */
export const FoodEditor = ({
  item,
  items,
  today,
  onOpen,
  onClose,
  onShowPlace = food => navigate(`/settings/map?food=${food.id}`),
  onSaved,
}: {
  item: IFoodItem | null;
  items: INumberedFood[];
  today: string;
  onOpen: (food: INumberedFood) => void;
  onClose: () => void;
  onShowPlace?: (food: IFoodItem) => void;
  /** 음식과 사진까지 다 저장한 뒤 창을 닫기 바로 전에 부른다 */
  onSaved?: (food: IFoodItem) => void;
}) => {
  const queryClient = useQueryClient();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(item?.name ?? "");
  const [memo, setMemo] = useState(item?.memo ?? "");
  const [categories, setCategories] = useState<TFoodCategory[]>(item?.categories ?? []);
  const [place, setPlace] = useState<IPlace | null>(item?.place ?? null);
  const [status, setStatus] = useState<"wish" | "eaten">(item?.eatenOn ? "eaten" : "wish");
  const [eatenOn, setEatenOn] = useState(item?.eatenOn ?? today);
  const [picked, setPicked] = useState<{ file: File; url: string }>();
  const [isPhotoRemoved, setIsPhotoRemoved] = useState(false);
  // 음식은 저장됐는데 사진만 실패했을 때, 다시 저장하면 새로 담지 않고 그 음식을 고친다.
  const [savedId, setSavedId] = useState(item?.id);
  const [isBusy, setIsBusy] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isViewing, setIsViewing] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!picked) return;
    return () => URL.revokeObjectURL(picked.url);
  }, [picked]);

  const isEaten = status === "eaten";
  const keptPhoto = isPhotoRemoved ? null : (item?.photo ?? null);
  const photoUrl = picked?.url ?? keptPhoto?.url;
  const isDuplicate = hasFoodNamed(items, name, savedId);
  // 고치려고 연 음식은 이름을 건드리기 전까지 비슷한 음식을 띄우지 않는다.
  const similar = name === item?.name ? [] : suggestFoods(items, name, savedId);
  const canSave = cleanFoodName(name) !== "" && !isDuplicate && (!isEaten || eatenOn !== "") && !isBusy && !isConverting;

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setIsConverting(true);
    setError(undefined);
    try {
      const ready = await shrinkPhoto(isHeicFile(file) ? await heicToJpeg(file) : file, FOOD_PHOTO_SIDE);
      if (ready.size > PHOTO_MAX_BYTES) throw new Error("사진은 한 장에 20MB까지 올릴 수 있어요.");
      setPicked({ file: ready, url: URL.createObjectURL(ready) });
      haptic("soft");
    } catch (reason) {
      haptic("warning");
      setError(errorText(reason));
    } finally {
      setIsConverting(false);
    }
  };

  const save = async () => {
    if (!canSave) return;
    setIsBusy(true);
    setError(undefined);
    const input = { name: cleanFoodName(name), memo: memo.trim(), eatenOn: isEaten ? eatenOn : null, categories, place };
    try {
      const saved = savedId ? await updateFood(savedId, input) : await createFood(input);
      setSavedId(saved.id);
      // 사진은 같이 먹은 기록이라, 먹을 음식으로 저장하면 있던 사진도 뺀다.
      const uploads = isEaten && picked;
      try {
        if (uploads) await uploadFoodPhoto(saved.id, picked.file);
        else if ((isPhotoRemoved || !isEaten) && saved.photo) await deleteFoodPhoto(saved.id);
      } catch (reason) {
        throw new Error(`음식은 저장했는데 사진을 ${uploads ? "올리지" : "빼지"} 못했어요. ${errorText(reason)}`);
      }
      if (isEaten && !item?.eatenOn) {
        haptic("success");
        toast("먹도감 한 칸을 채웠어요!", "success", <ConfettiIcon className="size-6" />);
      } else {
        toast(item ? "고쳤어요" : "먹도감에 담았어요");
      }
      onSaved?.(saved);
      onClose();
    } catch (reason) {
      haptic("error");
      setError(errorText(reason));
    } finally {
      void queryClient.invalidateQueries({ queryKey: queryKeys.foods });
      setIsBusy(false);
    }
  };

  const remove = async () => {
    if (!item) return;
    setIsBusy(true);
    setError(undefined);
    try {
      await deleteFood(item.id);
      toast("지웠어요");
      onClose();
    } catch (reason) {
      haptic("error");
      setError(errorText(reason));
    } finally {
      void queryClient.invalidateQueries({ queryKey: queryKeys.foods });
      setIsBusy(false);
    }
  };

  return (
    // 사진을 크게 보는 동안에는 Esc가 사진만 닫게 한다.
    <Modal label={item ? "음식 고치기" : "새 음식"} title={item ? "음식 고치기" : "먹도감에 담기"} dismissible={!isViewing} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={event => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="flex flex-col gap-2">
          <Segmented
            options={[
              { id: "wish", label: "먹을 음식" },
              { id: "eaten", label: "먹은 음식" },
            ]}
            value={status}
            onChange={next => {
              haptic("selection");
              setStatus(next);
            }}
          />
          {!isEaten && photoUrl && <p className="text-[0.8rem] break-keep text-muted">먹을 음식으로 저장하면 사진은 빠져요.</p>}
          {isEaten && (
            <label className="flex flex-col gap-1.5">
              <span className="text-[0.9rem] font-bold">같이 먹은 날</span>
              <DateInput value={eatenOn} max={today} onChange={event => setEatenOn(event.target.value)} />
            </label>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="flex flex-col">
            <span className="sr-only">음식 이름</span>
            <input
              autoFocus={!item}
              value={name}
              maxLength={NAME_MAX}
              enterKeyHint="done"
              placeholder="예: 마라탕"
              autoComplete="off"
              onChange={event => setName(event.target.value)}
              className={FIELD}
            />
          </label>
          <span className="flex justify-between gap-2 text-[0.75rem] text-muted">
            <span aria-live="polite" className={cx("break-keep", isDuplicate && "text-thread")}>
              {isDuplicate ? "이미 먹도감에 있는 음식이에요." : similar.length > 0 && "비슷한 음식이 이미 있어요. 누르면 그 음식을 열어요."}
            </span>
            <span className="shrink-0 tabular-nums">
              {[...name].length}/{NAME_MAX}
            </span>
          </span>
          {similar.length > 0 && <SimilarFoods foods={similar} name={name} today={today} onOpen={onOpen} />}
        </div>
        <div className="flex flex-col gap-1.5">
          <span aria-hidden className="text-[0.9rem] font-bold">
            카테고리 <span className="font-normal text-muted">여러 개 골라도 돼요</span>
          </span>
          <FoodCategorySelect label="카테고리" placeholder="카테고리 고르기" value={categories} onChange={setCategories} />
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-[0.9rem] font-bold">
            한 줄 메모 <span className="font-normal text-muted">안 적어도 돼요</span>
          </span>
          <input
            value={memo}
            maxLength={MEMO_MAX}
            enterKeyHint="done"
            placeholder={isEaten ? "예: 성수동에서 30분 줄 서서 먹음" : "예: 100일 기념으로 가기"}
            onChange={event => setMemo(event.target.value)}
            className={FIELD}
          />
        </label>
        <FoodPlaceField
          place={place}
          isEaten={isEaten}
          // 저장한 장소만 지도에 있어서, 고치는 중인 장소는 저장해야 지도에서 볼 수 있다.
          onShowOnMap={
            item?.place && place === item.place
              ? () => {
                  // 먹도감 화면은 지도 밑에 살아 있어서, 이 창을 열어 둔 채 가면 앱이 팝업이 떠 있다고 보고 지도 손짓을 막는다.
                  onClose();
                  onShowPlace(item);
                }
              : undefined
          }
          onChange={setPlace}
        />
        {!isEaten ? null : photoUrl ? (
          <div className="relative overflow-hidden rounded-2xl bg-line">
            <button type="button" aria-label="사진 크게 보기" onClick={() => setIsViewing(true)} className="block w-full">
              <img src={photoUrl} alt="" className="aspect-[4/3] w-full object-cover" />
            </button>
            <div className="absolute right-2 bottom-2 flex gap-1.5">
              <Button size="sm" disabled={isConverting} onClick={() => fileRef.current?.click()}>
                {isConverting ? "바꾸는 중" : "바꾸기"}
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setPicked(undefined);
                  setIsPhotoRemoved(true);
                }}
              >
                빼기
              </Button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={isConverting}
            onClick={() => fileRef.current?.click()}
            className="flex h-20 items-center justify-center gap-1.5 rounded-2xl border border-dashed border-line text-[0.9rem] text-muted hover:border-ink/40 hover:text-ink disabled:opacity-60"
          >
            {isConverting ? (
              "사진 바꾸는 중"
            ) : (
              <>
                <span className="text-[1.2rem] leading-none">+</span>
                사진 한 장
              </>
            )}
          </button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept={PHOTO_ACCEPT}
          hidden
          onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = "";
            void pick(file);
          }}
        />
        {error && <p className="text-[0.85rem] break-keep text-thread">{error}</p>}
        {isConfirming && item ? (
          <div className="flex items-center justify-end gap-1">
            <span className="mr-auto text-[0.9rem] break-keep">이 음식을 먹도감에서 지울까요?</span>
            <Button variant="ghost" onClick={() => setIsConfirming(false)}>
              취소
            </Button>
            <Button variant="primary" disabled={isBusy} className="bg-thread hover:bg-thread/85 disabled:bg-thread/40" onClick={() => void remove()}>
              {isBusy ? "지우는 중" : "지우기"}
            </Button>
          </div>
        ) : (
          <div className="flex items-center justify-end gap-1">
            {item && (
              <Button variant="ghost" className="mr-auto" onClick={() => setIsConfirming(true)}>
                지우기
              </Button>
            )}
            <Button type="submit" variant="primary" disabled={!canSave}>
              {isBusy ? "저장하는 중" : item ? "저장" : "담기"}
            </Button>
          </div>
        )}
      </form>
      {isViewing && photoUrl && (
        <ImageViewer
          images={[{ id: keptPhoto?.id ?? "picked", url: photoUrl, fileName: `운명의실-${name.trim() || "먹도감"}.jpg` }]}
          index={0}
          title={name.trim()}
          onClose={() => setIsViewing(false)}
        />
      )}
    </Modal>
  );
};

/** 먹었거나 먹으러 갈 곳. 처음에는 버튼만 두고, 누르면 그때 장소 검색창을 펴고 기기 위치를 받는다 */
const FoodPlaceField = ({
  place,
  isEaten,
  onShowOnMap,
  onChange,
}: {
  place: IPlace | null;
  isEaten: boolean;
  onShowOnMap: (() => void) | undefined;
  onChange: (place: IPlace | null) => void;
}) => {
  const [isSearching, setIsSearching] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[0.9rem] font-bold">
        {isEaten ? "먹은 곳" : "먹으러 갈 곳"} <span className="font-normal text-muted">안 골라도 돼요</span>
      </span>
      {isSearching ? (
        <FoodPlaceSearch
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
            {onShowOnMap && (
              <Button size="sm" onClick={onShowOnMap}>
                지도
              </Button>
            )}
            <Button size="sm" onClick={() => setIsSearching(true)}>
              바꾸기
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onChange(null)}>
              빼기
            </Button>
          </div>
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
    </div>
  );
};

/** 검색창을 펼 때만 기기 위치를 받게 따로 둔다. 이미 허락했으면 바로 가까운 순으로 찾는다 */
const FoodPlaceSearch = ({ onPick, onCancel }: { onPick: (place: IPlace) => void; onCancel: () => void }) => {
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

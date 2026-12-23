import { useEffect, useMemo, useRef, useState } from "react";
import { type IFoodItem, type TFoodCategory } from "@/features/foods/api";
import { type IBucketItem, type IBucketLink } from "@/features/bucket/api";
import { type IMe, type IPlace } from "@/shared/api/types";
import {
  bucketToCheckWith,
  checkedLabel,
  cleanFoodName,
  countFoodCategories,
  countFoods,
  eatenDaysOf,
  filterFoods,
  filterFoodsByCategories,
  foodFilterLabel,
  foodNameKey,
  formatCardDay,
  formatEatenDay,
  linkedBucketLabel,
  formatFoodNo,
  hasFoodNamed,
  numberFoods,
  parseFoodFilter,
  searchFoods,
  sortFoods,
  suggestFoods,
  type INumberedFood,
  type TFoodFilter,
} from "@/features/foods/foods";
import { haptic } from "@/shared/lib/haptics";
import { heicToJpeg, isHeicFile } from "@/shared/lib/heic";
import { focusNextOnEnter } from "@/shared/lib/keyboard";
import { josa } from "@/shared/lib/josa";
import { hasPremiumLevel } from "@/shared/lib/premium";
import {
  useChangeFoodDaysMutation,
  useDeleteFoodMutation,
  useDeleteFoodPhotoMutation,
  useSaveFoodMutation,
  useShowFoodOnMapMutation,
  useUploadFoodPhotoMutation,
} from "@/features/foods/mutations";
import { useFoodCategoryOptions, useFoods } from "@/features/foods/queries";
import { useSetBucketDoneMutation } from "@/features/bucket/mutations";
import { useFocusItem } from "@/shared/hooks/useFocusItem";
import { useSessionState } from "@/shared/hooks/useSessionState";
import { navigate } from "@/app/router";
import { FOOD_PHOTO_SIDE, shrinkPhoto } from "@/shared/lib/resizePhoto";
import { ImageViewer } from "@/shared/ui/ImageViewer";
import { PhotoSwapViewer } from "@/shared/ui/PhotoSwapViewer";
import { LinkedNote } from "@/shared/ui/LinkedNote";
import { PlaceField, PlaceFieldSearch } from "@/features/map/components/PlaceField";
import { usePendingPlace } from "@/features/map/pendingPlace";
import { ChangedNote } from "@/shared/ui/ChangedNote";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { DayPrompt } from "@/shared/ui/DayPrompt";
import { DexCheck } from "@/shared/ui/DexCheck";
import { FilterTags } from "@/shared/ui/FilterTags";
import { LoadState } from "@/shared/ui/LoadState";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { PHOTO_ACCEPT, PHOTO_MAX_BYTES } from "@/features/diary/components/Photos";
import { useToast } from "@/shared/ui/Toast";
import { useFoodSort } from "@/shared/lib/settings";
import { BucketIcon } from "@/features/bucket/components/BucketIcon";
import { FoodCategoryEditor } from "./FoodCategoryEditor";
import { FoodCategoryManager } from "./FoodCategoryManager";
import { FoodCategoryRow } from "./FoodCategoryRow";
import { FoodPicker } from "./FoodPicker";
import { LinkedBucketCheck } from "./LinkedBucketCheck";
import { ConfettiIcon } from "@/features/pet/components/PetIcons";
import { AddFieldChips, FIELD, FORM_STACK, FormCard, FormField, FormRow } from "@/shared/ui/form";
import { Button, cx, DateInput, Modal, PersonDots, Segmented, TAP_AREA, TAP_AREA_ROW } from "@/shared/ui/ui";
import { AuthorLegend } from "@/shared/ui/AuthorLegend";
import { errorText } from "@/shared/lib/errorText";
import { isChangedSince } from "@/shared/lib/updatedAt";

// 서버의 foodNameMaxRunes, foodMemoMaxRunes와 맞춘다.
const NAME_MAX = 30;
const MEMO_MAX = 100;

const goBack = goBackOr("/gifts");

interface IColors {
  mine: string;
  partner: string;
}

const foodElementId = (id: string) => `food-${id}`;

/** 두 사람이 먹고 싶은 음식을 직접 추가하고, 같이 먹으면 먹은 날과 사진으로 칸을 채우는 도감. 카드의 체크로 먹었는지를 바로 바꾼다 */
export const FoodDex = ({
  me,
  colors,
  focusItemId,
}: {
  me: IMe;
  colors: IColors;
  /** 주소의 ?item=. 먹도감 알림으로 들어오면 그 음식까지 내려가 잠깐 강조한다 */
  focusItemId?: string;
}) => {
  const foodsQuery = useFoods();
  const items = foodsQuery.data?.items;
  const [categoryFilter, setCategoryFilter] = useSessionState<TFoodCategory[]>("tod.foods.categories", raw => raw?.split(",").filter(Boolean) ?? []);
  const [filter, setFilter] = useSessionState<TFoodFilter>("tod.foods.filter", parseFoodFilter);
  const [sort, setSort] = useFoodSort();
  const [query, setQuery] = useState("");
  // undefined면 닫혀 있고, null이면 새로 추가하고, 음식이면 그 음식을 고친다.
  const [editing, setEditing] = useState<IFoodItem | null>();
  const [isPicking, setIsPicking] = useState(false);
  const [isManagingCategories, setIsManagingCategories] = useState(false);
  // 카드에서 사진만 눌러 크게 보는 음식. 사진을 바꾸면 새 사진이 보이게 id로 들고 목록에서 다시 찾는다.
  const [viewingPhotoId, setViewingPhotoId] = useState<string>();
  const viewingFood = items?.find(food => food.id === viewingPhotoId);
  const swapPhotoMutation = useUploadFoodPhotoMutation();
  const partnerName = me.partner?.nickname ?? "상대";
  const numbered = useMemo(() => items && numberFoods(items), [items]);
  const counts = countFoods(items ?? []);
  const isSuper = hasPremiumLevel(me.user, "super");
  const categoryOptions = useFoodCategoryOptions();
  // 걸러 보던 카테고리를 상대가 지우면 빈 목록에 갇혀서, 아직 있는 카테고리로만 거른다.
  const filterOptions = categoryOptions.filter(each => categoryFilter.includes(each.id));
  const filterIds = filterOptions.map(each => each.id);
  const filterLabels = filterOptions.map(each => each.label);
  // 찾는 말을 거르기보다 먼저 봐서, 태그와 버튼의 개수로 다른 칸에 있는지가 보인다.
  const found = numbered && searchFoods(numbered, query);
  const inCategories = found && filterFoodsByCategories(found, filterIds);
  const categoryCounts = countFoods(inCategories ?? []);
  const filtered = inCategories && filterFoods(inCategories, filter);
  const shown = filtered && sortFoods(filtered, sort);
  const searched = query.trim();
  const clearFilters = () => {
    setCategoryFilter([]);
    setFilter("all");
  };
  const toast = useToast();
  const focusFood = useFocusItem({
    id: focusItemId,
    param: "item",
    query: foodsQuery,
    stateOf: id => (!items ? "loading" : !items.some(food => food.id === id) ? "missing" : shown?.some(food => food.id === id) ? "shown" : "hidden"),
    reveal: () => {
      clearFilters();
      setQuery("");
    },
    onMissing: () => {
      if (!foodsQuery.isError) toast("지워진 음식이에요");
    },
    elementId: foodElementId,
  });
  // 먹을 음식만 걸러 보는 중에 체크하면 카드가 목록에서 빠져서, 되돌리기가 카드보다 오래 살게 목록에서 부른다.
  const daysMutation = useChangeFoodDaysMutation();
  const bucketDoneMutation = useSetBucketDoneMutation();
  // 먹을 음식을 체크해서 먹은 날을 묻는 동안만 있다.
  const [askingDay, setAskingDay] = useState<IFoodItem>();
  const [askingBucket, setAskingBucket] = useState<{ food: IFoodItem; day: string; bucket: IBucketLink }>();
  // 지난 날이 적힌 음식의 체크를 풀지 묻는 동안만 있다.
  const [unchecking, setUnchecking] = useState<IFoodItem>();
  const fail = (reason: unknown) => toast(errorText(reason), "error");
  const uncheck = async (food: IFoodItem) => {
    const days = eatenDaysOf(food);
    await daysMutation.mutateAsync({ id: food.id, change: { kind: "clear", days: days.map(each => each.day) } });
    toast("먹을 음식으로 바꿨어요. 누르면 되돌려요", "light", undefined, () => {
      daysMutation
        .mutateAsync({ id: food.id, change: { kind: "restore", days } })
        .then(() => toast("되돌렸어요"))
        .catch(fail);
    });
  };
  const announceEaten = (food: IFoodItem, day: string, checkedBucket?: IBucketItem) =>
    toast(
      checkedBucket ? "먹도감 한 칸을 채우고 버킷리스트도 체크했어요! 누르면 되돌려요" : "먹도감 한 칸을 채웠어요! 누르면 되돌려요",
      "success",
      <ConfettiIcon className="size-6" />,
      () => {
        daysMutation
          .mutateAsync({ id: food.id, change: { kind: "remove", day } })
          .then(() => toast("되돌렸어요"))
          .catch(fail);
        // 되돌리기는 방금 누른 한 번이 바꾼 것을 모두 되돌려서, 같이 체크한 버킷리스트도 푼다.
        if (checkedBucket) bucketDoneMutation.mutate({ id: checkedBucket.id, done: false, shownDoneAt: checkedBucket.doneAt ?? undefined }, { onError: fail });
      },
    );
  const eat = async (food: IFoodItem, day: string) => {
    const saved = await daysMutation.mutateAsync({ id: food.id, change: { kind: "add", day } });
    const bucket = bucketToCheckWith(false, saved);
    if (bucket) setAskingBucket({ food, day, bucket });
    else announceEaten(food, day);
  };
  const toggleEaten = (food: IFoodItem) => {
    if (food.eatenOn === null) setAskingDay(food);
    // 오늘 하루만 적힌 것은 풀어도 다시 체크하면 그대로지만, 지난 날은 토스트가 사라지면 되살릴 곳이 없다.
    else if (eatenDaysOf(food).every(each => each.day === me.today)) uncheck(food).catch(fail);
    else setUnchecking(food);
  };

  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader
        end={
          <>
            {counts.total > 0 && <Button onClick={() => setIsPicking(true)}>랜덤 뽑기</Button>}
            <Button variant="primary" onClick={() => setEditing(null)}>
              추가
            </Button>
          </>
        }
      >
        <BackTitle title="먹도감" onBack={goBack} />
      </PageHeader>
      {numbered === undefined && <LoadState query={foodsQuery} />}
      {numbered && found && inCategories && shown && (
        <>
          {counts.total > 0 && (
            <FilterTags
              label="카테고리로 걸러 보기, 여러 개 고를 수 있음"
              tags={categoryOptions}
              total={found.length}
              counts={countFoodCategories(categoryOptions, found)}
              value={filterIds}
              onChange={setCategoryFilter}
              end={
                isSuper && (
                  <Button size="sm" className="border-dashed text-muted hover:text-ink" onClick={() => setIsManagingCategories(true)}>
                    카테고리 관리
                  </Button>
                )
              }
            />
          )}
          <Progress eaten={counts.eaten} total={counts.total} wish={counts.wish} partnerName={partnerName} colors={colors} />
          {counts.total > 0 && (
            <div className="mt-4">
              <Segmented
                options={[
                  { id: "all", label: `전체 ${categoryCounts.total}` },
                  { id: "eaten", label: `먹은 음식 ${categoryCounts.eaten}` },
                  { id: "wish", label: `먹을 음식 ${categoryCounts.wish}` },
                ]}
                value={filter}
                onChange={setFilter}
              />
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="search"
                  value={query}
                  enterKeyHint="search"
                  placeholder="이름, 메모, 장소로 찾기"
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
          {counts.total > 0 && shown.length === 0 && (
            <p className={cx("pt-16 text-center break-keep text-muted", found.length === 0 || searched === "" ? "pb-16" : "pb-1")}>
              {found.length === 0
                ? `“${searched}”에 맞는 음식이 없어요.`
                : searched !== ""
                  ? `${foodFilterLabel(filter, filterLabels)}에는 “${searched}”${josa(searched, "이", "가").slice(searched.length)} 없어요.`
                  : inCategories.length === 0
                    ? `아직 추가한 ${filterLabels.join(", ")} 음식이 없어요.`
                    : filter === "eaten"
                      ? "아직 같이 먹은 음식이 없어요."
                      : "먹을 음식을 모두 먹었어요."}
            </p>
          )}
          <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {shown.map(food => (
              <li key={food.id} id={foodElementId(food.id)} className="[--flash-radius:1rem]">
                <FoodCard
                  food={food}
                  today={me.today}
                  author={food.authorId === me.user.id ? { mine: colors.mine } : { partner: colors.partner }}
                  authorLabel={food.authorId === me.user.id ? "내가 추가함" : `${josa(partnerName, "이", "가")} 추가함`}
                  isToggling={daysMutation.isPending && daysMutation.variables.id === food.id}
                  onOpen={() => setEditing(food)}
                  onViewPhoto={() => setViewingPhotoId(food.id)}
                  onToggleEaten={() => toggleEaten(food)}
                />
              </li>
            ))}
          </ul>
          {searched !== "" && found.length > shown.length && (
            <div className="flex justify-center pt-4">
              <Button onClick={clearFilters}>전체에서 {found.length}개 보기</Button>
            </div>
          )}
        </>
      )}
      {isPicking && numbered && (
        <FoodPicker
          items={numbered}
          categoryOptions={categoryOptions}
          onOpen={food => {
            setIsPicking(false);
            setEditing(food);
          }}
          onClose={() => setIsPicking(false)}
        />
      )}
      {isManagingCategories && <FoodCategoryManager onClose={() => setIsManagingCategories(false)} />}
      {askingDay && (
        <DayPrompt
          title="언제 먹었어요?"
          name={askingDay.name}
          dayLabel="같이 먹은 날"
          confirmLabel="먹었어요"
          today={me.today}
          onClose={() => setAskingDay(undefined)}
          onPick={day => {
            haptic("success");
            eat(askingDay, day).catch(fail);
            setAskingDay(undefined);
          }}
        />
      )}
      {askingBucket && (
        <LinkedBucketCheck
          bucket={askingBucket.bucket}
          day={askingBucket.day}
          today={me.today}
          onClose={checked => {
            setAskingBucket(undefined);
            announceEaten(askingBucket.food, askingBucket.day, checked);
          }}
        />
      )}
      {unchecking && (
        <ConfirmDialog
          title="먹을 음식으로 바꿀까요?"
          description={`“${unchecking.name}”의 먹은 날 ${eatenDaysOf(unchecking)
            .map(each => formatEatenDay(each.day, me.today))
            .join(", ")}이 지워져요.`}
          confirmLabel="바꾸기"
          cancelLabel="그대로 두기"
          workingLabel="바꾸는 중"
          onConfirm={() => uncheck(unchecking)}
          onClose={() => setUnchecking(undefined)}
        />
      )}
      {/* 서버가 먹은 음식에만 사진을 받아서, 먹을 음식에 남은 사진은 바꾸는 버튼 없이 보기만 한다. */}
      {viewingFood?.photo && viewingFood.eatenOn === null && (
        <ImageViewer
          images={[{ id: viewingFood.photo.id, url: viewingFood.photo.url, fileName: `운명의실-${viewingFood.name}.jpg` }]}
          index={0}
          title={viewingFood.name}
          onClose={() => setViewingPhotoId(undefined)}
        />
      )}
      {viewingFood?.photo && viewingFood.eatenOn !== null && (
        <PhotoSwapViewer
          image={{ id: viewingFood.photo.id, url: viewingFood.photo.url, fileName: `운명의실-${viewingFood.name}.jpg` }}
          title={viewingFood.name}
          side={FOOD_PHOTO_SIDE}
          doneText="사진을 바꿨어요"
          tooBigText="사진은 한 장에 20MB까지 올릴 수 있어요."
          isUploading={swapPhotoMutation.isPending}
          onUpload={file => swapPhotoMutation.mutateAsync({ id: viewingFood.id, file })}
          onClose={() => setViewingPhotoId(undefined)}
        />
      )}
      {editing !== undefined && (
        // 비슷한 음식을 눌러 다른 음식으로 넘어가면 적던 내용을 버리고 새로 연다.
        <FoodEditor
          key={editing?.id ?? "new"}
          item={editing}
          items={numbered ?? []}
          me={me}
          isSuper={isSuper}
          onOpen={setEditing}
          onClose={() => setEditing(undefined)}
          // 등록순이면 새 카드가 맨 아래에 붙어서, 들어간 것이 보이게 그 카드로 내려간다.
          onSaved={editing ? undefined : food => focusFood(food.id)}
        />
      )}
    </main>
  );
};

const Progress = ({
  eaten,
  total,
  wish,
  partnerName,
  colors,
}: {
  eaten: number;
  total: number;
  wish: number;
  partnerName: string;
  colors: IColors;
}) => {
  const caption =
    total === 0
      ? `${josa(partnerName, "과", "와")} 먹고 싶은 음식을 하나씩 추가해 봐요.`
      : wish === 0
        ? "먹을 음식을 모두 먹었어요. 새로 추가해 볼까요?"
        : `먹을 음식이 ${wish}개 남았어요.`;
  return (
    <section className="mt-2 rounded-3xl border border-line bg-card px-5 py-4">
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
      <div className="mt-2.5 flex items-end gap-3">
        <p className="min-w-0 flex-1 text-[0.85rem] break-keep text-muted">{caption}</p>
        {total > 0 && <AuthorLegend colors={colors} partnerName={partnerName} className="pb-0.5" />}
      </div>
    </section>
  );
};

/** 먹도감 카드 하나. 카드를 누르면 수정 창을 열고, 오른쪽 아래 체크는 창을 열지 않고 먹었는지만 바꾼다 */
const FoodCard = ({
  food,
  today,
  author,
  authorLabel,
  isToggling,
  onOpen,
  onViewPhoto,
  onToggleEaten,
}: {
  food: INumberedFood;
  today: string;
  /** PersonDots에 넘길 추가한 사람의 색 */
  author: { mine?: string; partner?: string };
  authorLabel: string;
  isToggling: boolean;
  onOpen: () => void;
  onViewPhoto: () => void;
  onToggleEaten: () => void;
}) => {
  const isEaten = food.eatenOn !== null;
  const pictureClass = cx("flex aspect-square items-center justify-center overflow-hidden rounded-xl", isEaten ? "bg-[#4a9a52]/10" : "bg-ink/4");
  return (
    // 버튼 안에 버튼을 넣을 수 없어서 카드를 여는 버튼을 카드 전체에 투명하게 깔고, 사진과 체크는 그 위에 겹쳐 둔다.
    <div className="relative isolate size-full">
      <div
        className={cx(
          "flex size-full flex-col rounded-2xl border p-1.5 has-[[data-open]:hover]:border-ink/30 has-[[data-open]:active]:opacity-60",
          isEaten ? "border-line bg-card" : "border-dashed border-ink/20",
        )}
      >
        <button type="button" data-open aria-label={`${food.name} 열기`} onClick={onOpen} className="absolute inset-0 z-[1] rounded-2xl" />
        <span className="flex items-center justify-between px-1 pb-1">
          <span className="flex items-center gap-1">
            <span className="font-sans text-[0.7rem] text-muted tabular-nums">{formatFoodNo(food.no)}</span>
            {food.bucket && (
              // 아이콘 선이 검정이라 어두운 테마에서도 보이게 밝은 바탕을 깐다.
              <span className="relative flex size-[1.15rem] items-center justify-center rounded-full bg-[#fff6ec]">
                <BucketIcon className="size-[0.95rem]" />
                {food.bucket.done && (
                  <svg viewBox="0 0 12 12" aria-hidden className="absolute -right-1.5 -bottom-1 size-[0.7rem] rounded-full ring-1 ring-card">
                    <circle cx="6" cy="6" r="6" fill="#4a9a52" />
                    <path d="m3.3 6.2 1.9 1.9 3.5-3.8" fill="none" stroke="#fff" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
                <span className="sr-only">{linkedBucketLabel(food.bucket)}</span>
              </span>
            )}
          </span>
          {/* PersonDots가 붙이는 "나 남김" 대신 아래 글의 "추가함"으로 읽히게 숨긴다. */}
          <span aria-hidden>
            <PersonDots {...author} />
          </span>
          <span className="sr-only">{authorLabel}</span>
        </span>
        {food.photo ? (
          <button type="button" aria-label={`${food.name} 사진 크게 보기`} onClick={onViewPhoto} className={cx(pictureClass, "relative z-[2] active:opacity-60")}>
            {/* 아직 안 먹은 음식은 사진이 있어도 흐리게 두어 빈칸처럼 보이게 한다. */}
            <img src={food.photo.thumbUrl} alt="" loading="lazy" className={cx("size-full object-cover", !isEaten && "opacity-30 grayscale")} />
          </button>
        ) : (
          <span className={pictureClass}>
            {isEaten ? (
              <span aria-hidden className="-rotate-6 rounded-full bg-[#4a9a52] px-2.5 py-0.5 text-[0.8rem] font-bold whitespace-nowrap text-white">
                완료
              </span>
            ) : (
              <span aria-hidden className="text-[2rem] leading-none font-bold text-muted/30">
                ?
              </span>
            )}
          </span>
        )}
        <span className={cx("mt-1.5 line-clamp-2 px-1 text-[0.85rem] leading-snug font-bold break-keep", !isEaten && "text-muted")}>{food.name}</span>
        {/* 오른쪽 아래 체크 자리를 비워 둔다. */}
        <span className="mt-auto px-1 pt-0.5 pr-6.5 pb-0.5 text-[0.72rem] break-keep text-muted">{food.eatenOn ? formatCardDay(food.eatenOn, today) : "먹을 음식"}</span>
      </div>
      <span className="absolute right-1 bottom-1 z-[2]">
        <button
          type="button"
          aria-pressed={isEaten}
          aria-label={`${food.name} 먹었어요`}
          disabled={isToggling}
          onClick={onToggleEaten}
          className={cx("flex size-8 items-center justify-center rounded-full enabled:active:scale-90 disabled:opacity-60", TAP_AREA)}
        >
          <DexCheck isOn={isEaten} />
        </button>
      </span>
    </div>
  );
};

/** 이름을 치는 동안 보여 주는, 이미 추가한 비슷한 음식. 누르면 그 음식을 연다 */
const SimilarFoods = ({ foods, name, today, onOpen }: { foods: INumberedFood[]; name: string; today: string; onOpen: (food: INumberedFood) => void }) => (
  <ul aria-label="이미 추가한 비슷한 음식" className="overflow-hidden rounded-xl border border-line">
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
          <span className="shrink-0 text-[0.75rem] text-muted">{food.eatenOn ? formatEatenDay(food.eatenOn, today) : "먹을 음식"}</span>
        </button>
      </li>
    ))}
  </ul>
);

/**
 * item이 null이면 새로 추가하고, 있으면 고치거나 지운다. 사진은 저장을 눌러야 올라가거나 빠진다.
 * 지도 화면도 깃발 카드와 더하기 팝업에서 이 창을 띄운다. 그때는 onShowPlace로 지도 안에서 그 자리로 간다
 */
export const FoodEditor = ({
  item,
  initialPlace,
  items,
  me,
  isSuper,
  onOpen,
  onClose,
  onShowPlace = food => navigate(`/settings/map?food=${food.id}`),
  onSaved,
}: {
  item: IFoodItem | null;
  /** 채워 둘 장소. 지도에서 장소를 먼저 고르고 추가할 때 쓰고, 그 자리에서 기존 음식을 열었으면 원래 장소 대신 이 장소를 채운다 */
  initialPlace?: IPlace;
  items: INumberedFood[];
  me: IMe;
  /** 지금 쓰는 사람이 슈퍼 프리미엄인지. 슈퍼 프리미엄만 카테고리를 직접 추가한다 */
  isSuper: boolean;
  onOpen: (food: INumberedFood) => void;
  onClose: () => void;
  onShowPlace?: (food: IFoodItem) => void;
  /** 음식과 사진까지 다 저장한 뒤 창을 닫기 바로 전에 부른다 */
  onSaved?: (food: IFoodItem) => void;
}) => {
  const { today } = me;
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [initial] = useState(() => ({
    name: item?.name ?? "",
    memo: item?.memo ?? "",
    categories: item?.categories ?? [],
    place: initialPlace ?? item?.place ?? null,
    status: item?.eatenOn ? ("eaten" as const) : ("wish" as const),
    eatenOn: item?.eatenOn ?? today,
  }));
  const [name, setName] = useState(initial.name);
  const [memo, setMemo] = useState(initial.memo);
  const categoryOptions = useFoodCategoryOptions();
  const [categories, setCategories] = useState<TFoodCategory[]>(initial.categories);
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [place, setPlace] = useState<IPlace | null>(initial.place);
  const [status, setStatus] = useState<"wish" | "eaten">(initial.status);
  const [eatenOn, setEatenOn] = useState(initial.eatenOn);
  const [isSearchingPlace, setIsSearchingPlace] = useState(false);
  const pendingPlace = usePendingPlace();
  // 적던 메모를 다 지웠다고 칸이 사라지지 않게, 한 번 펼치면 펼친 채로 둔다.
  const [isMemoOpen, setIsMemoOpen] = useState(initial.memo !== "");
  const [touchedField, setTouchedField] = useState<"memo" | "place">();
  const [picked, setPicked] = useState<{ file: File; url: string }>();
  const [isPhotoRemoved, setIsPhotoRemoved] = useState(false);
  // 먹을 음식으로 저장할 때 넣어 둔 사진도 같이 지울지. 잘못 푼 체크로 사진까지 잃지 않게 직접 켜야 지운다.
  const [dropsPhoto, setDropsPhoto] = useState(false);
  // 사진이 있는 음식은 사진을 맨 위에 보여 준다. 창을 연 뒤에 사진을 넣거나 빼도 자리가 옮겨 가지 않게 열 때 한 번만 정한다.
  const [isPhotoFirst] = useState(() => Boolean(item?.photo));
  // 음식은 저장됐는데 사진만 실패했을 때, 다시 저장하면 새로 추가하지 않고 그 음식을 고친다.
  const [savedId, setSavedId] = useState(item?.id);
  // 창을 연 때나 이 창에서 마지막으로 저장한 때. 목록을 다시 받아도 바꾸지 않아서, 상대가 고친 것을 모르고 덮어쓰면 서버가 막는다.
  const baseUpdatedAtRef = useRef(item?.updatedAt);
  const saveMutation = useSaveFoodMutation();
  const showOnMapMutation = useShowFoodOnMapMutation();
  const uploadPhotoMutation = useUploadFoodPhotoMutation();
  const deletePhotoMutation = useDeleteFoodPhotoMutation();
  const deleteMutation = useDeleteFoodMutation();
  const isBusy = saveMutation.isPending || uploadPhotoMutation.isPending || deletePhotoMutation.isPending || deleteMutation.isPending;
  const isChangedByOther = !isBusy && isChangedSince(baseUpdatedAtRef.current, items.find(food => food.id === savedId)?.updatedAt);
  const [isConverting, setIsConverting] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isViewing, setIsViewing] = useState(false);
  const [error, setError] = useState<string>();
  // 저장은 끝났고, 이은 버킷리스트도 체크할지 묻는 동안만 있다.
  const [askingBucket, setAskingBucket] = useState<{ saved: IFoodItem; bucket: IBucketLink }>();

  useEffect(() => {
    if (!picked) return;
    return () => URL.revokeObjectURL(picked.url);
  }, [picked]);

  const isEaten = status === "eaten";
  const keptPhoto = isPhotoRemoved ? null : (item?.photo ?? null);
  const photoUrl = picked?.url ?? keptPhoto?.url;
  const removesPhoto = isPhotoRemoved || (!isEaten && dropsPhoto);
  const isDuplicate = hasFoodNamed(items, name, savedId);
  // 고치려고 연 음식은 이름을 건드리기 전까지 비슷한 음식을 띄우지 않는다.
  const similar = name === item?.name ? [] : suggestFoods(items, name, savedId);
  const canSave = cleanFoodName(name) !== "" && !isDuplicate && (!isEaten || eatenOn !== "") && !isBusy && !isConverting;
  const isDirty =
    name !== initial.name ||
    memo !== initial.memo ||
    categories.join() !== initial.categories.join() ||
    place !== initial.place ||
    pendingPlace.isWritten ||
    status !== initial.status ||
    eatenOn !== initial.eatenOn ||
    picked !== undefined ||
    removesPhoto;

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

  const finish = (saved: IFoodItem, isBucketChecked: boolean) => {
    if (isEaten && !item?.eatenOn) {
      haptic("success");
      toast(isBucketChecked ? "먹도감 한 칸을 채우고 버킷리스트도 체크했어요!" : "먹도감 한 칸을 채웠어요!", "success", <ConfettiIcon className="size-6" />);
    } else {
      toast(item ? "수정했어요" : "먹도감에 추가했어요");
    }
    onSaved?.(saved);
    onClose();
  };

  const save = async () => {
    if (!canSave) return;
    setError(undefined);
    if (pendingPlace.askBeforeSave()) {
      haptic("warning");
      return;
    }
    const input = { name: cleanFoodName(name), memo: memo.trim(), eatenOn: isEaten ? eatenOn : null, categories, place };
    try {
      const saved = await saveMutation.mutateAsync({ id: savedId, input, baseUpdatedAt: baseUpdatedAtRef.current });
      setSavedId(saved.id);
      baseUpdatedAtRef.current = saved.updatedAt;
      const uploads = isEaten && picked;
      try {
        if (uploads) baseUpdatedAtRef.current = (await uploadPhotoMutation.mutateAsync({ id: saved.id, file: picked.file })).updatedAt;
        else if (removesPhoto && saved.photo) baseUpdatedAtRef.current = (await deletePhotoMutation.mutateAsync(saved.id)).updatedAt;
      } catch (reason) {
        throw new Error(`음식은 저장했는데 사진을 ${uploads ? "올리지" : "빼지"} 못했어요. ${errorText(reason)}`);
      }
      const bucket = bucketToCheckWith(Boolean(item?.eatenOn), saved);
      if (bucket) setAskingBucket({ saved, bucket });
      else finish(saved, false);
    } catch (reason) {
      haptic("error");
      setError(errorText(reason));
    }
  };

  const remove = async () => {
    if (!item) return;
    setError(undefined);
    try {
      await deleteMutation.mutateAsync(item.id);
      toast("지웠어요");
      onClose();
    } catch (reason) {
      haptic("error");
      setError(errorText(reason));
    }
  };

  const photoField = !isEaten ? null : photoUrl ? (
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
      className="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-dashed border-line text-[0.9rem] text-muted hover:border-ink/40 hover:text-ink disabled:opacity-60"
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
  );

  const linkedBucket = item?.bucket;
  const placeLabel = isEaten ? "먹은 곳" : "먹으러 갈 곳";
  const foldedFields = [
    ...(isMemoOpen ? [] : [{ id: "memo" as const, label: "한 줄 메모" }]),
    ...(place || isSearchingPlace ? [] : [{ id: "place" as const, label: placeLabel }]),
  ];

  return (
    // 사진을 크게 보는 동안에는 Esc가 사진만 닫게 한다.
    <Modal label={item ? "음식 수정하기" : "먹도감에 추가"} title={item ? "음식 수정하기" : "먹도감에 추가"} dismissible={!isViewing} isDirty={isDirty} onClose={onClose}>
      <form
        className={FORM_STACK}
        onSubmit={event => {
          event.preventDefault();
          void save();
        }}
      >
        {isPhotoFirst && photoField}
        {linkedBucket && (
          <LinkedNote
            icon={<BucketIcon className="size-[1.15rem]" />}
            kind="버킷리스트"
            name={linkedBucket.title}
            onOpen={() => {
              onClose();
              navigate(`/gifts/bucket?item=${linkedBucket.id}`);
            }}
          />
        )}
        <div className="flex flex-col">
          <label className="relative block">
            <span className="sr-only">음식 이름</span>
            <input
              autoFocus={!item}
              value={name}
              maxLength={NAME_MAX}
              enterKeyHint="next"
              placeholder="예: 마라탕"
              autoComplete="off"
              onChange={event => setName(event.target.value)}
              onKeyDown={focusNextOnEnter}
              className={cx(FIELD, "h-12 pr-16 font-bold")}
            />
            {name !== "" && (
              <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-[0.75rem] text-muted tabular-nums">
                {[...name].length}/{NAME_MAX}
              </span>
            )}
          </label>
          {/* 스크린 리더가 바뀐 글을 읽게 글이 없을 때도 빈 줄을 남긴다. */}
          <p aria-live="polite" className={cx("text-[0.8rem] break-keep", isDuplicate ? "text-thread" : "text-muted", (isDuplicate || similar.length > 0) && "mt-1.5")}>
            {isDuplicate ? "이미 먹도감에 있는 음식이에요." : similar.length > 0 && "비슷한 음식이 이미 있어요. 누르면 그 음식을 열어요."}
          </p>
          {similar.length > 0 && (
            <div className="mt-1.5">
              <SimilarFoods foods={similar} name={name} today={today} onOpen={onOpen} />
            </div>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <Segmented
            isWide
            label="먹었는지"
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
          {!isEaten && keptPhoto && (
            <div className="mt-2 flex flex-col gap-1">
              <label className={cx("flex items-center gap-2 self-start text-[0.9rem]", TAP_AREA_ROW)}>
                <input
                  type="checkbox"
                  checked={dropsPhoto}
                  onChange={event => {
                    haptic("selection");
                    setDropsPhoto(event.target.checked);
                  }}
                  className="size-4 accent-ink"
                />
                {initial.status === "eaten" ? "사진도 같이 지우기" : "남은 사진 지우기"}
              </label>
              <p className="text-[0.8rem] break-keep text-muted">안 지우면 카드에 흐리게 남고, 먹은 음식으로 바꾸면 다시 보여요.</p>
            </div>
          )}
          {!isEaten && picked && <p className="mt-1 text-[0.8rem] break-keep text-muted">사진은 먹은 음식에만 넣을 수 있어서 방금 고른 사진은 빠져요.</p>}
        </div>
        <FormCard>
          {isEaten && (
            <FormRow label="같이 먹은 날" note={checkedLabel(item?.eatenDays?.[0], me)}>
              <DateInput isPill value={eatenOn} max={today} aria-label="같이 먹은 날" onChange={event => setEatenOn(event.target.value)} />
            </FormRow>
          )}
          <FoodCategoryRow
            options={categoryOptions}
            value={categories}
            onChange={setCategories}
            onAdd={isSuper ? () => setIsAddingCategory(true) : undefined}
          />
        </FormCard>
        {!isPhotoFirst && photoField}
        {isMemoOpen && (
          <FormField label="한 줄 메모">
            <input
              autoFocus={touchedField === "memo"}
              value={memo}
              maxLength={MEMO_MAX}
              enterKeyHint="next"
              aria-label="한 줄 메모"
              placeholder={isEaten ? "예: 성수동에서 30분 줄 서서 먹음" : "예: 100일 기념으로 가기"}
              onChange={event => setMemo(event.target.value)}
              onKeyDown={focusNextOnEnter}
              className={cx(FIELD, "h-12")}
            />
          </FormField>
        )}
        {place ? (
          <PlaceField
            label={placeLabel}
            place={place}
            replant={
              item?.mapHidden && place === item.place && !showOnMapMutation.isSuccess
                ? {
                    isPending: showOnMapMutation.isPending,
                    onClick: () =>
                      showOnMapMutation.mutate(item.id, {
                        onSuccess: () => toast("지도에 다시 꽂았어요"),
                        onError: reason => setError(errorText(reason)),
                      }),
                  }
                : undefined
            }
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
            pending={pendingPlace.field}
            pendingNote="안 고르면 원래 장소로 둬요."
            onChange={setPlace}
          />
        ) : (
          isSearchingPlace && (
            <FormField label={placeLabel}>
              <PlaceFieldSearch
                initialQuery=""
                onPick={next => {
                  haptic("soft");
                  setPlace(next);
                  setIsSearchingPlace(false);
                }}
                onWrite={undefined}
                onCancel={() => setIsSearchingPlace(false)}
                pending={pendingPlace.field}
                pendingNote={`안 고르면 장소 없이 ${item ? "수정해요" : "추가해요"}.`}
              />
            </FormField>
          )
        )}
        <AddFieldChips
          fields={foldedFields}
          focusId={touchedField}
          onAdd={id => {
            setTouchedField(id);
            if (id === "memo") setIsMemoOpen(true);
            else setIsSearchingPlace(true);
          }}
        />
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
        {isChangedByOther ? <ChangedNote what="이 음식을" /> : error && <p className="text-[0.85rem] break-keep text-thread">{error}</p>}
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
              {isBusy ? (item ? "수정하는 중" : "추가하는 중") : item ? "수정하기" : "추가"}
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
      {isAddingCategory && (
        <FoodCategoryEditor
          category={null}
          onSaved={saved => setCategories(current => [...current, saved.id])}
          onClose={() => setIsAddingCategory(false)}
        />
      )}
      {askingBucket && (
        <LinkedBucketCheck bucket={askingBucket.bucket} day={eatenOn} today={today} onClose={checked => finish(askingBucket.saved, checked !== undefined)} />
      )}
    </Modal>
  );
};

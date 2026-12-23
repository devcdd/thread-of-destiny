import { useRef, useState } from "react";
import { type IBucketItem, type IBucketPlace, type TBucketCategory } from "@/features/bucket/api";
import { type TFoodCategory } from "@/features/foods/api";
import { type IPlace } from "@/shared/api/types";
import { BUCKET_CATEGORIES, bucketKeptText, doneByLabel, toggleCategory } from "@/features/bucket/bucket";
import { cleanFoodName, foodNameKey, suggestFoods } from "@/features/foods/foods";
import { useMe } from "@/features/account/queries";
import { useDiscardConfirm } from "@/shared/hooks/useDiscardConfirm";
import { usePickedPhoto } from "@/shared/hooks/usePickedPhoto";
import { koreanDayOf, koreanToday } from "@/shared/lib/dates";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { focusNextOnEnter } from "@/shared/lib/keyboard";
import { isChangedSince } from "@/shared/lib/updatedAt";
import { removalText } from "@/shared/lib/removalText";
import { FOOD_PHOTO_SIDE } from "@/shared/lib/resizePhoto";
import { useDeleteBucketMutation, useDeleteBucketPhotoMutation, useSaveBucketMutation, useUploadBucketPhotoMutation } from "@/features/bucket/mutations";
import { useBucket } from "@/features/bucket/queries";
import { useShowFlagMutation } from "@/features/map/mutations";
import { useFoodCategoryOptions, useFoods } from "@/features/foods/queries";
import { navigate } from "@/app/router";
import { ChangedNote } from "@/shared/ui/ChangedNote";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { AddFieldChips, FIELD, FormCard, FormRow } from "@/shared/ui/form";
import { ImageViewer } from "@/shared/ui/ImageViewer";
import { LinkedNote } from "@/shared/ui/LinkedNote";
import { PhotoField } from "@/shared/ui/PhotoField";
import { PlaceField } from "@/features/map/components/PlaceField";
import { usePendingPlace } from "@/features/map/pendingPlace";
import { useToast } from "@/shared/ui/Toast";
import { FoodBookIcon } from "@/features/foods/components/FoodBookIcon";
import { FoodCategoryRow } from "@/features/foods/components/FoodCategoryRow";
import { Button, cx, DateInput, Modal, TAP_AREA_ROW, TAP_AREA_Y } from "@/shared/ui/ui";
import { BucketCategoryIcon } from "./BucketCategoryIcon";
import { BucketMemoField } from "./BucketMemoField";

const TITLE_MAX = 60;
// 서버의 foodNameMaxRunes와 맞춘다.
const FOOD_NAME_MAX = 30;

/**
 * item이 null이면 새로 만들고, 있으면 고치거나 지운다. 먹기는 먹도감 음식과, 가기는 지도의 깃발과 이을 수 있다.
 * 이룬 것이면 이룬 날과 사진, 메모도 고친다. 사진은 저장을 눌러야 올라가거나 빠진다.
 * 지도 화면도 깃발 카드와 더하기 팝업에서 이 창을 띄운다. 그때는 onShowPlace로 지도 안에서 그 깃발로 간다
 */
export const BucketEditor = ({
  item,
  initialTitle = "",
  initialCategories = [],
  initialPlace,
  canAddFood = true,
  onClose,
  onSaved,
  onShowPlace = place => navigate(`/settings/map?flag=${place.flagId}`),
}: {
  item: IBucketItem | null;
  /** 새로 만들 때 적어 둘 제목 */
  initialTitle?: string;
  /** 새로 만들 때 골라 둘 카테고리 */
  initialCategories?: TBucketCategory[];
  /** 새로 만들 때 채워 둘 갈 곳. 지도에서 장소를 먼저 고르고 담을 때 쓴다 */
  initialPlace?: IPlace;
  /** false면 먹도감에 추가를 숨긴다. 지도에서 먹도감 음식이 이미 있는 자리에 담을 때 쓴다 */
  canAddFood?: boolean;
  onClose: () => void;
  /** 담거나 고친 뒤 창을 닫기 바로 전에 부른다 */
  onSaved?: (item: IBucketItem) => void;
  onShowPlace?: (place: IBucketPlace) => void;
}) => {
  const toast = useToast();
  const savedPlace = item?.place ?? null;
  // 바뀌었는지 견줄 처음 값. 창을 연 뒤 목록을 다시 받아 item이 바뀌어도 연 때의 값과 견준다.
  const [initial] = useState(() => ({
    title: item?.title ?? initialTitle,
    categories: item?.categories ?? initialCategories,
    place: savedPlace ?? initialPlace ?? null,
    memo: item?.memo ?? "",
    doneOn: item?.doneAt ? koreanDayOf(item.doneAt) : undefined,
  }));
  const [title, setTitle] = useState(initial.title);
  const [categories, setCategories] = useState<TBucketCategory[]>(initial.categories);
  const [place, setPlace] = useState<IPlace | null>(initial.place);
  const pendingPlace = usePendingPlace();
  const me = useMe().data;
  const [memo, setMemo] = useState(initial.memo);
  // 적던 메모를 다 지웠다고 칸이 사라지지 않게, 한 번 펼치면 펼친 채로 둔다.
  const [isMemoOpen, setIsMemoOpen] = useState(initial.memo !== "");
  const [doneOn, setDoneOn] = useState(initial.doneOn);
  const [error, setError] = useState<string>();
  const { picked, isConverting, pick, unpick } = usePickedPhoto({ side: FOOD_PHOTO_SIDE, onError: setError });
  const [isPhotoRemoved, setIsPhotoRemoved] = useState(false);
  const [isViewing, setIsViewing] = useState(false);
  // 사진이 있으면 맨 위에 보여 준다. 창을 연 뒤에 사진을 넣거나 빼도 자리가 옮겨 가지 않게 열 때 한 번만 정한다.
  const [isPhotoFirst] = useState(() => Boolean(item?.photo));
  // 창을 연 때나 이 창에서 마지막으로 저장한 때. 목록을 다시 받아도 바꾸지 않아서, 상대가 고친 것을 모르고 덮어쓰면 서버가 막는다.
  const baseUpdatedAtRef = useRef(item?.updatedAt);
  const latest = useBucket().data?.items.find(each => each.id === item?.id);
  const saveMutation = useSaveBucketMutation();
  const uploadPhotoMutation = useUploadBucketPhotoMutation();
  const deletePhotoMutation = useDeleteBucketPhotoMutation();
  const showFlagMutation = useShowFlagMutation();
  const deleteMutation = useDeleteBucketMutation();
  const isSaving = saveMutation.isPending || uploadPhotoMutation.isPending || deletePhotoMutation.isPending;
  const isBusy = isSaving || deleteMutation.isPending;
  const isChangedByOther = !isBusy && isChangedSince(baseUpdatedAtRef.current, latest?.updatedAt);
  const [isConfirming, setIsConfirming] = useState(false);
  // 먹기를 골랐고 아직 먹도감 음식과 잇지 않았을 때만 먹도감에 추가한다. 먹기를 껐다 다시 켜면 체크했던 것과 적은 이름이 그대로 돌아온다.
  const [wantsFood, setWantsFood] = useState(false);
  const offersFood = canAddFood && !item?.food && categories.includes("eat");
  const addsFood = wantsFood && offersFood;
  const [foodName, setFoodName] = useState("");
  const [foodCategories, setFoodCategories] = useState<TFoodCategory[]>([]);
  const foodCategoryOptions = useFoodCategoryOptions();
  const foods = useFoods().data?.items ?? [];
  const knownFood = addsFood && foodNameKey(foodName) !== "" ? foods.find(food => foodNameKey(food.name) === foodNameKey(foodName)) : undefined;
  const similarFoods = addsFood && !knownFood ? suggestFoods(foods, foodName, undefined, 3) : [];
  const canSave = title.trim().length > 0 && (!addsFood || cleanFoodName(foodName) !== "") && doneOn !== "" && !isBusy && !isConverting;
  const isDirty =
    title !== initial.title ||
    categories.join() !== initial.categories.join() ||
    place !== initial.place ||
    pendingPlace.isWritten ||
    wantsFood ||
    foodName !== "" ||
    foodCategories.length > 0 ||
    memo !== initial.memo ||
    doneOn !== initial.doneOn ||
    picked !== undefined ||
    isPhotoRemoved;
  const [askDiscard, discardDialog] = useDiscardConfirm(isDirty);
  const keptPhoto = isPhotoRemoved ? null : (item?.photo ?? null);
  const photoUrl = picked?.url ?? keptPhoto?.url;
  // 사진과 메모는 이루고 나서 남긴다. 체크를 풀어도 남아 있으면 고치거나 뺄 수 있게 보여 준다.
  const isDone = initial.doneOn !== undefined;
  const hasMemoField = isDone || initial.memo !== "";
  const photoField = (isDone || isPhotoFirst) && (
    <PhotoField
      url={photoUrl}
      isConverting={isConverting}
      onPick={file => void pick(file)}
      onRemove={() => {
        unpick();
        setIsPhotoRemoved(true);
      }}
      onView={() => setIsViewing(true)}
    />
  );
  // 위치는 가기에만 붙여서, 가기를 끄고 저장하면 붙여 둔 위치도 뗀다. 껐다 다시 켜면 고른 곳이 그대로 돌아온다.
  const keptPlace = categories.includes("go") ? place : null;
  const placeHint =
    place === savedPlace
      ? undefined
      : place
        ? "저장하면 지도에 가보고 싶은 곳 깃발로 꽂혀요. 그 자리에 깃발이 있으면 다른 버킷리스트와 같이 그 깃발에 이어요."
        : "위치를 빼도 꽂아 둔 깃발은 지도에 남아요.";

  // 서버가 새로 추가하는 음식과 장소가 없던 음식에 갈 곳을 먹으러 갈 곳으로도 넣는다. 지도에서 뽑은 깃발의 자리는 넣지 않는다.
  const sharesPlace = addsFood && keptPlace !== null && !knownFood?.bucket && !knownFood?.place && !(keptPlace === savedPlace && savedPlace?.hidden);

  const fail = (reason: unknown) => {
    haptic("error");
    setError(errorText(reason));
  };
  const save = async () => {
    if (!canSave) return;
    setError(undefined);
    if (pendingPlace.askBeforeSave()) {
      haptic("warning");
      return;
    }
    const input = { title: title.trim(), categories, ...(addsFood && { foodName: cleanFoodName(foodName), foodCategories }) };
    try {
      const saved = await saveMutation.mutateAsync(
        item
          ? { id: item.id, input: { ...input, memo: memo.trim(), doneOn, baseUpdatedAt: baseUpdatedAtRef.current, ...(keptPlace !== savedPlace && { place: keptPlace }) } }
          : { input: { ...input, ...(keptPlace && { place: keptPlace }) } },
      );
      baseUpdatedAtRef.current = saved.updatedAt;
      try {
        if (picked) baseUpdatedAtRef.current = (await uploadPhotoMutation.mutateAsync({ id: saved.id, file: picked.file })).updatedAt;
        else if (isPhotoRemoved && saved.photo) baseUpdatedAtRef.current = (await deletePhotoMutation.mutateAsync(saved.id)).updatedAt;
      } catch (reason) {
        throw new Error(`버킷리스트는 저장했는데 사진을 ${picked ? "올리지" : "빼지"} 못했어요. ${errorText(reason)}`);
      }
      onSaved?.(saved);
      const notes: string[] = [];
      if (saved.foodAdded) notes.push("먹도감에도 추가했어요.");
      else if (saved.foodAdded === false) {
        notes.push(saved.food ? `먹도감의 ${josa(saved.food.name, "과", "와")} 이었어요.` : "먹도감의 그 음식은 다른 버킷리스트와 이어져 있어요.");
      }
      if (saved.place && saved.place.flagId !== savedPlace?.flagId) notes.push("지도에 깃발도 꽂았어요.");
      toast(item && notes.length === 0 ? "수정했어요" : [item ? "수정했어요." : "버킷리스트에 담았어요.", ...notes].join(" "));
      onClose();
    } catch (reason) {
      fail(reason);
    }
  };
  const remove = async (id: string) => {
    await deleteMutation.mutateAsync(id);
    toast("지웠어요");
    onClose();
  };

  const linkedFood = item?.food;

  return (
    // 사진을 크게 보는 동안에는 Esc가 사진만 닫게 한다.
    <Modal
      label={item ? "버킷리스트 수정하기" : "버킷리스트에 담기"}
      title={item ? "버킷리스트 수정하기" : "버킷리스트에 담기"}
      dismissible={!isViewing}
      isDirty={isDirty}
      onClose={onClose}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={event => {
          event.preventDefault();
          void save();
        }}
      >
        {isPhotoFirst && photoField}
        <label className="flex flex-col gap-1.5">
          <span className="sr-only">무엇을 할까요</span>
          <input
            autoFocus={!item}
            value={title}
            maxLength={TITLE_MAX}
            enterKeyHint="next"
            onKeyDown={focusNextOnEnter}
            placeholder="예: 한강에서 라면 끓여 먹기"
            onChange={event => setTitle(event.target.value)}
            className={cx(FIELD, "h-12")}
          />
          <span className="self-end text-[0.75rem] text-muted tabular-nums">
            {[...title].length}/{TITLE_MAX}
          </span>
        </label>
        {isDone && (
          <FormCard>
            <FormRow label="이룬 날" note={me ? doneByLabel(item?.doneBy ?? null, me.user.id, me.partner?.nickname ?? "상대") : undefined}>
              <DateInput isPill value={doneOn} max={me?.today ?? koreanToday()} aria-label="이룬 날" onChange={event => setDoneOn(event.target.value)} />
            </FormRow>
          </FormCard>
        )}
        {!isPhotoFirst && photoField}
        {isMemoOpen && <BucketMemoField value={memo} autoFocus={initial.memo === ""} onChange={setMemo} />}
        {hasMemoField && !isMemoOpen && <AddFieldChips fields={[{ id: "memo", label: "한 줄 메모" }]} onAdd={() => setIsMemoOpen(true)} />}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[0.9rem] font-bold">
            카테고리 <span className="font-normal text-muted">여러 개 골라도 돼요</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {BUCKET_CATEGORIES.map(each => {
              const isOn = categories.includes(each.id);
              return (
                <button
                  key={each.id}
                  type="button"
                  aria-pressed={isOn}
                  onClick={() => {
                    haptic("selection");
                    setCategories(selected => toggleCategory(selected, each.id));
                  }}
                  className={cx(
                    "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[0.95rem] whitespace-nowrap active:opacity-60",
                    TAP_AREA_Y,
                    isOn ? "border-ink bg-ink font-bold text-paper" : "border-line bg-card text-muted hover:border-ink/40 hover:text-ink",
                  )}
                >
                  <BucketCategoryIcon id={each.id} />
                  {each.label}
                </button>
              );
            })}
          </div>
        </fieldset>
        {linkedFood && (
          <LinkedNote
            icon={<FoodBookIcon className="size-[1.15rem]" />}
            kind="먹도감"
            name={linkedFood.name}
            onOpen={() =>
              askDiscard(() => {
                // 이 창을 열어 둔 채 다른 화면으로 가면 밑에 남은 화면의 팝업이 그 화면의 손짓을 막는다.
                onClose();
                navigate(`/gifts/foods?item=${linkedFood.id}`);
              })
            }
          />
        )}
        {offersFood && (
          <div className="flex flex-col gap-3">
            <label className={cx("flex items-center gap-2.5 self-start text-[0.95rem]", TAP_AREA_ROW)}>
              <input
                type="checkbox"
                checked={wantsFood}
                onChange={event => {
                  haptic("selection");
                  setWantsFood(event.target.checked);
                }}
                className="size-5 accent-ink"
              />
              먹도감에 추가
            </label>
            {addsFood && (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className="sr-only">먹도감에 추가할 음식 이름</span>
                  <input
                    autoFocus
                    value={foodName}
                    maxLength={FOOD_NAME_MAX}
                    enterKeyHint="next"
                    onKeyDown={focusNextOnEnter}
                    placeholder="음식 이름. 예: 소금빵"
                    onChange={event => setFoodName(event.target.value)}
                    className={cx(FIELD, "h-12")}
                  />
                  <span className="text-[0.8rem] break-keep text-muted">
                    {knownFood?.bucket
                      ? "이미 다른 버킷리스트와 이은 음식이라 버킷리스트에만 담아요."
                      : knownFood
                        ? "이미 먹도감에 있는 음식이라 새로 추가하지 않고 그 음식과 이어요."
                        : similarFoods.length > 0
                          ? `먹도감에 비슷한 음식이 있어요: ${similarFoods.map(food => food.name).join(", ")}`
                          : "먹도감에 먹을 음식으로 추가하고 이 버킷리스트와 이어요."}
                    {sharesPlace && " 갈 곳은 이 음식의 먹으러 갈 곳으로도 넣어요."}
                  </span>
                </label>
                {!knownFood && (
                  <FormCard>
                    <FoodCategoryRow title="음식 카테고리" options={foodCategoryOptions} value={foodCategories} onChange={setFoodCategories} />
                  </FormCard>
                )}
              </>
            )}
          </div>
        )}
        {categories.includes("go") && (
          <PlaceField
            label="갈 곳"
            place={place}
            hint={placeHint}
            replant={
              savedPlace?.hidden && place === savedPlace && !showFlagMutation.isSuccess
                ? {
                    isPending: showFlagMutation.isPending,
                    onClick: () =>
                      showFlagMutation.mutate(savedPlace.flagId, {
                        onSuccess: () => toast("지도에 다시 꽂았어요"),
                        onError: fail,
                      }),
                  }
                : undefined
            }
            // 저장한 위치만 지도에 깃발로 있어서, 고치는 중인 위치는 저장해야 지도에서 볼 수 있다.
            onShowOnMap={
              savedPlace && place === savedPlace
                ? () =>
                    askDiscard(() => {
                      onClose();
                      onShowPlace(savedPlace);
                    })
                : undefined
            }
            pending={pendingPlace.field}
            pendingNote={place ? "안 고르면 원래 장소로 둬요." : `안 고르면 장소 없이 ${item ? "수정해요" : "담아요"}.`}
            onChange={setPlace}
          />
        )}
        {isChangedByOther ? <ChangedNote what="이 버킷리스트를" /> : error && <p className="text-[0.85rem] break-keep text-thread">{error}</p>}
        <div className="flex items-center justify-end gap-1">
          {item && (
            <Button variant="ghost" className="mr-auto" onClick={() => setIsConfirming(true)}>
              지우기
            </Button>
          )}
          <Button type="submit" variant="primary" disabled={!canSave}>
            {isSaving ? (item ? "수정하는 중" : "담는 중") : item ? "수정하기" : "담기"}
          </Button>
        </div>
      </form>
      {isConfirming && item && (
        <ConfirmDialog
          title="이 버킷리스트를 지울까요?"
          description={[removalText([item.doneAt !== null && "이룬 날", Boolean(item.photo) && "사진", Boolean(item.memo) && "메모"]), bucketKeptText(item)].join(" ").trim()}
          confirmLabel="지우기"
          workingLabel="지우는 중"
          onConfirm={() => remove(item.id)}
          onClose={() => setIsConfirming(false)}
        />
      )}
      {discardDialog}
      {isViewing && photoUrl && (
        <ImageViewer
          images={[{ id: keptPhoto?.id ?? "picked", url: photoUrl, fileName: `운명의실-${title.trim() || "버킷리스트"}.jpg` }]}
          index={0}
          title={title.trim()}
          onClose={() => setIsViewing(false)}
        />
      )}
    </Modal>
  );
};

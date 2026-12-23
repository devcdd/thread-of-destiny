import { useState } from "react";
import { type IBucketItem, type IBucketPlace, type TBucketCategory } from "@/features/bucket/api";
import { type IPlace } from "@/shared/api/types";
import { BUCKET_CATEGORIES, toggleCategory } from "@/features/bucket/bucket";
import { cleanFoodName, foodNameKey, suggestFoods } from "@/features/foods/foods";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { focusNextOnEnter } from "@/shared/lib/keyboard";
import { isChangedSince } from "@/shared/lib/updatedAt";
import { useDeleteBucketMutation, useSaveBucketMutation } from "@/features/bucket/mutations";
import { useBucket } from "@/features/bucket/queries";
import { useShowFlagMutation } from "@/features/map/mutations";
import { useFoods } from "@/features/foods/queries";
import { navigate } from "@/app/router";
import { ChangedNote } from "@/shared/ui/ChangedNote";
import { LinkedNote } from "@/shared/ui/LinkedNote";
import { PlaceField } from "@/features/map/components/PlaceField";
import { usePendingPlace } from "@/features/map/pendingPlace";
import { useToast } from "@/shared/ui/Toast";
import { FoodBookIcon } from "@/features/foods/components/FoodBookIcon";
import { Button, cx, Modal, TAP_AREA_ROW, TAP_AREA_Y } from "@/shared/ui/ui";
import { BucketCategoryIcon } from "./BucketCategoryIcon";

const TITLE_MAX = 60;
// 서버의 foodNameMaxRunes와 맞춘다.
const FOOD_NAME_MAX = 30;

const FIELD = "h-12 rounded-xl border border-line bg-card px-4 outline-none placeholder:text-muted/70 focus:border-ink/40";

/**
 * item이 null이면 새로 만들고, 있으면 고치거나 지운다. 먹기는 먹도감 음식과, 가기는 지도의 깃발과 이을 수 있다.
 * 지도 화면도 깃발 카드와 더하기 팝업에서 이 창을 띄운다. 그때는 onShowPlace로 지도 안에서 그 깃발로 간다
 */
export const BucketEditor = ({
  item,
  initialCategories = [],
  initialPlace,
  canAddFood = true,
  onClose,
  onSaved,
  onShowPlace = place => navigate(`/settings/map?flag=${place.flagId}`),
}: {
  item: IBucketItem | null;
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
  const [initial] = useState(() => ({ title: item?.title ?? "", categories: item?.categories ?? initialCategories, place: savedPlace ?? initialPlace ?? null }));
  const [title, setTitle] = useState(initial.title);
  const [categories, setCategories] = useState<TBucketCategory[]>(initial.categories);
  const [place, setPlace] = useState<IPlace | null>(initial.place);
  const pendingPlace = usePendingPlace();
  // 목록을 다시 받아 item이 바뀌어도 창을 연 때의 값을 들고 있어서, 상대가 고친 것을 모르고 덮어쓰면 서버가 막는다.
  const [baseUpdatedAt] = useState(item?.updatedAt);
  const latest = useBucket().data?.items.find(each => each.id === item?.id);
  const saveMutation = useSaveBucketMutation();
  const showFlagMutation = useShowFlagMutation();
  const deleteMutation = useDeleteBucketMutation();
  const isBusy = saveMutation.isPending || deleteMutation.isPending;
  const isChangedByOther = !isBusy && !saveMutation.isSuccess && isChangedSince(baseUpdatedAt, latest?.updatedAt);
  const error = (saveMutation.error ?? deleteMutation.error ?? showFlagMutation.error)?.message;
  const [isConfirming, setIsConfirming] = useState(false);
  // 먹기를 골랐고 아직 먹도감 음식과 잇지 않았을 때만 먹도감에 추가한다. 먹기를 껐다 다시 켜면 체크했던 것과 적은 이름이 그대로 돌아온다.
  const [wantsFood, setWantsFood] = useState(false);
  const offersFood = canAddFood && !item?.food && categories.includes("eat");
  const addsFood = wantsFood && offersFood;
  const [foodName, setFoodName] = useState("");
  const foods = useFoods().data?.items ?? [];
  const knownFood = addsFood && foodNameKey(foodName) !== "" ? foods.find(food => foodNameKey(food.name) === foodNameKey(foodName)) : undefined;
  const similarFoods = addsFood && !knownFood ? suggestFoods(foods, foodName, undefined, 3) : [];
  const canSave = title.trim().length > 0 && (!addsFood || cleanFoodName(foodName) !== "") && !isBusy;
  const isDirty =
    title !== initial.title || categories.join() !== initial.categories.join() || place !== initial.place || pendingPlace.isWritten || wantsFood || foodName !== "";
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

  const fail = () => haptic("error");
  const save = () => {
    if (!canSave) return;
    if (pendingPlace.askBeforeSave()) {
      haptic("warning");
      return;
    }
    const input = { title: title.trim(), categories, ...(addsFood && { foodName: cleanFoodName(foodName) }) };
    deleteMutation.reset();
    saveMutation.mutate(
      item
        ? { id: item.id, input: { ...input, baseUpdatedAt, ...(keptPlace !== savedPlace && { place: keptPlace }) } }
        : { input: { ...input, ...(keptPlace && { place: keptPlace }) } },
      {
        onSuccess: saved => {
          onSaved?.(saved);
          const notes: string[] = [];
          if (saved.foodAdded) notes.push("먹도감에도 추가했어요.");
          else if (saved.foodAdded === false) {
            notes.push(saved.food ? `먹도감의 ${josa(saved.food.name, "과", "와")} 이었어요.` : "먹도감의 그 음식은 다른 버킷리스트와 이어져 있어요.");
          }
          if (saved.place && saved.place.flagId !== savedPlace?.flagId) notes.push("지도에 깃발도 꽂았어요.");
          toast(item && notes.length === 0 ? "수정했어요" : [item ? "수정했어요." : "버킷리스트에 담았어요.", ...notes].join(" "));
          onClose();
        },
        onError: fail,
      },
    );
  };
  const remove = (id: string) => {
    saveMutation.reset();
    deleteMutation.mutate(id, {
      onSuccess: () => {
        toast("지웠어요");
        onClose();
      },
      onError: fail,
    });
  };

  const linkedFood = item?.food;

  return (
    <Modal label={item ? "버킷리스트 수정하기" : "새 버킷리스트"} title={item ? "버킷리스트 수정하기" : "같이 하고 싶은 것"} isDirty={isDirty} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={event => {
          event.preventDefault();
          save();
        }}
      >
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
            className={FIELD}
          />
          <span className="self-end text-[0.75rem] text-muted tabular-nums">
            {[...title].length}/{TITLE_MAX}
          </span>
        </label>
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
            onOpen={() => {
              // 이 창을 열어 둔 채 다른 화면으로 가면 밑에 남은 화면의 팝업이 그 화면의 손짓을 막는다.
              onClose();
              navigate(`/gifts/foods?item=${linkedFood.id}`);
            }}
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
                  className={FIELD}
                />
                <span className={cx("text-[0.8rem] break-keep", knownFood ? "text-thread" : "text-muted")}>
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
                ? () => {
                    onClose();
                    onShowPlace(savedPlace);
                  }
                : undefined
            }
            pending={pendingPlace.field}
            pendingNote={place ? "안 고르면 원래 장소로 둬요." : `안 고르면 장소 없이 ${item ? "수정해요" : "담아요"}.`}
            onChange={setPlace}
          />
        )}
        {isChangedByOther ? <ChangedNote what="이 버킷리스트를" /> : error && <p className="text-[0.85rem] break-keep text-thread">{error}</p>}
        {isConfirming && item ? (
          <div className="flex items-center justify-end gap-1">
            <span className="mr-auto text-[0.9rem] break-keep">이 버킷리스트를 지울까요?</span>
            <Button variant="ghost" onClick={() => setIsConfirming(false)}>
              취소
            </Button>
            <Button
              variant="primary"
              disabled={isBusy}
              className="bg-thread hover:bg-thread/85 disabled:bg-thread/40"
              onClick={() => remove(item.id)}
            >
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
              {saveMutation.isPending ? (item ? "수정하는 중" : "담는 중") : item ? "수정하기" : "담기"}
            </Button>
          </div>
        )}
      </form>
    </Modal>
  );
};

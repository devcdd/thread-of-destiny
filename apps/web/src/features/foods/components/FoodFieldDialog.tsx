import { useState } from "react";
import { ConfettiIcon } from "@/features/pet/components/PetIcons";
import type { IFoodInput, IFoodItem } from "@/features/foods/api";
import { eatenDayRowsOf, eatenTimesOf } from "@/features/foods/eatenDayRows";
import { cleanFoodName, eatenDaysOf, findFoodNamed, foodInputOf } from "@/features/foods/foods";
import { useSaveFoodMutation, useShowFoodOnMapMutation } from "@/features/foods/mutations";
import { photosOf } from "@/features/foods/photos";
import { useFoodCategoryOptions } from "@/features/foods/queries";
import { useFoodPhotos } from "@/features/foods/useFoodPhotos";
import { PlaceField } from "@/features/map/components/PlaceField";
import { usePendingPlace } from "@/features/map/pendingPlace";
import type { IMe } from "@/shared/api/types";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { hasPremiumLevel } from "@/shared/lib/premium";
import { ChangedNote } from "@/shared/ui/ChangedNote";
import { FIELD, FormCard } from "@/shared/ui/form";
import { useToast } from "@/shared/ui/Toast";
import { Button, cx, Modal } from "@/shared/ui/ui";
import { EatenDayRows } from "./EatenDayRows";
import { FoodCategoryEditor } from "./FoodCategoryEditor";
import { FoodCategoryRow } from "./FoodCategoryRow";
import { FoodPhotoPicker } from "./FoodPhotoPicker";

// 서버의 foodNameMaxRunes, foodMemoMaxRunes와 맞춘다.
export const FOOD_NAME_MAX = 30;
export const FOOD_MEMO_MAX = 100;

export type TFoodField = "photos" | "name" | "memo" | "categories" | "days" | "place";

export const FOOD_FIELD_LABELS: Record<TFoodField, string> = {
  photos: "사진",
  name: "이름",
  memo: "한 줄 메모",
  categories: "카테고리",
  days: "먹은 날",
  place: "먹은 곳",
};

/** 상대가 같은 항목을 고쳤는지 견줄 값. 사진은 저장할 때 바꾼 것만 보내서 견주지 않는다 */
const fieldValueOf = (field: TFoodField, food: IFoodItem) => {
  const { name, memo, categories, eatenDays, eatenTimes, place } = foodInputOf(food);
  const values: Record<TFoodField, unknown> = { photos: null, name, memo, categories, days: [eatenDays, eatenTimes], place };
  return JSON.stringify(values[field]);
};

/** 먹은 음식의 항목 하나만 고치는 창. 상대가 그사이 다른 항목을 고쳤으면 그 값을 살려서 저장하고, 같은 항목을 고쳤으면 서버가 막는다 */
export const FoodFieldDialog = ({
  field,
  food,
  items,
  me,
  onClose,
}: {
  field: TFoodField;
  /** 목록을 다시 받으면 바뀌는 지금의 음식 */
  food: IFoodItem;
  items: IFoodItem[];
  me: IMe;
  onClose: () => void;
}) => {
  const toast = useToast();
  const [opened] = useState(food);
  const [name, setName] = useState(opened.name);
  const [memo, setMemo] = useState(opened.memo);
  const [categories, setCategories] = useState(opened.categories);
  const [place, setPlace] = useState(opened.place);
  const [openedRows] = useState(() => eatenDayRowsOf(opened, me.today));
  const [rows, setRows] = useState(openedRows);
  const [error, setError] = useState<string>();
  const photos = useFoodPhotos(photosOf(opened), setError);
  const [isViewing, setIsViewing] = useState(false);
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const pendingPlace = usePendingPlace();
  const categoryOptions = useFoodCategoryOptions();
  const save = useSaveFoodMutation();
  const showOnMap = useShowFoodOnMapMutation();

  const isBusy = save.isPending || photos.isSaving;
  const isSameFieldChanged = fieldValueOf(field, food) !== fieldValueOf(field, opened);
  const sameNamed = field === "name" ? findFoodNamed(items, name, food.id) : undefined;
  const isDirty = {
    photos: photos.isDirty,
    name: name !== opened.name,
    memo: memo !== opened.memo,
    categories: categories.join() !== opened.categories.join(),
    days: rows.map(row => row.day + row.time).join() !== openedRows.map(row => row.day + row.time).join(),
    place: place !== opened.place || pendingPlace.isWritten,
  }[field];
  const isReady = { photos: !photos.isConverting, name: cleanFoodName(name) !== "" && !sameNamed, memo: true, categories: true, days: rows.every(row => row.day !== ""), place: true }[field];
  const canSave = isReady && !isBusy;

  const changeOf = (): Partial<IFoodInput> => {
    const eatenDays = rows.map(row => row.day);
    const changes: Record<TFoodField, Partial<IFoodInput>> = {
      photos: {},
      name: { name: cleanFoodName(name) },
      memo: { memo: memo.trim() },
      categories: { categories },
      days: { eatenDays, eatenOn: eatenDays.reduce((latest, day) => (day > latest ? day : latest), ""), eatenTimes: eatenTimesOf(rows) },
      place: { place },
    };
    return changes[field];
  };

  const submit = async () => {
    if (!canSave) return;
    setError(undefined);
    if (field === "place" && pendingPlace.askBeforeSave()) {
      haptic("warning");
      return;
    }
    if (!isDirty) {
      onClose();
      return;
    }
    try {
      if (field === "photos") await photos.save(food);
      else {
        const saved = await save.mutateAsync({
          id: food.id,
          input: { ...foodInputOf(food), ...changeOf() },
          baseUpdatedAt: (isSameFieldChanged ? opened : food).updatedAt,
        });
        if (eatenDaysOf(saved).length > eatenDaysOf(opened).length) {
          haptic("success");
          toast("또 먹은 날을 남겼어요!", "success", <ConfettiIcon className="size-6" />);
          onClose();
          return;
        }
      }
      toast("수정했어요");
      onClose();
    } catch (reason) {
      haptic("error");
      setError(errorText(reason));
    }
  };

  const textField = (value: string, onChange: (value: string) => void, max: number, placeholder: string) => (
    <label className="relative block">
      <span className="sr-only">{FOOD_FIELD_LABELS[field]}</span>
      <input
        autoFocus
        value={value}
        maxLength={max}
        enterKeyHint="done"
        placeholder={placeholder}
        autoComplete="off"
        onChange={event => onChange(event.target.value)}
        // 칸이 하나뿐이라 다음 칸으로 넘기는 대신 키보드만 내린다.
        onKeyDown={event => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          event.currentTarget.blur();
        }}
        className={cx(FIELD, "h-12 pr-16", field === "name" && "font-bold")}
      />
      {value !== "" && (
        <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-[0.75rem] text-muted tabular-nums">
          {[...value].length}/{max}
        </span>
      )}
    </label>
  );

  const title = `${FOOD_FIELD_LABELS[field]} 수정하기`;
  return (
    // 사진을 크게 보는 동안에는 Esc가 사진만 닫게 한다.
    <Modal
      label={title}
      title={title}
      dismissible={!isViewing}
      isDirty={isDirty}
      onClose={onClose}
      footer={
        <div className="flex justify-end">
          <Button variant="primary" disabled={!canSave} onClick={() => void submit()}>
            {isBusy ? (photos.hasNew ? "올리는 중" : "수정하는 중") : "수정하기"}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-2">
        {field === "photos" && <FoodPhotoPicker photos={photos} name={food.name} onViewingChange={setIsViewing} />}
        {field === "name" && textField(name, setName, FOOD_NAME_MAX, "예: 마라탕")}
        {sameNamed && <p className="text-[0.8rem] break-keep text-thread">이미 먹도감에 있는 음식이에요.</p>}
        {field === "memo" && textField(memo, setMemo, FOOD_MEMO_MAX, "예: 성수동에서 30분 줄 서서 먹음")}
        {field === "categories" && (
          <FormCard>
            <FoodCategoryRow
              startsOpen
              options={categoryOptions}
              value={categories}
              onChange={setCategories}
              onAdd={hasPremiumLevel(me.user, "super") ? () => setIsAddingCategory(true) : undefined}
            />
          </FormCard>
        )}
        {field === "days" && <EatenDayRows rows={rows} me={me} canAdd onChange={setRows} />}
        {field === "place" && (
          <PlaceField
            label={FOOD_FIELD_LABELS.place}
            place={place}
            replant={
              food.mapHidden && place === opened.place
                ? {
                    isPending: showOnMap.isPending,
                    onClick: () => showOnMap.mutate(food.id, { onSuccess: () => toast("지도에 다시 꽂았어요"), onError: reason => setError(errorText(reason)) }),
                  }
                : undefined
            }
            pending={pendingPlace.field}
            pendingNote={place ? "안 고르면 원래 장소로 둬요." : "안 고르면 장소 없이 둬요."}
            onChange={setPlace}
          />
        )}
        {isSameFieldChanged && !isBusy ? <ChangedNote what="이 항목을" /> : error && <p className="text-[0.85rem] break-keep text-thread">{error}</p>}
      </div>
      {isAddingCategory && (
        <FoodCategoryEditor category={null} onSaved={saved => setCategories(current => [...current, saved.id])} onClose={() => setIsAddingCategory(false)} />
      )}
    </Modal>
  );
};

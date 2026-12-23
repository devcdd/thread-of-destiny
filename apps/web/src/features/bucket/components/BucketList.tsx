import { useState } from "react";
import { type IBucketFood, type IBucketItem, type TBucketCategory } from "@/features/bucket/api";
import {
  BUCKET_CATEGORIES,
  doneByLabel,
  filterBucket,
  foodToEatWith,
  isLinkedFoodEaten,
  readBucketFilter,
  saveBucketFilter,
  type TBucketFilter,
} from "@/features/bucket/bucket";
import { formatEatenDay } from "@/features/foods/foods";
import { koreanDayOf, koreanToday } from "@/shared/lib/dates";
import { errorText } from "@/shared/lib/errorText";
import { josa, quotedJosa } from "@/shared/lib/josa";
import { FOOD_PHOTO_SIDE } from "@/shared/lib/resizePhoto";
import { useDeleteBucketPhotoMutation, useSetBucketDoneMutation, useUploadBucketPhotoMutation } from "@/features/bucket/mutations";
import { useChangeFoodDaysMutation } from "@/features/foods/mutations";
import { useBucket } from "@/features/bucket/queries";
import { useFocusItem } from "@/shared/hooks/useFocusItem";
import { useMe } from "@/features/account/queries";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { useToast } from "@/shared/ui/Toast";
import { ConfettiIcon } from "@/features/pet/components/PetIcons";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { LoadState } from "@/shared/ui/LoadState";
import { PhotoSwapViewer } from "@/shared/ui/PhotoSwapViewer";
import { Button, cx, TAP_AREA_ROW, TAP_AREA_Y } from "@/shared/ui/ui";
import { BucketCategoryIcon } from "./BucketCategoryIcon";
import { BucketDonePrompt } from "./BucketDonePrompt";
import { BucketEditor } from "./BucketEditor";
import { LinkedFoodEat } from "./LinkedFoodEat";

const goBack = goBackOr("/gifts");

type TPeople = { myId: string; partnerName: string; colors: { mine: string; partner: string } };

/** 체크 한 번으로 바꾼 것. 되돌리기는 이것을 모두 되돌린다 */
interface IChecked {
  done: IBucketItem;
  day: string;
  memoBefore: string;
  hasNewPhoto: boolean;
}

const bucketElementId = (id: string) => `bucket-${id}`;

/** 두 사람이 같이 하고 싶은 것을 모아 두고, 이룬 것은 아래로 내린다. 카테고리 칩으로 거른다 */
export const BucketList = ({
  partnerName,
  colors,
  focusItemId,
}: {
  partnerName: string;
  colors: { mine: string; partner: string };
  /** 주소의 ?item=. 버킷리스트 알림으로 들어오면 그 항목까지 내려가 잠깐 강조한다 */
  focusItemId?: string;
}) => {
  const me = useMe().data;
  const myId = me?.user.id ?? "";
  const bucketQuery = useBucket();
  const items = bucketQuery.data?.items;
  const [filter, setFilter] = useState<TBucketFilter>(readBucketFilter);
  const chooseFilter = (next: TBucketFilter) => {
    setFilter(next);
    saveBucketFilter(next);
  };
  // undefined면 닫혀 있고, null이면 새로 만들고, 항목이면 그 항목을 고친다.
  const [editing, setEditing] = useState<IBucketItem | null>();
  // 줄에서 사진만 눌러 크게 보는 항목. 사진을 바꾸면 새 사진이 보이게 id로 들고 목록에서 다시 찾는다.
  const [viewingPhotoId, setViewingPhotoId] = useState<string>();
  const viewing = items?.find(item => item.id === viewingPhotoId);
  const uploadPhotoMutation = useUploadBucketPhotoMutation();
  const deletePhotoMutation = useDeleteBucketPhotoMutation();
  const people = { myId, partnerName, colors };
  const toast = useToast();
  // 체크를 풀면 줄이 이룬 것에서 할 것으로 옮겨 가며 새로 그려져서, 되돌리기가 줄보다 오래 살게 목록에서 부른다.
  const doneMutation = useSetBucketDoneMutation();
  const foodDaysMutation = useChangeFoodDaysMutation();
  const today = me?.today ?? koreanToday();
  // 할 것을 체크해서 이룬 날을 묻는 동안만 있다.
  const [askingDay, setAskingDay] = useState<IBucketItem>();
  const [askingFood, setAskingFood] = useState<{ checked: IChecked; food: IBucketFood }>();
  // 지난 날 이룬 것의 체크를 풀지 묻는 동안만 있다.
  const [unchecking, setUnchecking] = useState<{ item: IBucketItem; doneAt: string }>();
  const fail = (reason: unknown) => toast(errorText(reason), "error");
  const undo = async ({ done, day, memoBefore, hasNewPhoto }: IChecked, eatenFood?: IBucketFood) => {
    await doneMutation.mutateAsync({ id: done.id, done: false, shownDoneAt: done.doneAt ?? undefined, memo: memoBefore });
    if (hasNewPhoto) await deletePhotoMutation.mutateAsync(done.id);
    if (eatenFood) await foodDaysMutation.mutateAsync({ id: eatenFood.id, change: { kind: "remove", day } });
    toast("되돌렸어요");
  };
  const announceDone = (checked: IChecked, eatenFood?: IBucketFood) =>
    toast(
      eatenFood ? "버킷리스트를 이루고 먹도감 한 칸도 채웠어요! 누르면 되돌려요" : "버킷리스트 하나를 이뤘어요! 누르면 되돌려요",
      "success",
      <ConfettiIcon className="size-6" />,
      () => void undo(checked, eatenFood).catch(fail),
    );
  const uncheck = async (item: IBucketItem, doneAt: string) => {
    await doneMutation.mutateAsync({ id: item.id, done: false, shownDoneAt: doneAt });
    toast(`체크를 풀었어요. ${item.food?.eatenOn ? "먹도감은 그대로예요. " : ""}누르면 되돌려요`, "light", undefined, () =>
      doneMutation.mutate({ id: item.id, done: true, restore: { doneAt, doneBy: item.doneBy } }, { onSuccess: () => toast("되돌렸어요"), onError: fail }),
    );
  };
  const toggleDone = (item: IBucketItem) => {
    if (item.doneAt === null) setAskingDay(item);
    // 오늘 체크한 것은 풀어도 다시 체크하면 그대로지만, 지난 날은 토스트가 사라지면 되살릴 곳이 없다.
    else if (koreanDayOf(item.doneAt) === today) uncheck(item, item.doneAt).catch(fail);
    else setUnchecking({ item, doneAt: item.doneAt });
  };
  const isToggling = (item: IBucketItem) => doneMutation.isPending && doneMutation.variables.id === item.id;

  const shown = items && filterBucket(items, filter);
  const focusBucket = useFocusItem({
    id: focusItemId,
    param: "item",
    query: bucketQuery,
    stateOf: id => (!items ? "loading" : !items.some(item => item.id === id) ? "missing" : shown?.some(item => item.id === id) ? "shown" : "hidden"),
    reveal: () => chooseFilter("all"),
    onMissing: () => {
      if (!bucketQuery.isError) toast("지워진 버킷리스트예요");
    },
    elementId: bucketElementId,
  });
  const open = shown?.filter(item => !item.doneAt) ?? [];
  const done = shown?.filter(item => item.doneAt) ?? [];
  const filters: { id: TBucketFilter; label: string }[] = [{ id: "all", label: "전체" }, ...BUCKET_CATEGORIES];

  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader
        end={
          <Button variant="primary" onClick={() => setEditing(null)}>
            새 버킷
          </Button>
        }
      >
        <BackTitle title="버킷리스트" onBack={goBack} />
      </PageHeader>
      <div role="tablist" aria-label="카테고리" className="mt-1 flex flex-wrap gap-1">
        {filters.map(each => (
          <button
            key={each.id}
            type="button"
            role="tab"
            aria-selected={each.id === filter}
            onClick={() => chooseFilter(each.id)}
            className={cx(
              "inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[0.85rem] whitespace-nowrap",
              TAP_AREA_Y,
              each.id === filter ? "bg-ink font-bold text-paper" : "text-muted hover:bg-card hover:text-ink",
            )}
          >
            {each.id !== "all" && <BucketCategoryIcon id={each.id} />}
            {each.label}
          </button>
        ))}
      </div>
      {items === undefined && <LoadState query={bucketQuery} />}
      {shown?.length === 0 && (
        <p className="py-16 text-center break-keep text-muted">
          {filter === "all" ? `${josa(partnerName, "과", "와")} 같이 하고 싶은 걸 하나씩 모아 봐요.` : "이 카테고리에는 아직 없어요."}
        </p>
      )}
      {open.length > 0 && <BucketGroup items={open} people={people} today={today} isToggling={isToggling} onToggle={toggleDone} onEdit={setEditing} onViewPhoto={setViewingPhotoId} />}
      {done.length > 0 && (
        <section className="mt-5">
          <h2 className="mb-1.5 px-1 text-[0.85rem] font-bold text-muted">이룬 것 {done.length}</h2>
          <BucketGroup items={done} people={people} today={today} isToggling={isToggling} onToggle={toggleDone} onEdit={setEditing} onViewPhoto={setViewingPhotoId} />
        </section>
      )}
      {editing !== undefined && <BucketEditor item={editing} onClose={() => setEditing(undefined)} onSaved={editing ? undefined : item => focusBucket(item.id)} />}
      {unchecking && (
        <ConfirmDialog
          title="체크를 풀까요?"
          description={[
            `“${unchecking.item.title}”의 이룬 날 ${formatEatenDay(koreanDayOf(unchecking.doneAt), today)}이 지워져요.`,
            (unchecking.item.photo || unchecking.item.memo) && "사진과 메모는 남아요.",
            unchecking.item.food?.eatenOn && `먹도감의 ${quotedJosa(unchecking.item.food.name, "은", "는")} 먹은 음식으로 남아요.`,
          ]
            .filter(Boolean)
            .join(" ")}
          confirmLabel="체크 풀기"
          cancelLabel="그대로 두기"
          workingLabel="푸는 중"
          onConfirm={() => uncheck(unchecking.item, unchecking.doneAt)}
          onClose={() => setUnchecking(undefined)}
        />
      )}
      {askingDay && (
        <BucketDonePrompt
          item={askingDay}
          today={today}
          onClose={() => setAskingDay(undefined)}
          onDone={(done, { day, hasNewPhoto }) => {
            setAskingDay(undefined);
            const checked = { done, day, memoBefore: askingDay.memo ?? "", hasNewPhoto };
            const food = foodToEatWith(done);
            if (food) setAskingFood({ checked, food });
            else announceDone(checked);
          }}
        />
      )}
      {askingFood && (
        <LinkedFoodEat
          food={askingFood.food}
          day={askingFood.checked.day}
          today={today}
          onClose={isEaten => {
            setAskingFood(undefined);
            announceDone(askingFood.checked, isEaten ? askingFood.food : undefined);
          }}
        />
      )}
      {viewing?.photo && (
        <PhotoSwapViewer
          image={{ id: viewing.photo.id, url: viewing.photo.url, fileName: `운명의실-${viewing.title}.jpg` }}
          title={viewing.title}
          side={FOOD_PHOTO_SIDE}
          doneText="사진을 바꿨어요"
          tooBigText="사진은 한 장에 20MB까지 올릴 수 있어요."
          isUploading={uploadPhotoMutation.isPending}
          onUpload={file => uploadPhotoMutation.mutateAsync({ id: viewing.id, file })}
          onClose={() => setViewingPhotoId(undefined)}
        />
      )}
    </main>
  );
};

/** 카드 한 장 안에 줄을 나눠 담는다 */
const BucketGroup = ({
  items,
  people,
  today,
  isToggling,
  onToggle,
  onEdit,
  onViewPhoto,
}: {
  items: IBucketItem[];
  people: TPeople;
  today: string;
  isToggling: (item: IBucketItem) => boolean;
  onToggle: (item: IBucketItem) => void;
  onEdit: (item: IBucketItem) => void;
  onViewPhoto: (id: string) => void;
}) => (
  <ul className="mt-2.5 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
    {items.map(item => (
      <li key={item.id} id={bucketElementId(item.id)} className="[--flash-radius:0]">
        <BucketRow
          item={item}
          people={people}
          today={today}
          isToggling={isToggling(item)}
          onToggle={() => onToggle(item)}
          onEdit={() => onEdit(item)}
          onViewPhoto={() => onViewPhoto(item.id)}
        />
      </li>
    ))}
  </ul>
);

const CategoryChips = ({ categories }: { categories: TBucketCategory[] }) =>
  BUCKET_CATEGORIES.filter(each => categories.includes(each.id)).map(each => (
    <span key={each.id} className="inline-flex items-center gap-0.5 rounded-full bg-paper py-px pr-1.5 pl-1 whitespace-nowrap">
      <BucketCategoryIcon id={each.id} />
      {each.label}
    </span>
  ));

const BucketRow = ({
  item,
  people,
  today,
  isToggling,
  onToggle,
  onEdit,
  onViewPhoto,
}: {
  item: IBucketItem;
  people: TPeople;
  today: string;
  isToggling: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onViewPhoto: () => void;
}) => {
  const isDone = Boolean(item.doneAt);
  const authorColor = item.authorId === people.myId ? people.colors.mine : people.colors.partner;
  const doneBy = doneByLabel(item.doneBy, people.myId, people.partnerName);
  const isFoodEaten = item.food ? isLinkedFoodEaten(item.food) : undefined;

  return (
    <div className="flex items-center gap-2.5 py-2.5 pr-3.5 pl-3">
      <button
        type="button"
        role="checkbox"
        aria-checked={isDone}
        aria-label={isDone ? `${item.title} 이룬 것 되돌리기` : `${item.title} 이뤘어요`}
        disabled={isToggling}
        onClick={onToggle}
        className={cx(
          "relative flex size-5 shrink-0 items-center justify-center rounded-full border-2 after:absolute after:-inset-3 active:opacity-60",
          isDone ? "border-thread bg-thread text-paper" : "border-line hover:border-ink/40",
        )}
      >
        {isDone && (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" className="size-3" aria-hidden>
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        )}
      </button>
      {/* 줄의 위아래 여백까지 눌리게 넓힌다. 한 줄짜리 제목이면 이 버튼만으로는 44px이 안 된다. */}
      <button type="button" onClick={onEdit} className={cx("min-w-0 flex-1 text-left", TAP_AREA_ROW)}>
        <span className={cx("block text-[0.95rem] break-keep", isDone && "text-muted line-through decoration-muted/60")}>{item.title}</span>
        {/* 칩을 제목 옆에 두면 좁은 화면에서 제목이 몇 글자씩 꺾여서 아랫줄에 모은다. */}
        {(item.categories.length > 0 || item.food || item.place) && (
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8rem] text-muted">
            <CategoryChips categories={item.categories} />
            {item.food && (
              <span className="inline-flex items-center gap-0.5">
                <BucketCategoryIcon id="eat" />
                <span className="sr-only">먹도감</span>
                {item.food.name}
                {isFoodEaten !== undefined && (
                  <span
                    className={cx(
                      "ml-0.5 rounded-full border px-1.5 text-[0.7rem] whitespace-nowrap",
                      isFoodEaten ? "border-[#4a9a52]/50 text-[#3b7d42] dark:text-[#6dbb75]" : "border-line",
                    )}
                  >
                    {isFoodEaten ? "먹은 음식" : "먹을 음식"}
                  </span>
                )}
              </span>
            )}
            {item.place && (
              <span className="inline-flex min-w-0 items-center gap-0.5">
                <BucketCategoryIcon id="go" />
                <span className="sr-only">위치</span>
                <span className="truncate">{item.place.label}</span>
              </span>
            )}
          </span>
        )}
        {item.doneAt && (
          <span className="mt-0.5 block text-[0.8rem] break-keep text-muted">
            {formatEatenDay(koreanDayOf(item.doneAt), today)}에 이룸{doneBy && `, ${doneBy}`}
          </span>
        )}
        {item.memo && <span className="mt-0.5 block text-[0.85rem] break-keep">{item.memo}</span>}
        <span className="sr-only">{item.authorId === people.myId ? "내가 넣음" : `${josa(people.partnerName, "이", "가")} 넣음`}</span>
      </button>
      {item.photo && (
        <button type="button" aria-label={`${item.title} 사진 크게 보기`} onClick={onViewPhoto} className="size-14 shrink-0 overflow-hidden rounded-xl bg-line active:opacity-60">
          <img src={item.photo.thumbUrl} alt="" loading="lazy" className="size-full object-cover" />
        </button>
      )}
      <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{ background: authorColor }} />
    </div>
  );
};

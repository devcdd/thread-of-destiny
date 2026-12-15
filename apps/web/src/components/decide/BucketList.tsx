import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { createBucket, deleteBucket, setBucketDone, updateBucket, type IBucketItem, type TBucketCategory } from "../../api";
import { BUCKET_CATEGORIES, filterBucket, toggleCategory, type TBucketFilter } from "../../bucket";
import { formatRelativeTime } from "../../dates";
import { cleanFoodName, hasFoodNamed, suggestFoods } from "../../foods";
import { haptic } from "../../haptics";
import { josa } from "../../josa";
import { queryKeys, useBucket, useFoods, useMe } from "../../queries";
import { PageFooter } from "../PageFooter";
import { useToast } from "../Toast";
import { ConfettiIcon } from "../character/PetIcons";
import { Button, cx, Modal } from "../ui";
import { BucketCategoryIcon } from "./BucketCategoryIcon";
import { WhisperHeader } from "./WhisperHeader";

const TITLE_MAX = 60;
// 서버의 foodNameMaxRunes와 맞춘다.
const FOOD_NAME_MAX = 30;

const errorText = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));

type TPeople = { myId: string; partnerName: string; colors: { mine: string; partner: string } };

/** 두 사람이 같이 하고 싶은 것을 모아 두고, 이룬 것은 아래로 내린다. 카테고리 칩으로 거른다 */
export const BucketList = ({ partnerName, colors }: { partnerName: string; colors: { mine: string; partner: string } }) => {
  const myId = useMe().data?.user.id ?? "";
  const bucketQuery = useBucket();
  const items = bucketQuery.data?.items;
  const error = bucketQuery.error?.message;
  const [filter, setFilter] = useState<TBucketFilter>("all");
  // undefined면 닫혀 있고, null이면 새로 만들고, 항목이면 그 항목을 고친다.
  const [editing, setEditing] = useState<IBucketItem | null>();
  const people = { myId, partnerName, colors };

  const shown = items && filterBucket(items, filter);
  const open = shown?.filter(item => !item.doneAt) ?? [];
  const done = shown?.filter(item => item.doneAt) ?? [];
  const filters: { id: TBucketFilter; label: string }[] = [{ id: "all", label: "전체" }, ...BUCKET_CATEGORIES];

  return (
    <main className="relative mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <WhisperHeader
        view="bucket"
        action={
          <Button variant="primary" className="h-9 shrink-0" onClick={() => setEditing(null)}>
            새 버킷
          </Button>
        }
      />
      <div role="tablist" aria-label="카테고리" className="flex flex-wrap gap-1">
        {filters.map(each => (
          <button
            key={each.id}
            type="button"
            role="tab"
            aria-selected={each.id === filter}
            onClick={() => setFilter(each.id)}
            className={cx(
              "inline-flex items-center gap-1 rounded-full px-3 py-1 text-[0.85rem] whitespace-nowrap",
              each.id === filter ? "bg-ink font-bold text-paper" : "text-muted hover:bg-card hover:text-ink",
            )}
          >
            {each.id !== "all" && <BucketCategoryIcon id={each.id} />}
            {each.label}
          </button>
        ))}
      </div>
      {error && <p className="mt-4 text-center text-thread">{error}</p>}
      {items === undefined && !error && <p className="animate-[fade-in_200ms_400ms_both] py-16 text-center text-muted">불러오는 중</p>}
      {shown?.length === 0 && (
        <p className="py-16 text-center break-keep text-muted">
          {filter === "all" ? `${josa(partnerName, "과", "와")} 같이 하고 싶은 걸 하나씩 모아 봐요.` : "이 카테고리에는 아직 없어요."}
        </p>
      )}
      {open.length > 0 && <BucketGroup items={open} people={people} onEdit={setEditing} />}
      {done.length > 0 && (
        <section className="mt-5">
          <h2 className="mb-1.5 px-1 text-[0.85rem] font-bold text-muted">이룬 것 {done.length}</h2>
          <BucketGroup items={done} people={people} onEdit={setEditing} />
        </section>
      )}
      {editing !== undefined && <BucketEditor item={editing} onClose={() => setEditing(undefined)} />}
      <PageFooter />
    </main>
  );
};

/** 카드 한 장 안에 줄을 나눠 담는다 */
const BucketGroup = ({ items, people, onEdit }: { items: IBucketItem[]; people: TPeople; onEdit: (item: IBucketItem) => void }) => (
  <ul className="mt-2.5 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
    {items.map(item => (
      <li key={item.id}>
        <BucketRow item={item} people={people} onEdit={() => onEdit(item)} />
      </li>
    ))}
  </ul>
);

const CategoryChips = ({ categories }: { categories: TBucketCategory[] }) => (
  <span className="flex shrink-0 gap-1">
    {BUCKET_CATEGORIES.filter(each => categories.includes(each.id)).map(each => (
      <span key={each.id} className="inline-flex items-center gap-0.5 rounded-full bg-paper py-px pr-1.5 pl-1 text-[0.7rem] whitespace-nowrap text-muted">
        <BucketCategoryIcon id={each.id} />
        {each.label}
      </span>
    ))}
  </span>
);

const BucketRow = ({ item, people, onEdit }: { item: IBucketItem; people: TPeople; onEdit: () => void }) => {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [isBusy, setIsBusy] = useState(false);
  const isDone = Boolean(item.doneAt);
  const authorColor = item.authorId === people.myId ? people.colors.mine : people.colors.partner;
  const doneByName = item.doneBy === people.myId ? "내가" : josa(people.partnerName, "이", "가");

  const toggle = () => {
    setIsBusy(true);
    haptic(isDone ? "light" : "success");
    setBucketDone(item.id, !isDone)
      .then(updated => {
        queryClient.setQueryData<{ items: IBucketItem[] }>(queryKeys.bucket, old => old && { items: old.items.map(each => (each.id === updated.id ? updated : each)) });
        if (!isDone) toast("버킷리스트 하나를 이뤘어요!", "success", <ConfettiIcon className="size-6" />);
        return queryClient.invalidateQueries({ queryKey: queryKeys.bucket });
      })
      .catch(reason => toast(errorText(reason), "error"))
      .finally(() => setIsBusy(false));
  };

  return (
    <div className="flex items-center gap-2.5 py-2.5 pr-3.5 pl-3">
      <button
        type="button"
        role="checkbox"
        aria-checked={isDone}
        aria-label={isDone ? `${item.title} 이룬 것 되돌리기` : `${item.title} 이뤘어요`}
        disabled={isBusy}
        onClick={toggle}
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
      <button type="button" onClick={onEdit} className="flex min-w-0 flex-1 items-center gap-2 text-left">
        <span className="min-w-0 flex-1">
          <span className={cx("block text-[0.95rem] break-keep", isDone && "text-muted line-through decoration-muted/60")}>{item.title}</span>
          {isDone && item.doneAt && (
            <span className="block text-[0.72rem] text-muted">
              {formatRelativeTime(item.doneAt)} {doneByName} 체크
            </span>
          )}
        </span>
        <CategoryChips categories={item.categories} />
        <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{ background: authorColor }} />
        <span className="sr-only">{item.authorId === people.myId ? "내가 넣음" : `${josa(people.partnerName, "이", "가")} 넣음`}</span>
      </button>
    </div>
  );
};

/** item이 null이면 새로 만들고, 있으면 고치거나 지운다 */
const BucketEditor = ({ item, onClose }: { item: IBucketItem | null; onClose: () => void }) => {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [title, setTitle] = useState(item?.title ?? "");
  const [categories, setCategories] = useState<TBucketCategory[]>(item?.categories ?? []);
  const [isBusy, setIsBusy] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [error, setError] = useState<string>();
  // 먹기를 골랐을 때만 먹도감에 담는다. 먹기를 껐다 다시 켜면 체크했던 것과 적은 이름이 그대로 돌아온다.
  const [wantsFood, setWantsFood] = useState(false);
  const addsFood = wantsFood && categories.includes("eat");
  const [foodName, setFoodName] = useState("");
  const foods = useFoods().data?.items;
  const isFoodKnown = addsFood && hasFoodNamed(foods ?? [], foodName);
  const similarFoods = addsFood && !isFoodKnown ? suggestFoods(foods ?? [], foodName, undefined, 3) : [];
  const canSave = title.trim().length > 0 && (!addsFood || cleanFoodName(foodName) !== "") && !isBusy;

  // task가 돌려준 글을 토스트로 띄운다. 없으면 done을 띄운다.
  const run = (task: () => Promise<string | void>, done: string) => {
    setIsBusy(true);
    setError(undefined);
    task()
      .then(note => {
        void queryClient.invalidateQueries({ queryKey: queryKeys.bucket });
        toast(note ?? done);
        onClose();
      })
      .catch(reason => {
        haptic("error");
        setError(errorText(reason));
      })
      .finally(() => setIsBusy(false));
  };
  const save = () => {
    if (!canSave) return;
    const input = { title: title.trim(), categories };
    if (item) return run(() => updateBucket(item.id, input).then(() => undefined), "고쳤어요");
    run(async () => {
      const created = await createBucket(addsFood ? { ...input, foodName: cleanFoodName(foodName) } : input);
      if (created.foodAdded === undefined) return;
      void queryClient.invalidateQueries({ queryKey: queryKeys.foods });
      return created.foodAdded ? "버킷리스트와 먹도감에 담았어요" : "버킷리스트에 담았어요. 먹도감에는 이미 있는 음식이에요";
    }, "버킷리스트에 담았어요");
  };

  return (
    <Modal label={item ? "버킷리스트 고치기" : "새 버킷리스트"} title={item ? "버킷리스트 고치기" : "같이 하고 싶은 것"} onClose={onClose}>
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
            enterKeyHint="done"
            placeholder="예: 성수동 소금빵 먹기"
            onChange={event => setTitle(event.target.value)}
            className="h-12 rounded-xl border border-line bg-card px-4 outline-none placeholder:text-muted/70 focus:border-ink/40"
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
        {!item && categories.includes("eat") && (
          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2.5 self-start text-[0.95rem]">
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
                <span className="sr-only">먹도감에 담을 음식 이름</span>
                <input
                  autoFocus
                  value={foodName}
                  maxLength={FOOD_NAME_MAX}
                  enterKeyHint="done"
                  placeholder="음식 이름. 예: 소금빵"
                  onChange={event => setFoodName(event.target.value)}
                  className="h-12 rounded-xl border border-line bg-card px-4 outline-none placeholder:text-muted/70 focus:border-ink/40"
                />
                <span className={cx("text-[0.8rem] break-keep", isFoodKnown ? "text-thread" : "text-muted")}>
                  {isFoodKnown
                    ? "이미 먹도감에 있는 음식이라 버킷리스트에만 담아요."
                    : similarFoods.length > 0
                      ? `먹도감에 비슷한 음식이 있어요: ${similarFoods.map(food => food.name).join(", ")}`
                      : "먹도감에 먹을 음식으로 담아 둬요."}
                </span>
              </label>
            )}
          </div>
        )}
        {error && <p className="text-[0.85rem] text-thread">{error}</p>}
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
              onClick={() => run(() => deleteBucket(item.id), "지웠어요")}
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
              {isBusy ? "담는 중" : item ? "저장" : "담기"}
            </Button>
          </div>
        )}
      </form>
    </Modal>
  );
};

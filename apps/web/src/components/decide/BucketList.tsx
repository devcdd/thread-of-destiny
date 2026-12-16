import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { setBucketDone, type IBucketItem, type TBucketCategory } from "../../api";
import { BUCKET_CATEGORIES, filterBucket, type TBucketFilter } from "../../bucket";
import { formatRelativeTime } from "../../dates";
import { haptic } from "../../haptics";
import { josa } from "../../josa";
import { queryKeys, useBucket, useMe } from "../../queries";
import { PageFooter } from "../PageFooter";
import { useToast } from "../Toast";
import { ConfettiIcon } from "../character/PetIcons";
import { Button, cx } from "../ui";
import { BucketCategoryIcon } from "./BucketCategoryIcon";
import { BucketEditor } from "./BucketEditor";
import { WhisperHeader } from "./WhisperHeader";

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
          {(item.food || item.place) && (
            <span className="mt-0.5 flex flex-wrap gap-x-2 text-[0.72rem] text-muted">
              {item.food && (
                <span className="inline-flex items-center gap-0.5">
                  <BucketCategoryIcon id="eat" />
                  <span className="sr-only">먹도감</span>
                  {item.food.name}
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

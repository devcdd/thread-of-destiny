import { useState } from "react";
import { DEX_SORT_LABELS, DEX_SORTS, type TDexSort } from "@/shared/lib/dexSort";
import { toggleFilterTag } from "@/shared/lib/filterTags";
import { haptic } from "@/shared/lib/haptics";
import { Button, cx, Modal, Segmented, TAP_AREA_Y } from "./ui";

/** 먹도감과 놀도감의 찾기 칸 옆에서 정렬과 상태 거르기를 고르는 창을 여는 버튼. 상태를 아무것도 안 고르면 모두 본다 */
export const DexArrangeButton = <T extends string>({
  sort,
  sortNotes,
  onSortChange,
  options,
  statuses,
  onStatusesChange,
  counts,
  shownCount,
}: {
  sort: TDexSort;
  /** 고른 정렬 밑에 보일 설명 */
  sortNotes: Record<TDexSort, string>;
  onSortChange: (next: TDexSort) => void;
  options: readonly { id: T; label: string }[];
  statuses: readonly T[];
  onStatusesChange: (next: T[]) => void;
  /** 찾는 말과 카테고리에 맞는 것 가운데 상태마다의 개수 */
  counts: Record<T, number>;
  shownCount: number;
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const isFiltered = statuses.length > 0;

  return (
    <>
      <button
        type="button"
        aria-label={`정렬과 거르기: ${[DEX_SORT_LABELS[sort], ...options.filter(each => statuses.includes(each.id)).map(each => each.label)].join(", ")}`}
        aria-haspopup="dialog"
        onClick={() => setIsOpen(true)}
        className={cx(
          "flex h-10 shrink-0 items-center gap-1.5 rounded-full border bg-card px-3.5 text-[0.9rem] whitespace-nowrap",
          TAP_AREA_Y,
          isFiltered ? "border-ink/40 font-bold" : "border-line text-muted hover:text-ink",
        )}
      >
        <svg viewBox="0 0 24 24" aria-hidden className="size-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
          <path d="M4 7h16M7 12h10M10 17h4" />
        </svg>
        {DEX_SORT_LABELS[sort]}
        {isFiltered && <span className="min-w-4.5 rounded-full bg-ink px-1 text-center font-sans text-[11px] leading-[18px] font-semibold text-paper">{statuses.length}</span>}
      </button>
      {isOpen && (
        <Modal label="정렬과 거르기" title="정렬과 거르기" onClose={() => setIsOpen(false)}>
          <h3 className="mb-1.5 text-[0.9rem] font-bold">정렬</h3>
          <Segmented
            label="정렬"
            isWide
            options={DEX_SORTS.map(id => ({ id, label: DEX_SORT_LABELS[id] }))}
            value={sort}
            onChange={next => {
              haptic("selection");
              onSortChange(next);
            }}
          />
          <p className="mt-1.5 text-[0.85rem] break-keep text-muted">{sortNotes[sort]}</p>
          <h3 className="mt-5 mb-1 text-[0.9rem] font-bold">거르기</h3>
          <div role="group" aria-label="상태로 걸러 보기, 여러 개 고를 수 있음" className="-mx-2 flex flex-col gap-0.5">
            {options.map(({ id, label }) => {
              const isOn = statuses.includes(id);
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={isOn}
                  onClick={() => {
                    haptic("selection");
                    onStatusesChange(toggleFilterTag(options.map(each => each.id), statuses, id));
                  }}
                  className={cx("flex h-11 items-center gap-2 rounded-xl px-2 text-left text-[0.95rem]", isOn ? "bg-ink/6 font-bold" : "hover:bg-ink/4")}
                >
                  <span aria-hidden className={cx("flex size-4 items-center justify-center rounded-[5px] border", isOn ? "border-ink bg-ink text-paper" : "border-ink/30")}>
                    {isOn && (
                      <svg viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                      </svg>
                    )}
                  </span>
                  <span className="flex-1">{label}</span>
                  <span className="text-[0.85rem] font-normal text-muted tabular-nums">{counts[id]}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex justify-end gap-1">
            {isFiltered && (
              <Button variant="ghost" onClick={() => onStatusesChange([])}>
                거르기 풀기
              </Button>
            )}
            <Button variant="primary" onClick={() => setIsOpen(false)}>
              {shownCount === 0 ? "닫기" : `${shownCount}개 보기`}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
};

import { useState } from "react";
import type { IFoodCategory } from "@/features/foods/api";
import { useFoods } from "@/features/foods/queries";
import { FORM_STACK } from "@/shared/ui/form";
import { Button, ChevronIcon, Modal } from "@/shared/ui/ui";
import { FoodCategoryEditor } from "./FoodCategoryEditor";

/** 먹도감에 직접 추가한 카테고리를 모아 보고, 눌러서 고치거나 지우는 창. 슈퍼 프리미엄에게만 연다 */
export const FoodCategoryManager = ({ onClose }: { onClose: () => void }) => {
  const { items = [], categories = [] } = useFoods().data ?? {};
  // undefined면 닫혀 있고, null이면 새로 추가하고, 카테고리면 그 카테고리를 고친다.
  const [editing, setEditing] = useState<IFoodCategory | null>();
  return (
    <Modal label="카테고리 관리" title="카테고리 관리" onClose={onClose}>
      <div className={FORM_STACK}>
        {categories.length > 0 ? (
          <ul aria-label="직접 추가한 카테고리" className="divide-y divide-line rounded-xl border border-line bg-card text-[0.95rem]">
            {categories.map(category => (
              <li key={category.id}>
                <button
                  type="button"
                  onClick={() => setEditing(category)}
                  className="flex min-h-12 w-full items-center gap-2 rounded-xl px-4 py-2 text-left active:opacity-60"
                >
                  <span className="min-w-0 flex-1 break-keep">{category.name}</span>
                  <span className="shrink-0 text-[0.85rem] text-muted tabular-nums">
                    음식 {items.filter(item => item.categories.includes(category.id)).length}개
                  </span>
                  <span className="-mr-1 shrink-0 text-muted [&_svg]:size-4">
                    <ChevronIcon direction="right" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-4 text-center text-[0.95rem] break-keep text-muted">분식이나 야식처럼 둘이 쓰는 카테고리를 추가해 보세요.</p>
        )}
        <Button variant="primary" className="self-end" onClick={() => setEditing(null)}>
          카테고리 추가
        </Button>
      </div>
      {editing !== undefined && <FoodCategoryEditor category={editing} onClose={() => setEditing(undefined)} />}
    </Modal>
  );
};

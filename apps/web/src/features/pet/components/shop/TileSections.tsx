import { useEffect, useState, type ReactNode } from "react";
import { ZONE_LABELS } from "@/features/pet/home";
import { takeItems, type IShopItem, type IShopSection } from "@/features/pet/shop";

/** 한 번에 그리는 칸 수. 휴대폰에서 한 화면에 보이는 칸보다 조금 많다 */
const STEP = 12;

/**
 * 자리별로 묶은 상품 칸. 수십 칸을 한꺼번에 그리면 분류를 바꿀 때 화면이 잠깐 멈춰서, 먼저 보이는 만큼만 그리고 나머지는 곧바로 이어 그린다.
 * 다른 목록을 펼칠 때는 key를 바꿔서 처음부터 다시 그린다
 */
export const TileSections = ({
  sections,
  hasTitles,
  children,
}: {
  sections: IShopSection[];
  /** 자리 하나만 보는 중이면 칩에 자리 이름이 있어서 제목을 숨긴다 */
  hasTitles: boolean;
  children: (item: IShopItem) => ReactNode;
}) => {
  const total = sections.reduce((sum, { items }) => sum + items.length, 0);
  const [count, setCount] = useState(STEP);
  useEffect(() => {
    if (count >= total) return;
    const timer = setTimeout(() => setCount(count + STEP));
    return () => clearTimeout(timer);
  }, [count, total]);
  return takeItems(sections, count).map(({ zone, items }, index) => (
    <section key={zone ?? "all"} aria-label={zone && ZONE_LABELS[zone]} className="mt-3">
      {zone && hasTitles && (
        <h3 className="mb-1.5 flex items-baseline gap-2 px-0.5 text-[0.85rem] font-bold">
          {ZONE_LABELS[zone]}
          {index === 0 && <span className="text-[0.75rem] font-normal text-muted">같은 자리에는 하나만 놓여요</span>}
        </h3>
      )}
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">{items.map(children)}</ul>
    </section>
  ));
};

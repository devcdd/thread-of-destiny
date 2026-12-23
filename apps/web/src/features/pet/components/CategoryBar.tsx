import { useLayoutEffect, useRef, type ReactNode } from "react";
import { smoothScroll } from "@/shared/ui/ui";
import { IconTab } from "./IconTab";

export interface ICategory {
  label: string;
  icon: (props: { className?: string }) => ReactNode;
}

/** 고르개 맨 위의 분류 탭 줄. 목록을 내려도 위에 붙어 있고, 분류가 많아 넘치면 옆으로 민다 */
export const CategoryBar = ({ label, items, value, onChange }: { label: string; items: ICategory[]; value: string; onChange: (label: string) => void }) => {
  const listRef = useRef<HTMLDivElement>(null);
  // scrollIntoView는 바깥 스크롤 칸까지 움직여서 이 줄만 직접 민다.
  useLayoutEffect(() => {
    const list = listRef.current;
    const tab = list?.querySelector<HTMLElement>("[aria-selected=true]");
    if (list && tab) list.scrollTo({ left: tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2, behavior: smoothScroll() });
  }, [value]);
  return (
    <div ref={listRef} role="tablist" aria-label={label} className="sticky top-0 z-10 -mx-4 flex shrink-0 gap-1 overflow-x-auto border-b border-line bg-paper px-3 py-1 [scrollbar-width:none] sm:-mx-6">
      {items.map(({ label: name, icon: Icon }) => (
        <IconTab key={name} label={name} isOn={value === name} onClick={() => onChange(name)} className="min-w-14">
          <Icon className="size-7" />
        </IconTab>
      ))}
    </div>
  );
};

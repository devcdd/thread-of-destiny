import { useLayoutEffect, useRef, type ReactNode } from "react";
import { smoothScroll } from "@/shared/ui/ui";
import { IconTab } from "./IconTab";

export interface ICategory {
  label: string;
  icon: (props: { className?: string }) => ReactNode;
  /** 새로 나온 것이 있으면 아이콘에 점을 찍는다 */
  hasNew?: boolean;
  /** 옷 다음에 집이 이어지는 것처럼 묶음이 바뀌는 자리면 앞에 세로선을 긋는다 */
  startsGroup?: boolean;
}

/** 고르개 맨 위의 분류 탭 줄. ModePanel 안에서만 쓴다. 목록을 내려도 위에 붙어 있고, 분류가 많아 넘치면 옆으로 민다. children은 탭 줄 아래에 같이 붙어 있는 줄이다 */
export const CategoryBar = ({
  label,
  items,
  value,
  onChange,
  children,
}: {
  label: string;
  items: ICategory[];
  value: string;
  onChange: (label: string) => void;
  children?: ReactNode;
}) => {
  const listRef = useRef<HTMLDivElement>(null);
  // scrollIntoView는 바깥 스크롤 칸까지 움직여서 이 줄만 직접 민다.
  useLayoutEffect(() => {
    const list = listRef.current;
    const tab = list?.querySelector<HTMLElement>("[aria-selected=true]");
    if (list && tab) list.scrollTo({ left: tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2, behavior: smoothScroll() });
  }, [value]);
  return (
    // 줄어든 모드 탭 아래로 올라갈 때 sticky가 정한 자리는 두고 안쪽만 옮긴다.
    <div className="pointer-events-none sticky top-7 z-10 -mx-4 sm:-mx-6">
      <div className="pointer-events-auto border-b border-line bg-paper transition-[translate] duration-200 ease-out group-data-compact/modes:-translate-y-7">
        <div ref={listRef} role="tablist" aria-label={label} className="relative flex gap-1 overflow-x-auto px-3 py-1 [scrollbar-width:none]">
          {items.map(({ label: name, icon: Icon, hasNew, startsGroup }) => (
            <div key={name} role="presentation" className="flex min-w-14 flex-1">
              {startsGroup && <span className="mr-1 h-7 w-px shrink-0 self-center bg-line" aria-hidden />}
              <IconTab label={hasNew ? `${name}, 새로 나온 것이 있어요` : name} text={name} isOn={value === name} onClick={() => onChange(name)}>
                <span className="relative">
                  <Icon className="size-7" />
                  {hasNew && <span className="absolute -top-0.5 -right-1 size-2 rounded-full bg-thread" aria-hidden />}
                </span>
              </IconTab>
            </div>
          ))}
        </div>
        {children && <div className="px-4 pb-1.5 sm:px-6">{children}</div>}
      </div>
    </div>
  );
};

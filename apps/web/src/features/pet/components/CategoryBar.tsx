import { useLayoutEffect, useRef, type ReactNode } from "react";
import { cx, smoothScroll } from "@/shared/ui/ui";
import { IconTab } from "./IconTab";

export interface ICategory {
  label: string;
  icon: (props: { className?: string }) => ReactNode;
  /** 새로 나온 것이 있으면 아이콘에 점을 찍는다 */
  hasNew?: boolean;
  /** 옷 다음에 집이 이어지는 것처럼 묶음이 바뀌는 자리면 앞에 세로선을 긋는다 */
  startsGroup?: boolean;
}

/** 고르개 맨 위의 분류 탭 줄. 목록을 내려도 위에 붙어 있고, 분류가 여덟 개까지는 휴대폰에서도 한눈에 보이고, 더 많으면 옆으로 민다. 아홉 개일 때 마지막 탭이 화면 끝에 걸려 보여야 더 있는 줄 알아서, 탭을 누를 수 있는 가장 좁은 폭까지 좁힌다. children은 탭 줄 아래에 같이 붙어 있는 줄이다 */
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
    <div className="sticky top-0 z-10 -mx-4 sm:-mx-6">
      <div className="border-b border-line bg-paper">
        {/* 탭의 넓힌 누르는 자리가 여백보다 커서, 세로를 막지 않으면 넘친 만큼 줄이 위아래로도 밀린다. */}
        <div ref={listRef} role="tablist" aria-label={label} className="relative flex overflow-x-auto overflow-y-hidden px-2 py-1 [scrollbar-width:none]">
          {items.map(({ label: name, icon: Icon, hasNew, startsGroup }) => (
            <div key={name} role="presentation" className={cx("flex flex-1", startsGroup ? "min-w-[3.1rem]" : "min-w-[max(44px,2.6rem)]")}>
              {startsGroup && <span className="mx-0.5 h-7 w-px shrink-0 self-center bg-line" aria-hidden />}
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

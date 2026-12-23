import { useEffect, useRef, useState, type ReactNode } from "react";
import { toggleFilterTag } from "@/shared/lib/filterTags";
import { haptic } from "@/shared/lib/haptics";
import { cx, TAP_AREA_Y } from "./ui";

export interface IFilterTag<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
}

/**
 * 목록 위의 걸러 보기 태그 줄. 맨 앞의 전체 뒤로 tags를 늘어놓고, 여러 개 켤 수 있으며 아무것도 안 켜면 전체다.
 * 폰 너비에는 태그가 다 들어가지 않아서 옆으로 민다. 더 밀 수 있는 쪽 끝을 흐리게 해서 뒤에 태그가 더 있다고 알린다
 */
export const FilterTags = <T extends string>({
  label,
  tags,
  total,
  counts,
  value,
  onChange,
  end,
}: {
  /** 화면 읽기 프로그램이 읽을 묶음 이름 */
  label: string;
  tags: readonly IFilterTag<T>[];
  total: number;
  counts: Record<T, number>;
  value: readonly T[];
  onChange: (next: T[]) => void;
  /** 마지막 태그 뒤에 둘 버튼. 태그와 같이 옆으로 밀린다 */
  end?: ReactNode;
}) => {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const measure = () => {
      const left = scroller.scrollLeft;
      setEdges({ start: left > 1, end: left + scroller.clientWidth < scroller.scrollWidth - 1 });
    };
    measure();
    scroller.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    return () => {
      scroller.removeEventListener("scroll", measure);
      observer.disconnect();
    };
    // 태그가 늘거나 줄면 칸의 크기는 그대로인데 밀 수 있는 폭이 바뀐다.
  }, [tags.length]);

  const mask = `linear-gradient(to right, ${edges.start ? "transparent, black 1.5rem" : "black, black"}, ${edges.end ? "black calc(100% - 2.5rem), transparent" : "black, black"})`;
  const ids = tags.map(tag => tag.id);

  return (
    <div
      ref={scrollerRef}
      role="group"
      aria-label={label}
      style={{ maskImage: mask, WebkitMaskImage: mask }}
      // 옆으로 미는 칸은 위아래로 넘친 것도 잘라서, 태그의 넓힌 누르는 자리만큼 위아래 여백을 둔다.
      className="-mx-3 -mt-0.5 flex gap-1.5 overflow-x-auto px-3 py-1.5 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
    >
      {[{ id: undefined, label: "전체", icon: undefined, count: total }, ...tags.map(tag => ({ ...tag, count: counts[tag.id] }))].map(tag => {
        const isOn = tag.id === undefined ? value.length === 0 : value.includes(tag.id);
        return (
          <button
            key={tag.id ?? "all"}
            type="button"
            aria-pressed={isOn}
            onClick={event => {
              haptic("selection");
              onChange(tag.id === undefined ? [] : toggleFilterTag(ids, value, tag.id));
              event.currentTarget.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
            }}
            className={cx(
              "flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[0.9rem] transition-colors",
              TAP_AREA_Y,
              isOn ? "border-ink bg-ink text-paper" : "border-line bg-card text-muted hover:text-ink",
            )}
          >
            {tag.icon}
            {tag.label}
            <span className={cx("tabular-nums", isOn && "opacity-70")}>{tag.count}</span>
          </button>
        );
      })}
      {end}
    </div>
  );
};

import { useLayoutEffect, useRef, type TextareaHTMLAttributes } from "react";

/**
 * 내용에 맞춰 maxRows줄까지 늘어나고, 그 뒤로는 칸 안에서 세로로 스크롤한다.
 * 줄 높이를 숫자로 읽어야 해서 className에 leading-* 값을 꼭 준다
 */
export const AutoGrowTextarea = ({
  value,
  maxRows = 3,
  ...props
}: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "rows"> & { value: string; maxRows?: number }) => {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const style = getComputedStyle(el);
    const px = (name: string) => parseFloat(style.getPropertyValue(name)) || 0;
    const frame = px("padding-top") + px("padding-bottom") + px("border-top-width") + px("border-bottom-width");
    const maxHeight = px("line-height") * maxRows + frame;
    el.style.height = "auto";
    const needed = el.scrollHeight + px("border-top-width") + px("border-bottom-width");
    // 줄 높이가 소수점이라 딱 maxRows줄일 때도 1px쯤 넘칠 수 있어서 여유를 둔다.
    const overflows = needed > maxHeight + 1;
    el.style.height = `${overflows ? maxHeight : needed}px`;
    el.style.overflowY = overflows ? "auto" : "hidden";
  }, [value, maxRows]);
  return <textarea ref={ref} rows={1} value={value} {...props} />;
};

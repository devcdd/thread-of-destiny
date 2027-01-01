import type { TextareaHTMLAttributes } from "react";
import { cx } from "./ui";

/** 끄적끄적 글과 직접 쓰기 답의 길이. 서버의 entryMaxRunes와 맞춘다 */
export const ENTRY_MAX_LENGTH = 5000;

// 끝에 다다르기 전에 미리 알 수 있게 이만큼 남으면 숫자를 붉게 바꾼다. 짧은 칸은 비어 있을 때부터 붉지 않게 5분의 1만 남았을 때 바꾼다.
const WARN_REMAINING = 50;

/** 지금 글자 수와 최대 글자 수. 끝에 가까워지거나 넘으면 붉게 바뀐다 */
export const CharCount = ({ length, maxLength = ENTRY_MAX_LENGTH, className }: { length: number; maxLength?: number; className?: string }) => {
  const isNearLimit = maxLength - length <= Math.min(WARN_REMAINING, maxLength / 5);
  return (
    // 글자를 칠 때마다 읽어 주면 시끄러워서 끝에 가까울 때만 읽게 한다.
    <span aria-live={isNearLimit ? "polite" : "off"} className={cx("font-sans text-[11px] tabular-nums", isNearLimit ? "font-semibold text-thread" : "text-muted", className)}>
      {length} / {maxLength}
    </span>
  );
};

/** 입력칸 오른쪽 아래에 지금 글자 수와 최대 글자 수를 보여 준다. 칸 안에 겹치면 마지막 줄 글과 부딪혀서 칸 밖에 둔다 */
export const CountedTextarea = ({
  value,
  maxLength = ENTRY_MAX_LENGTH,
  className,
  ...props
}: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value"> & { value: string; maxLength?: number }) => (
  <div className="flex flex-col">
    <textarea value={value} maxLength={maxLength} className={className} {...props} />
    <CharCount length={value.length} maxLength={maxLength} className="mt-1 self-end pr-2" />
  </div>
);

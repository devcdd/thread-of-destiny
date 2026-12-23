import { focusNextOnEnter } from "@/shared/lib/keyboard";
import { FIELD, FormField } from "@/shared/ui/form";
import { cx } from "@/shared/ui/ui";

// 서버의 bucketMemoMaxRunes와 맞춘다.
const MEMO_MAX = 100;

/** 이룬 버킷리스트에 남기는 한 줄 메모 칸 */
export const BucketMemoField = ({
  value,
  hint,
  autoFocus,
  onChange,
}: {
  value: string;
  hint?: string;
  autoFocus?: boolean;
  onChange: (memo: string) => void;
}) => (
  <FormField label="한 줄 메모" hint={hint}>
    <input
      autoFocus={autoFocus}
      value={value}
      maxLength={MEMO_MAX}
      enterKeyHint="next"
      aria-label="한 줄 메모"
      placeholder="예: 비 와서 우비 입고 한 바퀴"
      onChange={event => onChange(event.target.value)}
      onKeyDown={focusNextOnEnter}
      className={cx(FIELD, "h-12")}
    />
  </FormField>
);

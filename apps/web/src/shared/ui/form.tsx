import { useEffect, useRef, type InputHTMLAttributes, type ReactNode } from "react";
import { focusNextOnEnter } from "@/shared/lib/keyboard";
import { isAwayFromKorea } from "@/shared/lib/dates";
import { haptic } from "@/shared/lib/haptics";
import { Button, ChevronIcon, cx, PICKER_PILL } from "./ui";

/** 글을 적는 칸. 높이는 쓰는 쪽에서 정한다 */
export const FIELD = "w-full rounded-xl border border-line bg-card px-4 outline-none placeholder:text-muted/70 focus:border-ink/40";

/** 폼에서 칸 묶음 사이의 간격 */
export const FORM_STACK = "flex flex-col gap-3.5";

/** 이름은 왼쪽, 값은 오른쪽에 두는 줄을 묶는 상자 */
export const FormCard = ({ children }: { children: ReactNode }) => (
  <div className="divide-y divide-line rounded-xl border border-line bg-card text-[0.95rem]">{children}</div>
);

/** 글자를 키워 한 줄에 다 안 들어가면 값이 다음 줄로 내려간다. hint는 이름 위에, note는 이름 아래에 작게 쓴다 */
export const FormRow = ({ label, hint, note, children }: { label: string; hint?: string; note?: string; children: ReactNode }) => (
  <div className="flex min-h-12 flex-wrap content-center items-center justify-end gap-x-1.5 px-4">
    <span className="mr-auto py-1 pr-1.5 leading-tight">
      {hint && <span className="block text-[0.75rem] text-muted">{hint}</span>}
      {label}
      {note && <span className="block text-[0.8rem] leading-normal break-keep text-muted">{note}</span>}
    </span>
    {children}
  </div>
);

/** 줄 어디를 눌러도 고르는 창이 뜨게 기본 select를 투명하게 줄 전체에 덮고, 고른 값은 글자로 그린다 */
export const SelectRow = <T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { id: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) => (
  <div className="relative flex min-h-12 items-center gap-3 px-4 first:rounded-t-xl last:rounded-b-xl has-focus-visible:bg-ink/6">
    <span aria-hidden className="shrink-0">
      {label}
    </span>
    <span aria-hidden className="flex min-w-0 flex-1 items-center justify-end gap-1">
      <span className="truncate">{options.find(option => option.id === value)?.label}</span>
      <span className="-mr-1 shrink-0 rotate-90 text-muted [&_svg]:size-4">
        <ChevronIcon direction="right" />
      </span>
    </span>
    <select
      aria-label={label}
      value={value}
      onChange={event => onChange(event.target.value as T)}
      className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0"
    >
      {options.map(option => (
        <option key={option.id} value={option.id}>
          {option.label}
        </option>
      ))}
    </select>
  </div>
);

/** FormRow 오른쪽에 놓는 시각 칸 */
export const TimeInput = (props: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className">) => (
  // PC에서 시각을 적고 Enter를 누르면 나머지 칸을 채우기 전에 등록되지 않게 한다.
  <input type="time" onKeyDown={focusNextOnEnter} className={cx("block w-[5.75rem] min-w-0 appearance-none rounded-xl text-ink", PICKER_PILL)} {...props} />
);

/** 안 적어도 되는 시각 한 줄. inputLabel은 스크린 리더가 읽는 칸 이름이다 */
export const TimeRow = ({ inputLabel, value, onChange }: { inputLabel: string; value: string; onChange: (time: string) => void }) => (
  <FormRow label="시각" note={isAwayFromKorea() ? "한국 시간으로 적어 주세요" : "안 적어도 돼요"}>
    <TimeInput value={value} aria-label={inputLabel} onChange={event => onChange(event.target.value)} />
  </FormRow>
);

/** 이름을 위에 두고 그 아래에 칸을 펼친다. onRemove를 주면 값을 비우고 접는 빼기 버튼이 나온다 */
export const FormField = ({
  label,
  hint,
  takesFocus = false,
  onRemove,
  children,
}: {
  label: string;
  hint?: string;
  /** AddFieldChips에서 눌러 펼친 칸이면 켠다. 누른 버튼이 사라지면서 초점을 잃지 않게 이 칸으로 옮긴다 */
  takesFocus?: boolean;
  onRemove?: () => void;
  children: ReactNode;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (takesFocus && !ref.current?.contains(document.activeElement)) ref.current?.focus();
  }, [takesFocus]);
  return (
    <div ref={ref} role="group" aria-label={label} tabIndex={-1} className="flex flex-col gap-1.5 outline-none">
      <div className="flex items-center justify-between gap-2">
        <span aria-hidden className="text-[0.9rem] font-bold">
          {label} {hint && <span className="font-normal text-muted">{hint}</span>}
        </span>
        {onRemove && (
          <Button size="sm" variant="ghost" aria-label={`${label} 빼기`} onClick={onRemove} className="-my-1.5 -mr-2.5">
            빼기
          </Button>
        )}
      </div>
      {children}
    </div>
  );
};

/**
 * 안 적어도 되는 칸은 이름만 모아 두고, 누르면 그 칸을 펼친다. 이미 펼친 칸은 fields에서 뺀다.
 * focusId를 주면 그 칸을 접어 이름이 다시 나올 때 초점을 이어받는다
 */
export const AddFieldChips = <T extends string>({ fields, focusId, onAdd }: { fields: { id: T; label: string }[]; focusId?: T; onAdd: (id: T) => void }) =>
  fields.length > 0 && (
    <div role="group" aria-label="더 적을 수 있는 칸" className="flex flex-wrap gap-x-1.5 gap-y-3">
      {fields.map(({ id, label }) => (
        <Button
          key={id}
          size="sm"
          autoFocus={id === focusId}
          aria-expanded={false}
          className="border-dashed text-muted hover:text-ink"
          onClick={() => {
            haptic("selection");
            onAdd(id);
          }}
        >
          <span aria-hidden className="text-[1.05rem] leading-none">
            +
          </span>
          {label}
        </Button>
      ))}
    </div>
  );

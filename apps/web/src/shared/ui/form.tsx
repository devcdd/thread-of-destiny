import { useEffect, useRef, type ReactNode } from "react";
import { isAwayFromKorea } from "@/shared/lib/dates";
import { haptic } from "@/shared/lib/haptics";
import { Button, ChevronIcon, cx, DateInput, PlusLabel, TimeInput } from "./ui";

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

/** 줄 어디를 눌러도 고르는 창이 뜨게 기본 select를 투명하게 줄 전체에 덮고, 고른 값은 글자로 그린다. placeholder를 주면 이름을 앞에 쓰지 않고 고른 값이 줄 전체를 쓴다 */
export const SelectRow = <T extends string>({
  label,
  options,
  value,
  placeholder,
  onChange,
}: {
  label: string;
  options: { id: T; label: string }[];
  value: T;
  /** 값이 비어 있을 때 보일 말 */
  placeholder?: string;
  onChange: (value: T) => void;
}) => (
  <div className="relative flex min-h-12 items-center gap-3 px-4 first:rounded-t-xl last:rounded-b-xl has-focus-visible:bg-ink/6">
    {placeholder === undefined && (
      <span aria-hidden className="shrink-0">
        {label}
      </span>
    )}
    <span aria-hidden className={cx("flex min-w-0 flex-1 items-center gap-1", placeholder === undefined ? "justify-end" : "justify-between")}>
      <span className={cx("truncate", placeholder !== undefined && !value && "text-muted")}>{(!value && placeholder) || options.find(option => option.id === value)?.label}</span>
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

/** 시각을 적는 칸 아래에 두는 안내. 한국에 있으면 그리지 않는다 */
export const KoreanTimeNote = () => isAwayFromKorea() && <p className="text-[0.8rem] break-keep text-muted">시각은 한국 시간으로 적어 주세요.</p>;

/**
 * 날짜와 시각을 한 줄에 나란히 적는 칸. 시각은 안 적어도 된다. 둘이 줄을 꽉 채워서 위아래 칸과 끝이 맞고, 글자를 키워 좁아지면 시각이 다음 줄로 내려간다.
 * PC 브라우저의 달력과 시계 아이콘은 숨긴 채 칸 전체로 넓혀 어디를 눌러도 고르는 창이 뜨게 한다
 */
export const DayTimeFields = ({
  dayLabel,
  timeLabel,
  day,
  time,
  min,
  max,
  onChange,
}: {
  /** dayLabel과 timeLabel은 스크린 리더가 읽는 칸 이름이다 */
  dayLabel: string;
  timeLabel: string;
  day: string;
  time: string;
  min?: string;
  max?: string;
  onChange: (next: { day?: string; time?: string }) => void;
}) => (
  <div className="flex min-w-0 flex-1 flex-wrap gap-1.5 [&_input::-webkit-calendar-picker-indicator]:absolute [&_input::-webkit-calendar-picker-indicator]:inset-0 [&_input::-webkit-calendar-picker-indicator]:size-full [&_input::-webkit-calendar-picker-indicator]:cursor-pointer [&_input::-webkit-calendar-picker-indicator]:opacity-0">
    <DateInput value={day} min={min} max={max} aria-label={dayLabel} className="flex-[1.2_1_7.25rem]" onChange={event => onChange({ day: event.target.value })} />
    <TimeInput isOptional value={time} aria-label={timeLabel} className="flex-[1_1_5.75rem]" onChange={event => onChange({ time: event.target.value })} />
  </div>
);

/** 비어 있는 칸 자리에 두는 점선 버튼. 누르면 그 칸을 펼치거나 값을 고르게 한다 */
export const AddBox = ({
  label,
  workingLabel,
  autoFocus,
  onClick,
}: {
  label: string;
  /** 있으면 버튼을 막고 label 대신 보인다 */
  workingLabel?: string;
  /** 펼친 칸을 접어 이 버튼이 다시 나올 때 초점을 이어받으려면 켠다 */
  autoFocus?: boolean;
  onClick: () => void;
}) => (
  <button
    type="button"
    autoFocus={autoFocus}
    disabled={workingLabel !== undefined}
    onClick={() => {
      haptic("selection");
      onClick();
    }}
    className="flex h-12 w-full min-w-0 items-center justify-center rounded-xl border border-dashed border-line px-2 text-[0.9rem] text-muted hover:border-ink/40 hover:text-ink disabled:opacity-60"
  >
    {workingLabel ?? <PlusLabel>{label}</PlusLabel>}
  </button>
);

/** 안 적어도 되는 칸을 모아 두는 자리. 접혀 있는 AddBox는 둘씩 나란히 놓고, 펼친 칸은 한 줄을 다 쓴다 */
export const AddBoxes = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap gap-1.5 [&>button]:min-w-fit [&>button]:flex-[1_1_40%] [&>div]:min-w-0 [&>div]:basis-full [&>div:not(:first-child)]:mt-1 [&>div:not(:last-child)]:mb-1">{children}</div>
);

/** 이름을 위에 두고 그 아래에 칸을 펼친다. onRemove를 주면 값을 비우고 접는 빼기 버튼이 나온다 */
export const FormField = ({
  label,
  hint,
  note,
  action,
  takesFocus = false,
  onRemove,
  children,
}: {
  label: string;
  hint?: string;
  /** 칸 아래에 작게 쓰는 안내 */
  note?: ReactNode;
  /** 이름 줄 오른쪽에 두는 버튼. size="sm" variant="ghost"로 준다 */
  action?: ReactNode;
  /** AddFieldChips나 AddBox를 눌러 펼친 칸이면 켠다. 누른 버튼이 사라지면서 초점을 잃지 않게 이 칸으로 옮긴다 */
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
        <span className="-my-1.5 -mr-2.5 flex shrink-0">
          {action}
          {onRemove && (
            <Button size="sm" variant="ghost" aria-label={`${label} 빼기`} onClick={onRemove}>
              빼기
            </Button>
          )}
        </span>
      </div>
      {children}
      {note && <p className="text-[0.8rem] break-keep text-muted">{note}</p>}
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

import { haptic } from "@/shared/lib/haptics";
import type { ICalendarMarks } from "@/shared/lib/settings";
import { cx, Modal, TAP_AREA_ROW } from "@/shared/ui/ui";

const OPTIONS: { key: keyof ICalendarMarks; label: string; caption: string }[] = [
  { key: "holidays", label: "공휴일 표시", caption: "설날, 추석, 크리스마스 같은 공휴일 이름을 보여 줘요. 꺼도 빨간 날은 그대로 빨갛게 보여요." },
  {
    key: "specialDays",
    label: "챙기는 날 표시",
    caption: "어버이날, 빼빼로데이, 발렌타인데이처럼 챙기면 좋은 날을 보여 줘요. 100일, 주년, 생일 같은 우리 기념일은 이 설정과 상관없이 늘 보여요.",
  },
  { key: "gifts", label: "선물 표시", caption: "주고받은 선물을 날짜 옆에 작은 그림으로 보여 주고, 날짜를 누르면 목록에도 보여 줘요." },
];

/** 달력에 무엇을 같이 보여 줄지 고른다. 이 기기에만 저장한다 */
export const CalendarSettingsDialog = ({
  marks,
  onChange,
  onClose,
}: {
  marks: ICalendarMarks;
  onChange: (marks: ICalendarMarks) => void;
  onClose: () => void;
}) => (
  <Modal label="캘린더 설정" title="캘린더 설정" onClose={onClose}>
    <div className="flex flex-col gap-4">
      {OPTIONS.map(option => (
        <label key={option.key} className={cx("flex items-start gap-3", TAP_AREA_ROW)}>
          <input
            type="checkbox"
            checked={marks[option.key]}
            onChange={event => {
              haptic("selection");
              onChange({ ...marks, [option.key]: event.target.checked });
            }}
            className="mt-1 size-4 shrink-0 accent-ink"
          />
          <span className="min-w-0">
            <span className="block font-bold">{option.label}</span>
            <span className="block text-[0.85rem] break-keep text-muted">{option.caption}</span>
          </span>
        </label>
      ))}
    </div>
  </Modal>
);

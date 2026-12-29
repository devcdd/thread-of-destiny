import type { TWeekStart } from "@/shared/lib/dates";
import { haptic } from "@/shared/lib/haptics";
import type { ICalendarMarks } from "@/shared/lib/settings";
import { pickWeekStart, useWeekStart } from "@/shared/lib/weekStart";
import { Button, cx, Modal, Segmented, TAP_AREA_ROW } from "@/shared/ui/ui";
import { DOWNLOAD_NOTE } from "@/features/calendar/download";
import { LABEL_SIZES, type TLabelSize } from "@/features/calendar/labelSize";

const OPTIONS: { key: keyof ICalendarMarks; label: string; caption: string }[] = [
  { key: "holidays", label: "공휴일 표시", caption: "설날, 추석, 크리스마스 같은 공휴일 이름을 보여 줘요. 꺼도 빨간 날은 그대로 빨갛게 보여요." },
  {
    key: "specialDays",
    label: "챙기는 날 표시",
    caption: "어버이날, 빼빼로데이, 발렌타인데이처럼 챙기면 좋은 날을 보여 줘요. 100일, 주년, 생일 같은 우리 기념일은 이 설정과 상관없이 늘 보여요.",
  },
  { key: "gifts", label: "선물 표시", caption: "주고받은 선물을 날짜 옆에 작은 그림으로 보여 주고, 날짜를 누르면 목록에도 보여 줘요." },
  { key: "foods", label: "먹도감 표시", caption: "같이 먹은 음식을 먹은 날에 보여 줘요. 캘린더 구독과 내려받기에는 들어가지 않아요." },
];

const WEEK_STARTS: { id: "0" | "1"; label: string }[] = [
  { id: "0", label: "일요일" },
  { id: "1", label: "월요일" },
];

const WeekStartField = () => {
  const weekStart = useWeekStart();
  return (
    <section className="border-t border-dashed border-line pt-4">
      <h2 className="font-bold">한 주의 시작</h2>
      <p className="mb-3 text-[0.85rem] break-keep text-muted">캘린더와 날짜를 고르는 달력이 이 요일부터 시작해요.</p>
      <Segmented
        label="한 주의 시작"
        isWide
        options={WEEK_STARTS}
        value={`${weekStart}`}
        onChange={next => {
          haptic("selection");
          pickWeekStart(Number(next) as TWeekStart);
        }}
      />
    </section>
  );
};

/** 달력에 무엇을 같이 보여 줄지 고르고, 휴대폰 캘린더에 우리 일정을 넣는다. 고른 것은 이 기기에만 저장한다 */
export const CalendarSettingsDialog = ({
  marks,
  onChange,
  labelSize,
  onLabelSizeChange,
  isDownloading,
  onDownload,
  onSubscribe,
  onPickPhoneCalendars,
  onClose,
}: {
  marks: ICalendarMarks;
  onChange: (marks: ICalendarMarks) => void;
  labelSize: TLabelSize;
  onLabelSizeChange: (size: TLabelSize) => void;
  isDownloading: boolean;
  onDownload: () => void;
  onSubscribe: () => void;
  /** 휴대폰 캘린더를 읽을 수 있는 앱에서만 준다 */
  onPickPhoneCalendars?: () => void;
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
      <WeekStartField />
      <section className="border-t border-dashed border-line pt-4">
        <h2 className="font-bold">일정 글자 크기</h2>
        <p className="mb-3 text-[0.85rem] break-keep text-muted">달력 칸에 쓰는 일정 이름의 크기예요. 2단계가 기본이에요.</p>
        <Segmented
          label="일정 글자 크기"
          isWide
          options={LABEL_SIZES}
          value={labelSize}
          onChange={next => {
            haptic("selection");
            onLabelSizeChange(next);
          }}
        />
        {/* 창이 달력을 가려서 고른 크기를 여기서도 보여 준다. */}
        <p aria-hidden className="mt-3 flex h-8 items-center justify-center">
          <span className="rounded-[0.3rem] bg-thread/15 px-1 text-(length:--calendar-label-size) leading-(--calendar-label-leading)">우리 약속</span>
        </p>
      </section>
      {onPickPhoneCalendars && (
        <section className="border-t border-dashed border-line pt-4">
          <h2 className="font-bold">내 폰 캘린더 겹쳐 보기</h2>
          <p className="text-[0.85rem] break-keep text-muted">내 폰에 있는 일정을 이 달력에서 같이 봐요. 나에게만 보이고 서버에 저장하지 않아요.</p>
          <Button className="mt-3" onClick={onPickPhoneCalendars}>
            내 폰 캘린더 가져오기
          </Button>
        </section>
      )}
      <section className="border-t border-dashed border-line pt-4">
        <h2 className="font-bold">휴대폰 캘린더에서도 보기</h2>
        <p className="text-[0.85rem] break-keep text-muted">{DOWNLOAD_NOTE}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Button onClick={onSubscribe}>캘린더 구독</Button>
          <Button disabled={isDownloading} onClick={onDownload}>
            {isDownloading ? "준비하는 중" : "전체 일정을 내 캘린더에 추가"}
          </Button>
        </div>
      </section>
    </div>
  </Modal>
);

import { usePhoneCalendars, usePhoneCalendarStatus } from "@/features/calendar/queries";
import { useRequestPhoneCalendarMutation } from "@/features/calendar/mutations";
import { haptic } from "@/shared/lib/haptics";
import { nativeApp } from "@/shared/lib/nativeApp";
import { LoadState } from "@/shared/ui/LoadState";
import { Button, cx, Modal, TAP_AREA_ROW } from "@/shared/ui/ui";

/** 달력에 겹쳐 볼 휴대폰 캘린더를 고른다. 고른 캘린더의 id만 이 기기에 저장한다 */
export const PhoneCalendarPicker = ({ picked, onChange, onClose }: { picked: string[]; onChange: (ids: string[]) => void; onClose: () => void }) => {
  const statusQuery = usePhoneCalendarStatus();
  const status = statusQuery.data;
  const calendarsQuery = usePhoneCalendars(status === "granted");
  const calendars = calendarsQuery.data;
  const requestMutation = useRequestPhoneCalendarMutation();
  const accounts = [...new Set(calendars?.map(({ account }) => account))];
  const toggle = (id: string, isOn: boolean) => {
    haptic("selection");
    // 계정을 지워 목록에서 사라진 캘린더의 id는 이때 같이 비운다.
    const rest = picked.filter(each => each !== id && calendars?.some(calendar => calendar.id === each));
    onChange(isOn ? [...rest, id] : rest);
  };
  return (
    <Modal label="내 폰 캘린더 가져오기" title="내 폰 캘린더 가져오기" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p className="text-[0.9rem] break-keep text-muted">
          고른 캘린더의 일정을 달력과 캘린더 위젯에 겹쳐 보여 주고, 새 일정을 그 캘린더에 추가할 수도 있어요. 서버에 저장하지 않아서 상대에게는 보이지 않아요.
        </p>
        {status === undefined ? (
          <LoadState query={statusQuery} className="py-4" />
        ) : status === "undetermined" ? (
          <Button variant="primary" disabled={requestMutation.isPending} onClick={() => requestMutation.mutate()}>
            계속하기
          </Button>
        ) : status !== "granted" ? (
          <>
            <p className="break-keep">캘린더 접근이 꺼져 있어요. 휴대폰 설정에서 운명의 실의 캘린더 접근을 켜 주세요.</p>
            <Button onClick={() => void nativeApp.openSettings("app")}>휴대폰 설정 열기</Button>
          </>
        ) : !calendars ? (
          <LoadState query={calendarsQuery} className="py-4" />
        ) : calendars.length === 0 ? (
          <p className="text-center text-muted">휴대폰에 캘린더가 없어요</p>
        ) : (
          accounts.map(account => (
            <fieldset key={account} className="flex flex-col gap-3">
              <legend className="mb-2 text-[0.85rem] text-muted">{account || "이 휴대폰"}</legend>
              {calendars
                .filter(calendar => calendar.account === account)
                .map(({ id, title, color }) => (
                  <label key={id} className={cx("flex items-center gap-3", TAP_AREA_ROW)}>
                    <input
                      type="checkbox"
                      checked={picked.includes(id)}
                      onChange={event => toggle(id, event.target.checked)}
                      className="size-4 shrink-0 accent-ink"
                    />
                    <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ background: color }} />
                    <span className="min-w-0 truncate font-bold">{title}</span>
                  </label>
                ))}
            </fieldset>
          ))
        )}
        {requestMutation.error && <p className="text-[0.85rem] text-thread">캘린더 접근을 묻지 못했어요. 다시 시도해 주세요.</p>}
      </div>
    </Modal>
  );
};

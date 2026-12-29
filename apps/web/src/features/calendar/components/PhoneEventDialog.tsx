import type { IPhoneEvent } from "@/features/calendar/phoneEvents";
import { upcomingTimeLabel } from "@/features/calendar/scheduleTime";
import { Button, Modal } from "@/shared/ui/ui";

/** 휴대폰 캘린더에서 온 일정을 본다. 고치는 것은 휴대폰 캘린더에서 하고, 여기서는 우리 일정으로 옮기기만 한다 */
export const PhoneEventDialog = ({ event, onMove, onClose }: { event: IPhoneEvent; onMove: () => void; onClose: () => void }) => (
  <Modal label={event.title} title={<span className="select-text">{event.title}</span>} onClose={onClose}>
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <p className="font-bold">{upcomingTimeLabel(event)}</p>
        {event.location && <p className="break-words text-muted select-text">{event.location}</p>}
        <p className="flex items-center gap-2 text-[0.85rem] text-muted">
          <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ background: event.color }} />
          {event.calendarTitle}
        </p>
      </div>
      <p className="text-[0.85rem] break-keep text-muted">
        내 폰 캘린더의 일정이라 나에게만 보여요. 우리 일정으로 옮겨서 등록하면 서버에 저장되고 상대에게도 보여요. 폰 캘린더의 일정은 그대로 남아요.
      </p>
      <Button variant="primary" onClick={onMove}>
        우리 일정으로 옮기기
      </Button>
    </div>
  </Modal>
);

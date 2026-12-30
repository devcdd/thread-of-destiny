import { useState } from "react";
import { useDeletePhoneEventMutation } from "@/features/calendar/mutations";
import type { IPhoneEvent } from "@/features/calendar/phoneEvents";
import { upcomingTimeLabel } from "@/features/calendar/scheduleTime";
import { MessageText } from "@/features/questions/components/MessageText";
import { useAppInfo } from "@/shared/hooks/useAppInfo";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { useToast } from "@/shared/ui/Toast";
import { Button, Modal, Segmented } from "@/shared/ui/ui";

const DeleteConfirm = ({ event, onDeleted, onClose }: { event: IPhoneEvent; onDeleted: () => void; onClose: () => void }) => {
  const [span, setSpan] = useState<"this" | "future">("this");
  const deleteMutation = useDeletePhoneEventMutation();
  const toast = useToast();
  const remove = async () => {
    const result = await deleteMutation.mutateAsync({ id: event.id, span });
    toast(result === "gone" ? "이미 지웠거나 때가 바뀐 일정이에요" : "폰 캘린더의 일정을 지웠어요");
    onDeleted();
  };
  return (
    <ConfirmDialog
      title="이 일정을 지울까요?"
      description="폰 캘린더에서 지워지고 되돌릴 수 없어요."
      confirmLabel="지우기"
      workingLabel="지우는 중"
      onConfirm={remove}
      onClose={onClose}
    >
      {event.isRepeating && (
        <div className="mt-3">
          <Segmented
            isWide
            label="반복하는 일정에서 지울 회차"
            options={[
              { id: "this", label: "이 회차만" },
              { id: "future", label: "이 회차부터 모두" },
            ]}
            value={span}
            onChange={setSpan}
          />
        </div>
      )}
    </ConfirmDialog>
  );
};

/** 휴대폰 캘린더에서 온 일정을 본다. 고치거나 지우면 휴대폰 캘린더에 바로 반영하고, 우리 일정으로 옮길 수도 있다 */
export const PhoneEventDialog = ({ event, onEdit, onMove, onClose }: { event: IPhoneEvent; onEdit: () => void; onMove: () => void; onClose: () => void }) => {
  const [isConfirming, setIsConfirming] = useState(false);
  const canDelete = useAppInfo().info?.capabilities.includes("calendarDelete") ?? false;
  return (
    <Modal label={event.title} title={<span className="select-text">{event.title}</span>} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <p className="font-bold">{upcomingTimeLabel(event)}</p>
          <p className="flex items-center gap-2 text-[0.85rem] text-muted">
            <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ background: event.color }} />
            {event.calendarTitle}
          </p>
        </div>
        {(event.location || event.url) && (
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-[0.9rem]">
            {event.location && (
              <>
                <dt className="text-muted">장소</dt>
                <dd className="break-words select-text">
                  <MessageText body={event.location} />
                </dd>
              </>
            )}
            {event.url && (
              <>
                <dt className="text-muted">URL</dt>
                <dd className="break-all select-text">
                  {/^https?:\/\//i.test(event.url) ? (
                    <a href={event.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                      {event.url}
                    </a>
                  ) : (
                    event.url
                  )}
                </dd>
              </>
            )}
          </dl>
        )}
        {event.memo && (
          <p className="rounded-2xl bg-paper/60 px-3.5 py-2.5 text-[0.9rem] leading-relaxed break-words whitespace-pre-wrap select-text">
            <MessageText body={event.memo} />
          </p>
        )}
        <p className="text-[0.85rem] break-keep text-muted">
          내 폰 캘린더의 일정이라 나에게만 보여요. 우리 일정으로 옮겨서 등록하면 서버에 저장되고 상대에게도 보여요. 메모와 URL은 옮기지 않고, 폰 캘린더의 일정은 그대로 남아요.
        </p>
        <div className="flex flex-col gap-2">
          <Button variant="primary" onClick={onMove}>
            우리 일정으로 옮기기
          </Button>
          {event.isEditable && (
            <div className="flex gap-2">
              {canDelete && (
                <Button className="flex-1" onClick={() => setIsConfirming(true)}>
                  지우기
                </Button>
              )}
              <Button className="flex-1" onClick={onEdit}>
                수정하기
              </Button>
            </div>
          )}
        </div>
      </div>
      {isConfirming && <DeleteConfirm event={event} onDeleted={onClose} onClose={() => setIsConfirming(false)} />}
    </Modal>
  );
};

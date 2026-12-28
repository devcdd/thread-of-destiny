import { useState } from "react";
import { cleanWorkEvents, newWorkEvent, WORK_EVENT_EXAMPLES, WORK_EVENTS_MAX, WORK_TITLE_MAX, type IWorkEvent } from "@/features/chat/workMode";
import { haptic } from "@/shared/lib/haptics";
import { focusNextOnEnter } from "@/shared/lib/keyboard";
import { AddBox, FormCard, FormField, FORM_STACK } from "@/shared/ui/form";
import { Button, CloseIcon, cx, Modal, TAP_AREA, TimeInput } from "@/shared/ui/ui";

/** 업무모드 달력의 오늘 자리에 보일 일정을 고친다. 예시를 눌러 넣거나 직접 적는다 */
export const WorkEventsDialog = ({ events, onSave, onClose }: { events: IWorkEvent[]; onSave: (events: IWorkEvent[]) => void; onClose: () => void }) => {
  const [draft, setDraft] = useState(events);
  const [addedId, setAddedId] = useState<string>();
  const isDirty = draft !== events;
  const cleaned = cleanWorkEvents(draft);
  const canAdd = draft.length < WORK_EVENTS_MAX;
  const examples = WORK_EVENT_EXAMPLES.filter(({ title }) => !draft.some(event => event.title === title));
  const change = (id: string, next: Partial<IWorkEvent>) => setDraft(items => items.map(item => (item.id === id ? { ...item, ...next } : item)));

  return (
    <Modal label="업무모드 일정" title="업무모드 일정" isDirty={isDirty} onClose={onClose}>
      <form
        className={FORM_STACK}
        onSubmit={event => {
          event.preventDefault();
          if (cleaned.length === 0) return;
          haptic("light");
          onSave(cleaned);
          onClose();
        }}
      >
        <p className="text-[0.85rem] break-keep text-muted">날마다 오늘 날짜에 이 일정이 보이고, 그 아래에 메시지가 메모처럼 붙어요. 우리 캘린더에는 들어가지 않고 이 기기에만 남아요.</p>
        {draft.length > 0 && (
          <FormCard>
            {draft.map((event, index) => (
              <div key={event.id} className="flex min-h-12 items-center gap-2 px-3">
                <TimeInput isPill isOptional value={event.time} aria-label={`${index + 1}번째 일정 시각`} className="shrink-0" onChange={({ target }) => change(event.id, { time: target.value })} />
                <input
                  type="text"
                  value={event.title}
                  maxLength={WORK_TITLE_MAX}
                  autoFocus={event.id === addedId}
                  enterKeyHint="next"
                  placeholder="일정 이름"
                  aria-label={`${index + 1}번째 일정 이름`}
                  onChange={({ target }) => change(event.id, { title: target.value })}
                  onKeyDown={focusNextOnEnter}
                  className="h-10 min-w-0 flex-1 rounded-lg bg-transparent px-1 outline-none placeholder:text-muted/70"
                />
                <button
                  type="button"
                  aria-label={`${event.title || "이름 없는 일정"} 지우기`}
                  onClick={() => setDraft(items => items.filter(({ id }) => id !== event.id))}
                  className={cx("flex size-7 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink active:opacity-60 [&_svg]:size-4", TAP_AREA)}
                >
                  <CloseIcon />
                </button>
              </div>
            ))}
          </FormCard>
        )}
        {canAdd ? (
          <AddBox
            label="일정 추가"
            onClick={() => {
              const added = newWorkEvent();
              setAddedId(added.id);
              setDraft(items => [...items, added]);
            }}
          />
        ) : (
          <p className="text-[0.85rem] text-muted">일정은 {WORK_EVENTS_MAX}개까지 넣을 수 있어요.</p>
        )}
        {canAdd && examples.length > 0 && (
          <FormField label="예시 일정" hint="누르면 들어가요">
            <div className="flex flex-wrap gap-x-1.5 gap-y-3">
              {examples.map(example => (
                <Button
                  key={example.title}
                  size="sm"
                  className="border-dashed text-muted hover:text-ink"
                  onClick={() => {
                    haptic("selection");
                    setDraft(items => [...items, newWorkEvent(example)]);
                  }}
                >
                  <span aria-hidden className="text-[1.05rem] leading-none">
                    +
                  </span>
                  {example.title}
                </Button>
              ))}
            </div>
          </FormField>
        )}
        <div className="flex items-center justify-end gap-3">
          {cleaned.length === 0 && <p className="text-[0.85rem] text-muted">일정을 하나는 적어 주세요.</p>}
          <Button type="submit" variant="primary" disabled={!isDirty || cleaned.length === 0}>
            저장하기
          </Button>
        </div>
      </form>
    </Modal>
  );
};

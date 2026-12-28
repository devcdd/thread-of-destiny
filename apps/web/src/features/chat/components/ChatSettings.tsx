import { CHAT_SIZES, type TChatSize } from "@/features/chat/chatSize";
import { CAPTION_SIZES, sortWorkEvents, updateWorkMode, useWorkMode } from "@/features/chat/workMode";
import { haptic } from "@/shared/lib/haptics";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { Toggle } from "@/shared/ui/Toggle";
import { ChevronIcon, Segmented } from "@/shared/ui/ui";

/** 채팅 설정 시트. 뒤로 보이는 대화의 크기와 업무모드가 고르는 대로 바뀐다 */
export const ChatSettings = ({
  size,
  onSizeChange,
  onEditEvents,
  onClose,
}: {
  size: TChatSize;
  onSizeChange: (size: TChatSize) => void;
  onEditEvents: () => void;
  onClose: () => void;
}) => {
  const { isOn, events, isSyncOn, captionSize, isCaptionPicked } = useWorkMode();
  const [first] = sortWorkEvents(events);
  return (
    <BottomSheet label="채팅 설정" onClose={onClose}>
      {close => (
        <div className="mx-auto max-w-md pt-1">
          <h2 className="mb-2 px-1 font-bold">메시지 크기</h2>
          <Segmented
            isWide
            label="메시지 크기"
            options={CHAT_SIZES}
            value={size}
            onChange={next => {
              haptic("selection");
              onSizeChange(next);
            }}
          />
          <div className="mt-4 border-t border-line px-1 pt-2">
            <Toggle
              label="업무모드"
              hint="대화를 오늘 일정에 적은 메모처럼 보여 줘요. 글만 주고받을 수 있고, 보는 동안에는 다른 기기에도 알림이 오지 않아요."
              checked={isOn}
              onChange={() => {
                haptic("selection");
                updateWorkMode({ isOn: !isOn });
              }}
            />
            {isOn && (
              <>
                <Toggle
                  label="동기화"
                  hint={isSyncOn ? "새 메시지가 오면 바로 보여 줘요." : "새 메시지가 오면 위쪽의 연월에 빨간 점이 붙고, 누르면 받아 와요. 그때까지 상대에게는 읽지 않은 것으로 보여요."}
                  checked={isSyncOn}
                  onChange={() => {
                    haptic("selection");
                    updateWorkMode({ isSyncOn: !isSyncOn });
                  }}
                />
                <Toggle
                  label="고른 일정만 캡션 보기"
                  hint="일정 이름만 보이고, 일정을 누르면 거기에 붙은 메시지만 나와요."
                  checked={isCaptionPicked}
                  onChange={() => {
                    haptic("selection");
                    updateWorkMode({ isCaptionPicked: !isCaptionPicked });
                  }}
                />
                <div className="flex min-h-11 items-center justify-between gap-3 py-1">
                  <span className="shrink-0">캡션 크기</span>
                  <Segmented
                    label="캡션 크기"
                    options={CAPTION_SIZES}
                    value={captionSize}
                    onChange={next => {
                      haptic("selection");
                      updateWorkMode({ captionSize: next });
                    }}
                  />
                </div>
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => {
                    close();
                    onEditEvents();
                  }}
                  className="flex min-h-11 w-full items-center gap-2 text-left active:opacity-60"
                >
                  <span className="shrink-0">일정 수정하기</span>
                  <span className="min-w-0 flex-1 truncate text-right text-[0.9rem] text-muted">
                    {first?.title}
                    {events.length > 1 && ` 외 ${events.length - 1}개`}
                  </span>
                  <span className="-mr-1 shrink-0 text-muted">
                    <ChevronIcon direction="right" />
                  </span>
                </button>
              </>
            )}
          </div>
          <p className="mt-2 px-1 text-[0.8rem] text-muted">메시지 크기와 업무모드는 이 기기의 소곤소곤에서만 바뀌어요.</p>
        </div>
      )}
    </BottomSheet>
  );
};

import { useState, type ReactNode } from "react";
import { CHAT_SIZES, type TChatSize } from "@/features/chat/chatSize";
import { CAPTION_SIZES, sortWorkEvents, updateWorkMode, useWorkMode } from "@/features/chat/workMode";
import { haptic } from "@/shared/lib/haptics";
import { IS_FINE_POINTER } from "@/shared/lib/shell";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { Toggle } from "@/shared/ui/Toggle";
import { BackIcon, ChevronIcon, cx, Segmented, TAP_AREA_Y } from "@/shared/ui/ui";

/** 설정 화면의 묶음처럼 작은 제목 아래 상자 하나에 줄을 모은다 */
const Group = ({ title, children }: { title?: string; children: ReactNode }) => (
  <section>
    {title && <h3 className="mb-1.5 px-2 text-[0.85rem] font-bold text-muted">{title}</h3>}
    <div className="divide-y divide-line rounded-2xl border border-line px-4">{children}</div>
  </section>
);

const Row = ({ children }: { children: ReactNode }) => <div className="py-1.5">{children}</div>;

const LinkRow = ({ label, value, opensDialog = false, onClick }: { label: string; value?: string; opensDialog?: boolean; onClick: () => void }) => (
  <button type="button" aria-haspopup={opensDialog ? "dialog" : undefined} onClick={onClick} className="flex min-h-14 w-full items-center gap-3 text-left active:opacity-60">
    <span className="shrink-0">{label}</span>
    <span className="min-w-0 flex-1 truncate text-right text-[0.9rem] text-muted">{value}</span>
    <span className="-mr-1 shrink-0 text-muted">
      <ChevronIcon direction="right" />
    </span>
  </button>
);

/** 업무모드를 켰을 때만 들어오는 안쪽 단계 */
const WorkSettings = ({ onBack, onEditEvents }: { onBack: () => void; onEditEvents: () => void }) => {
  const { events, isSyncOn, captionSize, isCaptionPicked } = useWorkMode();
  const [first] = sortWorkEvents(events);
  return (
    <>
      <h2 className="mb-3">
        <button type="button" autoFocus={IS_FINE_POINTER} onClick={onBack} className={cx("-ml-1.5 flex items-center gap-1 rounded-full py-1 pr-3 pl-1.5 text-muted outline-offset-2 hover:text-ink active:opacity-60", TAP_AREA_Y)}>
          <BackIcon />
          <span className="font-bold text-ink">업무모드 설정</span>
          <span className="sr-only">, 채팅 설정으로 돌아가기</span>
        </button>
      </h2>
      <div className="flex flex-col gap-4">
        <Group title="일정">
          <LinkRow opensDialog label="일정 수정하기" value={first && `${first.title}${events.length > 1 ? ` 외 ${events.length - 1}개` : ""}`} onClick={onEditEvents} />
        </Group>
        <Group title="캡션">
          <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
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
          <Row>
            <Toggle
              label="고른 일정만 캡션 보기"
              hint="일정을 누르면 거기에 붙은 메시지만 나와요."
              checked={isCaptionPicked}
              onChange={() => {
                haptic("selection");
                updateWorkMode({ isCaptionPicked: !isCaptionPicked });
              }}
            />
          </Row>
        </Group>
        <Group title="새 메시지">
          <Row>
            <Toggle
              label="동기화"
              hint={isSyncOn ? "새 메시지가 오면 바로 보여 줘요." : "새 메시지가 오면 연월에 빨간 점이 붙고, 누르면 받아 와요. 그때까지 상대에게는 읽지 않은 것으로 보여요."}
              checked={isSyncOn}
              onChange={() => {
                haptic("selection");
                updateWorkMode({ isSyncOn: !isSyncOn });
              }}
            />
          </Row>
        </Group>
      </div>
    </>
  );
};

/** 채팅 설정 시트. 뒤로 보이는 대화의 크기와 업무모드가 고르는 대로 바뀐다. 업무모드는 바로 켜고 끄게 첫 단계에 두고, 나머지 업무모드 설정은 안쪽 단계에 둔다 */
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
  const { isOn, events } = useWorkMode();
  const [isInWork, setIsInWork] = useState(false);
  const leaveWork = () => setIsInWork(false);
  return (
    <BottomSheet label={isInWork ? "업무모드 설정" : "채팅 설정"} onClose={onClose} onBack={isInWork ? leaveWork : undefined}>
      {close => (
        <div className="mx-auto max-w-md pt-1">
          {isInWork ? (
            <WorkSettings
              onBack={leaveWork}
              onEditEvents={() => {
                close();
                onEditEvents();
              }}
            />
          ) : (
            <>
              <h2 className="mb-3 px-2 font-bold">채팅 설정</h2>
              <div className="flex flex-col gap-4">
                <section>
                  <h3 className="mb-1.5 px-2 text-[0.85rem] font-bold text-muted">메시지 크기</h3>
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
                </section>
                <Group>
                  <Row>
                    <Toggle
                      label="업무모드"
                      hint="채팅을 업무용 달력처럼 보여 줘요. 글만 주고받을 수 있고, 보는 동안에는 다른 기기에도 알림이 오지 않아요."
                      checked={isOn}
                      onChange={() => {
                        haptic("selection");
                        updateWorkMode({ isOn: !isOn });
                      }}
                    />
                  </Row>
                  {isOn && <LinkRow label="업무모드 설정" value={`일정 ${events.length}개`} onClick={() => setIsInWork(true)} />}
                </Group>
              </div>
              <p className="mt-3 px-2 text-[0.8rem] text-muted">채팅 설정은 이 기기에만 저장돼요.</p>
            </>
          )}
        </div>
      )}
    </BottomSheet>
  );
};

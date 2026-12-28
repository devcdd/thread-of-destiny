import { CHAT_SIZES, type TChatSize } from "@/features/chat/chatSize";
import { haptic } from "@/shared/lib/haptics";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { Segmented } from "@/shared/ui/ui";

/** 채팅 설정 시트. 뒤로 보이는 대화의 크기가 고르는 대로 바뀐다 */
export const ChatSettings = ({ size, onSizeChange, onClose }: { size: TChatSize; onSizeChange: (size: TChatSize) => void; onClose: () => void }) => (
  <BottomSheet label="채팅 설정" onClose={onClose}>
    {() => (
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
        <p className="mt-2 px-1 text-[0.8rem] text-muted">이 기기의 소곤소곤에서만 바뀌어요.</p>
      </div>
    )}
  </BottomSheet>
);

import { type ReactNode } from "react";
import { useAgreeUnlinkMutation, useCancelUnlinkMutation, useRequestUnlinkMutation } from "@/features/account/mutations";
import { formatDayLabel } from "@/shared/lib/dates";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { useToast } from "@/shared/ui/Toast";

export type TUnlinkStep = "request" | "cancel" | "agree";

/** 연결이 끊기면 지워지는 것. 서버의 DeleteCoupleRecords와 맞춘다 */
export const UNLINK_ERASED = "글과 댓글, 사진, 질문, 밸런스게임, 일정, 버킷리스트, 먹도감과 놀도감, 지도의 깃발, 선물, 연인 키우기";

const Facts = ({ children }: { children: ReactNode }) => (
  <ul className="mt-3 flex list-disc flex-col gap-1.5 pl-5 text-[0.9rem] leading-relaxed break-keep marker:text-muted">
    <li>지워지는 기록은 두 사람이 남긴 {UNLINK_ERASED}예요.</li>
    {children}
    <li>두 사람의 계정과 모아 둔 실타래는 남고, 끊긴 뒤에 새 상대를 초대할 수 있어요.</li>
  </ul>
);

/** 연결 끊기를 신청하거나 취소하거나 동의하기 전에 묻는 창. 설정과 머리의 띠가 같이 쓴다 */
export const UnlinkDialog = ({
  step,
  partnerName,
  on,
  onClose,
}: {
  step: TUnlinkStep;
  partnerName: string;
  /** 상대가 동의하지 않아도 끊기는 날(YYYY-MM-DD) */
  on: string;
  onClose: () => void;
}) => {
  const toast = useToast();
  const request = useRequestUnlinkMutation();
  const cancel = useCancelUnlinkMutation();
  const agree = useAgreeUnlinkMutation();
  const day = formatDayLabel(on);
  if (step === "cancel") {
    return (
      <ConfirmDialog
        title="연결 끊기를 취소할까요?"
        description={`우리 둘의 기록이 그대로 남아요. ${partnerName}님에게도 취소했다고 알려요.`}
        confirmLabel="신청 취소하기"
        workingLabel="취소하는 중"
        cancelLabel="그대로 두기"
        tone="neutral"
        onConfirm={() => cancel.mutateAsync().then(() => toast("연결 끊기를 취소했어요. 기록은 그대로 남아요"))}
        onClose={onClose}
      />
    );
  }
  if (step === "agree") {
    return (
      <ConfirmDialog
        title="지금 바로 연결을 끊을까요?"
        description="동의하면 바로 연결이 끊기고 우리 둘의 기록이 모두 지워져요. 지워진 기록은 되살릴 수 없어요."
        confirmLabel="지금 끊기"
        workingLabel="끊는 중"
        onConfirm={() => agree.mutateAsync().then(() => toast("연결을 끊었어요", "heavy"))}
        onClose={onClose}
      >
        <Facts>
          <li>동의하지 않으면 {day}까지 기록을 볼 수 있어요. 남기고 싶은 사진은 먼저 저장해 주세요.</li>
        </Facts>
      </ConfirmDialog>
    );
  }
  return (
    <ConfirmDialog
      title={`${partnerName}님과 연결을 끊을까요?`}
      description={`지금 신청하면 ${day}에 연결이 끊기고 우리 둘의 기록이 모두 지워져요. 지워진 기록은 되살릴 수 없어요.`}
      confirmLabel="신청하기"
      workingLabel="신청하는 중"
      onConfirm={() => request.mutateAsync().then(() => toast(`연결 끊기를 신청했어요. ${day} 전까지 취소할 수 있어요`, "warning"))}
      onClose={onClose}
    >
      <Facts>
        <li>
          신청하면 {partnerName}님에게 알림이 가요. {partnerName}님이 동의하면 그날까지 기다리지 않고 바로 끊겨요.
        </li>
        <li>끊기기 전까지는 취소할 수 있어요.</li>
      </Facts>
    </ConfirmDialog>
  );
};

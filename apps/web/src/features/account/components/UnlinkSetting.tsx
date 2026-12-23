import { useState } from "react";
import { type IUnlink, type IUser } from "@/shared/api/types";
import { addDays, formatDayLabel } from "@/shared/lib/dates";
import { haptic } from "@/shared/lib/haptics";
import { Button } from "@/shared/ui/ui";
import { UnlinkDialog, type TUnlinkStep } from "./UnlinkDialog";

// 서버의 AccountGraceDays와 맞춘다.
const UNLINK_DAYS = 30;

/** 설정의 연결 끊기 줄. 신청한 뒤에는 끊기는 날과 함께, 신청한 사람에게는 취소를, 상대에게는 동의를 보여 준다 */
export const UnlinkSetting = ({ partner, unlink, today }: { partner: IUser; unlink?: IUnlink; today: string }) => {
  const [step, setStep] = useState<TUnlinkStep>();
  const ask = (next: TUnlinkStep) => {
    haptic(next === "cancel" ? "light" : "warning");
    setStep(next);
  };
  // 신청할 때마다 서버가 날짜를 새로 정해서, 아직 신청하지 않았으면 오늘 신청했을 때의 날을 보여 준다.
  const on = unlink?.on ?? addDays(today, UNLINK_DAYS);
  const day = formatDayLabel(on);
  return (
    <div className="border-b border-line py-4">
      {unlink || partner.leavingOn ? (
        <>
          <p className="text-[0.9rem] font-bold text-thread">연결 끊기</p>
          <p className="mt-0.5 text-[0.8rem] break-keep text-muted">
            {!unlink
              ? `${partner.nickname}님이 탈퇴를 신청해서 ${formatDayLabel(partner.leavingOn ?? on)}에 연결도 끊겨요. 따로 신청하지 않아도 돼요.`
              : unlink.mine
                ? `${day}에 ${partner.nickname}님과 연결이 끊겨요. 그 전까지 취소할 수 있어요.`
                : `${partner.nickname}님이 신청해서 ${day}에 연결이 끊겨요. 동의하면 지금 바로 끊을 수 있어요.`}
          </p>
          {unlink && (
            <Button className={unlink.mine ? "mt-3" : "mt-3 border-thread text-thread"} onClick={() => ask(unlink.mine ? "cancel" : "agree")}>
              {unlink.mine ? "신청 취소하기" : "동의하고 지금 끊기"}
            </Button>
          )}
        </>
      ) : (
        <button type="button" onClick={() => ask("request")} className="-my-4 flex w-full flex-col items-start gap-0.5 py-4 text-left active:opacity-60">
          <span className="text-[0.9rem] font-bold text-thread">연결 끊기</span>
          <span className="text-[0.8rem] break-keep text-muted">계정은 두고 {partner.nickname}님과의 연결만 끊어요. 함께 쌓은 기록은 지워져요.</span>
        </button>
      )}
      {step && <UnlinkDialog step={step} partnerName={partner.nickname} on={on} onClose={() => setStep(undefined)} />}
    </div>
  );
};

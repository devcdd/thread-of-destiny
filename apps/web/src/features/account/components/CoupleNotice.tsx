import { useState, type ReactNode } from "react";
import { useMe } from "@/features/account/queries";
import { type IUnlink } from "@/shared/api/types";
import { formatDayLabel } from "@/shared/lib/dates";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { Button, ChevronIcon, Modal } from "@/shared/ui/ui";
import { UNLINK_ERASED, UnlinkDialog } from "./UnlinkDialog";

/** 머리 아래에 두는 띠. 누르면 무엇이 지워지고 무엇이 남는지 알려 주는 창을 연다. action은 창의 목록 아래에 둔다 */
const NoticeBand = ({ text, title, action, children }: { text: string; title: string; action?: ReactNode; children: ReactNode }) => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setIsOpen(true)}
        className="mb-3 flex min-h-11 w-full items-center gap-2 rounded-2xl bg-thread/10 py-2.5 pr-3 pl-4 text-left text-[0.9rem] break-keep active:opacity-60"
      >
        <span className="min-w-0 flex-1">{text}</span>
        <span className="text-thread">
          <ChevronIcon direction="right" />
        </span>
      </button>
      {isOpen && (
        <Modal label={title} title={title} onClose={() => setIsOpen(false)}>
          <ul className="flex list-disc flex-col gap-2 pl-5 text-[0.95rem] leading-relaxed break-keep marker:text-muted">{children}</ul>
          {action && <div className="mt-4 flex justify-end">{action}</div>}
        </Modal>
      )}
    </>
  );
};

const UnlinkNotice = ({ partnerName, unlink }: { partnerName: string; unlink: IUnlink }) => {
  const [isAsking, setIsAsking] = useState(false);
  const day = formatDayLabel(unlink.on);
  const ask = () => {
    haptic(unlink.mine ? "light" : "warning");
    setIsAsking(true);
  };
  return (
    <>
      <NoticeBand
        text={
          unlink.mine
            ? `연결 끊기를 신청해 두었어요. ${day}에 우리 둘의 기록이 모두 사라져요.`
            : `${josa(partnerName, "이", "가")} 연결 끊기를 신청해서 ${day}에 우리 둘의 기록이 모두 사라져요.`
        }
        title={`${day}에 연결이 끊겨요`}
        action={
          <Button className={unlink.mine ? undefined : "border-thread text-thread"} onClick={ask}>
            {unlink.mine ? "신청 취소하기" : "동의하고 지금 끊기"}
          </Button>
        }
      >
        <li>{unlink.mine ? "그 전에 취소하면" : `${josa(partnerName, "이", "가")} 그 전에 취소하면`} 기록은 그대로 남아요.</li>
        <li>취소하지 않으면 두 사람이 남긴 {UNLINK_ERASED}가 모두 지워지고 되살릴 수 없어요. 남기고 싶은 사진은 그 전에 저장해 주세요.</li>
        <li>{unlink.mine ? `${josa(partnerName, "이", "가")} 동의하면 그날까지 기다리지 않고 바로 끊겨요.` : "동의하면 그날까지 기다리지 않고 지금 바로 끊을 수 있어요."}</li>
        <li>두 사람의 계정은 지워지지 않고, 끊긴 뒤에 새 상대를 초대할 수 있어요.</li>
      </NoticeBand>
      {isAsking && <UnlinkDialog step={unlink.mine ? "cancel" : "agree"} partnerName={partnerName} on={unlink.on} onClose={() => setIsAsking(false)} />}
    </>
  );
};

/** 연결 끊기나 상대의 탈퇴로 둘의 기록이 지워질 날이 정해졌으면 알린다. 둘 다 신청했으면 연결 끊기가 늘 먼저 와서 그쪽만 보여 준다 */
export const CoupleNotice = () => {
  const me = useMe().data;
  const partner = me?.partner;
  if (partner && me.couple?.unlink) return <UnlinkNotice partnerName={partner.nickname} unlink={me.couple.unlink} />;
  if (!partner?.leavingOn) return null;
  const day = formatDayLabel(partner.leavingOn);
  return (
    <NoticeBand text={`${josa(partner.nickname, "이", "가")} 탈퇴를 신청해서 ${day}에 우리 둘의 기록이 모두 사라져요.`} title={`${day}에 우리 둘의 기록이 사라져요`}>
      <li>{josa(partner.nickname, "이", "가")} 그 전에 돌아오면 기록은 그대로 남아요.</li>
      <li>돌아오지 않으면 둘이 쓴 글과 댓글, 사진, 일정이 모두 지워져요. 남기고 싶은 사진은 그 전에 저장해 주세요.</li>
      <li>내 계정은 지워지지 않고, 그 뒤에 새 상대를 초대할 수 있어요.</li>
    </NoticeBand>
  );
};

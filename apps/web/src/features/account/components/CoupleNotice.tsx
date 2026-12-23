import { useState, type ReactNode } from "react";
import { useMe } from "@/features/account/queries";
import { formatDayLabel } from "@/shared/lib/dates";
import { josa } from "@/shared/lib/josa";
import { ChevronIcon, Modal } from "@/shared/ui/ui";

/** 머리 아래에 두는 띠. 누르면 무엇이 지워지고 무엇이 남는지 알려 주는 창을 연다 */
const NoticeBand = ({ text, title, children }: { text: string; title: string; children: ReactNode }) => {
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
        </Modal>
      )}
    </>
  );
};

/** 상대가 탈퇴를 신청해서 둘의 기록이 지워질 날이 정해졌으면 알린다 */
export const CoupleNotice = () => {
  const partner = useMe().data?.partner;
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

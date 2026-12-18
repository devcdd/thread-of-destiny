import { useState } from "react";
import type { IMe } from "@/shared/api/types";
import type { IScheduleInput } from "@/features/calendar/api";
import { useSchedule } from "@/features/calendar/queries";
import { setLeaveGuard } from "@/app/router";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { usePinnedScreen } from "@/shared/ui/ui";
import { useLeaveConfirm } from "@/shared/hooks/useLeaveConfirm";
import { emptySchedule, ScheduleForm, toScheduleInput } from "./ScheduleDialog";

const goBack = goBackOr("/calendar");

const MAIN = "mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6";

// 화면을 붙잡고 폼만 안에서 스크롤한다. 키보드가 올라오면 --kb만큼 줄어서 머리는 위에, 폼 끝은 키보드 바로 위에 온다.
const PINNED_MAIN = "fixed inset-x-0 top-0 flex h-[calc(100dvh-var(--kb,0px))] flex-col bg-paper pt-[max(0.75rem,env(safe-area-inset-top))]";

/** 휴대폰에서 일정 폼을 여는 화면. 팝업은 화면을 거의 다 덮는 데다 키보드가 올라오면 폼이 좁은 칸 안에서 스크롤되어서 화면을 따로 둔다 */
const ScheduleFormPage = ({
  title,
  initial,
  ownerLabel,
  ownerName,
}: {
  title: string;
  initial: IScheduleInput & { id?: string; updatedAt?: string };
  ownerLabel: string;
  ownerName: string;
}) => {
  const [isDirty, setIsDirty] = useState(false);
  const [askLeave, leaveDialog] = useLeaveConfirm(isDirty);
  usePinnedScreen();
  return (
    <main className={PINNED_MAIN}>
      <PageHeader>
        <BackTitle title={title} onBack={() => askLeave(goBack)} />
      </PageHeader>
      {/* 아래 탭바가 폼 위에 떠 있어서 다른 화면처럼 8rem을 비우고, 키보드가 올라와 탭바를 가리면 그만큼 줄인다. */}
      <div className="mx-auto min-h-0 w-full max-w-3xl flex-1 overflow-y-auto overscroll-contain px-4 pt-2 pb-[max(1.5rem,calc(8rem-var(--kb,0px)))] sm:px-7">
        <ScheduleForm
          initial={initial}
          ownerLabel={ownerLabel}
          ownerName={ownerName}
          hasHeading={false}
          onSaved={() => {
            // 저장한 뒤에도 폼은 처음 값과 달라서, 나가기 전에 묻지 않게 먼저 푼다.
            setLeaveGuard(undefined);
            goBack();
          }}
          onCancel={() => askLeave(goBack)}
          onDirtyChange={setIsDirty}
        />
      </div>
      {leaveDialog}
    </main>
  );
};

export const NewSchedulePage = ({ day }: { day: string }) => {
  // 폼이 처음 값과 견줘서 바뀌었는지 보므로, 다시 그려도 같은 객체를 넘긴다.
  const [initial] = useState(() => emptySchedule(day));
  return <ScheduleFormPage title="새 일정" initial={initial} ownerLabel="내 일정" ownerName="나" />;
};

/** day는 그 일정이 걸친 날이다. 반복하는 일정은 어느 회차로 열어도 모든 회차를 함께 고친다 */
export const EditSchedulePage = ({ id, day, me }: { id: string; day: string; me: IMe }) => {
  const { data: schedule, isPending, error } = useSchedule(id, day);
  if (!schedule) {
    return (
      <main className={MAIN}>
        <PageHeader>
          <BackTitle title="일정 고치기" onBack={goBack} />
        </PageHeader>
        <p className="mt-10 text-center break-keep text-muted">
          {isPending ? "불러오는 중" : (error?.message ?? "일정을 찾지 못했어요. 지워졌을 수 있어요.")}
        </p>
      </main>
    );
  }
  const isOwn = schedule.authorId === me.user.id;
  const partnerName = me.partner?.nickname ?? "상대";
  return (
    <ScheduleFormPage
      key={schedule.id}
      title="일정 고치기"
      initial={{ ...toScheduleInput(schedule), id: schedule.id, updatedAt: schedule.updatedAt }}
      ownerLabel={isOwn ? "내 일정" : `${partnerName}의 일정`}
      ownerName={isOwn ? "나" : partnerName}
    />
  );
};

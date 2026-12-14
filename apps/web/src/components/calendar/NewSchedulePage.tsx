import { BackTitle, goBackOr, PageHeader } from "../PageHeader";
import { emptySchedule, ScheduleForm } from "./ScheduleDialog";

const goBack = goBackOr("/calendar");

/** 휴대폰에서 일정을 새로 만드는 화면. 팝업은 화면을 거의 다 덮는 데다 키보드가 올라오면 폼이 좁은 칸 안에서 스크롤되어서 화면을 따로 둔다 */
export const NewSchedulePage = ({ day }: { day: string }) => (
  <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
    <PageHeader>
      <BackTitle title="새 일정" onBack={goBack} />
    </PageHeader>
    <div className="mt-2 px-1">
      <ScheduleForm initial={emptySchedule(day)} ownerLabel="내 일정" ownerName="나" hasHeading={false} onSaved={goBack} onCancel={goBack} />
    </div>
  </main>
);

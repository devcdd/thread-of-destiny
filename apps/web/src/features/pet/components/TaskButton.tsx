import { usePetTasks } from "@/features/pet/queries";
import { tasksLeft } from "@/features/pet/tasks";
import { haptic } from "@/shared/lib/haptics";
import { DoodleButton, TaskIcon } from "./PetIcons";

/** 방 위에 띄우는 할 일 버튼. 아직 안 한 것이 있으면 그 수를 단다 */
export const TaskButton = ({ onOpen }: { onOpen: () => void }) => {
  const tasks = usePetTasks().data?.tasks;
  const left = tasks ? tasksLeft(tasks) : 0;
  return (
    <DoodleButton
      label={left > 0 ? `오늘의 할 일, ${left}개 남았어요` : "오늘의 할 일"}
      onClick={() => {
        haptic("selection");
        onOpen();
      }}
    >
      <TaskIcon className="size-8" />
      {left > 0 && (
        <span aria-hidden className="absolute -top-1.5 -right-2 min-w-4.5 rounded-full bg-thread px-1 text-center font-sans text-[11px] leading-[18px] font-semibold text-paper">
          {left}
        </span>
      )}
    </DoodleButton>
  );
};

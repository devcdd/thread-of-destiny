import { useEffect, useState } from "react";
import { useTellPetTaskMutation } from "@/features/pet/mutations";
import { usePetTasks } from "@/features/pet/queries";
import { isTaskAt, isTaskDone, taskKeyOf, type ITask, type TToldTask } from "@/features/pet/tasks";
import { useTaskCards } from "@/features/pet/useTaskCards";
import { findKindAt } from "./finds";
import type { IMeetEvents, IMeetHud, TMeetEvent } from "./meetStage";
import type { useFinding } from "./useFinding";

/** 처음에 뜨는 조이스틱 안내(HINT_MS)보다 짧으면 알림이 걷힌 자리에 그 안내가 잠깐 비친다 */
const NOTICE_MS = 5000;

/** 만나기의 오늘의 할 일. 놀 것을 쓰고 손을 잡은 것을 서버에 알리고, 할 일이 있는 장소에 들어서면 한 번씩 알려 준다 */
export const useMeetTasks = ({ hud: { venue, mateAt, isLinked }, finding, isCovered }: { hud: IMeetHud; finding: ReturnType<typeof useFinding>; isCovered: boolean }) => {
  const tasks = usePetTasks().data?.tasks;
  const cards = useTaskCards({ isCovered, isBusy: finding.isLooking || !!finding.shown });
  const { mutate } = useTellPetTaskMutation();

  /** 아직 받지 못했으면 오늘의 할 일인지 몰라서 그대로 알린다. 똑같이 생긴 놀 것은 서버가 가려서 놀 것은 장소만 본다 */
  const tell = (told: TToldTask) => {
    const isOpen = (task: ITask) => task.kind === told.kind && (told.kind !== "toy" || task.venue === told.venue);
    if (!tasks || tasks.some(task => !isTaskDone(task) && isOpen(task))) mutate(told);
  };

  useEffect(() => {
    if (isLinked) tell({ kind: "hands" });
  }, [isLinked]);

  const [noticed, setNoticed] = useState<string[]>([]);
  const [notice, setNotice] = useState<ITask>();
  const fresh = tasks?.find(task => !isTaskDone(task) && isTaskAt(task, venue, mateAt) && !noticed.includes(taskKeyOf(task)));
  const freshKey = fresh && taskKeyOf(fresh);
  if (fresh && freshKey) {
    setNoticed([...noticed, freshKey]);
    setNotice(fresh);
  }
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(undefined), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  return {
    ...cards,
    tell,
    /** 지금 들어선 장소에서 할 수 있는 할 일. 잠깐 뒤에 사라진다 */
    notice: notice && isTaskAt(notice, venue, mateAt) ? notice : undefined,
    /** 줍도감에 넣을 것 찾기는 장소마다 하는 일이 달라서 이곳에서 찾는 방법을 덧붙인다 */
    noticeHint: notice?.kind === "find" ? findKindAt(venue)?.hint : undefined,
    onUse: ((at, toy, value, isUndo) => {
      finding.use(at, toy, value);
      if (!isUndo) tell({ kind: "toy", venue: at, toy });
    }) satisfies IMeetEvents["onUse"],
    /** 상대에게 보내는 내 동작. 상대가 들어와 있지 않아도 불린다 */
    onSent: (event: TMeetEvent) => {
      if (event.k === "duo" && event.a === "five") tell({ kind: "five" });
    },
  };
};

export type TMeetTasks = ReturnType<typeof useMeetTasks>;

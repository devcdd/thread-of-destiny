import { useEffect, useRef, useState, type RefObject } from "react";
import { useTellPetTaskMutation } from "@/features/pet/mutations";
import { usePetTasks } from "@/features/pet/queries";
import { isNewFive, isTaskAt, isTaskDone, taskKeyOf, type ITask, type TToldTask } from "@/features/pet/tasks";
import { useTaskCards } from "@/features/pet/useTaskCards";
import { haptic } from "@/shared/lib/haptics";
import { findKindAt } from "./finds";
import type { IMeetEvents, IMeetHud, TDuo, TMeetEvent, TMeetStage } from "./meetStage";
import type { useFinding } from "./useFinding";

/** 만나기의 오늘의 할 일. 놀 것을 쓰고 손을 잡은 것을 서버에 알리고, 할 일이 있는 장소에 들어서면 한 번씩 알려 준다 */
export const useMeetTasks = ({ stageRef, hud: { venue, mateAt, isLinked }, finding, isCovered }: { stageRef: RefObject<TMeetStage | undefined>; hud: IMeetHud; finding: ReturnType<typeof useFinding>; isCovered: boolean }) => {
  const tasks = usePetTasks().data?.tasks;
  const cards = useTaskCards({ isCovered, isBusy: finding.isLooking || !!finding.shown });
  const { mutate } = useTellPetTaskMutation();

  /** 아직 받지 못했으면 오늘의 할 일인지 몰라서 그대로 알린다. 똑같이 생긴 놀 것은 서버가 가려서 놀 것은 장소만 본다 */
  const tell = (told: TToldTask) => {
    const isOpen = (task: ITask) => task.kind === told.kind && (told.kind !== "toy" || task.venue === told.venue);
    if (!tasks || tasks.some(task => !isTaskDone(task) && isOpen(task))) mutate(told);
  };

  const fiveAtRef = useRef<number>(undefined);
  /** 손뼉을 친 둘이 저마다 센다 */
  const tellFive = () => {
    const now = performance.now();
    if (!isNewFive(fiveAtRef.current, now)) return;
    fiveAtRef.current = now;
    tell({ kind: "five" });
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
  // 알림 자리가 비기를 기다리는 사이에 그 할 일을 해내거나 날이 바뀔 수 있다.
  const isStillOpen = !!notice && !!tasks?.some(task => taskKeyOf(task) === taskKeyOf(notice) && !isTaskDone(task));

  return {
    ...cards,
    tell,
    /** 지금 들어선 장소에서 할 수 있는 할 일. 보여 준 지 잠깐 뒤에 화면이 dropNotice를 부른다 */
    notice: isStillOpen && isTaskAt(notice, venue, mateAt) ? notice : undefined,
    dropNotice: () => setNotice(undefined),
    /** 줍도감에 넣을 것 찾기는 장소마다 하는 일이 달라서 이곳에서 찾는 방법을 덧붙인다 */
    noticeHint: notice?.kind === "find" ? findKindAt(venue)?.hint : undefined,
    /** 알려 준 할 일을 하러 걸어간다. 둘이 하는 것이면 상대 옆까지만 간다 */
    goToNotice: () => {
      if (!notice) return;
      haptic("light");
      const toys = notice.kind === "toy" ? [notice.toy!] : notice.kind === "find" ? findKindAt(venue)?.toys : undefined;
      if (toys) stageRef.current?.guideTo(toys);
      else stageRef.current?.goToMate();
      setNotice(undefined);
    },
    onUse: ((at, toy, value, isUndo) => {
      finding.use(at, toy, value);
      if (!isUndo) tell({ kind: "toy", venue: at, toy });
    }) satisfies IMeetEvents["onUse"],
    /** 상대에게 보내는 내 동작. 상대가 들어와 있지 않아도 불린다 */
    onSent: (event: TMeetEvent) => {
      if (event.k === "duo" && event.a === "five") tellFive();
    },
    /** 상대가 건 둘의 동작 */
    onMateDuo: (name: TDuo) => {
      if (name === "five") tellFive();
    },
  };
};

export type TMeetTasks = ReturnType<typeof useMeetTasks>;

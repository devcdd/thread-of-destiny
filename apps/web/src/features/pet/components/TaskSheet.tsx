import type { ComponentType } from "react";
import { navigate } from "@/app/router";
import type { TPetAction } from "@/features/pet/api";
import { CARE_RULES } from "@/features/pet/careRules";
import type { TGaugeKey } from "@/features/pet/gauges";
import type { TVenueId } from "@/features/pet/meet/venueIds";
import { venueLabelOf } from "@/features/pet/meet/venues";
import { usePetTasks } from "@/features/pet/queries";
import { isTaskDone, taskHintOf, taskKeyOf, taskLabelOf, tasksLeft, taskVenueOf, type ITaskProgress } from "@/features/pet/tasks";
import { haptic } from "@/shared/lib/haptics";
import { josaRo } from "@/shared/lib/josa";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { LoadState } from "@/shared/ui/LoadState";
import { Button, cx } from "@/shared/ui/ui";
import { FindBookIcon } from "./FindArt";
import { FiveIcon, HoldIcon, MapIcon, MinigameIcon, TalkIcon } from "./MeetIcons";
import { ClaimedIcon, HugIcon, LoveIcon, PatIcon, TaskIcon } from "./PetIcons";
import { YarnCount } from "./shop/YarnCount";

const ICONS: Record<string, ComponentType<{ className?: string }>> = {
  hug: HugIcon,
  pat: PatIcon,
  love: LoveIcon,
  toy: MapIcon,
  find: FindBookIcon,
  talk: TalkIcon,
  hands: HoldIcon,
  five: FiveIcon,
  minigame: MinigameIcon,
};

interface ITaskSheetProps {
  partnerName: string;
  /** 상대가 지금 만나기에 와 있는 장소 */
  mateAt?: string | null;
  /** 저장하지 않은 꾸미기가 있을 때 먼저 물을 수 있게, 바로 옮기지 않고 옮기는 일을 넘긴다 */
  onGo: (go: () => void) => void;
  /** 돌보기 화면에서 하는 할 일이면 그 돌보기가 든 묶음을 펼친다 */
  onCare: (gauge: TGaugeKey) => void;
  onOpenGuide: () => void;
  onClose: () => void;
}

/** 오늘의 할 일 세 가지와 얼마나 했는지. 만나기에서 하는 것은 그 장소로 바로 가고, 돌보기는 그 묶음을 펼친다 */
export const TaskSheet = ({ partnerName, mateAt, onGo, onCare, onOpenGuide, onClose }: ITaskSheetProps) => {
  const query = usePetTasks();
  const today = query.data;
  const isAllDone = !!today && tasksLeft(today.tasks) === 0;
  return (
    <BottomSheet label="오늘의 할 일" onClose={onClose}>
      {close => (
        <div className="px-1 pb-1">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[1.05rem] font-bold">오늘의 할 일</h2>
            <Button
              size="sm"
              onClick={() => {
                close();
                onOpenGuide();
              }}
            >
              놀이 방법
            </Button>
          </div>
          {!today ? (
            <LoadState query={query} />
          ) : (
            <>
              <p className="mt-0.5 text-[0.85rem] leading-snug break-keep text-muted">{isAllDone ? "오늘 할 일을 다 했어요. 내일 새로운 할 일이 나와요." : "해내면 바로 실타래를 받아요. 날마다 새로 나와요."}</p>
              <ul className="mt-3 flex flex-col gap-2">
                {today.tasks.map(task => (
                  <TaskRow
                    key={taskKeyOf(task)}
                    task={task}
                    reward={today.reward}
                    partnerName={partnerName}
                    venue={taskVenueOf(task, mateAt)}
                    onGo={venue => {
                      haptic("light");
                      close();
                      onGo(() => navigate(`/gifts/pet/meet?at=${venue}`));
                    }}
                    onCare={gauge => {
                      close();
                      onCare(gauge);
                    }}
                  />
                ))}
              </ul>
              <div className={cx("mt-2 flex items-center gap-3 rounded-2xl border-2 border-dashed border-line px-3 py-2.5", isAllDone && "text-ink")}>
                <TaskIcon className="size-10 shrink-0" />
                <p className="min-w-0 flex-1 text-[0.92rem] leading-snug font-bold break-keep">{isAllDone ? "셋을 다 해서 더 받았어요" : "셋을 다 하면 더 받아요"}</p>
                <YarnCount value={today.bonus} className="shrink-0 font-bold" />
              </div>
            </>
          )}
        </div>
      )}
    </BottomSheet>
  );
};

const GO = "game-key h-11 shrink-0 rounded-full px-4 text-[0.92rem] font-bold [--key:#ffb65c]";

/** 돌보기 할 일이 채우는 게이지. 아래 줄에서 그 게이지의 묶음에 들어 있다 */
const careGaugeOf = ({ kind }: ITaskProgress) => (kind in CARE_RULES ? CARE_RULES[kind as TPetAction].gauge : undefined);

const TaskRow = ({ task, reward, partnerName, venue, onGo, onCare }: { task: ITaskProgress; reward: number; partnerName: string; venue: TVenueId | undefined; onGo: (venue: TVenueId) => void; onCare: (gauge: TGaugeKey) => void }) => {
  const Icon = ICONS[task.kind] ?? TaskIcon;
  const isDone = isTaskDone(task);
  const hint = taskHintOf(task);
  const gauge = careGaugeOf(task);
  return (
    <li className="game-tile flex items-center gap-3 rounded-2xl px-3 py-2.5">
      <Icon className={cx("size-10 shrink-0", isDone && "opacity-50")} />
      <div className="min-w-0 flex-1">
        <p className={cx("text-[0.98rem] leading-snug font-bold break-keep", isDone && "text-muted")}>{taskLabelOf(task, partnerName)}</p>
        {!isDone && hint && <p className="text-[0.8rem] leading-snug break-keep text-muted">{hint}</p>}
        <p className="mt-0.5 flex items-center gap-2 text-[0.88rem] font-bold tabular-nums">
          <YarnCount value={reward} iconClassName="size-4.5" />
          {isDone ? (
            <span className="text-muted">받았어요</span>
          ) : (
            task.goal > 1 && (
              <span className="rounded-full bg-ink/6 px-2 text-[0.82rem] text-muted">
                {task.count} / {task.goal}
              </span>
            )
          )}
        </p>
      </div>
      {isDone ? (
        <>
          <ClaimedIcon className="size-9 shrink-0" />
          <span className="sr-only">끝났어요</span>
        </>
      ) : (
        <>
          {venue && (
            <button type="button" onClick={() => onGo(venue)} className={GO}>
              <span className="sr-only">{josaRo(venueLabelOf(venue, partnerName))} </span>가기
            </button>
          )}
          {gauge && (
            <button type="button" onClick={() => onCare(gauge)} className={GO}>
              <span className="sr-only">{taskLabelOf(task, partnerName)} </span>하기
            </button>
          )}
        </>
      )}
    </li>
  );
};

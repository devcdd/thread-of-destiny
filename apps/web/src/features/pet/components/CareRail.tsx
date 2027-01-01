import type { ReactNode } from "react";
import type { IPet } from "@/features/pet/api";
import type { TGaugeKey } from "@/features/pet/gauges";
import { usePetTasks } from "@/features/pet/queries";
import { tasksLeft } from "@/features/pet/tasks";
import { HUD_ZONE, type THudTray } from "@/features/pet/useHudTray";
import { CountBadge, HudItem, HudKey, HudTray } from "./HudParts";
import { MeetButton } from "./MeetButton";
import { CameraIcon, ChartIcon, HouseIcon, NoteIcon, RollerIcon, ShirtIcon, ShopIcon, TaskIcon } from "./PetIcons";

type TDecor = "dress" | "home" | "shop";
/** 돌보기 화면에서 펼칠 수 있는 묶음. 아래 줄은 게이지의 이름을 쓴다 */
export type TCareTray = TGaugeKey | "decor" | "note";

const DECORS: { mode: TDecor; label: string; icon: ReactNode }[] = [
  { mode: "dress", label: "외형", icon: <ShirtIcon className="size-9" /> },
  { mode: "home", label: "집 꾸미기", icon: <HouseIcon className="size-9" /> },
  { mode: "shop", label: "상점", icon: <ShopIcon className="size-9" /> },
];

/** 방 오른쪽의 버튼 줄. 만나기는 바로 가고, 꾸미기와 수첩은 왼쪽으로 펼쳐진다. 묶음 안에 남은 것의 수는 묶음 버튼에도 단다 */
export const CareRail = ({
  pet,
  tray,
  onGo,
  onDecorate,
  onTour,
  onOpenTasks,
  onOpenRecord,
}: {
  pet: IPet;
  tray: THudTray<TCareTray>;
  /** 저장하지 않은 꾸미기가 있으면 먼저 묻고 옮긴다 */
  onGo: (go: () => void) => void;
  onDecorate: (mode: TDecor) => void;
  /** 구경하기 */
  onTour: () => void;
  onOpenTasks: () => void;
  onOpenRecord: () => void;
}) => {
  const todo = usePetTasks().data?.tasks;
  const tasks = todo ? tasksLeft(todo) : 0;
  const badges = pet.badgesReady ?? 0;
  const pick = (act: () => void) => () => {
    tray.close();
    act();
  };
  return (
    <>
      <MeetButton startAt="partnerHome" partnerAt={pet.meet?.partnerAt} onGo={onGo} />
      <RailGroup label="꾸미기" icon={<RollerIcon className="size-8" />} group="decor" tray={tray}>
        {DECORS.map(({ mode, label, icon }) => (
          <HudItem key={mode} label={label} icon={icon} onClick={pick(() => onDecorate(mode))} />
        ))}
        <HudItem label="구경하기" name="방 구경하기" icon={<CameraIcon className="size-9" />} onClick={pick(onTour)} />
      </RailGroup>
      <RailGroup
        label="수첩"
        name={["수첩", tasks > 0 && `할 일이 ${tasks}개 남았어요`, badges > 0 && `받을 배지가 ${badges}개 있어요`].filter(Boolean).join(", ")}
        icon={<NoteIcon className="size-8" />}
        count={tasks + badges}
        group="note"
        tray={tray}
      >
        <HudItem label="할 일" name={tasks > 0 ? `오늘의 할 일, ${tasks}개 남았어요` : "오늘의 할 일"} icon={<TaskIcon className="size-9" />} badge={<CountBadge count={tasks} />} onClick={pick(onOpenTasks)} />
        <HudItem label="기록" name={badges > 0 ? `기록, 받을 배지가 ${badges}개 있어요` : "기록"} icon={<ChartIcon className="size-9" />} badge={<CountBadge count={badges} />} onClick={pick(onOpenRecord)} />
      </RailGroup>
    </>
  );
};

/** 누르면 왼쪽으로 펼쳐지는 묶음 */
const RailGroup = ({ label, name, icon, count = 0, group, tray, children }: { label: string; name?: string; icon: ReactNode; count?: number; group: TCareTray; tray: THudTray<TCareTray>; children: ReactNode }) => (
  <div {...HUD_ZONE} className="relative">
    <HudKey label={label} name={name} badge={<CountBadge count={count} />} {...tray.expands(group)} onClick={() => tray.toggle(group)}>
      {icon}
    </HudKey>
    {tray.open === group && (
      // 칸이 넷인 꾸미기도 화면 왼쪽으로 나가지 않는 폭이다.
      <HudTray id={tray.trayId} label={label} className="absolute -top-1 right-full mr-2 w-max *:w-[min(3.5rem,calc((100vw-5.9rem)/4))]">
        {children}
      </HudTray>
    )}
  </div>
);

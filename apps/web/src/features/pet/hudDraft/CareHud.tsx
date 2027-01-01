import { useEffect, useId, useState, type CSSProperties, type ReactNode } from "react";
import { navigate } from "@/app/router";
import type { IPet, TPetAction } from "@/features/pet/api";
import { ACTIONS } from "@/features/pet/careActions";
import { CARE_RULES, gainOf, suggestCare, waitTextOf, WANTS_CARE } from "@/features/pet/careRules";
import { Gauges } from "@/features/pet/components/Gauges";
import { MailBadge } from "@/features/pet/components/KeepsakeIcons";
import { MeetButton } from "@/features/pet/components/MeetButton";
import { EmoteIcon, MeetIcon } from "@/features/pet/components/MeetIcons";
import { CameraIcon, CareIcon, ChartIcon, DiaryIcon, DoodleButton, HouseIcon, MoonIcon, RiceBallIcon, RollerIcon, ShirtIcon, ShopIcon, TaskIcon } from "@/features/pet/components/PetIcons";
import { RailKey } from "@/features/pet/components/RailKey";
import { RecordButton } from "@/features/pet/components/RecordButton";
import { TaskButton } from "@/features/pet/components/TaskButton";
import { GAUGES, PET_STAT_LOW, type TGaugeKey } from "@/features/pet/gauges";
import { KEEPSAKES } from "@/features/pet/meet/keepsakes";
import { isVenueId } from "@/features/pet/meet/venueIds";
import { useMeetKeepsakeCounts, usePetTasks } from "@/features/pet/queries";
import { OWN_SOUND } from "@/features/pet/sound/usePetSound";
import { tasksLeft } from "@/features/pet/tasks";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";
import { haptic } from "@/shared/lib/haptics";
import { cx } from "@/shared/ui/ui";
import { CareTile, CountBadge, FoldIcon, MoreIcon, Tray, TrayItem, WantBubble, type ICarePlay } from "./HudParts";
import { hudDraftOf } from "./hudDraft";

type TDecor = "dress" | "home" | "shop";

interface ICareHudInput {
  pet: IPet;
  play: ICarePlay;
  onDecorate: (mode: TDecor) => void;
  onOpenTasks: () => void;
  onOpenRecord: () => void;
  /** 구경하기 */
  onTour: () => void;
  /** 저장하지 않은 꾸미기가 있으면 먼저 묻고 옮긴다 */
  onGo: (go: () => void) => void;
}

/** Room에 넘기는 조각들 */
interface ICareHud {
  hud?: ReactNode;
  leftRail?: ReactNode;
  rightRail?: ReactNode;
  dock: ReactNode;
  hidesCamera: boolean;
}

interface IHudContext extends ICareHudInput {
  open?: string;
  /** 펼친 것을 다시 부르면 접는다 */
  toggle: (name: string) => void;
  trayId: string;
  tasks: number;
  badges: number;
}

const DOCK_SHADE = "pointer-events-none bg-linear-to-t from-[rgb(58_34_24/0.2)] to-transparent pt-4 pb-[max(0.7rem,env(safe-area-inset-bottom))]";
const infoOf = (action: TPetAction) => ACTIONS.find(info => info.action === action)!;

/** 주소의 ?hud=로 고른 시안의 방 위 버튼들. 고르지 않았으면 없어서 지금 화면 그대로다 */
export const useCareHudDraft = (input: ICareHudInput): ICareHud | undefined => {
  const [draft] = useState(hudDraftOf);
  const [open, setOpen] = useState<string>();
  const trayId = useId();
  const tasks = usePetTasks().data?.tasks;
  useEscapeKey(() => setOpen(undefined), !!draft && !!open);
  if (!draft) return undefined;
  const close = (act: () => void) => () => {
    setOpen(undefined);
    act();
  };
  const context: IHudContext = {
    ...input,
    onDecorate: mode => close(() => input.onDecorate(mode))(),
    onOpenTasks: close(input.onOpenTasks),
    onOpenRecord: close(input.onOpenRecord),
    onTour: close(input.onTour),
    open,
    toggle: name => {
      haptic("selection");
      setOpen(prev => (prev === name ? undefined : name));
    },
    trayId,
    tasks: tasks ? tasksLeft(tasks) : 0,
    badges: input.pet.badgesReady ?? 0,
  };
  // 시안에 없는 조각은 지금 화면의 것이 남지 않게 비워서 넘긴다.
  return { hud: undefined, leftRail: undefined, rightRail: undefined, ...{ a: groupedHud, b: barHud, c: neededHud }[draft](context) };
};

const taskNameOf = (left: number) => (left > 0 ? `오늘의 할 일, ${left}개 남았어요` : "오늘의 할 일");
const recordNameOf = (ready: number) => (ready > 0 ? `기록, 받을 배지가 ${ready}개 있어요` : "기록");
const noteNameOf = ({ tasks, badges }: IHudContext) => ["수첩", tasks > 0 && `할 일 ${tasks}개 남았어요`, badges > 0 && `받을 배지 ${badges}개 있어요`].filter(Boolean).join(", ");

const DecorItems = ({ onDecorate }: { onDecorate: (mode: TDecor) => void }) => (
  <>
    <TrayItem label="외형" onPress={() => onDecorate("dress")}>
      <ShirtIcon className="size-9" />
    </TrayItem>
    <TrayItem label="집 꾸미기" onPress={() => onDecorate("home")}>
      <HouseIcon className="size-9" />
    </TrayItem>
    <TrayItem label="상점" onPress={() => onDecorate("shop")}>
      <ShopIcon className="size-9" />
    </TrayItem>
  </>
);

const TourItem = ({ onTour }: { onTour: () => void }) => (
  <TrayItem label="구경하기" name="방 구경하기" onPress={onTour}>
    <CameraIcon className="size-9" />
  </TrayItem>
);

const NoteItems = ({ tasks, badges, onOpenTasks, onOpenRecord }: IHudContext) => (
  <>
    <TrayItem label="할 일" name={taskNameOf(tasks)} count={tasks} onPress={onOpenTasks}>
      <TaskIcon className="size-9" />
    </TrayItem>
    <TrayItem label="기록" name={recordNameOf(badges)} count={badges} onPress={onOpenRecord}>
      <ChartIcon className="size-9" />
    </TrayItem>
  </>
);

/* 가: 유형별로 묶기 */

const CARE_TYPES: { gauge: TGaugeKey; label: string; icon: ReactNode; actions: TPetAction[] }[] = [
  { gauge: "fullness", label: "먹이기", icon: <RiceBallIcon className="h-full max-w-full" />, actions: ["feed", "snack"] },
  { gauge: "energy", label: "재우기", icon: <MoonIcon className="h-full max-w-full" />, actions: ["sleep"] },
  { gauge: "happiness", label: "놀아주기", icon: <EmoteIcon className="h-full max-w-full" />, actions: ["hug", "pat", "love", "sing", "walk"] },
];

const groupedHud = (context: IHudContext): ICareHud => {
  const { pet, play, open, toggle, trayId, onDecorate, onTour, onGo, tasks, badges } = context;
  const shown = CARE_TYPES.find(({ gauge }) => gauge === open);
  const suggested = play.playing ? undefined : suggestCare(play.stats, play.waitOf);
  return {
    hidesCamera: true,
    leftRail: (
      <SideGroup label="꾸미기" side="left" icon={<RollerIcon className="size-8" />} isOpen={open === "decor"} trayId={trayId} onToggle={() => toggle("decor")} columns="grid-cols-4">
        <DecorItems onDecorate={onDecorate} />
        <TourItem onTour={onTour} />
      </SideGroup>
    ),
    rightRail: (
      <>
        <RailKey label="만나기">
          <MeetButton startAt="partnerHome" partnerAt={pet.meet?.partnerAt} onGo={onGo} />
        </RailKey>
        <SideGroup label="수첩" name={noteNameOf(context)} side="right" icon={<DiaryIcon className="size-8" />} count={tasks + badges} isOpen={open === "note"} trayId={trayId} onToggle={() => toggle("note")} columns="grid-cols-2">
          <NoteItems {...context} />
        </SideGroup>
      </>
    ),
    dock: (
      <div className={cx(DOCK_SHADE, "flex flex-col gap-3 px-3 lying:flex-row-reverse lying:items-end lying:justify-end")}>
        {shown && (
          <Tray id={trayId} label={shown.label} className={cx("grid gap-x-1 px-2 pt-2.5 pb-2", shown.actions.length > 2 ? "w-full max-w-md grid-cols-5 self-center lying:self-end" : "w-44 grid-cols-2")}>
            {shown.actions.map(action => (
              <CareTile key={action} info={infoOf(action)} play={play} />
            ))}
          </Tray>
        )}
        <ul aria-label="돌보기" className="grid w-full max-w-md grid-cols-3 self-center lying:w-60 lying:shrink-0">
          {CARE_TYPES.map(({ gauge, label, icon, actions }) => {
            const [only] = actions;
            const isGroup = actions.length > 1;
            return (
              <li key={gauge} className="flex justify-center">
                <GaugeKey
                  gauge={gauge}
                  label={label}
                  icon={icon}
                  value={play.stats[gauge]}
                  wait={isGroup ? 0 : play.waitOf(only!)}
                  isExpanded={isGroup ? open === gauge : undefined}
                  trayId={trayId}
                  isWanted={!!suggested && CARE_RULES[suggested].gauge === gauge && open !== gauge}
                  isBlocked={!isGroup && !!play.playing && play.playing.action !== only}
                  onPress={() => (isGroup ? toggle(gauge) : play.onCare(infoOf(only!)))}
                />
              </li>
            );
          })}
        </ul>
      </div>
    ),
  };
};

/** 양옆 줄의 묶음. 누르면 화면 안쪽으로 펼쳐진다 */
const SideGroup = ({ label, name = label, side, icon, count = 0, isOpen, trayId, onToggle, columns, children }: { label: string; name?: string; side: "left" | "right"; icon: ReactNode; count?: number; isOpen: boolean; trayId: string; onToggle: () => void; columns: string; children: ReactNode }) => (
  <div className="relative">
    <RailKey label={label}>
      <DoodleButton label={name} aria-expanded={isOpen} aria-controls={isOpen ? trayId : undefined} onClick={onToggle} className={isOpen ? "[--key:#ffb9c9]" : undefined}>
        {icon}
        <CountBadge count={count} />
      </DoodleButton>
    </RailKey>
    {isOpen && (
      <Tray id={trayId} label={label} className={cx("absolute -top-1 grid w-max px-2 py-0.5 *:w-14 max-[359px]:px-1.5 max-[359px]:*:w-[44px]", columns, side === "left" ? "left-full ml-0.5" : "right-full mr-1.5")}>
        {children}
      </Tray>
    )}
  </div>
);

/** 게이지를 고리로 두른 돌보기 유형 버튼. 고리가 게이지 줄을 대신한다 */
const GaugeKey = ({ gauge, label, icon, value, wait, isExpanded, trayId, isWanted, isBlocked, onPress }: { gauge: TGaugeKey; label: string; icon: ReactNode; value: number; wait: number; isExpanded?: boolean; trayId: string; isWanted: boolean; isBlocked: boolean; onPress: () => void }) => {
  const { label: gaugeLabel, bottom, color } = GAUGES.find(({ key }) => key === gauge)!;
  const isLow = value <= PET_STAT_LOW;
  return (
    <button
      type="button"
      {...(isExpanded === undefined && OWN_SOUND)}
      aria-expanded={isExpanded}
      aria-controls={isExpanded ? trayId : undefined}
      disabled={isBlocked}
      onClick={onPress}
      className="group pointer-events-auto relative flex w-24 flex-col items-center transition-opacity disabled:opacity-45"
    >
      {isWanted && <WantBubble gauge={gauge} className="-top-3" />}
      <span className="relative flex size-[4.5rem] items-center justify-center group-active:translate-y-0.5">
        <svg viewBox="0 0 72 72" className="absolute inset-0 -rotate-90 drop-shadow-[2px_0_0_rgb(74_58_52/0.26)]" fill="none" aria-hidden>
          <circle cx="36" cy="36" r="31" strokeWidth={9.5} className="stroke-(--game-line-day)" />
          <circle cx="36" cy="36" r="31" strokeWidth={7} stroke="#f0e3d3" />
          <circle cx="36" cy="36" r="31" strokeWidth={7} pathLength={100} stroke={isLow ? "var(--color-thread)" : `color-mix(in oklab, ${color} 88%, var(--game-fade))`} strokeDasharray={`${Math.max(3, value)} 100`} className="transition-[stroke-dasharray] duration-700" />
        </svg>
        <span className={cx("game-key relative flex size-[3.4rem] items-center justify-center rounded-full shadow-none!")} style={isExpanded ? ({ "--key": `color-mix(in oklab, ${color} 68%, #fdf8f1)` } as CSSProperties) : undefined}>
          <span className={cx("flex h-[70%] justify-center", wait > 0 && "opacity-50")}>{icon}</span>
        </span>
      </span>
      <span className="game-label relative -mt-1 text-[0.82rem] leading-tight font-bold whitespace-nowrap">{label}</span>
      <span className="game-label relative mt-px text-[0.68rem] leading-tight font-bold whitespace-nowrap tabular-nums [-webkit-text-stroke-width:3px]">
        <span className="sr-only">, </span>
        {wait > 0 ? waitTextOf(wait) : `${isLow ? bottom : gaugeLabel} ${value}`}
      </span>
    </button>
  );
};

/* 나: 아래 한 줄로 모으기 */

const barHud = (context: IHudContext): ICareHud => {
  const { play, open, toggle, trayId, onDecorate, onTour, tasks, badges } = context;
  const suggested = play.playing ? undefined : suggestCare(play.stats, play.waitOf);
  return {
    hidesCamera: true,
    hud: <FoldingGauges stats={play.stats} isOpen={open === "care"} />,
    dock: (
      <div className={cx(DOCK_SHADE, "flex flex-col items-center gap-2 px-3 lying:flex-row-reverse lying:items-end lying:justify-end")}>
        {open === "care" && (
          <Tray id={trayId} label="돌보기" className="grid w-full max-w-md grid-cols-4 gap-y-1.5 px-2 pt-3.5 pb-2 lying:grid-cols-8 lying:px-1">
            {ACTIONS.map(info => (
              <CareTile key={info.action} info={info} play={play} isWanted={suggested === info.action} />
            ))}
          </Tray>
        )}
        {open === "decor" && (
          <Tray id={trayId} label="꾸미기" className="grid w-full max-w-md grid-cols-4 px-2 py-1.5">
            <DecorItems onDecorate={onDecorate} />
            <TourItem onTour={onTour} />
          </Tray>
        )}
        {open === "note" && (
          <Tray id={trayId} label="수첩" className="grid w-full max-w-md grid-cols-2 px-2 py-1.5">
            <NoteItems {...context} />
          </Tray>
        )}
        <div className="game-float game-tile game-lift pointer-events-auto grid h-16 w-full max-w-md grid-cols-4 rounded-[1.5rem] p-1 lying:w-60 lying:shrink-0">
          <BarTab label="돌보기" isExpanded={open === "care"} trayId={trayId} onPress={() => toggle("care")}>
            <CareIcon className="size-8" />
            {suggested && open !== "care" && <WantBubble gauge={CARE_RULES[suggested].gauge} className="-top-5 left-1/2 -translate-x-1/2" />}
          </BarTab>
          <BarTab label="꾸미기" isExpanded={open === "decor"} trayId={trayId} onPress={() => toggle("decor")}>
            <RollerIcon className="size-8" />
          </BarTab>
          <MeetTab {...context} />
          <BarTab label="수첩" name={noteNameOf(context)} isExpanded={open === "note"} trayId={trayId} onPress={() => toggle("note")}>
            <DiaryIcon className="size-8" />
            <CountBadge count={tasks + badges} className="-top-0.5 -right-2.5" />
          </BarTab>
        </div>
      </div>
    ),
  };
};

const BarTab = ({ label, name = label, isExpanded, trayId, onPress, children }: { label: string; name?: string; isExpanded?: boolean; trayId?: string; onPress: () => void; children: ReactNode }) => (
  <button type="button" aria-label={name} aria-expanded={isExpanded} aria-controls={isExpanded ? trayId : undefined} onClick={onPress} className={cx("flex min-w-0 flex-col items-center justify-center rounded-[1.25rem] active:translate-y-0.5", isExpanded && "bg-(--game-accent)")}>
    <span className="relative">{children}</span>
    <span className="text-[0.74rem] leading-tight font-bold whitespace-nowrap">{label}</span>
  </button>
);

const MeetTab = ({ pet, onGo }: IHudContext) => {
  const partnerAt = pet.meet?.partnerAt;
  const isWaiting = isVenueId(partnerAt);
  const hasMail = (useMeetKeepsakeCounts().data?.letter.unread ?? 0) > 0;
  const at = isWaiting ? partnerAt : hasMail ? KEEPSAKES.letter.venue : "partnerHome";
  return (
    <BarTab
      label="만나기"
      name={["만나기", isWaiting && "상대가 와 있어요", hasMail && "안 읽은 편지가 있어요"].filter(Boolean).join(", ")}
      onPress={() => {
        haptic("light");
        onGo(() => navigate(`/gifts/pet/meet?at=${at}`));
      }}
    >
      <MeetIcon className="size-8" />
      {isWaiting && <span aria-hidden className="absolute -top-0.5 -right-1.5 size-3 rounded-full border-2 border-white bg-[#e8695a]" />}
      {hasMail && <MailBadge className="absolute -right-2.5 -bottom-0.5" />}
    </BarTab>
  );
};

/* 다: 지금 필요한 것만 보이기 */

/** 다 찬 것으로 보는 값. 이보다 낮은 게이지만 권한다 */
const ENOUGH = 95;
/** 손을 멈추고 이만큼 지나야 권하는 돌보기를 바꾼다. 이어서 누르는 버튼이 손가락 밑에서 바뀌지 않게 한다 */
const SETTLE_MS = 2500;

/** 지금 권하는 돌보기 셋. 가장 모자란 게이지부터 하나씩 고르고, 마지막은 기다림 없이 이어서 누를 수 있는 것을 둔다 */
const neededCareOf = ({ stats, waitOf }: ICarePlay): TPetAction[] => {
  const ready = (Object.keys(CARE_RULES) as TPetAction[]).filter(action => waitOf(action) <= 0 && gainOf(action, stats) > 0).sort((a, b) => gainOf(b, stats) - gainOf(a, stats));
  const bests = GAUGES.map(({ key }) => key)
    .filter(key => stats[key] < ENOUGH)
    .sort((a, b) => stats[a] - stats[b])
    .flatMap(gauge => ready.find(action => CARE_RULES[action].gauge === gauge) ?? []);
  const firsts = [...new Set<TPetAction>([...bests, ...ready, "pat", "love"])].filter(action => action !== "hug").slice(0, 2);
  return [...firsts, "hug"];
};

const neededHud = (context: IHudContext): ICareHud => {
  const { play, open, tasks, badges, onOpenTasks, onOpenRecord } = context;
  const isOpen = open === "more";
  const lacking = GAUGES.filter(({ key }) => play.stats[key] < WANTS_CARE);
  return {
    hidesCamera: true,
    hud: isOpen ? <FoldingGauges stats={play.stats} isOpen /> : lacking.length > 0 ? <LackingGauges stats={play.stats} /> : undefined,
    rightRail: !isOpen && (
      <>
        {tasks > 0 && (
          <RailKey label="할 일">
            <TaskButton onOpen={onOpenTasks} />
          </RailKey>
        )}
        {badges > 0 && (
          <RailKey label="기록">
            <RecordButton badgesReady={badges} onOpen={onOpenRecord} />
          </RailKey>
        )}
      </>
    ),
    dock: <NeededDock {...context} isOpen={isOpen} />,
  };
};

const NeededDock = ({ isOpen, ...context }: IHudContext & { isOpen: boolean }) => {
  const { pet, play, toggle, trayId, onDecorate, onTour, onGo } = context;
  const wanted = neededCareOf(play);
  const wantedKey = wanted.join();
  const [shown, setShown] = useState(wanted);
  const isHeld = !!play.playing || isOpen;
  useEffect(() => {
    if (isHeld || wantedKey === shown.join()) return;
    const timer = setTimeout(() => setShown(wanted), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [isHeld, wantedKey]);
  const suggested = play.playing ? undefined : suggestCare(play.stats, play.waitOf);
  const [first, second, third] = shown;
  return (
    <div className={cx(DOCK_SHADE, "flex flex-col items-center gap-3 px-2 lying:flex-row-reverse lying:items-end lying:justify-end")}>
      {isOpen && (
        <Tray id={trayId} label="더보기" className="w-full max-w-md px-2 pt-2.5 pb-1">
          <div role="group" aria-label="다른 돌보기" className="grid grid-cols-5">
            {ACTIONS.filter(({ action }) => !shown.includes(action)).map(info => (
              <CareTile key={info.action} info={info} play={play} />
            ))}
          </div>
          <div className="mt-2 grid grid-cols-6 border-t border-line pt-1">
            <DecorItems onDecorate={onDecorate} />
            <NoteItems {...context} />
            <TourItem onTour={onTour} />
          </div>
        </Tray>
      )}
      <div className="grid w-full max-w-md grid-cols-5 items-end *:flex *:flex-col *:items-center lying:w-72 lying:shrink-0">
        <div className="pointer-events-auto">
          <MeetButton startAt="partnerHome" partnerAt={pet.meet?.partnerAt} onGo={onGo} />
          <CornerLabel>만나기</CornerLabel>
        </div>
        <CareTile info={infoOf(second!)} play={play} size="md" isFloating />
        <CareTile info={infoOf(first!)} play={play} size="lg" isFloating isWanted={suggested === first} />
        <CareTile info={infoOf(third!)} play={play} size="md" isFloating />
        <div className="pointer-events-auto">
          <DoodleButton label="더보기" aria-expanded={isOpen} aria-controls={isOpen ? trayId : undefined} onClick={() => toggle("more")} className={isOpen ? "[--key:#ffb9c9]" : undefined}>
            {isOpen ? <FoldIcon className="size-8" /> : <MoreIcon className="size-8" />}
          </DoodleButton>
          <CornerLabel>{isOpen ? "접기" : "더보기"}</CornerLabel>
        </div>
      </div>
    </div>
  );
};

/** 돌보기 버튼의 이름 줄과 높이를 맞춘다 */
const CornerLabel = ({ children }: { children: ReactNode }) => (
  <span aria-hidden className="game-label pointer-events-none relative -mt-1 mb-3.5 text-[0.76rem] leading-tight font-bold whitespace-nowrap">
    {children}
  </span>
);

/** 눕힌 화면에서 돌보기를 펼치면 캐릭터가 보일 높이가 모자라서 게이지 줄을 접는다 */
const FoldingGauges = ({ stats, isOpen }: { stats: IPet["stats"]; isOpen: boolean }) => (
  <div className={isOpen ? "lying:hidden" : undefined}>
    <Gauges stats={stats} showsGain={false} />
  </div>
);

/** 모자란 게이지만 보이는 줄 */
const LackingGauges = ({ stats }: { stats: IPet["stats"] }) => (
  <section className="game-float game-key mx-auto flex h-9 w-fit items-center gap-4 rounded-full px-4 text-[0.78rem] font-bold">
    {GAUGES.filter(({ key }) => stats[key] < WANTS_CARE).map(({ key, label, color, bottom }) => {
      const isLow = stats[key] <= PET_STAT_LOW;
      return (
        <div key={key} className={cx("flex items-center gap-1.5", isLow && "text-thread")}>
          <span className="whitespace-nowrap">{isLow ? bottom : label}</span>
          <div className="game-track h-3.5 w-12 overflow-hidden p-0.5" role="meter" aria-label={label} aria-valuenow={stats[key]} aria-valuemin={0} aria-valuemax={100}>
            <div className="game-fill h-full min-w-2.5 transition-[width] duration-700" style={{ width: `${stats[key]}%`, ["--fill" as string]: isLow ? "var(--color-thread)" : color }} />
          </div>
          <span className="tabular-nums">{stats[key]}</span>
        </div>
      );
    })}
  </section>
);

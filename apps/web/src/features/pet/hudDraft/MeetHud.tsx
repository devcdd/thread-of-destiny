import { useId, useState, type ComponentProps, type ComponentType, type ReactNode } from "react";
import { Joystick } from "@/features/pet/components/Joystick";
import type { MeetDock } from "@/features/pet/components/MeetDock";
import { CheerIcon, DanceIcon, EmoteIcon, FiveIcon, HeartEmoteIcon, HoldIcon, HopIcon, MeetIcon, MinigameIcon, TalkIcon, WaveIcon } from "@/features/pet/components/MeetIcons";
import { HugIcon, LoveIcon, PatIcon } from "@/features/pet/components/PetIcons";
import type { TDuo, TEmote } from "@/features/pet/meet/meetStage";
import { usePress } from "@/features/pet/meet/usePress";
import { OWN_SOUND } from "@/features/pet/sound/usePetSound";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { cx } from "@/shared/ui/ui";
import { FoldIcon, MoreIcon, Tray } from "./HudParts";
import type { THudDraft } from "./hudDraft";

type TIcon = ComponentType<{ className?: string }>;
type TMeetDockProps = ComponentProps<typeof MeetDock>;
type TOpen = "duo" | "emote" | "more";

const EMOTES: readonly { name: TEmote; label: string; Icon: TIcon }[] = [
  { name: "wave", label: "인사", Icon: WaveIcon },
  { name: "hop", label: "폴짝", Icon: HopIcon },
  { name: "dance", label: "춤추기", Icon: DanceIcon },
  { name: "love", label: "하트", Icon: HeartEmoteIcon },
  { name: "cheer", label: "신나", Icon: CheerIcon },
];

const DUOS: readonly { name: TDuo; label: string; Icon: TIcon }[] = [
  { name: "embrace", label: "안아주기", Icon: HugIcon },
  { name: "kiss", label: "뽀뽀", Icon: LoveIcon },
  { name: "stroke", label: "쓰다듬기", Icon: PatIcon },
  { name: "five", label: "하이파이브", Icon: FiveIcon },
];

/** 주소의 ?hud=로 고른 시안의 만나기 조작부. 받는 값은 MeetDock과 같다 */
export const MeetDockDraft = ({ draft, ...props }: TMeetDockProps & { draft: THudDraft }) => {
  const [open, setOpen] = useState<TOpen>();
  const [favorite, setFavorite] = useState<TDuo>("embrace");
  const trayId = useId();
  useEscapeKey(() => setOpen(undefined), !!open);
  // 둘이 하는 것을 펼쳐 둔 채 멀어지면 누를 것이 없어서 접는다.
  if (open === "duo" && !props.hud.isMateNear) setOpen(undefined);
  const toggle = (name: TOpen) => {
    haptic("selection");
    setOpen(prev => (prev === name ? undefined : name));
  };
  const onDuo = (name: TDuo) => {
    setFavorite(name);
    props.onDuo(name);
  };
  const Layout = { a: GroupedDock, b: BarDock, c: NeededDock }[draft];
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 touch-none px-4 pb-[max(1rem,env(safe-area-inset-bottom))] select-none [-webkit-touch-callout:none] max-[389px]:px-3">
      <Layout {...props} onDuo={onDuo} open={open} toggle={toggle} trayId={trayId} favorite={favorite} />
    </div>
  );
};

interface ILayoutProps extends TMeetDockProps {
  open?: TOpen;
  toggle: (name: TOpen) => void;
  trayId: string;
  /** 마지막으로 한 둘이 하는 것 */
  favorite: TDuo;
}

const VerbButton = ({ verb, onPress }: { verb: string; onPress: () => void }) => (
  <button type="button" {...OWN_SOUND} className="game-key pointer-events-auto max-w-full truncate rounded-full px-6 py-3 text-[1.05rem] leading-tight font-bold [--key:#ffcb4f]" {...usePress(onPress)}>
    {verb}
  </button>
);

/** 풍경 위에 바로 뜨는 동그라미 버튼 */
const FloatKey = ({ label, isExpanded, trayId, isPink, size = "size-12 max-[359px]:size-11", hasOwnSound, onPress, children }: { label: string; isExpanded?: boolean; trayId?: string; isPink?: boolean; size?: string; hasOwnSound?: boolean; onPress: () => void; children: ReactNode }) => (
  <button type="button" {...(hasOwnSound && OWN_SOUND)} aria-expanded={isExpanded} aria-controls={isExpanded ? trayId : undefined} className="group pointer-events-auto relative flex min-w-13 shrink-0 flex-col items-center max-[359px]:min-w-11" {...usePress(onPress)}>
    <span className={cx("game-key relative flex items-center justify-center rounded-full group-active:translate-y-0.5", size, (isPink || isExpanded) && "[--key:#ffb9c9]")}>{children}</span>
    <span className="game-label relative -mt-2 text-[0.7rem] leading-tight font-bold whitespace-nowrap">{label}</span>
  </button>
);

/** 판 위의 한 칸 */
const Cell = ({ label, isOn, hasOwnSound, onPress, children }: { label: string; isOn?: boolean; hasOwnSound?: boolean; onPress: () => void; children: ReactNode }) => (
  <button type="button" {...(hasOwnSound && OWN_SOUND)} aria-pressed={isOn} className={cx("flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-[1rem] active:translate-y-0.5", isOn && "bg-[#ffb9c9]/60")} {...usePress(onPress)}>
    {children}
    <span className="text-[0.68rem] leading-tight font-bold whitespace-nowrap max-[374px]:text-[0.6rem]">{label}</span>
  </button>
);

const UnreadBadge = ({ unread, className }: { unread: number; className: string }) =>
  unread > 0 && (
    <span className={cx("absolute z-1 min-w-4.5 rounded-full bg-thread px-1 text-center font-sans text-[11px] leading-[18px] font-semibold text-paper", className)}>
      <span className="sr-only">새로 온 말 </span>
      {unread > 9 ? "9+" : unread}
    </span>
  );

const DuoCells = ({ hud, onDuo, onLink, onMinigame }: TMeetDockProps) => (
  <>
    {DUOS.map(({ name, label, Icon }) => (
      <Cell key={name} label={label} hasOwnSound onPress={() => onDuo(name)}>
        <Icon className="size-8" />
      </Cell>
    ))}
    <Cell label={hud.isLinked ? "손 놓기" : "손잡기"} isOn={hud.isLinked} hasOwnSound onPress={onLink}>
      <HoldIcon className="size-8" />
    </Cell>
    <Cell label="미니게임" onPress={onMinigame}>
      <MinigameIcon className="size-8" />
    </Cell>
  </>
);

const EmoteCells = ({ onEmote }: TMeetDockProps) =>
  EMOTES.map(({ name, label, Icon }) => (
    <Cell key={name} label={label} onPress={() => onEmote(name)}>
      <Icon className="size-8" />
    </Cell>
  ));

/** 가. 오른쪽 세로줄에 유형을 두고, 고른 유형이 그 왼쪽에 펼쳐진다 */
const GroupedDock = (props: ILayoutProps) => {
  const { hud, partnerName, open, toggle, trayId, onSteer, onAct, onTalk, unread } = props;
  const isOpen = open === "duo" || open === "emote";
  return (
    <div className="flex items-end justify-between gap-2 max-[359px]:gap-1">
      <div className="pointer-events-auto">
        <Joystick onSteer={onSteer} />
      </div>
      <div className="flex min-w-0 flex-1 items-end justify-end gap-2 max-[359px]:gap-1">
        <div className="flex min-w-0 flex-1 flex-col items-end gap-2">
          {hud.verb && <VerbButton verb={hud.verb} onPress={onAct} />}
          {isOpen && (
            <Tray key={open} id={trayId} label={open === "duo" ? `${josa(partnerName, "과", "와")} 같이 하기` : "표현"} className="grid w-full max-w-48 grid-cols-3 px-1 py-1 max-[359px]:px-0">
              {open === "duo" ? <DuoCells {...props} /> : <EmoteCells {...props} />}
            </Tray>
          )}
        </div>
        <div className="flex shrink-0 flex-col gap-1.5">
          {hud.isMateNear && (
            <FloatKey label="같이 하기" isPink isExpanded={open === "duo"} trayId={trayId} onPress={() => toggle("duo")}>
              <MeetIcon className="size-8" />
            </FloatKey>
          )}
          <FloatKey label="표현" isExpanded={open === "emote"} trayId={trayId} onPress={() => toggle("emote")}>
            <EmoteIcon className="size-8" />
          </FloatKey>
          <FloatKey label="말하기" onPress={onTalk}>
            <TalkIcon className="size-8" />
            <UnreadBadge unread={unread} className="-top-1 -right-1.5" />
          </FloatKey>
        </div>
      </div>
    </div>
  );
};

/** 나. 조이스틱 옆에 막대 하나만 두고, 고른 것은 화면 폭을 다 쓰는 한 줄로 올라온다 */
const BarDock = (props: ILayoutProps) => {
  const { hud, partnerName, open, toggle, trayId, onSteer, onAct, onTalk, unread } = props;
  const isOpen = open === "duo" || open === "emote";
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-end justify-between gap-3">
        <div className="pointer-events-auto">
          <Joystick onSteer={onSteer} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col items-end gap-2">
          {hud.verb && <VerbButton verb={hud.verb} onPress={onAct} />}
          <div className="game-float game-tile game-lift pointer-events-auto grid h-15 w-full max-w-60 grid-cols-3 rounded-[1.5rem] p-1">
            <BarTab label="같이 하기" isExpanded={open === "duo"} trayId={trayId} disabled={!hud.isMateNear} onPress={() => toggle("duo")}>
              <MeetIcon className="size-8" />
            </BarTab>
            <BarTab label="표현" isExpanded={open === "emote"} trayId={trayId} onPress={() => toggle("emote")}>
              <EmoteIcon className="size-8" />
            </BarTab>
            <BarTab label="말하기" onPress={onTalk}>
              <TalkIcon className="size-8" />
              <UnreadBadge unread={unread} className="-top-1 -right-2" />
            </BarTab>
          </div>
        </div>
      </div>
      {isOpen && (
        // 조이스틱이 둘레까지 손가락을 받아서, 그 위에 놓이게 뒤에 그리고 순서만 올린다.
        <Tray key={open} id={trayId} label={open === "duo" ? `${josa(partnerName, "과", "와")} 같이 하기` : "표현"} className={cx("relative order-first grid w-full max-w-md self-end px-1", open === "duo" ? "grid-cols-6" : "grid-cols-5")}>
          {open === "duo" ? <DuoCells {...props} /> : <EmoteCells {...props} />}
        </Tray>
      )}
    </div>
  );
};

const BarTab = ({ label, isExpanded, trayId, disabled, onPress, children }: { label: string; isExpanded?: boolean; trayId?: string; disabled?: boolean; onPress: () => void; children: ReactNode }) => (
  <button type="button" aria-expanded={isExpanded} aria-controls={isExpanded ? trayId : undefined} disabled={disabled} className={cx("flex min-w-0 flex-col items-center justify-center rounded-[1.25rem] active:translate-y-0.5 disabled:opacity-35", isExpanded && "bg-(--game-accent)")} {...usePress(onPress)}>
    <span className="relative">{children}</span>
    <span className="text-[0.7rem] leading-tight font-bold whitespace-nowrap max-[359px]:text-[0.62rem]">{label}</span>
  </button>
);

/** 다. 가까이 있으면 마지막에 한 것 하나만 크게 내놓고, 나머지는 더보기가 조작부를 덮으며 펼친다 */
const NeededDock = (props: ILayoutProps) => {
  const { hud, open, toggle, trayId, favorite, onSteer, onAct, onDuo, onLink, onTalk, unread } = props;
  if (open === "more") {
    return (
      <div className="flex flex-col items-end gap-2">
        {hud.verb && <VerbButton verb={hud.verb} onPress={onAct} />}
        <Tray id={trayId} label="더보기" className="grid w-full max-w-md grid-cols-6 self-center px-1 py-1">
          {hud.isMateNear && <DuoCells {...props} />}
          <EmoteCells {...props} />
          <button type="button" aria-expanded aria-controls={trayId} className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-muted" {...usePress(() => toggle("more"))}>
            <FoldIcon className="size-8" />
            <span className="text-[0.68rem] leading-tight font-bold">접기</span>
          </button>
        </Tray>
      </div>
    );
  }
  const duo = DUOS.find(({ name }) => name === favorite)!;
  const more = (
    <FloatKey
      label={hud.isMateNear ? "더보기" : "표현"}
      isExpanded={false}
      onPress={() => {
        // 조이스틱을 쥔 채 펼치면 조이스틱이 사라져서 손을 떼도 멈추지 않는다.
        onSteer(0, 0);
        toggle("more");
      }}
    >
      {hud.isMateNear ? <MoreIcon className="size-8" /> : <EmoteIcon className="size-8" />}
    </FloatKey>
  );
  return (
    <div className="flex items-end justify-between gap-2">
      <div className="pointer-events-auto">
        <Joystick onSteer={onSteer} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col items-end gap-2">
        {hud.verb && <VerbButton verb={hud.verb} onPress={onAct} />}
        <div className="flex items-end gap-2">
          {hud.isMateNear && (
            <FloatKey label={hud.isLinked ? "손 놓기" : duo.label} isPink size="size-16 max-[359px]:size-14" hasOwnSound onPress={hud.isLinked ? onLink : () => onDuo(duo.name)}>
              {hud.isLinked ? <HoldIcon className="size-11" /> : <duo.Icon className="size-11" />}
            </FloatKey>
          )}
          {more}
          <FloatKey label="말하기" onPress={onTalk}>
            <TalkIcon className="size-8" />
            <UnreadBadge unread={unread} className="-top-1 -right-1.5" />
          </FloatKey>
        </div>
      </div>
    </div>
  );
};

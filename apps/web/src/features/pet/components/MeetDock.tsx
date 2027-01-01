import { useState, type ComponentType, type ReactNode } from "react";
import type { IMeetHud, TDuo, TEmote } from "@/features/pet/meet/meetStage";
import { usePress } from "@/features/pet/meet/usePress";
import { OWN_SOUND } from "@/features/pet/sound/usePetSound";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { cx } from "@/shared/ui/ui";
import { Joystick } from "./Joystick";
import { CheerIcon, DanceIcon, EmoteIcon, FiveIcon, HeartEmoteIcon, HoldIcon, HopIcon, MinigameIcon, TalkIcon, WaveIcon } from "./MeetIcons";
import { HugIcon, LoveIcon, PatIcon } from "./PetIcons";

type TIcon = ComponentType<{ className?: string }>;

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

/** 동그라미 버튼. 이름은 풍경 위에 바로 얹는다 */
const DockButton = ({ label, isOn, isExpanded, hasOwnSound, onPress, className, children }: { label: string; isOn?: boolean; isExpanded?: boolean; hasOwnSound?: boolean; onPress: () => void; className?: string; children: ReactNode }) => (
  <button type="button" {...(hasOwnSound && OWN_SOUND)} aria-pressed={isOn} aria-expanded={isExpanded} className={cx("group flex h-15 flex-col items-center", className)} {...usePress(onPress)}>
    <span className={cx("game-key relative flex size-12 items-center justify-center rounded-full group-active:translate-y-0.5 max-[359px]:size-10", (isOn || isExpanded) && "[--key:#ffb9c9]")}>{children}</span>
    <span className="game-label relative -mt-2 text-[0.7rem] leading-tight font-bold whitespace-nowrap max-[374px]:text-[0.64rem]">{label}</span>
  </button>
);

const VerbButton = ({ verb, onPress }: { verb: string; onPress: () => void }) => (
  <button
    type="button"
    {...OWN_SOUND}
    className="game-key max-w-full truncate rounded-full px-6 py-3 text-[1.05rem] leading-tight font-bold [--key:#ffcb4f]"
    {...usePress(onPress)}
  >
    {verb}
  </button>
);

/**
 * 만나기 화면 아래의 조작부. 왼쪽 엄지로 조이스틱을 쥐고, 오른쪽 엄지로 나머지를 누른다.
 * 걷는 바닥보다 아래(meetStage의 frame.bottom)에만 놓아서 캐릭터를 덮지 않고, 표현과 말하기는 칸이 바뀌어도 늘 같은 자리에 있다
 */
export const MeetDock = ({
  hud,
  partnerName,
  onSteer,
  onAct,
  onLink,
  onDuo,
  onEmote,
  onTalk,
  unread,
  onMinigame,
}: {
  hud: IMeetHud;
  partnerName: string;
  onSteer: (dx: number, dy: number) => void;
  /** 가까이 있는 것에 할 일(hud.verb)을 한다 */
  onAct: () => void;
  onLink: () => void;
  onDuo: (name: TDuo) => void;
  onEmote: (name: TEmote) => void;
  /** 대화를 연다 */
  onTalk: () => void;
  /** 대화를 열지 않은 동안 새로 온 상대의 말 수 */
  unread: number;
  /** 무슨 게임을 할지 고르는 시트를 연다 */
  onMinigame: () => void;
}) => {
  // 표현을 펼치지 않았으면 상대가 가까이 있을 때 둘이 하는 것이 나온다.
  const [isEmoting, setIsEmoting] = useState(false);
  const shown = isEmoting ? "emote" : hud.isMateNear ? "duo" : undefined;
  const label = shown === "duo" ? `${josa(partnerName, "과", "와")} 같이 하기` : "표현";

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex touch-none items-end justify-between gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] select-none [-webkit-touch-callout:none] max-[389px]:px-3">
      <div className="pointer-events-auto">
        <Joystick onSteer={onSteer} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col items-end gap-2 *:pointer-events-auto">
        {hud.verb && <VerbButton verb={hud.verb} onPress={onAct} />}
        <div className="pointer-events-none! flex w-full items-end justify-end gap-1.5 *:pointer-events-auto">
          {shown && (
            <div key={shown} role="group" aria-label={label} className="flex max-w-45 min-w-0 flex-1 flex-wrap justify-center gap-y-1 motion-safe:animate-[gift-open_160ms_ease-out]">
              {shown === "duo" && (
                <>
                  {DUOS.map(({ name, label, Icon }) => (
                    <DockButton key={name} label={label} hasOwnSound onPress={() => onDuo(name)} className="w-1/3">
                      <Icon className="size-8" />
                    </DockButton>
                  ))}
                  <DockButton label={hud.isLinked ? "손 놓기" : "손잡기"} isOn={hud.isLinked} hasOwnSound onPress={onLink} className="w-1/3">
                    <HoldIcon className="size-8" />
                  </DockButton>
                  <DockButton label="미니게임" onPress={onMinigame} className="w-1/3">
                    <MinigameIcon className="size-8" />
                  </DockButton>
                </>
              )}
              {shown === "emote" &&
                EMOTES.map(({ name, label, Icon }) => (
                  <DockButton key={name} label={label} onPress={() => onEmote(name)} className="w-1/3">
                    <Icon className="size-8" />
                  </DockButton>
                ))}
            </div>
          )}
          <div className="flex shrink-0 flex-col gap-1">
            <DockButton
              label="표현"
              isExpanded={isEmoting}
              onPress={() => {
                haptic("selection");
                setIsEmoting(prev => !prev);
              }}
              className="w-13 max-[359px]:w-11"
            >
              <EmoteIcon className="size-8" />
            </DockButton>
            <DockButton label="말하기" onPress={onTalk} className="relative w-13 max-[359px]:w-11">
              <TalkIcon className="size-8" />
              {unread > 0 && (
                <span className="absolute top-0 right-0 min-w-4.5 rounded-full bg-thread px-1 text-center font-sans text-[11px] leading-[18px] font-semibold text-paper">
                  <span className="sr-only">새로 온 말 </span>
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </DockButton>
          </div>
        </div>
      </div>
    </div>
  );
};

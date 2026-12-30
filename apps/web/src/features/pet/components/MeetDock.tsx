import { useState, type ComponentType, type ReactNode } from "react";
import type { IMeetHud, TDuo, TEmote } from "@/features/pet/meet/meetStage";
import { usePress } from "@/features/pet/meet/usePress";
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

const QUICK_LINES = ["안녕!", "이리 와", "보고 싶었어", "ㅋㅋㅋ", "사랑해"];

/** 펼쳐 둔 칸. 펼치지 않았으면 상대가 가까이 있을 때 둘이 하는 것이 나온다 */
type TTray = "emote" | "talk";

const CARD = "rounded-3xl border border-ink/10 bg-white/90 p-1 shadow-sm backdrop-blur";

/** 아이콘 아래에 이름을 적은 칸 */
const DockButton = ({ label, isOn, isExpanded, onPress, className, children }: { label: string; isOn?: boolean; isExpanded?: boolean; onPress: () => void; className?: string; children: ReactNode }) => (
  <button
    type="button"
    aria-pressed={isOn}
    aria-expanded={isExpanded}
    className={cx("flex h-14 flex-col items-center justify-center gap-0.5 rounded-2xl active:scale-90", (isOn || isExpanded) && "bg-[#ffe1e8]", className)}
    {...usePress(onPress)}
  >
    {children}
    <span className="flex w-full justify-center text-[0.65rem] leading-tight font-bold whitespace-nowrap text-[#2d2b28] max-[374px]:text-[0.6rem]">{label}</span>
  </button>
);

const LineButton = ({ text, isStrong = false, onPress }: { text: string; isStrong?: boolean; onPress: () => void }) => (
  <button type="button" className="h-14 w-1/3 p-0.5 active:scale-90" {...usePress(onPress)}>
    <span
      className={cx(
        "flex size-full items-center justify-center rounded-2xl px-1 text-center text-[0.75rem] leading-tight font-bold break-keep",
        isStrong ? "bg-[#2d2b28] text-white" : "bg-[#2d2b28]/6 text-[#2d2b28]",
      )}
    >
      {text}
    </span>
  </button>
);

const VerbButton = ({ verb, onPress }: { verb: string; onPress: () => void }) => (
  <button
    type="button"
    className="max-w-full truncate rounded-full border-2 border-[#2d2b28] bg-[#f6cf5f] px-5 py-3 text-[1rem] leading-tight font-bold text-[#2d2b28] shadow-sm active:scale-95"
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
  onSay,
  onWrite,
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
  onSay: (text: string) => void;
  /** 할 말을 직접 쓰는 칸을 연다 */
  onWrite: () => void;
  /** 무슨 게임을 할지 고르는 시트를 연다 */
  onMinigame: () => void;
}) => {
  const [tray, setTray] = useState<TTray>();
  const toggle = (next: TTray) => {
    haptic("selection");
    setTray(prev => (prev === next ? undefined : next));
  };
  const shown = tray ?? (hud.isMateNear ? "duo" : undefined);
  const label = shown === "duo" ? `${josa(partnerName, "과", "와")} 같이 하기` : shown === "emote" ? "표현" : "말하기";

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex touch-none items-end justify-between gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] select-none [-webkit-touch-callout:none] max-[389px]:px-3">
      <div className="pointer-events-auto">
        <Joystick onSteer={onSteer} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col items-end gap-2 *:pointer-events-auto">
        {hud.verb && <VerbButton verb={hud.verb} onPress={onAct} />}
        <div className="pointer-events-none! flex w-full items-end justify-end gap-1.5 *:pointer-events-auto">
          {shown && (
            <div key={shown} role="group" aria-label={label} className={cx(CARD, "flex max-w-45 min-w-0 flex-1 flex-wrap justify-center motion-safe:animate-[gift-open_160ms_ease-out]")}>
              {shown === "duo" && (
                <>
                  {DUOS.map(({ name, label, Icon }) => (
                    <DockButton key={name} label={label} onPress={() => onDuo(name)} className="w-1/3">
                      <Icon className="size-8" />
                    </DockButton>
                  ))}
                  <DockButton label={hud.isLinked ? "손 놓기" : "손잡기"} isOn={hud.isLinked} onPress={onLink} className="w-1/3">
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
              {shown === "talk" && (
                <>
                  {QUICK_LINES.map(text => (
                    <LineButton key={text} text={text} onPress={() => onSay(text)} />
                  ))}
                  <LineButton text="직접 쓰기" isStrong onPress={onWrite} />
                </>
              )}
            </div>
          )}
          <div className={cx(CARD, "flex shrink-0 flex-col")}>
            <DockButton label="표현" isExpanded={tray === "emote"} onPress={() => toggle("emote")} className="w-12">
              <EmoteIcon className="size-8" />
            </DockButton>
            <DockButton label="말하기" isExpanded={tray === "talk"} onPress={() => toggle("talk")} className="w-12">
              <TalkIcon className="size-8" />
            </DockButton>
          </div>
        </div>
      </div>
    </div>
  );
};

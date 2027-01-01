import type { ComponentProps } from "react";
import type { IMeetHud, TDuo, TEmote } from "@/features/pet/meet/meetStage";
import { usePress } from "@/features/pet/meet/usePress";
import { OWN_SOUND } from "@/features/pet/sound/usePetSound";
import { HUD_ZONE, type THudTray } from "@/features/pet/useHudTray";
import { josa } from "@/shared/lib/josa";
import { CountBadge, HudItem, HudKey, HudTray } from "./HudParts";
import { BellIcon, EmoteIcon, FollowIcon, HoldIcon, MeetIcon, MinigameIcon, TalkIcon } from "./MeetIcons";
import { DUO_POSES, EMOTE_POSES } from "./meetPoses";

/** 만나기에서 펼칠 수 있는 묶음 */
export type TMeetTray = "duo" | "emote";

// 걷는 손가락을 둔 채 다른 손가락으로도 눌리게 usePress로 누른다.
const PressKey = ({ onPress, ...props }: { onPress: () => void } & ComponentProps<typeof HudKey>) => <HudKey {...props} {...usePress(onPress)} />;
const PressItem = ({ onPress, ...props }: { onPress: () => void } & ComponentProps<typeof HudItem>) => <HudItem {...props} {...usePress(onPress)} />;

const VerbButton = ({ verb, onPress }: { verb: string; onPress: () => void }) => (
  <button type="button" {...OWN_SOUND} className="game-key pointer-events-auto h-12 max-w-full shrink-0 truncate rounded-full px-6 text-[1.05rem] font-bold [--key:#ffcb4f]" {...usePress(onPress)}>
    {verb}
  </button>
);

/**
 * 만나기 화면 아래의 버튼. 걷기는 풍경 어디를 끌어도 되니 오른쪽 아래에 한 줄만 둔다.
 * 상대가 가까이 오면 줄 왼쪽 끝에 같이 하기가 생겨서 나머지 버튼은 자리를 옮기지 않는다. 그 옆 칸은 상대가 만나기에 없으면 부르기, 다른 장소에 있으면 보러 가기다
 */
export const MeetDock = ({
  hud,
  partnerName,
  tray,
  onAct,
  onLink,
  onDuo,
  onEmote,
  onCall,
  isCalling,
  onFollow,
  onTalk,
  unread,
  onMinigame,
}: {
  hud: IMeetHud;
  partnerName: string;
  tray: THudTray<TMeetTray>;
  /** 가까이 있는 것에 할 일(hud.verb)을 한다 */
  onAct: () => void;
  onLink: () => void;
  onDuo: (name: TDuo) => void;
  onEmote: (name: TEmote) => void;
  /** 만나기에 없는 상대를 부른다 */
  onCall: () => void;
  isCalling: boolean;
  /** 상대가 있는 장소로 간다 */
  onFollow: () => void;
  /** 대화를 연다 */
  onTalk: () => void;
  /** 대화를 열지 않은 동안 새로 온 상대의 말 수 */
  unread: number;
  /** 무슨 게임을 할지 고르는 시트를 연다 */
  onMinigame: () => void;
}) => {
  const closing = (act: () => void) => () => {
    tray.close();
    act();
  };
  return (
    // 펼친 판은 줄 위에 놓지만, 키보드로는 누른 버튼 다음에 닿게 뒤에 둔다.
    <div {...HUD_ZONE} className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex touch-none flex-col-reverse items-end gap-2 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] select-none [-webkit-touch-callout:none] lying:flex-row-reverse">
      <div className="flex shrink-0 gap-1.5">
        {hud.isMateNear && (
          <PressKey label="같이 하기" {...tray.expands("duo")} className="[--key:#ffc2d1] motion-safe:animate-[gift-open_160ms_ease-out]" onPress={() => tray.toggle("duo")}>
            <MeetIcon className="size-8" />
          </PressKey>
        )}
        {hud.mateAt === undefined ? (
          <PressKey {...OWN_SOUND} label="부르기" name={`${partnerName} 부르기`} disabled={isCalling} onPress={closing(onCall)}>
            <BellIcon className="size-8" />
          </PressKey>
        ) : (
          hud.mateAt !== hud.venue && (
            <PressKey {...OWN_SOUND} label="보러 가기" name={`${partnerName}에게 가기`} className="[--key:#ffc2d1]" onPress={closing(onFollow)}>
              <FollowIcon className="size-8" />
            </PressKey>
          )
        )}
        <PressKey label="표현" {...tray.expands("emote")} onPress={() => tray.toggle("emote")}>
          <EmoteIcon className="size-8" />
        </PressKey>
        <PressKey label="말하기" name={unread > 0 ? `말하기, 새로 온 말 ${unread}개` : "말하기"} badge={<CountBadge count={unread} />} onPress={closing(onTalk)}>
          <TalkIcon className="size-8" />
        </PressKey>
      </div>
      {tray.open === "duo" && (
        <HudTray key="duo" id={tray.trayId} label={`${josa(partnerName, "과", "와")} 같이 하기`} className="w-full max-w-md lying:max-w-sm">
          {DUO_POSES.map(({ name, label, Icon }) => (
            <PressItem key={name} {...OWN_SOUND} label={label} icon={<Icon className="size-8.5" />} onPress={() => onDuo(name)} />
          ))}
          <PressItem {...OWN_SOUND} label={hud.isLinked ? "손 놓기" : "손잡기"} icon={<HoldIcon className="size-8.5" />} aria-pressed={hud.isLinked} onPress={onLink} />
          <PressItem label="미니게임" icon={<MinigameIcon className="size-8.5" />} onPress={closing(onMinigame)} />
        </HudTray>
      )}
      {tray.open === "emote" && (
        <HudTray key="emote" id={tray.trayId} label="표현" className="w-full max-w-md lying:max-w-sm">
          {EMOTE_POSES.map(({ name, label, Icon }) => (
            <PressItem key={name} label={label} icon={<Icon className="size-8.5" />} onPress={() => onEmote(name)} />
          ))}
        </HudTray>
      )}
      {hud.verb && <VerbButton verb={hud.verb} onPress={onAct} />}
    </div>
  );
};

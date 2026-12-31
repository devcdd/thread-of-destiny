import type { ReactNode } from "react";
import { useMapWeather } from "@/features/map/queries";
import type { IPet, TPetAction } from "@/features/pet/api";
import { WALLS, type IHome } from "@/features/pet/home";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import type { TScene } from "@/features/pet/painter";
import { FULL_VIEW_MS, type IFullView } from "@/features/pet/useFullView";
import { haptic } from "@/shared/lib/haptics";
import { cx } from "@/shared/ui/ui";
import { CameraIcon, DoodleButton, ShrinkIcon } from "./PetIcons";
import { PetStage } from "./PetStage";

/** 재생할 돌보기 반응. key가 바뀌면 처음부터 다시 재생한다 */
export interface IRoomReaction {
  action: TPetAction;
  key: number;
  ms: number;
  scene?: TScene;
}

/** 캐릭터가 사는 방. 돌보는 동안에는 reaction에 맞춰 움직이고, 산책하면 공원으로, 노래하면 무대로 바뀐다 */
export const Room = ({
  topBar,
  corner,
  fullView,
  spec,
  walkMate,
  home,
  label,
  bubble,
  reaction,
  tapLabel,
  onTap,
  onRub,
  stats,
  staysPut = false,
  isWaiting = false,
  badge,
  nameTag,
  hasBar = false,
  isEmpty = false,
  weatherOf,
}: {
  /** 창밖에 누구 날씨를 보일지. 각자 캐릭터 방은 그 사람이 있는 곳의 날씨다 */
  weatherOf: "mine" | "partner";
  /** 방 위에 띄우는 나가기 버튼과 전환 스위치 */
  topBar: ReactNode;
  /** 크게 보기 버튼 위에 띄우는 버튼 */
  corner?: ReactNode;
  /** 없으면 크게 보기 버튼을 두지 않는다 */
  fullView?: IFullView;
  spec: ICharacterSpec;
  /** 산책할 때 옆에서 같이 걷는 캐릭터 */
  walkMate?: ICharacterSpec;
  home: IHome;
  label: string;
  /** 없으면 말풍선을 숨긴다 */
  bubble?: string;
  reaction?: IRoomReaction;
  tapLabel: string;
  onTap?: () => void;
  /** 머리를 문질러 쓰다듬었을 때 */
  onRub?: () => void;
  /** 게이지가 낮으면 느리게 걷고 배고파하거나 하품한다 */
  stats: IPet["stats"];
  /** 꾸미는 동안처럼 돌아다니지 않고 가운데 서 있게 한다 */
  staysPut?: boolean;
  /** 돌아다니지 않고 바닥에 앉아 기다리게 한다 */
  isWaiting?: boolean;
  /** 방 왼쪽 아래에 띄우는 지금 기분 표시 */
  badge?: ReactNode;
  /** 캐릭터 머리 위에 띄우는 이름표 */
  nameTag?: ReactNode;
  /** 방 아래에 FloatingBar가 걸쳐 떠 있다 */
  hasBar?: boolean;
  /** 아직 성별을 고르지 않아 캐릭터 대신 점선 실루엣을 둔다 */
  isEmpty?: boolean;
}) => {
  const weather = useMapWeather(undefined, undefined);
  const mate = reaction?.action === "walk" ? walkMate : undefined;
  const isFull = !!fullView?.isFull;
  // 크게 보는 동안에는 캐릭터와 게이지만 남긴다.
  const chrome = cx("transition-opacity duration-200", isFull && "opacity-0");
  return (
    <section
      // 화면 맨 위(노치 영역 포함)까지 채운다. 낮은 화면에서는 방을 줄이는데, 그림을 아래에 붙여 두어서 천장 쪽이 먼저 잘린다.
      className={cx("absolute inset-x-0 top-0 isolate overflow-hidden border-b border-line", fullView?.isTall ? "h-[calc(100%-var(--bar))]" : "h-(--room)")}
      style={{ background: WALLS[home.wall].color }}
    >
      <PetStage
        spec={isEmpty ? undefined : spec}
        home={home}
        scene={reaction?.scene ?? "room"}
        weather={weather?.[weatherOf]}
        reaction={reaction}
        mate={mate}
        stats={stats}
        staysPut={staysPut}
        isWaiting={isWaiting}
        framing={isFull ? "close" : "panel"}
        label={label}
        tapLabel={tapLabel}
        onTap={onTap}
        onRub={onRub}
        bubble={bubble}
        // 산책할 때는 둘이 나란히 걸어서 이름표가 누구 것인지 헷갈리지 않게 숨긴다.
        nameTag={mate ? undefined : nameTag}
        hasBar={hasBar && !isFull}
      />
      {/* 버튼 사이 빈 자리를 눌러도 방이 눌리게 한다. */}
      <div
        inert={isFull}
        className={cx("pointer-events-none @container absolute inset-x-0 top-0 z-10 flex items-center justify-between px-3 pt-[max(0.75rem,env(safe-area-inset-top))] *:pointer-events-auto", chrome)}
      >
        {topBar}
      </div>
      {/* 아래쪽 버튼은 시트 위 모서리에 붙어서 시트와 같이 내려가고 올라온다. */}
      <div
        className={cx(
          "pointer-events-none absolute inset-x-0 top-0 z-10 h-(--room) transition-transform ease-[cubic-bezier(0.32,0.72,0,1)]",
          isFull && "translate-y-[calc(100dvh-var(--bar)-var(--room))]",
        )}
        style={{ transitionDuration: `${FULL_VIEW_MS}ms` }}
      >
        {badge && (
          <div inert={isFull} className={cx("pointer-events-auto absolute bottom-6 left-3", chrome)}>
            {badge}
          </div>
        )}
        <div className="absolute right-3 bottom-6 flex flex-col items-center gap-2 *:pointer-events-auto">
          {corner && (
            <div inert={isFull} className={chrome}>
              {corner}
            </div>
          )}
          {fullView && (
            <DoodleButton
              label={isFull ? "원래대로 보기" : "크게 보기"}
              onClick={() => {
                haptic("light");
                if (isFull) fullView.close();
                else fullView.open();
              }}
            >
              {isFull ? <ShrinkIcon className="size-8" /> : <CameraIcon className="size-8" />}
            </DoodleButton>
          )}
        </div>
      </div>
    </section>
  );
};

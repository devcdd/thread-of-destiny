import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useMapWeather } from "@/features/map/queries";
import type { IPet, TPetAction } from "@/features/pet/api";
import type { ICareGain } from "@/features/pet/careGain";
import { WALLS } from "@/features/pet/home";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import type { TScene } from "@/features/pet/painter";
import type { IStageCover } from "@/features/pet/petStage";
import type { IFurnishedHome } from "@/features/pet/room/homePlan";
import type { TFraming } from "@/features/pet/stageView";
import type { IFullView } from "@/features/pet/useFullView";
import { haptic } from "@/shared/lib/haptics";
import { cx } from "@/shared/ui/ui";
import { CareGain } from "./CareGain";
import { CameraIcon, DoodleButton, NearIcon, ShrinkIcon, WholeIcon } from "./PetIcons";
import { PetStage } from "./PetStage";
import { RailKey } from "./RailKey";

/** 재생할 돌보기 반응. key가 바뀌면 처음부터 다시 재생한다 */
export interface IRoomReaction {
  action: TPetAction;
  key: number;
  ms: number;
  scene?: TScene;
}

const RAIL = "flex flex-col gap-1 [@media(max-height:700px)]:gap-0";
const NO_COVER: IStageCover = { bottom: 0, side: 0 };

/**
 * 캐릭터가 사는 방. 돌보는 동안에는 reaction에 맞춰 움직이고, 산책하면 공원으로, 노래하면 무대로 바뀐다.
 * isWide면 화면을 다 채우고 게이지 줄(hud), 양옆 버튼(leftRail, rightRail), 아래 버튼 묶음(dock)을 방 위에 띄운다.
 * 아니면 패널이 붙는 높이까지만 차지하고, 방 대신 캐릭터를 크게 잡는다. 이때는 위 버튼 줄의 가운데를 비워 둬야 머리가 가리지 않는다
 */
export const Room = ({
  topBar,
  hud,
  leftRail,
  rightRail,
  dock,
  isWide = false,
  isShrinking = false,
  isDockHidden = false,
  isCovered = false,
  fullView,
  hidesCamera = false,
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
  gain,
  isEmpty = false,
  weatherOf,
}: {
  /** 창밖에 누구 날씨를 보일지. 각자 캐릭터 방은 그 사람이 있는 곳의 날씨다 */
  weatherOf: "mine" | "partner";
  /** 방 위에 띄우는 나가기 버튼과 전환 스위치 */
  topBar: ReactNode;
  /** 위 버튼 줄 바로 아래에 띄우는 게이지 줄 */
  hud?: ReactNode;
  /** 벽 쪽 양옆에 세로로 띄우는 버튼. RailKey로 감싸 넘긴다 */
  leftRail?: ReactNode;
  rightRail?: ReactNode;
  /** 화면 아래에 띄우는 버튼 묶음. 캐릭터는 이 위까지만 걸어 나온다 */
  dock?: ReactNode;
  isWide?: boolean;
  /** 패널이 올라와 덮는 중이다. 방 위의 버튼은 사라지지만 방은 패널이 다 올라올 때까지 화면 높이로 둔다 */
  isShrinking?: boolean;
  /** 산책처럼 장면이 바뀌는 동안 아래 버튼 묶음을 치운다. 자리는 그대로 잡아 둬서 방이 움직이지 않는다 */
  isDockHidden?: boolean;
  /** 꾸미기 화면이 방을 통째로 덮고 있다. 보이지 않는 동안에는 그리지도 눌리지도 않는다 */
  isCovered?: boolean;
  /** 없으면 구경하기 버튼을 두지 않는다 */
  fullView?: IFullView;
  /** 구경하기를 다른 묶음에서 열어서, 구경하는 동안에만 되돌리는 버튼을 둔다 */
  hidesCamera?: boolean;
  spec: ICharacterSpec;
  /** 산책할 때 옆에서 같이 걷는 캐릭터 */
  walkMate?: ICharacterSpec;
  home: IFurnishedHome;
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
  /** 아래 버튼 묶음 바로 위 왼쪽에 띄우는 지금 기분 표시 */
  badge?: ReactNode;
  /** 캐릭터 머리 위에 띄우는 이름표 */
  nameTag?: ReactNode;
  /** 돌본 뒤 머리 위로 떠오르는 오른 수치 */
  gain?: ICareGain;
  /** 아직 성별을 고르지 않아 캐릭터 대신 점선 실루엣을 둔다 */
  isEmpty?: boolean;
}) => {
  const weather = useMapWeather(undefined, undefined);
  const mate = reaction?.action === "walk" ? walkMate : undefined;
  const isTouring = isWide && !!fullView?.isFull;
  // 산책길과 무대, 침대는 방이 아니라서 전체 구도로 보여 줄 것이 없다.
  const isElsewhere = !!reaction?.scene && reaction.scene !== "room" && reaction.scene !== "love";
  const framing: TFraming = isTouring ? (fullView?.isNear || isElsewhere ? "close" : "whole") : isWide ? "home" : "fitting";
  const hasFloats = isWide || isShrinking;
  // 구경하는 동안에는 방과 캐릭터만 남기고, 꾸미기 화면이 덮으면 그 화면의 버튼과 겹쳐 비치지 않게 치우고, 패널이 올라오는 동안에는 패널보다 먼저 사라진다.
  const isBare = isTouring || !isWide || isCovered;
  const toggleNear = () => {
    haptic("light");
    fullView?.toggleNear();
  };
  const floats = cx("transition-opacity duration-200", isBare && "opacity-0");
  const sectionRef = useRef<HTMLElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  // 패널이 붙은 동안에도 값을 남겨 둬야, 돌보기로 돌아올 때 방이 한 번에 제자리로 간다.
  const [cover, setCover] = useState(NO_COVER);
  useLayoutEffect(() => {
    const [section, rail, dockBox] = [sectionRef.current, railRef.current, dockRef.current];
    if (!section || !rail || !dockBox) return;
    const measure = () => {
      const next = { bottom: dockBox.offsetHeight, side: Math.ceil(rail.getBoundingClientRect().right - section.getBoundingClientRect().left) };
      setCover(prev => (prev.bottom === next.bottom && prev.side === next.side ? prev : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(rail);
    observer.observe(dockBox);
    return () => observer.disconnect();
  }, [hasFloats]);
  return (
    <section
      ref={sectionRef}
      inert={isCovered}
      // 화면 맨 위(노치 영역 포함)까지 채운다. 패널이 붙는 낮은 방에서는 그림을 아래에 붙여 두어서 천장 쪽이 먼저 잘린다.
      className={cx("absolute inset-x-0 top-0 isolate overflow-hidden", hasFloats ? "h-full" : "h-(--room) border-b border-line")}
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
        isCovered={isCovered}
        staysPut={staysPut}
        isWaiting={isWaiting}
        framing={framing}
        cover={cover}
        hasHud={isWide && !!hud}
        label={label}
        tapLabel={tapLabel}
        onTap={onTap}
        onRub={onRub}
        onDoubleTap={isElsewhere ? undefined : toggleNear}
        bubble={bubble}
        // 산책할 때는 둘이 나란히 걸어서 이름표가 누구 것인지 헷갈리지 않게 숨긴다.
        nameTag={mate ? undefined : nameTag}
        float={gain && <CareGain key={gain.key} gain={gain} />}
      />
      {/* 버튼 사이 빈 자리를 눌러도 방이 눌리게 한다. */}
      <div inert={isTouring} className={cx("pointer-events-none @container absolute inset-x-0 top-0 z-10 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] transition-opacity duration-200", (isTouring || isCovered) && "opacity-0")}>
        {/* 패널이 드나들면 버튼이 통째로 바뀌어서, 방이 움직이는 동안 새 버튼이 배어 나오게 한다. */}
        <div key={String(isWide)} className="flex items-center justify-between *:pointer-events-auto motion-safe:animate-[fade-in_260ms_ease-out]">
          {topBar}
        </div>
        {hasFloats && hud && (
          <div inert={isBare} className={cx("mt-2 *:pointer-events-auto motion-safe:animate-[fade-in_260ms_ease-out]", floats)}>
            {hud}
          </div>
        )}
      </div>
      {hasFloats && (
        <div
          className={cx(
            "pointer-events-none absolute inset-x-1.5 z-10 flex items-start justify-between motion-safe:animate-[fade-in_260ms_ease-out]",
            hud ? "top-[calc(max(0.75rem,env(safe-area-inset-top))+6.15rem)]" : "top-[calc(max(0.75rem,env(safe-area-inset-top))+3.5rem)]",
          )}
        >
          <div ref={railRef} inert={isBare} className={cx(RAIL, "min-h-px w-14 *:pointer-events-auto", floats)}>
            {leftRail}
          </div>
          <div className={RAIL}>
            <div inert={isBare} className={cx(RAIL, "*:pointer-events-auto", floats)}>
              {rightRail}
            </div>
            {fullView && (isTouring || !hidesCamera) && (
              <>
                <RailKey label={isTouring ? "원래대로" : "구경하기"} className={cx("pointer-events-auto transition-opacity duration-200", (!isWide || isCovered) && "opacity-0")}>
                  <DoodleButton
                    label={isTouring ? "원래대로 보기" : "방 구경하기"}
                    disabled={!isWide}
                    onClick={() => {
                      haptic("light");
                      if (isTouring) fullView.close();
                      else fullView.open();
                    }}
                  >
                    {isTouring ? <ShrinkIcon className="size-8" /> : <CameraIcon className="size-8" />}
                  </DoodleButton>
                </RailKey>
                {isTouring && !isElsewhere && (
                  <RailKey label={fullView.isNear ? "방 전체" : "가까이"} className="pointer-events-auto motion-safe:animate-[fade-in_260ms_ease-out]">
                    <DoodleButton label={fullView.isNear ? "방 전체 보기" : "가까이 보기"} onClick={toggleNear}>
                      {fullView.isNear ? <WholeIcon className="size-8" /> : <NearIcon className="size-8" />}
                    </DoodleButton>
                  </RailKey>
                )}
              </>
            )}
          </div>
        </div>
      )}
      {hasFloats && (
        <div
          inert={isBare || isDockHidden}
          className={cx(
            "pointer-events-none absolute inset-x-0 bottom-0 z-10 transition-[opacity,translate] duration-300 motion-safe:animate-[fade-in_260ms_ease-out]",
            (isBare || isDockHidden) && "translate-y-6 opacity-0",
          )}
        >
          {badge && <div className="mb-2 ml-3 w-fit *:pointer-events-auto">{badge}</div>}
          <div ref={dockRef}>{dock}</div>
        </div>
      )}
    </section>
  );
};

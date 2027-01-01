import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { useIsScreenActive } from "@/app/screenStack";
import { haptic } from "@/shared/lib/haptics";
import { cx, useIsOverlayOpen } from "@/shared/ui/ui";
import { createPetStage, NO_COVER, type IStageAnchor, type IStageCover, type IStageInput, type TPetStage } from "@/features/pet/petStage";
import { floatSpotOf, pinFloat, type IFloatPin } from "@/features/pet/floatSpot";
import { ART_HEIGHT, closeShot, fittingShot, homeShot, MIN_ZOOM, STANDING_HEIGHT, wholeShot, type TFraming } from "@/features/pet/stageView";
import { HOME_ROOM } from "@/features/pet/room/homePlan";
import { HOUSE_AREA } from "@/features/pet/room/houseCover";
import { petSound } from "@/features/pet/sound/player";
import { OWN_SOUND } from "@/features/pet/sound/usePetSound";
import { useGpuPainter } from "@/features/pet/useGpuPainter";
import { CharacterPlaceholder } from "./Character";
import { StageCurtain } from "./StageCurtain";

const PLAY_LINE_MS = 1700;
/** 이름표와 말풍선이 화면 옆에 붙지 않게 두는 틈 */
const EDGE = 8;
const BUBBLE_HEIGHT = 36;
/** 말풍선과 그 아래의 이름표, 둘 사이 틈까지의 높이 */
const HUD_HEIGHT = 76;
/** 이름표가 제자리에서 이만큼 내려와도 머리카락 끝만 스친다 */
const TAG_SLACK = 12;
/** 꼬리가 말풍선의 둥근 모서리로 넘어가지 않게 양 끝에서 떨어지는 거리 */
const TAIL_INSET = 27;
/** 떠오르는 수치와 말풍선, 버튼 사이의 틈 */
const FLOAT_GAP = 6;
/** 말이 없어도 이만큼은 캐릭터에서 옆으로 떨어뜨린다 */
const FLOAT_CLEAR = 44;

const NO_CORNERS = { left: 0, right: 0 };

const reducesMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * 캐릭터가 사는 방을 그리는 canvas. 캐릭터를 누르면 onTap, 머리를 문지르면 onRub이다. 끌면 늘어나다가 들리고, 놓으면 떨어진다.
 * 이름표와 말풍선은 글자라서 DOM으로 두고 캐릭터를 따라 옮긴다
 */
export const PetStage = ({
  label,
  tapLabel,
  onTap,
  onRub,
  onDoubleTap,
  bubble,
  nameTag,
  float,
  framing,
  cover = NO_COVER,
  corners = NO_CORNERS,
  isCovered = false,
  ...input
}: IStageInput & {
  label: string;
  tapLabel: string;
  onTap?: () => void;
  onRub?: () => void;
  /** 구경하는 동안 캐릭터가 아닌 데를 두 번 쳤을 때 */
  onDoubleTap?: () => void;
  /** 없으면 말풍선을 숨긴다. 들리거나 던져졌을 때 하는 말은 여기서 따로 띄운다 */
  bubble?: string;
  nameTag?: ReactNode;
  /** 말풍선 위로 잠깐 띄우는 것. 캐릭터가 화면 옆으로 나가 있어도 버튼에 가리지 않는 자리에 둔다 */
  float?: ReactNode;
  framing: TFraming;
  /** home에서 방 위에 뜬 버튼 묶음이 가리는 폭. 바닥과 캐릭터가 그 뒤로 가지 않게 구도와 걷는 범위를 맞춘다 */
  cover?: IStageCover;
  /** 위 버튼 줄의 두 묶음이 화면 왼쪽 끝과 오른쪽 끝에서 차지하는 폭. 말풍선을 그 줄까지 올릴 때 사이로 넣는다 */
  corners?: { left: number; right: number };
  /** 다른 화면이 통째로 덮고 있어서 그리지 않아도 된다 */
  isCovered?: boolean;
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const outsideRef = useRef<HTMLCanvasElement>(null);
  const restRef = useRef<HTMLDivElement>(null);
  const limitRef = useRef<HTMLDivElement>(null);
  const hudRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const floatRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const stageRef = useRef<TPetStage>(undefined);
  const measureRef = useRef<() => void>(undefined);
  const handlers = useRef({ onTap, onRub, onDoubleTap, framing, cover, corners });
  const [playLine, setPlayLine] = useState<{ text: string }>();
  /** 캐릭터 대신 두는 실루엣의 배율과 canvas 아래에서 띄우는 높이 */
  const [stand, setStand] = useState({ zoom: 1, bottom: 30 });
  const isActive = useIsScreenActive();
  const { hostRef: gpuHostRef, isSettled } = useGpuPainter(stageRef);

  useLayoutEffect(() => {
    handlers.current = { onTap, onRub, onDoubleTap, framing, cover, corners };
  });

  useLayoutEffect(() => {
    const canvas = canvasRef.current!;
    const hud = hudRef.current!;
    const float = floatRef.current!;
    const size = { width: 0, height: 0, limit: 0, aside: NO_CORNERS, hudHeight: 0, bubbleWidth: 0, floatWidth: 0, floatHeight: 0 };
    let last: IStageAnchor | undefined;
    let pin: IFloatPin | undefined;

    const place = (anchor: IStageAnchor) => {
      last = anchor;
      const { width, height, limit, hudHeight, bubbleWidth } = size;
      const isBelow = anchor.isUp && anchor.top - hudHeight < limit;
      const y = isBelow ? Math.min(anchor.bottom + hudHeight, height - 2) : Math.max(anchor.top, limit + hudHeight);
      hud.style.transform = `translate(${anchor.x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      hud.toggleAttribute("data-below", isBelow);
      // 말풍선에 밀려 내려온 이름표가 쓰다듬는 손이나 얼굴을 덮으면 말하는 동안만 숨긴다.
      hud.toggleAttribute("data-tight", !isBelow && bubbleWidth > 0 && y - anchor.top > TAG_SLACK);
      let bubbleBox: { left: number; right: number; top: number; bottom: number } | undefined;
      if (bubbleRef.current) {
        const half = bubbleWidth / 2 + EDGE;
        const first = size.aside.left + half;
        const { framing, cover } = handlers.current;
        // 작은 폰에서는 말풍선이 오른쪽 버튼 줄 높이까지 올라와서 버튼을 덮는다.
        const isByRail = framing === "home" && !isBelow && y - hudHeight < cover.sideEnd;
        const right = Math.max(size.aside.right, isByRail ? cover.side : 0);
        const shift = Math.min(Math.max(anchor.x, first), Math.max(first, width - right - half)) - anchor.x;
        bubbleRef.current.style.transform = `translateX(${shift.toFixed(1)}px)`;
        const middle = anchor.x + shift;
        bubbleBox = { left: middle - bubbleWidth / 2, right: middle + bubbleWidth / 2, top: y - hudHeight, bottom: y };
        // 화면 끝에서 말풍선이 밀려도 꼬리는 캐릭터를 가리킨다.
        const reach = Math.max(0, bubbleWidth / 2 - TAIL_INSET);
        bubbleRef.current.style.setProperty("--tail", `${Math.min(Math.max(-shift, -reach), reach).toFixed(1)}px`);
      }
      if (size.floatHeight > 0) {
        const { framing, cover } = handlers.current;
        const { bottom, side } = framing === "home" ? cover : NO_COVER;
        const spot = floatSpotOf({
          anchor,
          hudTop: isBelow ? anchor.top : y - hudHeight,
          area: { left: side + EDGE, right: width - side - EDGE, top: limit, bottom: height - bottom },
          width: size.floatWidth,
          height: size.floatHeight,
          half: Math.max(bubbleWidth / 2, FLOAT_CLEAR),
          gap: FLOAT_GAP,
        });
        // 줄이 바뀌면 폭도 바뀌어서 가운데를 붙든다.
        pin = pinFloat(pin, spot.x + size.floatWidth / 2, spot.y + size.floatHeight, { width: size.floatWidth, height: size.floatHeight }, bubbleBox);
        float.style.transform = `translate(${(pin.x - size.floatWidth / 2).toFixed(1)}px, ${(pin.bottom - size.floatHeight).toFixed(1)}px)`;
      } else pin = undefined;
      // 방을 옆으로 밀면 캐릭터가 화면 밖에 있기도 하다. 버튼까지 따라 나가면 키보드로 고를 때 방이 밀려 올라간다.
      if (buttonRef.current) buttonRef.current.style.transform = `translate(${Math.min(Math.max(anchor.x, 0), width).toFixed(1)}px, ${anchor.top.toFixed(1)}px) translateX(-50%) scale(${anchor.zoom.toFixed(3)})`;
    };

    const stage = createPetStage(
      canvas,
      {
        onTap: () => handlers.current.onTap?.(),
        onRub: () => handlers.current.onRub?.(),
        onSay: text => setPlayLine({ text }),
        onHaptic: haptic,
        onSound: (sound, { step = 0, ...options } = {}) => petSound.play(sound, step, options),
        onAnchor: place,
        onDoubleTap: () => handlers.current.onDoubleTap?.(),
      },
      reducesMotion(),
      outsideRef.current!,
    );
    stageRef.current = stage;

    const measure = () => {
      size.width = canvas.clientWidth;
      size.height = canvas.clientHeight;
      size.hudHeight = (hud.firstElementChild as HTMLElement).offsetHeight;
      size.bubbleWidth = bubbleRef.current?.offsetWidth ?? 0;
      size.floatWidth = float.offsetWidth;
      size.floatHeight = float.offsetHeight;
      const { framing, cover, corners } = handlers.current;
      const buttonsEnd = limitRef.current!.offsetHeight;
      const notchEnd = parseFloat(getComputedStyle(limitRef.current!).paddingTop);
      // canvas가 화면만큼 커져도 패널이 붙은 방의 구도는 그 방 높이로 정한다.
      const restHeight = restRef.current!.offsetHeight;
      const restZoom = Math.min(1, Math.max(MIN_ZOOM, (restHeight - buttonsEnd - BUBBLE_HEIGHT) / STANDING_HEIGHT));
      const home = homeShot(size.width, size.height, { top: buttonsEnd, bottom: cover.bottom }, HOME_ROOM.right - HOME_ROOM.left);
      const shot = {
        whole: () => wholeShot(size.width, size.height, HOUSE_AREA),
        close: () => closeShot(size.width, size.height, Math.max(restZoom, home.zoom)),
        home: () => home,
        fitting: () => fittingShot(size.width, restHeight, notchEnd + BUBBLE_HEIGHT),
      }[framing]();
      // 눕힌 폰에서는 말풍선을 위 버튼 줄 아래에 두면 얼굴을 덮는다. 버튼이 양 끝에만 있어서 서 있는 캐릭터의 머리 위로 올린다.
      const crownRow = shot.top + (ART_HEIGHT - STANDING_HEIGHT) * shot.zoom;
      // 구경하는 동안에는 위 버튼 줄이 사라지고 fitting에서는 가운데가 비어서, 노치 바로 아래까지 쓴다.
      size.limit = framing === "home" ? Math.max(notchEnd, Math.min(buttonsEnd, crownRow - HUD_HEIGHT)) : notchEnd;
      stage.resize(size.width, size.height, shot, framing, framing === "home" ? cover : NO_COVER);
      size.aside = size.limit < buttonsEnd && framing === "home" ? corners : NO_CORNERS;
      const bottom = size.height - shot.top - (ART_HEIGHT - 30) * shot.zoom;
      setStand(prev => (prev.zoom === shot.zoom && prev.bottom === bottom ? prev : { zoom: shot.zoom, bottom }));
      if (last) place(last);
    };
    measureRef.current = measure;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    observer.observe(hud.firstElementChild!);
    observer.observe(float);
    return () => {
      observer.disconnect();
      stage.destroy();
      stageRef.current = undefined;
    };
  }, []);

  useLayoutEffect(() => measureRef.current?.(), [framing, cover.bottom, cover.side, corners.left, corners.right]);

  const line = input.reaction ? bubble : (playLine?.text ?? bubble);
  useLayoutEffect(() => stageRef.current?.set({ ...input, line }));

  useEffect(() => stageRef.current?.setPaused(!isActive || isCovered), [isActive, isCovered]);
  const isBehind = useIsOverlayOpen();
  useEffect(() => stageRef.current?.setBehind(isBehind), [isBehind]);

  useEffect(() => {
    if (!playLine) return;
    const timer = setTimeout(() => setPlayLine(undefined), PLAY_LINE_MS);
    return () => clearTimeout(timer);
  }, [playLine]);

  const at = (event: PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return [event.pointerId, event.clientX - rect.left, event.clientY - rect.top, performance.now()] as const;
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden
        className="absolute inset-0 size-full touch-none select-none [-webkit-touch-callout:none]"
        onPointerDown={event => {
          if (event.button !== 0) return;
          if (stageRef.current?.pointerDown(...at(event))) event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={event => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) stageRef.current?.pointerMove(...at(event));
        }}
        onPointerUp={event => stageRef.current?.pointerUp(event.pointerId, performance.now())}
        onPointerCancel={event => stageRef.current?.pointerUp(event.pointerId, performance.now(), true)}
      />
      <div ref={gpuHostRef} aria-hidden className="pointer-events-none absolute inset-0" />
      <canvas ref={outsideRef} aria-hidden width={1} height={1} className="pointer-events-none invisible absolute inset-0 size-full origin-top-left will-change-transform" />
      <div ref={restRef} className="pointer-events-none invisible absolute top-0 left-0 h-(--room)" aria-hidden />
      {/* 방 위쪽 버튼 줄이 끝나는 높이. 말풍선이 이 아래에서 멈춘다. */}
      <div ref={limitRef} className="pointer-events-none invisible absolute top-0 left-0 box-content h-11 pt-[max(0.75rem,env(safe-area-inset-top))]" aria-hidden />
      {!input.spec && (
        <span className="pointer-events-none absolute left-1/2 -translate-x-1/2" style={{ bottom: stand.bottom }}>
          <CharacterPlaceholder label={`${label}, 아직 성별을 고르지 않았어요`} size={Math.round(190 * stand.zoom)} />
        </span>
      )}
      {/* 손가락은 canvas가 받는다. 이 버튼은 키보드와 화면 낭독기로 캐릭터를 누를 때만 쓴다. */}
      {input.spec && (
        <button
          ref={buttonRef}
          type="button"
          {...OWN_SOUND}
          aria-label={onTap ? tapLabel : label}
          disabled={!onTap}
          onClick={onTap}
          className="pointer-events-none absolute top-0 left-0 h-[165px] w-[130px] origin-top rounded-3xl"
        />
      )}
      {/* home에서는 양옆과 아래에 버튼이 떠 있어서, 말풍선과 이름표가 그 밑에 깔리지 않게 버튼보다 위에 둔다. */}
      <div ref={hudRef} className={cx("group pointer-events-none absolute top-0 left-0 will-change-transform", framing === "home" ? "z-20" : "z-[1]")}>
        <div className="absolute bottom-0 left-0 flex w-max -translate-x-1/2 flex-col items-center gap-2.5 group-data-below:flex-col-reverse">
          {input.spec && line && (
            <div ref={bubbleRef}>
              <SpeechBubble key={line} text={line} />
            </div>
          )}
          {input.spec && nameTag && <div className="transition-opacity duration-150 group-data-tight:opacity-0">{nameTag}</div>}
        </div>
      </div>
      <div ref={floatRef} className={cx("pointer-events-none absolute top-0 left-0 w-max will-change-transform", framing === "home" ? "z-20" : "z-[1]")}>
        {float}
      </div>
      <StageCurtain isReady={isSettled} isNight={!!input.weather?.night} />
    </>
  );
};

/** 버튼과 같은 잉크 선을 두른 말풍선. 꼬리는 캐릭터 머리를 가리키고, 말풍선이 발밑에 있으면 위로 뒤집는다 */
const SpeechBubble = ({ text }: { text: string }) => (
  <p className="relative mb-[3px] origin-bottom rounded-[18px] bg-[#fffcf8] px-[15px] py-[8px] text-[15px] leading-[20px] font-bold whitespace-nowrap text-(--game-ink-day) shadow-[inset_0_0_0_var(--game-line-width)_var(--game-line-day)] group-data-below:mt-[3px] group-data-below:mb-0 group-data-below:origin-top motion-safe:animate-[gift-open_250ms_ease-out]">
    <svg
      viewBox="-9 -3 18 12"
      className="absolute top-full left-[calc(50%+var(--tail,0px))] -mt-[3px] h-[12px] w-[18px] -translate-x-1/2 group-data-below:top-auto group-data-below:bottom-full group-data-below:mt-0 group-data-below:-mb-[3px] group-data-below:-scale-y-100"
      aria-hidden
    >
      {/* 말풍선의 아래 선을 덮어야 꼬리와 한 면으로 이어진다. */}
      <path d="M7.5-3V-.6C4.5-.4 3.3 8 0 8S-4.5-.4-7.5-.6V-3Z" fill="#fffcf8" />
      <path d="M8-.625C4.5-.625 3.3 8 0 8S-4.5-.625-8-.625" className="stroke-(--game-line-day) stroke-(length:--game-line-width)" fill="none" />
    </svg>
    {text}
  </p>
);

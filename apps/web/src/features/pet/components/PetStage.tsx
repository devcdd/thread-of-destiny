import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { useIsScreenActive } from "@/app/screenStack";
import { useGpuMode } from "@/shared/lib/gpuMode";
import { haptic } from "@/shared/lib/haptics";
import { cx } from "@/shared/ui/ui";
import { createPetStage, type IStageAnchor, type IStageInput, type TPetStage } from "@/features/pet/petStage";
import { ART_HEIGHT, fullShot, restShot } from "@/features/pet/stageView";
import { useGpuPainter } from "@/features/pet/useGpuPainter";
import { CharacterPlaceholder } from "./Character";
import { StageCurtain } from "./StageCurtain";

const PLAY_LINE_MS = 1700;
/** 이름표와 말풍선이 화면 옆에 붙지 않게 두는 틈 */
const EDGE = 8;
/** 서 있는 캐릭터의 발밑 여백부터 머리끝까지 높이 */
const STANDING_HEIGHT = 245;
const BUBBLE_HEIGHT = 36;
/** 꼬리가 말풍선의 둥근 모서리로 넘어가지 않게 양 끝에서 떨어지는 거리 */
const TAIL_INSET = 27;
const NAME_TAG_SPACE = 34;
const MIN_ZOOM = 0.7;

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
  bubble,
  nameTag,
  hasBar = false,
  isFull = false,
  ...input
}: IStageInput & {
  label: string;
  tapLabel: string;
  onTap?: () => void;
  onRub?: () => void;
  /** 없으면 말풍선을 숨긴다. 들리거나 던져졌을 때 하는 말은 여기서 따로 띄운다 */
  bubble?: string;
  nameTag?: ReactNode;
  /** 방 아래에 FloatingBar가 걸쳐 떠 있다. 낮은 방에서 발밑으로 내린 이름표가 반쯤 가려서 그동안 숨긴다 */
  hasBar?: boolean;
  /** 크게 보기. 방을 당겨서 캐릭터를 키운다 */
  isFull?: boolean;
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const restRef = useRef<HTMLDivElement>(null);
  const limitRef = useRef<HTMLDivElement>(null);
  const hudRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const nameTagRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const stageRef = useRef<TPetStage>(undefined);
  const measureRef = useRef<() => void>(undefined);
  const handlers = useRef({ onTap, onRub, isFull });
  const [playLine, setPlayLine] = useState<{ text: string }>();
  const [zoom, setZoom] = useState(1);
  const isActive = useIsScreenActive();
  const { hostRef: gpuHostRef, isSettled } = useGpuPainter(stageRef, useGpuMode());

  useLayoutEffect(() => {
    handlers.current = { onTap, onRub, isFull };
  });

  useLayoutEffect(() => {
    const canvas = canvasRef.current!;
    const hud = hudRef.current!;
    const size = { width: 0, height: 0, limit: 0, hudHeight: 0, bubbleWidth: 0, isTight: false };
    let last: IStageAnchor | undefined;

    const place = (anchor: IStageAnchor) => {
      last = anchor;
      const { width, height, limit, hudHeight, bubbleWidth, isTight } = size;
      const isBelow = anchor.isUp && anchor.top - hudHeight < limit;
      // 방이 낮으면 이름표가 얼굴을 덮어서 발밑으로 내리고, 말풍선만 머리 위에 둔다.
      const tagDrop = isTight && !isBelow && nameTagRef.current ? NAME_TAG_SPACE : 0;
      const y = isBelow ? Math.min(anchor.bottom + hudHeight, height - 2) : Math.max(anchor.top + tagDrop, limit + hudHeight);
      if (nameTagRef.current) nameTagRef.current.style.transform = tagDrop ? `translateY(${(Math.min(anchor.bottom + NAME_TAG_SPACE - 6, height - 3) - y).toFixed(1)}px)` : "";
      hud.style.transform = `translate(${anchor.x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      hud.toggleAttribute("data-below", isBelow);
      hud.toggleAttribute("data-tag-dropped", tagDrop > 0);
      if (bubbleRef.current) {
        const half = bubbleWidth / 2 + EDGE;
        const shift = Math.min(Math.max(anchor.x, half), Math.max(half, width - half)) - anchor.x;
        bubbleRef.current.style.transform = `translateX(${shift.toFixed(1)}px)`;
        // 화면 끝에서 말풍선이 밀려도 꼬리는 캐릭터를 가리킨다.
        const reach = Math.max(0, bubbleWidth / 2 - TAIL_INSET);
        bubbleRef.current.style.setProperty("--tail", `${Math.min(Math.max(-shift, -reach), reach).toFixed(1)}px`);
      }
      if (buttonRef.current) buttonRef.current.style.transform = `translate(${anchor.x.toFixed(1)}px, ${anchor.top.toFixed(1)}px) translateX(-50%) scale(${anchor.zoom.toFixed(3)})`;
    };

    const stage = createPetStage(
      canvas,
      {
        onTap: () => handlers.current.onTap?.(),
        onRub: () => handlers.current.onRub?.(),
        onSay: text => setPlayLine({ text }),
        onHaptic: haptic,
        onAnchor: place,
      },
      reducesMotion(),
    );
    stageRef.current = stage;

    const measure = () => {
      size.width = canvas.clientWidth;
      size.height = canvas.clientHeight;
      size.hudHeight = (hud.firstElementChild as HTMLElement).offsetHeight;
      size.bubbleWidth = bubbleRef.current?.offsetWidth ?? 0;
      const { isFull } = handlers.current;
      const buttonsEnd = limitRef.current!.offsetHeight;
      // 크게 보는 동안에는 위 버튼 줄이 사라져서 노치 바로 아래까지 쓴다.
      size.limit = isFull ? parseFloat(getComputedStyle(limitRef.current!).paddingTop) : buttonsEnd;
      // 크게 보기로 canvas가 커져도 평소 구도는 평소 방 높이로 정한다.
      const restHeight = restRef.current!.offsetHeight;
      const restZoom = Math.min(1, Math.max(MIN_ZOOM, (restHeight - buttonsEnd - BUBBLE_HEIGHT) / STANDING_HEIGHT));
      const shot = isFull ? fullShot(size.width, size.height, restZoom) : restShot(restHeight, restZoom);
      size.isTight = shot.top + (ART_HEIGHT - STANDING_HEIGHT) * shot.zoom - size.limit - BUBBLE_HEIGHT < NAME_TAG_SPACE / 3;
      stage.resize(size.width, size.height, shot, isFull);
      setZoom(restZoom);
      if (last) place(last);
    };
    measureRef.current = measure;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    observer.observe(hud.firstElementChild!);
    return () => {
      observer.disconnect();
      stage.destroy();
      stageRef.current = undefined;
    };
  }, []);

  useLayoutEffect(() => measureRef.current?.(), [isFull]);

  useLayoutEffect(() => stageRef.current?.set(input));

  useEffect(() => stageRef.current?.setPaused(!isActive), [isActive]);

  useEffect(() => {
    if (!playLine) return;
    const timer = setTimeout(() => setPlayLine(undefined), PLAY_LINE_MS);
    return () => clearTimeout(timer);
  }, [playLine]);

  const at = (event: PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return [event.pointerId, event.clientX - rect.left, event.clientY - rect.top, performance.now()] as const;
  };
  const line = input.reaction ? bubble : (playLine?.text ?? bubble);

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
      <div ref={restRef} className="pointer-events-none invisible absolute top-0 left-0 h-(--room)" aria-hidden />
      {/* 방 위쪽 버튼 줄이 끝나는 높이. 말풍선이 이 아래에서 멈춘다. */}
      <div ref={limitRef} className="pointer-events-none invisible absolute top-0 left-0 box-content h-[2.9rem] pt-[max(0.75rem,env(safe-area-inset-top))]" aria-hidden />
      {!input.spec && (
        <span className="pointer-events-none absolute left-1/2 -translate-x-1/2" style={{ bottom: 30 * zoom }}>
          <CharacterPlaceholder label={`${label}, 아직 성별을 고르지 않았어요`} size={Math.round(190 * zoom)} />
        </span>
      )}
      {/* 손가락은 canvas가 받는다. 이 버튼은 키보드와 화면 낭독기로 캐릭터를 누를 때만 쓴다. */}
      {input.spec && (
        <button
          ref={buttonRef}
          type="button"
          aria-label={onTap ? tapLabel : label}
          disabled={!onTap}
          onClick={onTap}
          className="pointer-events-none absolute top-0 left-0 h-[165px] w-[130px] origin-top rounded-3xl"
        />
      )}
      <div ref={hudRef} className="group pointer-events-none absolute top-0 left-0 z-[1] will-change-transform">
        <div className="absolute bottom-0 left-0 flex w-max -translate-x-1/2 flex-col items-center gap-2.5 group-data-below:flex-col-reverse">
          {input.spec && line && (
            <div ref={bubbleRef}>
              <SpeechBubble key={line} text={line} />
            </div>
          )}
          {input.spec && nameTag && (
            <div ref={nameTagRef} className={cx(hasBar && "group-data-tag-dropped:invisible")}>
              {nameTag}
            </div>
          )}
        </div>
      </div>
      <StageCurtain isReady={isSettled} isNight={!!input.weather?.night} />
    </>
  );
};

/** 테두리 없이 옅은 그림자만 둔 말풍선. 만나기의 말풍선(meetPainter)과 같은 모양이다. 꼬리는 캐릭터 머리를 가리키고, 말풍선이 발밑에 있으면 위로 뒤집는다 */
const SpeechBubble = ({ text }: { text: string }) => (
  <p className="relative mb-[3px] origin-bottom rounded-[18px] bg-white px-[15px] py-[8px] text-[15px] leading-[20px] font-bold whitespace-nowrap text-[#2d2b28] drop-shadow-[0_2px_4px_rgb(45_43_40/0.28)] group-data-below:mt-[3px] group-data-below:mb-0 group-data-below:origin-top motion-safe:animate-[gift-open_250ms_ease-out]">
    <svg
      viewBox="-9 -1 18 9"
      className="absolute top-full left-[calc(50%+var(--tail,0px))] -mt-px h-[9px] w-[18px] -translate-x-1/2 group-data-below:top-auto group-data-below:bottom-full group-data-below:mt-0 group-data-below:-mb-px group-data-below:-scale-y-100"
      aria-hidden
    >
      <path d="M9-1V0C4.5 0 3.5 8 0 8S-4.5 0-9 0V-1Z" fill="#ffffff" />
    </svg>
    {text}
  </p>
);

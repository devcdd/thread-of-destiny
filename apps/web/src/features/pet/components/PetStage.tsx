import { useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { useIsScreenActive } from "@/app/screenStack";
import { useGpuMode } from "@/shared/lib/gpuMode";
import { haptic } from "@/shared/lib/haptics";
import { cx } from "@/shared/ui/ui";
import { createPetStage, type IStageAnchor, type IStageInput, type TPetStage } from "@/features/pet/petStage";
import { ART_HEIGHT, fullShot, restShot } from "@/features/pet/stageView";
import { useGpuPainter } from "@/features/pet/useGpuPainter";
import { CharacterPlaceholder } from "./Character";

const PLAY_LINE_MS = 1700;
/** 이름표와 말풍선이 화면 옆에 붙지 않게 두는 틈 */
const EDGE = 8;
/** 서 있는 캐릭터의 발밑 여백부터 머리끝까지 높이 */
const STANDING_HEIGHT = 245;
const BUBBLE_HEIGHT = 36;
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
  const gpuHostRef = useGpuPainter(stageRef, useGpuMode());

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
          <CharacterPlaceholder label={`${label}, 아직 성별을 고르지 않았어요`} size={Math.round(190 * zoom)} isOnLight />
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
              <DoodleBubble key={line} text={line} />
            </div>
          )}
          {input.spec && nameTag && (
            <div ref={nameTagRef} className={cx(hasBar && "group-data-tag-dropped:invisible")}>
              {nameTag}
            </div>
          )}
        </div>
      </div>
    </>
  );
};

/** 손그림 테두리를 두른 말풍선. 꼬리는 가운데에서 캐릭터 머리를 가리키고, 말풍선이 발밑에 있으면 위로 뒤집는다 */
const DoodleBubble = ({ text }: { text: string }) => {
  const id = `bubble${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <p className="relative -rotate-2 px-4 pt-1.5 pb-2 text-[0.95rem] font-bold whitespace-nowrap text-[#2d2b28] motion-safe:animate-[gift-open_250ms_ease-out]">
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible group-data-below:-scale-y-100" aria-hidden>
        <defs>
          <filter id={id} x="-10%" y="-20%" width="120%" height="160%">
            <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves={2} seed={7} result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale={2.4} xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
        <path
          d="M8 2.6C30 1.2 70 1.4 92 2.8c5 .4 7 3 7.2 9 .3 7 .3 13-.4 19-.6 4.6-3 6.6-8 6.8-9 .3-20 .4-31 .3L52 46l-1.6-8.2C34 38 18 38 8.6 37.4 3.4 37 1.2 35 .9 30 .5 23 .6 16 1 10.4 1.4 5 3.4 2.9 8 2.6Z"
          fill="#ffffff"
          stroke="#2d2b28"
          strokeWidth={2.6}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          filter={`url(#${id})`}
        />
      </svg>
      <span className="relative">{text}</span>
    </p>
  );
};

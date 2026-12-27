import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { canvasToBlob } from "@/features/booth/photos";
import { SHOT_TIMERS, type TShotTimer } from "@/features/booth/camera";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";
import { haptic } from "@/shared/lib/haptics";
import { cx, useScrollLock } from "@/shared/ui/ui";
import { ICONS } from "./parts";

type TFacing = "user" | "environment";
type TCameraError = "denied" | "missing";

interface IShot {
  blob: Blob;
  url: string;
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const errorOf = (reason: unknown): TCameraError =>
  reason instanceof DOMException && (reason.name === "NotFoundError" || reason.name === "OverconstrainedError") ? "missing" : "denied";

const ERROR_TEXT: Record<TCameraError, string> = {
  denied: "카메라를 열지 못했어요. 기기 설정에서 카메라를 허용하거나 기본 카메라로 찍어 주세요.",
  missing: "이 기기에서 쓸 수 있는 카메라가 없어요.",
};

const chip = (isOn: boolean) => cx("h-9 min-w-14 rounded-full px-3 text-[0.95rem] transition-colors", isOn ? "bg-white font-bold text-ink" : "bg-white/15 text-white");

/**
 * 네컷 연속 촬영. 정한 초를 센 뒤 한 장씩 이어 찍는다. 찍는 순간 화면을 하얗게 밝혀 앞 카메라로도 얼굴이 밝게 나온다.
 * 앞 카메라는 거울처럼 보이는 그대로 저장한다. 다 찍은 뒤 한 장을 눌러 그것만 다시 찍을 수 있다.
 * 카메라를 못 열면 기본 카메라로 찍는 길(onFallback)을 연다. Android 앱은 웹 카메라를 막아 두어서 이 길로 간다
 */
export const BoothCamera = ({
  choices,
  aspectOf,
  onDone,
  onFallback,
  onClose,
}: {
  /** 찍을 장수로 고를 수 있는 값. 하나뿐이면 고르지 않는다 */
  choices: number[];
  /** 장수마다 칸의 가로세로 비. 찍을 자리를 화면에 표시한다 */
  aspectOf: (count: number) => number;
  onDone: (shots: Blob[]) => void;
  onFallback: () => void;
  onClose: () => void;
}) => {
  const overlay = useScrollLock("photo");
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | undefined>(undefined);
  // 찍는 중에 멈추거나 닫으면 올려서 기다리던 촬영이 이어지지 않게 한다.
  const runRef = useRef(0);
  const [facing, setFacing] = useState<TFacing>("user");
  const [error, setError] = useState<TCameraError>();
  const [isReady, setIsReady] = useState(false);
  const [count, setCount] = useState(choices[0] ?? 4);
  const [timer, setTimer] = useState<TShotTimer>(3);
  const [shots, setShots] = useState<(IShot | undefined)[]>([]);
  const [shooting, setShooting] = useState<number>();
  const [tick, setTick] = useState<number>();
  const [isFlashing, setIsFlashing] = useState(false);
  useEscapeKey(onClose, true, overlay);

  useEffect(() => {
    let isCurrent = true;
    setIsReady(false);
    const open = async () => {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("", "NotAllowedError");
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
      if (!isCurrent) return stream.getTracks().forEach(track => track.stop());
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play().catch(() => undefined);
      setIsReady(true);
    };
    open().catch(reason => isCurrent && setError(errorOf(reason)));
    return () => {
      isCurrent = false;
      streamRef.current?.getTracks().forEach(track => track.stop());
      streamRef.current = undefined;
    };
  }, [facing]);

  // 찍은 사진은 Blob 주소로 보여 줘서 닫거나 다시 찍을 때 놓아준다.
  const shotsRef = useRef(shots);
  shotsRef.current = shots;
  useEffect(
    () => () => {
      runRef.current += 1;
      shotsRef.current.forEach(shot => shot && URL.revokeObjectURL(shot.url));
    },
    [],
  );

  const capture = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) throw new Error("카메라 화면을 아직 받지 못했어요.");
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d")!;
    if (facing === "user") {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    try {
      return await canvasToBlob(canvas, "image/jpeg", 0.92);
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  };

  const shoot = async (indices: number[]) => {
    const run = ++runRef.current;
    const isRunning = () => runRef.current === run;
    for (const index of indices) {
      setShooting(index);
      for (let left = timer; left > 0; left -= 1) {
        setTick(left);
        haptic("selection");
        await sleep(1000);
        if (!isRunning()) return;
      }
      setTick(undefined);
      setIsFlashing(true);
      // 화면이 하얗게 밝아진 뒤에 찍어야 얼굴에 빛이 닿는다.
      await sleep(120);
      const blob = await capture().catch(() => undefined);
      haptic("medium");
      await sleep(160);
      setIsFlashing(false);
      if (!isRunning()) return;
      if (blob) {
        const shot = { blob, url: URL.createObjectURL(blob) };
        setShots(old => {
          const next = Array.from({ length: count }, (_, i) => old[i]);
          if (next[index]) URL.revokeObjectURL(next[index].url);
          next[index] = shot;
          return next;
        });
      }
      await sleep(450);
      if (!isRunning()) return;
    }
    setShooting(undefined);
  };

  const stop = () => {
    runRef.current += 1;
    setShooting(undefined);
    setTick(undefined);
    setIsFlashing(false);
  };

  const pickCount = (next: number) => {
    shots.forEach(shot => shot && URL.revokeObjectURL(shot.url));
    setShots([]);
    setCount(next);
  };

  const taken = shots.slice(0, count).filter((shot): shot is IShot => shot !== undefined);
  const missing = Array.from({ length: count }, (_, i) => i).filter(i => !shots[i]);
  const isShooting = shooting !== undefined;
  const hasStarted = taken.length > 0;
  const aspect = aspectOf(count);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="연속 촬영" className="fixed inset-0 z-[60] flex touch-none flex-col bg-black font-sans text-white select-none">
      <header className="flex shrink-0 items-center gap-2 px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
        <button type="button" aria-label="닫기" onClick={onClose} className="flex size-11 items-center justify-center rounded-full active:bg-white/15">
          {ICONS.remove}
        </button>
        <h2 className="flex-1 text-center text-[1.05rem] font-bold">{isShooting ? `${shooting + 1} / ${count}` : "연속 촬영"}</h2>
        <button
          type="button"
          aria-label={facing === "user" ? "뒤 카메라로 바꾸기" : "앞 카메라로 바꾸기"}
          disabled={isShooting || Boolean(error)}
          onClick={() => setFacing(facing === "user" ? "environment" : "user")}
          className="flex size-11 items-center justify-center rounded-full active:bg-white/15 disabled:opacity-40"
        >
          {ICONS.swap}
        </button>
      </header>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <video ref={videoRef} autoPlay playsInline muted className={cx("size-full object-cover", facing === "user" && "-scale-x-100")} />
        {error ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black px-8 text-center">
            <p className="leading-relaxed text-white/85">{ERROR_TEXT[error]}</p>
            <button type="button" onClick={onFallback} className="h-12 rounded-full bg-white px-6 font-bold text-ink">
              기본 카메라로 찍기
            </button>
          </div>
        ) : (
          isReady && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
              {/* 칸 밖을 어둡게 덮어서 네컷 칸에 들어갈 자리를 보여 준다. */}
              <div
                className="max-h-full max-w-full rounded-sm shadow-[0_0_0_9999px_rgba(0,0,0,0.42)] outline-2 outline-white/70 outline-dashed"
                style={{ aspectRatio: String(aspect), width: aspect >= 1 ? "100%" : "auto", height: aspect >= 1 ? "auto" : "100%" }}
              />
            </div>
          )
        )}
        {tick !== undefined && (
          <span aria-live="assertive" className="pointer-events-none absolute inset-0 flex items-center justify-center text-[7rem] font-bold tabular-nums drop-shadow-[0_2px_12px_rgba(0,0,0,0.5)]">
            {tick}
          </span>
        )}
        <div aria-hidden className={cx("pointer-events-none absolute inset-0 bg-white transition-opacity", isFlashing ? "opacity-100 duration-75" : "opacity-0 duration-300")} />
      </div>
      <div className="shrink-0 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="mb-3 flex h-14 items-center justify-center gap-1.5">
          {Array.from({ length: count }, (_, i) => {
            const shot = shots[i];
            return (
              <button
                key={i}
                type="button"
                aria-label={shot ? `${i + 1}번째 사진 다시 찍기` : `${i + 1}번째 사진, 아직 안 찍음`}
                disabled={!shot || isShooting || Boolean(error)}
                onClick={() => void shoot([i])}
                className={cx("aspect-[3/4] h-full overflow-hidden rounded-md border-2", shooting === i ? "border-white" : "border-white/25", !shot && "bg-white/10")}
              >
                {shot && <img src={shot.url} alt="" draggable={false} className="size-full object-cover" />}
              </button>
            );
          })}
        </div>
        {!isShooting && !hasStarted && (
          <div className="mb-3 flex flex-col items-center gap-2">
            {choices.length > 1 && (
              <div role="group" aria-label="찍을 장수" className="flex gap-1.5">
                {choices.map(each => (
                  <button key={each} type="button" aria-pressed={each === count} onClick={() => pickCount(each)} className={chip(each === count)}>
                    {each}장
                  </button>
                ))}
              </div>
            )}
            <div role="group" aria-label="타이머" className="flex gap-1.5">
              {SHOT_TIMERS.map(each => (
                <button key={each} type="button" aria-pressed={each === timer} onClick={() => setTimer(each)} className={chip(each === timer)}>
                  {each}초
                </button>
              ))}
            </div>
          </div>
        )}
        {!isShooting && hasStarted && <p className="mb-3 text-center text-[0.85rem] text-white/70">{missing.length ? `${missing.length}장 남았어요` : "다시 찍을 사진을 누르세요"}</p>}
        <div className="flex items-center justify-center gap-3">
          {isShooting ? (
            <button type="button" onClick={stop} className="h-14 rounded-full bg-white/15 px-8 text-[1.05rem] font-bold">
              멈추기
            </button>
          ) : (
            <>
              {hasStarted && (
                <button type="button" onClick={() => void shoot(missing.length ? missing : Array.from({ length: count }, (_, i) => i))} disabled={!isReady} className="h-14 rounded-full bg-white/15 px-6 text-[1.05rem] font-bold disabled:opacity-40">
                  {missing.length ? "이어 찍기" : "다시 찍기"}
                </button>
              )}
              {hasStarted ? (
                <button type="button" onClick={() => onDone(taken.map(shot => shot.blob))} className="h-14 rounded-full bg-white px-8 text-[1.05rem] font-bold text-ink">
                  {taken.length}장 담기
                </button>
              ) : (
                <button
                  type="button"
                  aria-label={`${count}장 촬영 시작`}
                  disabled={!isReady}
                  onClick={() => void shoot(Array.from({ length: count }, (_, i) => i))}
                  className="flex size-[4.5rem] items-center justify-center rounded-full border-4 border-white disabled:opacity-40"
                >
                  <span className="size-14 rounded-full bg-white" />
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};

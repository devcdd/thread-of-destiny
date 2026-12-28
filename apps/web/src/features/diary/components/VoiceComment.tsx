import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { haptic } from "@/shared/lib/haptics";
import { nativeApp } from "@/shared/lib/nativeApp";
import { HAS_NATIVE_BRIDGE } from "@/shared/lib/shell";
import {
  decodeWave,
  formatVoiceDuration,
  LIVE_BAR_MS,
  playExclusively,
  resampleWave,
  startRecording,
  VOICE_MAX_MS,
  VOICE_MIN_MS,
  VoicePermissionError,
  type IRecording,
} from "@/features/diary/voice";
import { dropUnsentVoice, keepUnsentVoice, readUnsentVoice, useUnsentVoice } from "@/features/diary/voiceDrafts";
import { useToast } from "@/shared/ui/Toast";
import { CloseIcon, cx, INK_BUTTON_OFF, TAP_AREA_Y } from "@/shared/ui/ui";
import { errorText } from "@/shared/lib/errorText";

export const MicIcon = ({ className = "size-[18px]" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
  </svg>
);

export const PlayIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="size-3.5" aria-hidden>
    <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
  </svg>
);

export const PauseIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="size-3.5" aria-hidden>
    <rect x="6.5" y="5" width="4" height="14" rx="1" />
    <rect x="13.5" y="5" width="4" height="14" rx="1" />
  </svg>
);

const SendIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </svg>
);

// 막대 2px와 틈 2px
const BAR_PITCH_PX = 4;
// 조용한 구간과 파형 없이 올린 녹음의 막대 높이. 줄 높이에 대한 비율이다.
const BAR_MIN = 0.16;
// 맨 끝으로 옮기면 누르자마자 재생이 끝나서 이만큼 앞에 둔다.
const SEEK_END_MARGIN_MS = 100;

/** 요소의 폭. 파형 막대 수를 폭에 맞추려고 잰다 */
const useElementWidth = (ref: RefObject<HTMLElement | null>) => {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
};

/**
 * 재생 줄. 녹음하면서 잰 파형을 폭에 맞는 수의 막대로 그리고 들은 데까지 색을 칠한다. 파형 없이 올린 녹음은 낮은 막대만 늘어놓는다.
 * 누르거나 끄는 동안 onScrub으로 위치(0~1)를 알리고 손을 떼면 onSeek으로 정한다. 끌다가 스크롤로 넘어가면 onScrub(undefined)만 부른다.
 */
export const WaveTrack = ({
  wave,
  progress,
  durationMs,
  color,
  onScrub,
  onSeek,
}: {
  wave?: number[];
  progress: number;
  durationMs: number;
  color: string;
  onScrub: (ratio: number | undefined) => void;
  onSeek: (ratio: number) => void;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const isScrubbingRef = useRef(false);
  const width = useElementWidth(ref);
  const count = Math.max(0, Math.floor((width + 2) / BAR_PITCH_PX));
  const levels = useMemo(() => (wave ? resampleWave(wave, count) : []), [wave, count]);

  const ratioAt = (clientX: number) => {
    const rect = ref.current?.getBoundingClientRect();
    return rect && rect.width > 0 ? Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) : 0;
  };
  const stopScrubbing = () => {
    if (!isScrubbingRef.current) return false;
    isScrubbingRef.current = false;
    onScrub(undefined);
    return true;
  };

  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label="재생 위치"
      aria-valuemin={0}
      aria-valuemax={Math.round(durationMs / 1000)}
      aria-valuenow={Math.round((progress * durationMs) / 1000)}
      aria-valuetext={`${formatVoiceDuration(progress * durationMs)} / ${formatVoiceDuration(durationMs)}`}
      // 누르기 쉽게 막대보다 위아래로 넓게 잡는다. 세로로 밀면 화면이 스크롤되게 가로로 끄는 것만 받는다.
      className="-my-2 min-w-12 flex-1 cursor-pointer touch-pan-y py-2 select-none"
      onPointerDown={event => {
        if (event.pointerType === "mouse" && event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        isScrubbingRef.current = true;
        onScrub(ratioAt(event.clientX));
      }}
      onPointerMove={event => {
        if (isScrubbingRef.current) onScrub(ratioAt(event.clientX));
      }}
      onPointerUp={event => {
        if (stopScrubbing()) onSeek(ratioAt(event.clientX));
      }}
      onPointerCancel={stopScrubbing}
      onLostPointerCapture={stopScrubbing}
      onKeyDown={event => {
        const step = Math.max(1000, durationMs / 20) / Math.max(durationMs, 1);
        const targets: Record<string, number> = {
          ArrowRight: progress + step,
          ArrowUp: progress + step,
          ArrowLeft: progress - step,
          ArrowDown: progress - step,
          Home: 0,
          End: 1,
        };
        const target = targets[event.key];
        if (target === undefined) return;
        event.preventDefault();
        onSeek(Math.min(1, Math.max(0, target)));
      }}
    >
      <span aria-hidden className="flex h-6 items-center gap-[2px] overflow-hidden">
        {Array.from({ length: count }, (_, index) => (
          <span
            key={index}
            className="w-[2px] shrink-0 rounded-full bg-ink/20"
            style={{
              height: `${Math.max(BAR_MIN, (levels[index] ?? 0) / 255) * 100}%`,
              backgroundColor: (index + 0.5) / count <= progress ? color : undefined,
            }}
          />
        ))}
      </span>
    </div>
  );
};

/** 음성 댓글 재생. 길이는 서버가 준 값을 쓴다. 크롬이 녹음한 WebM은 파일에 길이가 없어서 audio.duration이 Infinity다 */
export const VoicePlayer = ({
  url,
  durationMs,
  wave,
  color = "var(--color-ink)",
  label = "음성 댓글",
  className,
  playSignal,
  onPlay,
  onEnded,
}: {
  /** 녹음 파일의 주소를 아직 만들지 못했으면 undefined다. 그동안은 재생할 수 없다 */
  url: string | undefined;
  durationMs: number;
  /** encodeWave로 묶은 파형 */
  wave?: string;
  color?: string;
  /** 스크린 리더가 부르는 이름 */
  label?: string;
  className?: string;
  /** 값이 바뀔 때마다 처음부터 재생한다. 모아 듣기에서 앞 녹음이 끝나면 다음 녹음을 이어 튼다 */
  playSignal?: number;
  onPlay?: () => void;
  onEnded?: () => void;
}) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [positionMs, setPositionMs] = useState(0);
  // 재생 줄을 끄는 동안 손가락이 가리키는 위치
  const [scrubMs, setScrubMs] = useState<number>();
  // 파일을 읽기 전에 옮긴 위치. iOS는 재생을 누를 때까지 파일을 읽지 않기도 해서, 읽고 난 뒤에 맞춘다.
  const pendingSeekMsRef = useRef<number>(undefined);
  const [error, setError] = useState<string>();
  const shownMs = scrubMs ?? positionMs;
  const levels = useMemo(() => decodeWave(wave), [wave]);
  useEffect(() => {
    const audio = audioRef.current;
    if (playSignal === undefined || !audio) return;
    if (audio.readyState > 0) audio.currentTime = 0;
    setError(undefined);
    playExclusively(audio).catch(() => setError("이 기기에서 재생할 수 없어요"));
  }, [playSignal]);

  const seek = (ratio: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    haptic("selection");
    const targetMs = Math.min(ratio * durationMs, Math.max(0, durationMs - SEEK_END_MARGIN_MS));
    setPositionMs(targetMs);
    if (audio.readyState === 0) pendingSeekMsRef.current = targetMs;
    else audio.currentTime = targetMs / 1000;
  };

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    haptic("light");
    if (!audio.paused) {
      audio.pause();
      return;
    }
    setError(undefined);
    playExclusively(audio).catch(() => setError("이 기기에서 재생할 수 없어요"));
  };

  return (
    <div className={cx("flex min-w-0 items-center gap-2", className)}>
      <audio
        ref={audioRef}
        src={url}
        preload="metadata"
        onPlay={() => {
          setIsPlaying(true);
          onPlay?.();
        }}
        onPause={() => setIsPlaying(false)}
        onEnded={event => {
          setIsPlaying(false);
          setPositionMs(0);
          // iOS 웹뷰에서 녹음 직후 미리 듣기를 몇 번 반복하면 앞부분만 나오고 끊겨서, 메모리의 녹음본은 끝날 때마다 다시 읽는다.
          if (url?.startsWith("blob:")) event.currentTarget.load();
          onEnded?.();
        }}
        onLoadedMetadata={event => {
          const pendingMs = pendingSeekMsRef.current;
          if (pendingMs === undefined) return;
          pendingSeekMsRef.current = undefined;
          event.currentTarget.currentTime = pendingMs / 1000;
        }}
        onTimeUpdate={event => {
          if (pendingSeekMsRef.current === undefined) setPositionMs(event.currentTarget.currentTime * 1000);
        }}
        onError={() => setError("이 기기에서 재생할 수 없어요")}
      />
      <button
        type="button"
        aria-label={isPlaying ? `${label} 멈추기` : `${label} 듣기`}
        onClick={toggle}
        // 버튼은 작게 그리고 누르는 자리만 바깥으로 넓힌다.
        className="relative flex size-7 shrink-0 items-center justify-center rounded-full text-paper after:absolute after:-inset-1.5 after:content-[''] active:opacity-60"
        style={{ backgroundColor: color }}
      >
        {isPlaying ? <PauseIcon /> : <PlayIcon />}
      </button>
      {error ? (
        <span className="text-[0.8rem] text-thread">{error}</span>
      ) : (
        <>
          <WaveTrack
            wave={levels}
            progress={Math.min(1, shownMs / Math.max(durationMs, 1))}
            durationMs={durationMs}
            color={color}
            onScrub={ratio => setScrubMs(ratio === undefined ? undefined : ratio * durationMs)}
            onSeek={seek}
          />
          {/* 숫자마다 폭이 다른 글꼴이라 폭을 고정한다. 안 그러면 재생 중에 파형 폭이 흔들려 막대 수가 바뀐다. */}
          <span className="w-8 shrink-0 text-[0.75rem] text-muted tabular-nums">
            {scrubMs !== undefined || isPlaying || positionMs > 0 ? formatVoiceDuration(shownMs) : formatVoiceDuration(durationMs)}
          </span>
        </>
      )}
    </div>
  );
};

type TComposerState = { kind: "starting" } | { kind: "recording"; startedAt: number } | { kind: "denied" } | { kind: "failed"; message: string };

/** 녹음하는 중이거나 보내지 않은 녹음이 있는 줄이 지금 보이는지. 다른 칸이나 다른 화면에 가려진 것은 세지 않는다 */
export const isUnsentVoiceShown = () => [...document.querySelectorAll("[data-unsent-voice]")].some(element => element.getClientRects().length > 0);

const ROUND_BUTTON = cx("flex size-9 shrink-0 items-center justify-center rounded-full active:opacity-60", TAP_AREA_Y);

// 가장 넓은 녹음 줄도 채울 만큼 받는다. 넘치는 옛 막대는 왼쪽에서 잘린다.
const LIVE_BAR_COUNT = 80;

/** 녹음 중 흐르는 음량 막대. 가장 최근 소리가 오른쪽 끝이다 */
const LiveBars = ({ bars }: { bars: number[] }) => (
  <span aria-hidden className="flex h-5 min-w-0 flex-1 items-center justify-end gap-[2px] overflow-hidden">
    {bars.map((level, index) => (
      <span key={index} className="w-[2px] shrink-0 rounded-full bg-thread" style={{ height: `${Math.max(BAR_MIN, level) * 100}%` }} />
    ))}
  </span>
);

interface IVoiceComposerProps {
  /** 보내지 않은 녹음을 두는 자리(unsentVoiceKey) */
  draftKey: string;
  /** 스크린 리더가 부르는 이름 */
  label?: string;
  onCancel: () => void;
  onSend: (recording: IRecording) => Promise<void>;
}

/**
 * 댓글 입력칸 자리에 뜨는 녹음 줄. 뜨자마자 녹음을 시작하고, 멈추면 들어 본 뒤 보내거나 다시 녹음한다.
 * 보내지 않은 녹음이 남아 있으면 그 녹음부터 보여 준다. 보내거나 그만둘 때까지 draftKey에 그대로 있다.
 * onSend가 reject하면 녹음을 그대로 두어 다시 보낼 수 있다.
 */
export const VoiceComposer = ({ draftKey, label = "음성 댓글", onCancel, onSend }: IVoiceComposerProps) => {
  const unsent = useUnsentVoice(draftKey);
  const [state, setState] = useState<TComposerState>({ kind: "starting" });
  const isRecording = !unsent && state.kind === "recording";
  // 다시 녹음할 때마다 올려서 녹음을 새로 시작한다.
  const [attempt, setAttempt] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [bars, setBars] = useState<number[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string>();
  const sessionRef = useRef<Awaited<ReturnType<typeof startRecording>>>(undefined);
  const stopRef = useRef<(options?: { isLeaving: boolean }) => void>(() => undefined);
  const isCancelledRef = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const toast = useToast();

  useEffect(() => {
    if (readUnsentVoice(draftKey)) return;
    let cancelled = false;
    startRecording(() => stopRef.current())
      .then(session => {
        if (cancelled) {
          session.cancel();
          return;
        }
        sessionRef.current = session;
        haptic("medium");
        setState({ kind: "recording", startedAt: session.startedAt });
      })
      .catch(reason => {
        if (cancelled) return;
        haptic("error");
        setState(
          reason instanceof VoicePermissionError
            ? { kind: "denied" }
            : {
                kind: "failed",
                message: errorText(reason),
              },
        );
      });
    return () => {
      cancelled = true;
      stopRef.current({ isLeaving: true });
    };
  }, [attempt]);

  // 다른 칸이나 다른 화면으로 옮겨서 이 줄이 가려지면 멈춘다. 그대로 두면 녹음하고 있다는 표시 없이 이어진다.
  useEffect(() => {
    const root = rootRef.current;
    if (!isRecording || !root) return;
    const observer = new ResizeObserver(() => {
      if (root.getClientRects().length === 0) stopRef.current({ isLeaving: true });
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, [isRecording]);

  useEffect(() => {
    if (!isRecording || state.kind !== "recording") return;
    const tick = () => {
      setElapsedMs(performance.now() - state.startedAt);
      setBars(sessionRef.current?.bars(LIVE_BAR_COUNT) ?? []);
    };
    tick();
    const timer = setInterval(tick, LIVE_BAR_MS);
    return () => clearInterval(timer);
  }, [state, isRecording]);

  const stop = ({ isLeaving } = { isLeaving: false }) => {
    const session = sessionRef.current;
    if (!session) return;
    sessionRef.current = undefined;
    session
      .stop()
      .then(recording => {
        // 멈추는 사이에 그만두기를 누른 녹음은 남기지 않는다.
        if (isCancelledRef.current) return;
        if (recording.durationMs < VOICE_MIN_MS || recording.blob.size === 0) {
          if (!isLeaving) haptic("warning");
          setState({ kind: "failed", message: "1초보다 길게 녹음해 주세요" });
          return;
        }
        keepUnsentVoice(draftKey, recording);
        if (isLeaving) toast("녹음을 멈추고 그대로 남겨 두었어요", "light");
        else haptic("light");
      })
      .catch(reason =>
        setState({
          kind: "failed",
          message: errorText(reason),
        }),
      );
  };
  stopRef.current = stop;

  const send = () => {
    if (!unsent || isSending) return;
    setIsSending(true);
    setError(undefined);
    onSend(unsent.recording)
      .then(() => dropUnsentVoice(draftKey))
      .catch(reason => {
        haptic("error");
        setError(errorText(reason));
      })
      .finally(() => setIsSending(false));
  };

  const retry = () => {
    dropUnsentVoice(draftKey);
    setError(undefined);
    setElapsedMs(0);
    setBars([]);
    setState({ kind: "starting" });
    setAttempt(count => count + 1);
  };

  const cancel = () => {
    isCancelledRef.current = true;
    sessionRef.current?.cancel();
    sessionRef.current = undefined;
    dropUnsentVoice(draftKey);
    onCancel();
  };

  const cancelButton = (
    <button type="button" aria-label="녹음 그만두기" onClick={cancel} disabled={isSending} className={cx(ROUND_BUTTON, "text-muted hover:bg-ink/5")}>
      <CloseIcon />
    </button>
  );

  return (
    <div ref={rootRef} data-unsent-voice={unsent || isRecording || state.kind === "starting" ? "" : undefined}>
      <div className="flex min-h-9 items-center gap-1.5">
        {cancelButton}
        {/* 보내기 버튼 옆에 두면 잘못 눌러 녹음을 날리기 쉬워서 그만두기 옆에 둔다. */}
        {unsent && (
          <button type="button" aria-label="다시 녹음" onClick={retry} disabled={isSending} className={cx(ROUND_BUTTON, "text-muted hover:bg-ink/5")}>
            <MicIcon />
          </button>
        )}
        <div
          className={cx(
            "flex min-h-9 min-w-0 flex-1 items-center rounded-[1.125rem] border border-line bg-card/70",
            // 미리 듣기는 둥근 재생 버튼이 줄 끝의 둥근 모서리에 맞게 왼쪽 여백을 줄인다.
            unsent ? "pr-3 pl-1" : "px-3",
          )}
        >
          {!unsent && state.kind === "starting" && <span className="text-[0.85rem] text-muted">마이크를 여는 중</span>}
          {isRecording && (
            <span className="flex w-full items-center gap-2 text-[0.85rem]" role="timer" aria-live="off">
              <span className="size-2 shrink-0 animate-pulse rounded-full bg-thread" aria-hidden />
              <span className="shrink-0 tabular-nums">{formatVoiceDuration(elapsedMs)}</span>
              <span className="shrink-0 text-muted">/ {formatVoiceDuration(VOICE_MAX_MS)}</span>
              {bars.length > 0 && <LiveBars bars={bars} />}
            </span>
          )}
          {unsent && (
            <VoicePlayer url={unsent.url} durationMs={unsent.recording.durationMs} wave={unsent.recording.wave} label={label} className="w-full py-0.5" />
          )}
          {state.kind === "denied" && <span className="text-[0.85rem] text-thread">마이크 권한을 허용해야 녹음할 수 있어요</span>}
          {state.kind === "failed" && <span className="text-[0.85rem] text-thread">{state.message}</span>}
        </div>
        {isRecording && (
          <button type="button" aria-label="녹음 멈추기" onClick={() => stop()} className={cx(ROUND_BUTTON, "bg-thread text-paper")}>
            <span className="size-3 rounded-[3px] bg-current" aria-hidden />
          </button>
        )}
        {unsent && (
          <button
            type="button"
            aria-label={`${label} 보내기`}
            onClick={send}
            disabled={isSending}
            className={cx(ROUND_BUTTON, "bg-ink text-paper", INK_BUTTON_OFF)}
          >
            <SendIcon />
          </button>
        )}
        {state.kind === "failed" && (
          <button type="button" aria-label="다시 녹음" onClick={retry} className={cx(ROUND_BUTTON, "bg-ink text-paper")}>
            <MicIcon />
          </button>
        )}
        {state.kind === "denied" && HAS_NATIVE_BRIDGE && (
          <button type="button" onClick={() => void nativeApp.openSettings("app")} className="shrink-0 px-2 text-[0.85rem] font-bold active:opacity-60">
            설정 열기
          </button>
        )}
      </div>
      {error && <p className="mt-1 text-[0.85rem] text-thread">{error}</p>}
    </div>
  );
};

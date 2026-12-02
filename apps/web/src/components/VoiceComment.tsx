import { useEffect, useRef, useState } from "react";
import { haptic } from "../haptics";
import { nativeApp } from "../nativeApp";
import { HAS_NATIVE_BRIDGE } from "../shell";
import { formatVoiceDuration, playExclusively, startRecording, VOICE_MAX_MS, VOICE_MIN_MS, VoicePermissionError, type IRecording } from "../voice";
import { CloseIcon, cx } from "./ui";

export const MicIcon = ({ className = "size-[18px]" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
  </svg>
);

const PlayIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="size-4" aria-hidden>
    <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
  </svg>
);

const PauseIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="size-4" aria-hidden>
    <rect x="6.5" y="5" width="4" height="14" rx="1" />
    <rect x="13.5" y="5" width="4" height="14" rx="1" />
  </svg>
);

const SendIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </svg>
);

/** 음성 댓글 재생. 길이는 서버가 준 값을 쓴다. 크롬이 녹음한 WebM은 파일에 길이가 없어서 audio.duration이 Infinity다 */
export const VoicePlayer = ({ url, durationMs, color, className }: { url: string; durationMs: number; color?: string; className?: string }) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [positionMs, setPositionMs] = useState(0);
  const [error, setError] = useState<string>();
  const progress = Math.min(1, positionMs / Math.max(durationMs, 1));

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
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setPositionMs(0);
        }}
        onTimeUpdate={event => setPositionMs(event.currentTarget.currentTime * 1000)}
        onError={() => setError("이 기기에서 재생할 수 없어요")}
      />
      <button
        type="button"
        aria-label={isPlaying ? "음성 댓글 멈추기" : "음성 댓글 듣기"}
        onClick={toggle}
        className="flex size-8 shrink-0 items-center justify-center rounded-full text-paper active:opacity-60"
        style={{ backgroundColor: color ?? "var(--color-ink)" }}
      >
        {isPlaying ? <PauseIcon /> : <PlayIcon />}
      </button>
      {error ? (
        <span className="text-[0.8rem] text-thread">{error}</span>
      ) : (
        <>
          <span className="relative h-1 min-w-12 flex-1 overflow-hidden rounded-full bg-ink/10" aria-hidden>
            <span className="absolute inset-y-0 left-0 rounded-full bg-ink/50" style={{ width: `${progress * 100}%` }} />
          </span>
          <span className="shrink-0 text-[0.75rem] text-muted tabular-nums">
            {isPlaying || positionMs > 0 ? formatVoiceDuration(positionMs) : formatVoiceDuration(durationMs)}
          </span>
        </>
      )}
    </div>
  );
};

type TComposerState =
  | { kind: "starting" }
  | { kind: "recording"; startedAt: number }
  | { kind: "recorded"; recording: IRecording; url: string }
  | { kind: "denied" }
  | { kind: "failed"; message: string };

const ROUND_BUTTON = "flex size-9 shrink-0 items-center justify-center rounded-full active:opacity-60";

/**
 * 댓글 입력칸 자리에 뜨는 녹음 줄. 뜨자마자 녹음을 시작하고, 멈추면 들어 본 뒤 보내거나 다시 녹음한다.
 * onSend가 reject하면 녹음을 그대로 두어 다시 보낼 수 있다.
 */
export const VoiceComposer = ({ onCancel, onSend }: { onCancel: () => void; onSend: (recording: IRecording) => Promise<void> }) => {
  const [state, setState] = useState<TComposerState>({ kind: "starting" });
  // 다시 녹음할 때마다 올려서 녹음을 새로 시작한다.
  const [attempt, setAttempt] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string>();
  const sessionRef = useRef<Awaited<ReturnType<typeof startRecording>>>(undefined);
  const stopRef = useRef<() => void>(() => undefined);

  useEffect(() => {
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
                message: reason instanceof Error ? reason.message : String(reason),
              },
        );
      });
    return () => {
      cancelled = true;
      sessionRef.current?.cancel();
      sessionRef.current = undefined;
    };
  }, [attempt]);

  useEffect(() => {
    if (state.kind !== "recording") return;
    const tick = () => setElapsedMs(performance.now() - state.startedAt);
    tick();
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [state]);

  useEffect(() => {
    if (state.kind !== "recorded") return;
    return () => URL.revokeObjectURL(state.url);
  }, [state]);

  const stop = () => {
    const session = sessionRef.current;
    if (!session) return;
    sessionRef.current = undefined;
    session
      .stop()
      .then(recording => {
        if (recording.durationMs < VOICE_MIN_MS || recording.blob.size === 0) {
          haptic("warning");
          setState({ kind: "failed", message: "1초보다 길게 녹음해 주세요" });
          return;
        }
        haptic("light");
        setState({
          kind: "recorded",
          recording,
          url: URL.createObjectURL(recording.blob),
        });
      })
      .catch(reason =>
        setState({
          kind: "failed",
          message: reason instanceof Error ? reason.message : String(reason),
        }),
      );
  };
  stopRef.current = stop;

  const send = () => {
    if (state.kind !== "recorded" || isSending) return;
    setIsSending(true);
    setError(undefined);
    onSend(state.recording)
      .catch(reason => {
        haptic("error");
        setError(reason instanceof Error ? reason.message : String(reason));
      })
      .finally(() => setIsSending(false));
  };

  const retry = () => {
    setError(undefined);
    setElapsedMs(0);
    setState({ kind: "starting" });
    setAttempt(count => count + 1);
  };

  const cancelButton = (
    <button type="button" aria-label="녹음 그만두기" onClick={onCancel} disabled={isSending} className={cx(ROUND_BUTTON, "text-muted hover:bg-ink/5")}>
      <CloseIcon />
    </button>
  );

  return (
    <div>
      <div className="flex min-h-9 items-center gap-1.5">
        {cancelButton}
        {/* 보내기 버튼 옆에 두면 잘못 눌러 녹음을 날리기 쉬워서 그만두기 옆에 둔다. */}
        {state.kind === "recorded" && (
          <button type="button" aria-label="다시 녹음" onClick={retry} disabled={isSending} className={cx(ROUND_BUTTON, "text-muted hover:bg-ink/5")}>
            <MicIcon />
          </button>
        )}
        <div className="flex min-h-9 min-w-0 flex-1 items-center rounded-[1.125rem] border border-line bg-paper/60 px-3">
          {state.kind === "starting" && <span className="text-[0.85rem] text-muted">마이크를 여는 중</span>}
          {state.kind === "recording" && (
            <span className="flex w-full items-center gap-2 text-[0.85rem]" role="timer" aria-live="off">
              <span className="size-2 shrink-0 animate-pulse rounded-full bg-thread" aria-hidden />
              <span className="tabular-nums">{formatVoiceDuration(elapsedMs)}</span>
              <span className="text-muted">/ {formatVoiceDuration(VOICE_MAX_MS)}</span>
            </span>
          )}
          {state.kind === "recorded" && <VoicePlayer url={state.url} durationMs={state.recording.durationMs} className="w-full py-0.5" />}
          {state.kind === "denied" && <span className="text-[0.85rem] text-thread">마이크 권한을 허용해야 녹음할 수 있어요</span>}
          {state.kind === "failed" && <span className="text-[0.85rem] text-thread">{state.message}</span>}
        </div>
        {state.kind === "recording" && (
          <button type="button" aria-label="녹음 멈추기" onClick={stop} className={cx(ROUND_BUTTON, "bg-thread text-paper")}>
            <span className="size-3 rounded-[3px] bg-current" aria-hidden />
          </button>
        )}
        {state.kind === "recorded" && (
          <button
            type="button"
            aria-label="음성 댓글 보내기"
            onClick={send}
            disabled={isSending}
            className={cx(ROUND_BUTTON, "bg-ink text-paper disabled:bg-ink/20")}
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

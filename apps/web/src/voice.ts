// 서버 voiceMaxMs(61초)보다 조금 짧게 끊는다.
export const VOICE_MAX_MS = 60_000;
export const VOICE_MIN_MS = 1_000;

/** iOS 14.3 아래 웹뷰나 아주 오래된 브라우저에는 녹음 API가 없어서 마이크 버튼을 숨긴다 */
export const CAN_RECORD_VOICE = typeof MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);

// 서버는 MP4(AAC)와 WebM(Opus)만 받는다. iOS는 WebM을 재생하지 못할 수 있어서 MP4를 먼저 고른다.
const MIME_CANDIDATES = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"];

export const pickVoiceMimeType = (isSupported: (type: string) => boolean) => MIME_CANDIDATES.find(isSupported);

/** 0:07, 1:00처럼 분:초로 쓴다. 0.5초는 1초로 올린다 */
export const formatVoiceDuration = (ms: number) => {
  const seconds = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

type TAudioSession = "auto" | "playback" | "play-and-record";

/**
 * Safari 16.4부터 있는 Audio Session API. 기본값(auto)이면 iOS 무음 모드에서 소리가 안 나고,
 * 녹음 뒤에는 통화 스피커로 작게 나온다. 다른 브라우저에는 없어서 아무것도 하지 않는다.
 */
export const setAudioSession = (type: TAudioSession) => {
  const session = (navigator as { audioSession?: { type: TAudioSession } }).audioSession;
  if (session) session.type = type;
};

export interface IRecording {
  blob: Blob;
  durationMs: number;
}

export class VoicePermissionError extends Error {}

// 소리는 한 번에 하나만 다룬다. 녹음과 재생이 겹치면 스피커 소리가 녹음에 섞인다.
// 녹음을 시작하면 재생과 앞선 녹음을 멈추고, 재생을 시작하면 녹음을 멈춘다.
let playing: HTMLAudioElement | undefined;
let recording: { requestStop: () => void } | undefined;

const silenceOthers = () => {
  playing?.pause();
  recording?.requestStop();
};

/**
 * 녹음 하나. 마이크를 열고 stop이 녹음 결과를 돌려준다. cancel은 결과 없이 마이크를 닫는다.
 * requestStop은 60초가 찼거나 다른 소리를 틀어서 화면이 stop을 불러야 할 때 부른다.
 */
export const startRecording = async (requestStop: () => void) => {
  silenceOthers();
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
  } catch (reason) {
    if (reason instanceof DOMException && (reason.name === "NotAllowedError" || reason.name === "SecurityError")) throw new VoicePermissionError();
    throw new Error("마이크를 열지 못했어요");
  }
  // 권한을 묻는 동안 시작한 재생과 녹음도 멈춘다.
  silenceOthers();
  setAudioSession("play-and-record");
  const mimeType = pickVoiceMimeType(type => MediaRecorder.isTypeSupported(type));
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 64_000 } : undefined);
  const chunks: Blob[] = [];
  recorder.addEventListener("dataavailable", event => {
    if (event.data.size > 0) chunks.push(event.data);
  });
  const startedAt = performance.now();
  recorder.start(1000);
  const self = { requestStop };
  recording = self;
  const timer = setTimeout(requestStop, VOICE_MAX_MS);

  const close = () => {
    clearTimeout(timer);
    stream.getTracks().forEach(track => track.stop());
    // 다음 녹음이 이미 마이크를 잡았으면 오디오 세션을 재생용으로 돌리지 않는다.
    if (recording !== self) return;
    recording = undefined;
    setAudioSession("playback");
  };
  const stop = () =>
    new Promise<IRecording>((resolve, reject) => {
      if (recorder.state === "inactive") {
        reject(new Error("녹음이 이미 끝났어요"));
        return;
      }
      const durationMs = Math.min(performance.now() - startedAt, VOICE_MAX_MS);
      recorder.addEventListener(
        "stop",
        () => {
          close();
          resolve({
            blob: new Blob(chunks, {
              type: recorder.mimeType || mimeType || "audio/mp4",
            }),
            durationMs: Math.round(durationMs),
          });
        },
        { once: true },
      );
      recorder.stop();
    });
  const cancel = () => {
    if (recorder.state !== "inactive") recorder.stop();
    close();
  };
  return { startedAt, stop, cancel };
};

/** 다른 재생과 녹음을 멈추고 튼다. 멈춘 녹음은 화면이 미리 듣기로 넘긴다 */
export const playExclusively = async (audio: HTMLAudioElement) => {
  recording?.requestStop();
  if (playing && playing !== audio) playing.pause();
  playing = audio;
  setAudioSession("playback");
  await audio.play();
};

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

// 서버 voiceWaveMaxBars와 맞춘다.
export const VOICE_WAVE_BARS = 64;
/** 녹음 중 화면에 흐르는 막대 하나가 맡는 시간 */
export const LIVE_BAR_MS = 100;
const LEVEL_INTERVAL_MS = 30;
// 가장 큰 소리가 이보다 작은 녹음은 꽉 차게 키우지 않는다. 잡음만 든 녹음이 큰 소리처럼 보이지 않게 한다.
const WAVE_MIN_TOP = 0.2;

export interface ILevelSample {
  /** 녹음을 시작한 뒤로 흐른 시간 */
  atMs: number;
  /** 막대 높이. 0~1 */
  level: number;
}

/** 음량(RMS, 0~1)을 막대 높이로 바꾼다. 말소리는 RMS가 0.1 안팎이라 그대로 쓰면 막대가 바닥에 붙는다 */
export const levelOf = (rms: number) => Math.min(1, Math.sqrt(rms * 4));

// 탭이 가려져 타이머가 느려지면 못 잰 구간이 생긴다. 그 구간은 앞의 값을 잇는다.
const fillGaps = (values: (number | undefined)[]) => {
  let previous = values.find(value => value !== undefined) ?? 0;
  return values.map(value => (previous = value ?? previous));
};

/** 녹음 중 화면에 흐르는 막대. LIVE_BAR_MS에 하나씩이고 가장 최근 것이 끝에 온다 */
export const liveBars = (samples: ILevelSample[], count: number) => {
  const last = samples.at(-1);
  if (!last || count <= 0) return [];
  const end = Math.floor(last.atMs / LIVE_BAR_MS);
  const start = Math.max(0, end - count + 1);
  const bars = new Array<number | undefined>(end - start + 1).fill(undefined);
  for (const sample of samples) {
    const index = Math.floor(sample.atMs / LIVE_BAR_MS) - start;
    if (index >= 0) bars[index] = Math.max(bars[index] ?? 0, sample.level);
  }
  return fillGaps(bars);
};

/** 녹음 전체를 막대 size개로 줄인 파형. 한 칸이 0~255이고, 가장 큰 소리가 255가 되게 키운다 */
export const buildWave = (samples: ILevelSample[], durationMs: number, size = VOICE_WAVE_BARS) => {
  if (samples.length === 0 || durationMs <= 0) return undefined;
  const buckets = new Array<number | undefined>(size).fill(undefined);
  for (const sample of samples) {
    const index = Math.min(size - 1, Math.max(0, Math.floor((sample.atMs / durationMs) * size)));
    buckets[index] = Math.max(buckets[index] ?? 0, sample.level);
  }
  const levels = fillGaps(buckets);
  const top = Math.max(WAVE_MIN_TOP, ...levels);
  return levels.map(level => Math.round((level / top) * 255));
};

/** 저장한 파형을 화면에 그릴 막대 수에 맞춘다. 줄일 때는 구간에서 가장 큰 값을 쓴다 */
export const resampleWave = (wave: number[], count: number) =>
  Array.from({ length: wave.length > 0 ? Math.max(0, count) : 0 }, (_, index) => {
    const from = Math.floor((index * wave.length) / count);
    const to = Math.max(from + 1, Math.floor(((index + 1) * wave.length) / count));
    return Math.max(...wave.slice(from, to));
  });

export const encodeWave = (wave: number[]) => btoa(String.fromCharCode(...wave));

/** 서버가 준 base64 파형을 0~255 배열로 푼다. 파형 없이 올린 녹음이거나 풀 수 없으면 undefined다 */
export const decodeWave = (encoded: string | undefined) => {
  if (!encoded) return undefined;
  try {
    return Array.from(atob(encoded), char => char.charCodeAt(0));
  } catch {
    return undefined;
  }
};

/**
 * 마이크 음량을 재서 samples에 쌓는다. 분석 노드는 스피커에 잇지 않아서 소리는 나지 않는다.
 * AudioContext가 없거나 돌지 않는 기기에서는 samples가 비어 있고, 녹음은 파형 없이 그대로 된다.
 */
const openMeter = (stream: MediaStream, startedAt: number) => {
  const samples: ILevelSample[] = [];
  const unavailable = { samples, close: () => undefined };
  if (typeof AudioContext === "undefined") return unavailable;
  let context: AudioContext;
  try {
    context = new AudioContext();
  } catch {
    return unavailable;
  }
  const closeContext = () => void context.close().catch(() => undefined);
  try {
    const analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    const source = context.createMediaStreamSource(stream);
    source.connect(analyser);
    const buffer = new Uint8Array(analyser.fftSize);
    const timer = setInterval(() => {
      if (context.state !== "running") return;
      analyser.getByteTimeDomainData(buffer);
      let sum = 0;
      for (const value of buffer) sum += (value - 128) ** 2;
      samples.push({ atMs: performance.now() - startedAt, level: levelOf(Math.sqrt(sum / buffer.length) / 128) });
    }, LEVEL_INTERVAL_MS);
    void context.resume().catch(() => undefined);
    return {
      samples,
      close: () => {
        clearInterval(timer);
        source.disconnect();
        closeContext();
      },
    };
  } catch {
    // 마이크와 스피커의 샘플레이트가 다르면 소스 노드를 만들지 못하는 브라우저가 있다.
    closeContext();
    return unavailable;
  }
};

export interface IRecording {
  blob: Blob;
  durationMs: number;
  /** encodeWave로 묶은 파형. 음량을 못 잰 기기에서는 없다 */
  wave?: string;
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
 * bars는 화면에 흐르는 음량 막대이고, 음량을 못 재는 기기에서는 비어 있다.
 * requestStop은 60초가 찼거나 다른 소리를 틀어서 화면이 stop을 불러야 할 때 부른다.
 */
export const startRecording = async (requestStop: () => void) => {
  silenceOthers();
  // 재생하면서 playback으로 바꿔 둔 세션에서는 Safari가 마이크를 열지 않는다(InvalidStateError).
  setAudioSession("play-and-record");
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
  } catch (reason) {
    if (!recording) setAudioSession("playback");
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
  // 조각으로 나눠 받으면 Safari가 시간 정보가 어긋난 MP4를 만들어서, 미리 듣기를 반복하면 앞부분만 나오고 끊긴다(추정). 녹음이 60초까지라 한 덩어리로 받는다.
  recorder.start();
  const self = { requestStop };
  recording = self;
  const timer = setTimeout(requestStop, VOICE_MAX_MS);
  const meter = openMeter(stream, startedAt);

  const close = () => {
    clearTimeout(timer);
    meter.close();
    stream.getTracks().forEach(track => track.stop());
    // 다음 녹음이 이미 마이크를 잡았으면 오디오 세션을 재생용으로 돌리지 않는다.
    if (recording !== self) return;
    recording = undefined;
    setAudioSession("playback");
  };
  const stop = () =>
    new Promise<IRecording>((resolve, reject) => {
      if (recorder.state === "inactive") {
        // 녹음기가 스스로 멈췄어도 마이크와 음량 측정은 열려 있어서 닫는다.
        close();
        reject(new Error("녹음이 이미 끝났어요"));
        return;
      }
      const durationMs = Math.min(performance.now() - startedAt, VOICE_MAX_MS);
      recorder.addEventListener(
        "stop",
        () => {
          close();
          const wave = buildWave(meter.samples, durationMs);
          resolve({
            blob: new Blob(chunks, {
              type: recorder.mimeType || mimeType || "audio/mp4",
            }),
            durationMs: Math.round(durationMs),
            wave: wave && encodeWave(wave),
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
  return { startedAt, stop, cancel, bars: (count: number) => liveBars(meter.samples, count) };
};

/** 다른 재생과 녹음을 멈추고 튼다. 멈춘 녹음은 화면이 미리 듣기로 넘긴다 */
export const playExclusively = async (audio: HTMLAudioElement) => {
  recording?.requestStop();
  if (playing && playing !== audio) playing.pause();
  playing = audio;
  setAudioSession("playback");
  await audio.play();
};

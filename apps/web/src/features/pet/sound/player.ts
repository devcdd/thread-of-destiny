import { audioSessionType, setAudioSession, type TAudioSession } from "@/shared/lib/audioSession";
import { renderSound, type TSound } from "./recipes";

/** 간격을 따로 정하지 않으면 같은 소리를 이보다 촘촘히 겹쳐 틀지 않는다 */
const MIN_GAP_MS = 60;
/** 함께 울리는 수. 넘으면 먼저 튼 것을 줄여 끈다 */
const MAX_VOICES = 3;
/** 오디오가 켜지기를 기다리다 이보다 늦으면 틀지 않는다. 손과 어긋난 소리는 고장처럼 들린다 */
const STALE_MS = 350;
/** 소리가 없는 채로 이만큼 지나면 오디오를 재워서 배터리를 아낀다 */
const IDLE_MS = 20_000;
const FADE_SECONDS = 0.03;
/** 화면이 들어오는 움직임이 끝난 뒤에 오디오를 열어 둔다. 여는 데 한두 프레임이 넘게 걸려서 첫 누름과 겹치면 반응이 늦는다 */
const OPEN_MS = 1500;

/** 이어서 누르면 한 음씩 올라간다. 다섯 음 음계라 어디서 멈춰도 어긋나 들리지 않는다 */
const STEPS = [0, 2, 4, 7, 9, 12];
const rateOf = (step: number) => 2 ** (STEPS[Math.min(step, STEPS.length - 1)]! / 12);
/** 이어서 누를수록 작아진다 */
const loudnessOf = (step: number) => Math.max(0.55, 1 - step * 0.09);

export interface ISoundDevice {
  createContext: () => AudioContext | undefined;
  isHidden: () => boolean;
  /** 화면이 가려지거나 다시 보일 때 부른다. 그만 듣는 함수를 돌려준다 */
  onVisibility: (listener: () => void) => () => void;
  now: () => number;
  session: { get: () => TAudioSession | undefined; set: (type: TAudioSession) => void };
}

export interface IPlayOptions {
  /** 본래 음량에 곱한다. 상대가 한 일처럼 작게 낼 때 1보다 작게 준다 */
  loudness?: number;
  /** 같은 소리를 이보다 촘촘히 틀지 않는다(ms) */
  gapMs?: number;
  /** 이만큼 뒤에 낸다(초). 그사이 소리를 끄거나 화면이 가려지면 나지 않는다 */
  delay?: number;
}

interface IVoice {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

const ignoreFailure = (promise: Promise<unknown>) => void promise.catch(() => undefined);

/** 효과음을 트는 곳. setAllowed(true)를 부르기 전에는 오디오를 열지도 않는다 */
export const createSoundPlayer = (device: ISoundDevice) => {
  let isAllowed = false;
  let context: AudioContext | undefined;
  /** 오디오를 열기 전의 세션 종류. 녹음과 재생이 쓰던 값이라 닫을 때 되돌린다 */
  let sessionBefore: TAudioSession | undefined;
  let stopWatching: (() => void) | undefined;
  let openTimer: ReturnType<typeof setTimeout> | undefined;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  let voices: IVoice[] = [];
  const lastAt = new Map<TSound, number>();
  const buffers = new Map<TSound, AudioBuffer>();

  const rest = () => {
    clearTimeout(idleTimer);
    if (context?.state === "running") ignoreFailure(context.suspend());
  };

  /** 화면이 가려지면 나던 소리도 버린다. 재우기만 하면 돌아왔을 때 남은 뒷부분이 울린다 */
  const hush = () => {
    for (const { source } of voices) source.stop();
    voices = [];
    rest();
  };

  const open = () => {
    if (context) return context;
    context = device.createContext();
    if (!context) return undefined;
    sessionBefore = device.session.get();
    device.session.set("ambient");
    return context;
  };

  const close = () => {
    clearTimeout(openTimer);
    clearTimeout(idleTimer);
    voices = [];
    buffers.clear();
    lastAt.clear();
    if (!context) return;
    ignoreFailure(context.close());
    context = undefined;
    // 그사이 녹음이나 재생이 바꿔 갔으면 그쪽 것이다.
    if (sessionBefore && device.session.get() === "ambient") device.session.set(sessionBefore);
  };

  const bufferOf = (sound: TSound, on: AudioContext) => {
    const made = buffers.get(sound);
    if (made) return made;
    const wave = renderSound(sound, on.sampleRate);
    const buffer = on.createBuffer(1, wave.length, on.sampleRate);
    buffer.copyToChannel(wave, 0);
    buffers.set(sound, buffer);
    return buffer;
  };

  const start = (sound: TSound, step: number, { loudness = 1, delay = 0 }: IPlayOptions, on: AudioContext) => {
    const oldest = voices.length >= MAX_VOICES ? voices.shift() : undefined;
    if (oldest) {
      oldest.gain.gain.setTargetAtTime(0, on.currentTime, FADE_SECONDS / 3);
      oldest.source.stop(on.currentTime + FADE_SECONDS);
    }
    const source = on.createBufferSource();
    source.buffer = bufferOf(sound, on);
    source.playbackRate.value = rateOf(step);
    const gain = on.createGain();
    gain.gain.value = loudnessOf(step) * loudness;
    source.connect(gain).connect(on.destination);
    const voice = { source, gain };
    voices.push(voice);
    source.onended = () => {
      voices = voices.filter(each => each !== voice);
    };
    source.start(on.currentTime + delay);
    clearTimeout(idleTimer);
    idleTimer = setTimeout(rest, IDLE_MS);
  };

  return {
    /** 소리를 내도 되는지. 안 되면 나던 소리를 끊고 오디오를 닫는다 */
    setAllowed(next: boolean) {
      if (next === isAllowed) return;
      isAllowed = next;
      stopWatching?.();
      stopWatching = next ? device.onVisibility(() => device.isHidden() && hush()) : undefined;
      if (!next) return close();
      openTimer = setTimeout(() => !device.isHidden() && open(), OPEN_MS);
    },
    /** 재워 둔 오디오를 미리 깨운다. 손가락이 닿을 때 부르면 뗄 때 바로 소리가 난다. 아직 손짓을 받은 적 없는 화면에서는 손을 뗀 뒤에야 깨어난다 */
    wake() {
      if (isAllowed && context && context.state !== "running" && !device.isHidden()) ignoreFailure(context.resume());
    },
    /** step은 이어서 누른 횟수다. 0부터 센다 */
    play(sound: TSound, step = 0, options: IPlayOptions = {}) {
      if (!isAllowed || device.isHidden()) return;
      const at = device.now();
      if (at - (lastAt.get(sound) ?? -Infinity) < (options.gapMs ?? MIN_GAP_MS)) return;
      lastAt.set(sound, at);
      const on = open();
      if (!on) return;
      if (on.state === "running") return start(sound, step, options, on);
      ignoreFailure(
        on.resume().then(() => {
          if (context === on && !device.isHidden() && device.now() - at < STALE_MS) start(sound, step, options, on);
        }),
      );
    },
  };
};

export const petSound = createSoundPlayer({
  createContext: () => {
    try {
      return typeof AudioContext === "undefined" ? undefined : new AudioContext({ latencyHint: "interactive" });
    } catch {
      return undefined;
    }
  },
  isHidden: () => document.visibilityState === "hidden",
  onVisibility: listener => {
    document.addEventListener("visibilitychange", listener);
    return () => document.removeEventListener("visibilitychange", listener);
  },
  now: () => performance.now(),
  session: { get: audioSessionType, set: setAudioSession },
});

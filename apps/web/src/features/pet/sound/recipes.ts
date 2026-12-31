/** 연인 키우기의 효과음. 소리 파일을 두지 않고 셈해서 만든다. 만든 파형을 그대로 틀어서 길이와 음량을 테스트로 잴 수 있다 */
export type TSound = "tap" | "eat" | "cuddle" | "outing" | "lull" | "acquire" | "gift" | "levelUp" | "save";

interface INote {
  /** 시작하는 때(초) */
  at: number;
  seconds: number;
  hz: number;
  /** 끝날 때의 높이. 없으면 그대로다 */
  toHz?: number;
  gain?: number;
}

interface IPiece {
  seconds: number;
  /** 가장 큰 순간의 음량(0~1). 소리마다 이 값에 맞춰 키우거나 줄인다 */
  peak: number;
  add: (out: Float32Array, rate: number) => void;
}

const TAU = Math.PI * 2;
/** 갑자기 시작하거나 끊기면 틱 소리가 나서 양 끝을 이만큼 눕힌다(초) */
const EDGE = 0.004;

/** 배음 하나. times는 기본음의 몇 배 높이인지, decay는 길이에 견줘 얼마나 빨리 사그라드는지다 */
type TPartial = readonly [times: number, gain: number, decay: number];

/** 볼록한 물방울. 안아주기와 버튼에 쓴다 */
const BUBBLE: readonly TPartial[] = [
  [1, 1, 4],
  [2, 0.12, 7],
];
/** 나무 건반. 끝이 둥글고 금방 사그라든다 */
const WOOD: readonly TPartial[] = [
  [1, 1, 4.5],
  [3.93, 0.16, 14],
];
/** 작은 종. 무언가 얻었을 때만 쓴다 */
const BELL: readonly TPartial[] = [
  [1, 1, 4],
  [2, 0.3, 6],
  [3.01, 0.12, 9],
];

const playNote = (out: Float32Array, rate: number, partials: readonly TPartial[], { at, seconds, hz, toHz = hz, gain = 1 }: INote) => {
  const start = Math.round(at * rate);
  const count = Math.min(out.length - start, Math.round(seconds * rate));
  // 첫 소리는 버튼을 누른 자리에서 만들어서, 샘플마다 지수를 셈하지 않고 앞 값에 곱해 간다.
  const slide = (toHz / hz) ** (1 / count);
  for (const [times, level, decay] of partials) {
    const fade = Math.exp(-decay / count);
    let phase = 0;
    let step = (TAU * hz * times) / rate;
    let loudness = level * gain;
    for (let i = 0; i < count; i++) {
      phase += step;
      step *= slide;
      out[start + i] = out[start + i]! + Math.sin(phase) * loudness * Math.min(1, i / (EDGE * rate), (count - i) / (EDGE * rate));
      loudness *= fade;
    }
  }
};

/** 한 입 베어 무는 바삭한 소리. 높은 쪽을 깎은 잡음이고, 만들 때마다 같게 난수를 스스로 셈한다 */
const playBite = (out: Float32Array, rate: number, at: number, gain: number) => {
  const start = Math.round(at * rate);
  const count = Math.round(0.055 * rate);
  const smooth = 1 - Math.exp((-TAU * 1500) / rate);
  let seed = 7 + start;
  let low = 0;
  for (let i = 0; i < count && start + i < out.length; i++) {
    seed = (seed * 16807) % 2147483647;
    low += (seed / 1073741823.5 - 1 - low) * smooth;
    const edge = Math.min(1, i / (EDGE * rate), (count - i) / (EDGE * rate));
    out[start + i] = out[start + i]! + low * gain * edge * Math.exp((-4 * i) / count);
  }
};

const melody = (partials: readonly TPartial[], notes: INote[]) => (out: Float32Array, rate: number) => notes.forEach(note => playNote(out, rate, partials, note));

const [G4, C5, E5, G5, B5, C6, E6] = [392, 523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5] as const;

const PIECES: Record<TSound, IPiece> = {
  tap: { seconds: 0.07, peak: 0.08, add: melody(BUBBLE, [{ at: 0, seconds: 0.07, hz: 560, toHz: 400 }]) },
  eat: {
    seconds: 0.36,
    peak: 0.13,
    add: (out, rate) =>
      [0, 0.13, 0.26].forEach((at, i) => {
        playBite(out, rate, at, 1.6 - i * 0.25);
        playNote(out, rate, BUBBLE, { at, seconds: 0.08, hz: 330 - i * 20, toHz: 210, gain: 0.5 });
      }),
  },
  cuddle: { seconds: 0.17, peak: 0.13, add: melody(BUBBLE, [{ at: 0, seconds: 0.17, hz: 420, toHz: 640 }]) },
  outing: {
    seconds: 0.56,
    peak: 0.13,
    add: melody(WOOD, [
      { at: 0, seconds: 0.26, hz: C5 },
      { at: 0.1, seconds: 0.26, hz: E5 },
      { at: 0.2, seconds: 0.36, hz: G5 },
    ]),
  },
  lull: {
    seconds: 0.95,
    peak: 0.11,
    add: melody(WOOD, [
      { at: 0, seconds: 0.4, hz: E5 },
      { at: 0.2, seconds: 0.4, hz: C5 },
      { at: 0.4, seconds: 0.55, hz: G4 },
    ]),
  },
  acquire: {
    seconds: 0.5,
    peak: 0.14,
    add: melody(BELL, [
      { at: 0, seconds: 0.2, hz: B5, gain: 0.8 },
      { at: 0.08, seconds: 0.42, hz: E6 },
    ]),
  },
  gift: {
    seconds: 0.82,
    peak: 0.14,
    add: melody(BELL, [
      { at: 0, seconds: 0.3, hz: C5 },
      { at: 0.09, seconds: 0.3, hz: E5 },
      { at: 0.18, seconds: 0.3, hz: G5 },
      { at: 0.27, seconds: 0.55, hz: C6 },
    ]),
  },
  levelUp: {
    seconds: 1.2,
    peak: 0.17,
    add: melody(BELL, [
      { at: 0, seconds: 0.22, hz: G4 },
      { at: 0.12, seconds: 0.22, hz: C5 },
      { at: 0.24, seconds: 0.22, hz: E5 },
      { at: 0.36, seconds: 0.84, hz: G5 },
      { at: 0.36, seconds: 0.84, hz: C5, gain: 0.6 },
      { at: 0.5, seconds: 0.7, hz: C6, gain: 0.7 },
    ]),
  },
  save: {
    seconds: 0.36,
    peak: 0.12,
    add: melody(WOOD, [
      { at: 0, seconds: 0.2, hz: G4 },
      { at: 0.09, seconds: 0.27, hz: C5 },
    ]),
  },
};

export const SOUNDS = Object.keys(PIECES) as TSound[];

export const renderSound = (sound: TSound, rate: number): Float32Array<ArrayBuffer> => {
  const { seconds, peak, add } = PIECES[sound];
  const out = new Float32Array(Math.ceil(seconds * rate));
  add(out, rate);
  const top = out.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
  return out.map(value => (value / top) * peak);
};

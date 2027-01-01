/** 연인 키우기의 효과음. 소리 파일을 두지 않고 셈해서 만든다. 만든 파형을 그대로 틀어서 길이와 음량을 테스트로 잴 수 있다 */
export type TSound =
  | "tap"
  | "eat"
  | "cuddle"
  | "outing"
  | "lull"
  | "acquire"
  | "gift"
  | "levelUp"
  | "save"
  // 만나기와 방 꾸미기에서 쓴다. 어떤 일에 내는지는 meet/meetSound.ts에 있다.
  | "pop"
  | "splash"
  | "spark"
  | "bounce"
  | "twinkle"
  | "rustle"
  | "critter"
  | "strum"
  | "bell"
  | "clack"
  | "thud"
  | "whisk"
  | "depart"
  | "arrive"
  | "leave"
  | "call"
  | "invite"
  | "speak"
  | "smooch"
  | "clap"
  | "flip"
  | "match"
  | "miss"
  | "win"
  | "lose";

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
/** 작은 종. 무언가 얻거나 이겼을 때와, 초인종이나 종을 울릴 때만 쓴다 */
const BELL: readonly TPartial[] = [
  [1, 1, 4],
  [2, 0.3, 6],
  [3.01, 0.12, 9],
];

/** 유리구슬. 종보다 여리고 금방 사라져서 자주 나도 얻은 소리로 들리지 않는다 */
const GLASS: readonly TPartial[] = [
  [1, 1, 6],
  [2.76, 0.07, 13],
];
/** 퉁긴 줄. 기타에만 쓴다 */
const STRING: readonly TPartial[] = [
  [1, 1, 3.5],
  [2, 0.42, 6],
  [3, 0.18, 9],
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

/** 잡음을 만드는 곳. 만들 때마다 같게 난수를 스스로 셈한다 */
const createNoise = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 1073741823.5 - 1;
};
/** 높은 쪽을 한 번 깎는 정도. 샘플마다 앞 값에서 새 값으로 이만큼 다가간다 */
const smoothOf = (hz: number, rate: number) => 1 - Math.exp((-TAU * hz) / rate);

/** 한 입 베어 물거나 맞부딪히는 바삭한 소리. 높은 쪽을 깎은 잡음이고 처음이 가장 크다 */
const playBite = (out: Float32Array, rate: number, at: number, gain: number, seconds = 0.055) => {
  const start = Math.round(at * rate);
  const count = Math.round(seconds * rate);
  const smooth = smoothOf(1500, rate);
  const noise = createNoise(7 + start);
  let low = 0;
  for (let i = 0; i < count && start + i < out.length; i++) {
    low += (noise() - low) * smooth;
    const edge = Math.min(1, i / (EDGE * rate), (count - i) / (EDGE * rate));
    out[start + i] = out[start + i]! + low * gain * edge * Math.exp((-4 * i) / count);
  }
};

interface IBreath {
  at: number;
  seconds: number;
  /** 소리가 모인 높이 */
  hz: number;
  gain: number;
}

/** 천천히 커졌다 작아지는 바람 같은 잡음. 나뭇잎과 카드가 스치는 소리다. 아래위를 모두 깎아서 치직거리지도 웅웅대지도 않는다 */
const playBreath = (out: Float32Array, rate: number, { at, seconds, hz, gain }: IBreath) => {
  const start = Math.round(at * rate);
  const count = Math.round(seconds * rate);
  const [smooth, sink] = [smoothOf(hz, rate), smoothOf(hz / 2, rate)];
  const noise = createNoise(7 + start);
  let [once, twice, rumble] = [0, 0, 0];
  for (let i = 0; i < count && start + i < out.length; i++) {
    once += (noise() - once) * smooth;
    twice += (once - twice) * smooth;
    rumble += (twice - rumble) * sink;
    out[start + i] = out[start + i]! + (twice - rumble) * gain * Math.sin((Math.PI * i) / count) ** 2;
  }
};

const melody = (partials: readonly TPartial[], notes: INote[]) => (out: Float32Array, rate: number) => notes.forEach(note => playNote(out, rate, partials, note));

const breaths = (...list: IBreath[]) => (out: Float32Array, rate: number) => list.forEach(breath => playBreath(out, rate, breath));
const bite = (gain: number, seconds: number) => (out: Float32Array, rate: number) => playBite(out, rate, 0, gain, seconds);

const layers = (...parts: IPiece["add"][]) => (out: Float32Array, rate: number) => parts.forEach(add => add(out, rate));

const [C4, E4, G4, A4, C5, D5, E5, G5, B5, C6, E6] = [261.63, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99, 987.77, 1046.5, 1318.5] as const;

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
  pop: { seconds: 0.08, peak: 0.09, add: melody(BUBBLE, [{ at: 0, seconds: 0.08, hz: E4, toHz: E5 }]) },
  splash: {
    seconds: 0.26,
    peak: 0.1,
    add: melody(BUBBLE, [
      { at: 0, seconds: 0.09, hz: E4, toHz: E5 },
      { at: 0.08, seconds: 0.08, hz: C5, toHz: C6, gain: 0.7 },
      { at: 0.17, seconds: 0.09, hz: G4, toHz: G5, gain: 0.45 },
    ]),
  },
  spark: {
    seconds: 0.34,
    peak: 0.1,
    add: layers(breaths({ at: 0, seconds: 0.2, hz: 700, gain: 6 }), melody(GLASS, [{ at: 0.1, seconds: 0.24, hz: G5, gain: 0.7 }])),
  },
  bounce: {
    seconds: 0.24,
    peak: 0.11,
    add: melody(BUBBLE, [
      { at: 0, seconds: 0.13, hz: C4, toHz: C5 },
      { at: 0.13, seconds: 0.11, hz: E4, toHz: C5, gain: 0.5 },
    ]),
  },
  twinkle: {
    seconds: 0.34,
    peak: 0.085,
    add: melody(GLASS, [
      { at: 0, seconds: 0.16, hz: G5 },
      { at: 0.07, seconds: 0.16, hz: C6, gain: 0.8 },
      { at: 0.14, seconds: 0.2, hz: E6, gain: 0.6 },
    ]),
  },
  rustle: {
    seconds: 0.3,
    peak: 0.08,
    add: breaths({ at: 0, seconds: 0.15, hz: 1000, gain: 1 }, { at: 0.11, seconds: 0.19, hz: 800, gain: 1 }),
  },
  critter: {
    seconds: 0.2,
    peak: 0.1,
    add: melody(BUBBLE, [
      { at: 0, seconds: 0.08, hz: C5, toHz: G5, gain: 0.8 },
      { at: 0.08, seconds: 0.12, hz: G5, toHz: D5 },
    ]),
  },
  strum: {
    seconds: 0.62,
    peak: 0.11,
    add: melody(STRING, [
      { at: 0, seconds: 0.5, hz: C4, gain: 0.8 },
      { at: 0.03, seconds: 0.5, hz: G4 },
      { at: 0.06, seconds: 0.5, hz: C5, gain: 0.8 },
      { at: 0.09, seconds: 0.53, hz: E5, gain: 0.7 },
    ]),
  },
  bell: { seconds: 0.8, peak: 0.11, add: melody(BELL, [{ at: 0, seconds: 0.8, hz: G5 }]) },
  clack: { seconds: 0.09, peak: 0.1, add: melody(WOOD, [{ at: 0, seconds: 0.09, hz: A4 }]) },
  thud: {
    seconds: 0.15,
    peak: 0.11,
    add: layers(melody(BUBBLE, [{ at: 0, seconds: 0.15, hz: G4, toHz: C4 }]), bite(0.6, 0.05)),
  },
  whisk: {
    seconds: 0.17,
    peak: 0.09,
    add: layers(breaths({ at: 0, seconds: 0.13, hz: 900, gain: 3.5 }), melody(BUBBLE, [{ at: 0.04, seconds: 0.13, hz: G4, toHz: G5, gain: 0.5 }])),
  },
  depart: {
    seconds: 0.3,
    peak: 0.11,
    add: melody(WOOD, [
      { at: 0, seconds: 0.16, hz: C5, gain: 0.8 },
      { at: 0.08, seconds: 0.22, hz: G5 },
    ]),
  },
  arrive: {
    seconds: 0.36,
    peak: 0.11,
    add: melody(GLASS, [
      { at: 0, seconds: 0.2, hz: C5, gain: 0.8 },
      { at: 0.1, seconds: 0.26, hz: G5 },
    ]),
  },
  leave: {
    seconds: 0.36,
    peak: 0.1,
    add: melody(GLASS, [
      { at: 0, seconds: 0.2, hz: G5, gain: 0.8 },
      { at: 0.1, seconds: 0.26, hz: C5 },
    ]),
  },
  call: {
    seconds: 0.62,
    peak: 0.12,
    add: melody(BELL, [
      { at: 0, seconds: 0.32, hz: E5 },
      { at: 0.2, seconds: 0.42, hz: C5 },
    ]),
  },
  invite: {
    seconds: 0.42,
    peak: 0.13,
    add: melody(WOOD, [
      { at: 0, seconds: 0.12, hz: E5, gain: 0.8 },
      { at: 0.1, seconds: 0.12, hz: E5, gain: 0.8 },
      { at: 0.2, seconds: 0.22, hz: G5 },
    ]),
  },
  speak: {
    seconds: 0.11,
    peak: 0.08,
    add: melody(BUBBLE, [
      { at: 0, seconds: 0.05, hz: C5, toHz: E5, gain: 0.8 },
      { at: 0.05, seconds: 0.06, hz: E5, toHz: G5 },
    ]),
  },
  smooch: { seconds: 0.1, peak: 0.11, add: layers(melody(BUBBLE, [{ at: 0.02, seconds: 0.08, hz: G4, toHz: C6 }]), bite(0.4, 0.04)) },
  clap: { seconds: 0.12, peak: 0.12, add: layers(bite(1.5, 0.06), melody(WOOD, [{ at: 0, seconds: 0.12, hz: G5, gain: 0.7 }])) },
  flip: { seconds: 0.08, peak: 0.08, add: layers(breaths({ at: 0, seconds: 0.06, hz: 1200, gain: 4 }), melody(WOOD, [{ at: 0.02, seconds: 0.06, hz: C5, gain: 0.6 }])) },
  match: {
    seconds: 0.34,
    peak: 0.12,
    add: melody(WOOD, [
      { at: 0, seconds: 0.16, hz: G5, gain: 0.8 },
      { at: 0.08, seconds: 0.26, hz: C6 },
    ]),
  },
  miss: { seconds: 0.17, peak: 0.09, add: melody(BUBBLE, [{ at: 0, seconds: 0.17, hz: A4, toHz: E4 }]) },
  win: {
    seconds: 0.92,
    peak: 0.15,
    add: melody(BELL, [
      { at: 0, seconds: 0.16, hz: G5, gain: 0.8 },
      { at: 0.12, seconds: 0.16, hz: G5, gain: 0.8 },
      { at: 0.24, seconds: 0.68, hz: C6 },
      { at: 0.24, seconds: 0.68, hz: E5, gain: 0.6 },
    ]),
  },
  lose: {
    seconds: 0.72,
    peak: 0.1,
    add: melody(WOOD, [
      { at: 0, seconds: 0.26, hz: E5 },
      { at: 0.17, seconds: 0.26, hz: D5 },
      { at: 0.34, seconds: 0.38, hz: A4 },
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

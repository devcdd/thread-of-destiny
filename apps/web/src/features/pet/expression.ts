import type { ICharacterSpec } from "./parts.js";
import { clamp, springTo, type ISpring } from "./timing";

/**
 * 캐릭터의 표정이 바뀌는 사이와 눈길. 어떤 얼굴을 지을지는 동작과 기분이 정하고, 여기서는 그 얼굴로 넘어가는 몇 프레임과
 * 깜빡임, 눈동자, 말하는 입을 정한다. 그림은 모르고 rig.ts의 IPose에 넣을 값만 셈한다
 */

export type TFace =
  | "surprised" | "dizzy" | "ouch" | "pinched" | "happy" | "sleepy" | "crying" | "bite" | "munch" | "focus" | "wince" | "eager" | "yum" | "drowsy" | "asleep"
  | "smile" | "tender" | "shy" | "proud" | "sulky" | "kiss";

export const FACES: Record<TFace, Partial<ICharacterSpec>> = {
  surprised: { eyes: "big", mouth: "open" },
  dizzy: { eyes: "swirl", mouth: "wavy" },
  ouch: { eyes: "squeeze", mouth: "frown" },
  pinched: { eyes: "squeeze", mouth: "wavy" },
  happy: { eyes: "smile", mouth: "open" },
  sleepy: { eyes: "sleepy", mouth: "yawn" },
  crying: { eyes: "sob", mouth: "yawn" },
  // 안무(routine.ts)가 고르는 얼굴이다.
  bite: { eyes: "smile", mouth: "shout" },
  munch: { eyes: "smile", mouth: "smile" },
  focus: { eyes: "dot", mouth: "flat" },
  wince: { eyes: "squeeze", mouth: "smile" },
  // 돌보기의 안무(careRoutines.ts)가 고르는 얼굴이다.
  eager: { eyes: "big", mouth: "smile" },
  yum: { eyes: "smile", mouth: "cat" },
  drowsy: { eyes: "sleepy", mouth: "flat" },
  asleep: { eyes: "asleep", mouth: "cat" },
  // 웃음의 세기는 smile(살짝), tender(눈웃음), happy(활짝) 순서다.
  smile: { eyes: "dot", mouth: "smile" },
  tender: { eyes: "smile", mouth: "smile" },
  shy: { eyes: "shy", mouth: "bashful" },
  proud: { eyes: "smile", mouth: "beam" },
  sulky: { eyes: "sulky", mouth: "pout" },
  kiss: { eyes: "dot", mouth: "peck" },
};

/** 그림을 바꾸지 않고 얼굴에 더하는 힘 */
interface IFeel {
  squint?: number;
  grin?: number;
  browUp?: number;
  browIn?: number;
  /** 눈동자를 내리까는 정도와, 보던 쪽의 반대로 피하는 정도 */
  down?: number;
  away?: number;
}
const FEEL: Partial<Record<TFace, IFeel>> = {
  surprised: { browUp: 0.22 },
  happy: { browUp: 0.06 },
  eager: { browUp: 0.1, squint: 0.15, grin: 0.5 },
  focus: { browIn: -0.16 },
  drowsy: { browUp: -0.04 },
  smile: { squint: 0.5, grin: 0.7, browUp: 0.05 },
  tender: { grin: 0.5, browUp: 0.04 },
  munch: { grin: 0.3 },
  shy: { down: 0.55, away: 0.7, browIn: 0.1 },
  proud: { browUp: 0.16 },
  sulky: { away: 0.6, browIn: -0.06 },
};
const FEEL_KEYS = ["squint", "grin", "browUp", "browIn"] as const;
const FEEL_HZ = 3.4;

/** 뜬 눈알이 없고 선만 있는 눈. 깜빡이지 않고, 뜬 눈과 오갈 때는 선을 납작하게 눌러 잇는다 */
const LINE_EYES = new Set(["smile", "asleep", "squeeze", "sick", "sob", "swirl"]);
/** 벌린 입. 말할 때 모양을 바꾸지 않고 그대로 여닫는다 */
const OPEN_MOUTHS = new Set(["open", "yawn", "shout", "say"]);
/** 잠깐 스치는 미소를 지어도 되는 눈. 슬프거나 아픈 기분에는 웃지 않는다 */
const CALM_EYES = new Set(["dot", "smile", "wink", "big"]);
const DROWSY_EYES = new Set(["sleepy", "tired", "gloomy"]);

/** 얼굴을 바꿀 때 눈을 감고 입을 다무는 시간과 다시 뜨는 시간(초) */
const FOLD = { shut: 0.055, open: 0.13 };
/** 뜨면서 조금 더 커졌다가 돌아오는 정도 */
const POP = 0.16;
/** 깜빡일 때 감고, 감은 채 있고, 뜨는 시간(초) */
const BLINK = { shut: 0.055, hold: 0.025, open: 0.12 };
const SLOW_BLINK = { shut: 0.17, hold: 0.13, open: 0.3 };
/** 깜빡이는 사이(초). 짧은 사이가 잦고 가끔 길게 안 깜빡인다 */
const BLINK_GAP = { usual: 3, spread: 0.62, min: 0.9, max: 9 };
const TWICE = 0.16;
const TWICE_GAP = 0.12;
/** 고개를 이만큼 넘게 돌리면 눈을 깜빡인다. 눈동자가 먼저 간 것이 보이게 조금 뒤에 감는다 */
const TURN_BLINK = { from: 0.5, after: 0.09, chance: 0.5, rest: 0.9 };

/** 눈동자가 옮겨 가는 빠르기(1/초). 고개보다 훨씬 빨라서 눈이 먼저 간다 */
const SACCADE = 38;
/** 고개가 아직 못 간 만큼 눈동자가 앞서가는 정도와, 고개를 다 돌린 뒤에도 그쪽에 남는 정도 */
const LEAD = 1.5;
const STAY = 0.42;
/** 가만히 서 있을 때 눈길이 옮겨 다니는 폭과 사이(초) */
const WANDER = { x: 0.6, y: 0.34, min: 0.7, spread: 2.4, home: 0.45 };

/** 한 글자를 말하는 시간(초)과 말하는 시간의 상한 */
const SYLLABLE = 0.13;
const SAY_MAX = 2.4;
/** 한글 가운뎃소리마다 입을 벌린 정도와 너비. 글자 코드의 순서다: ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ */
const VOWELS = [
  [1.25, 1.05], [0.9, 1.2], [1.25, 1.05], [0.9, 1.2], [1.05, 0.95], [0.8, 1.2], [1.05, 0.95], [0.8, 1.2], [0.95, 0.62], [1.2, 0.85], [0.95, 0.9], [0.8, 0.75], [0.95, 0.62],
  [0.6, 0.55], [1, 0.75], [0.8, 0.75], [0.55, 0.7], [0.6, 0.55], [0.4, 1.15], [0.45, 1.2], [0.45, 1.25],
] as const;
const CLOSED = [0.3, 0.9] as const;
/** 입술이 닿는 첫소리 ㅁ, ㅂ, ㅃ, ㅍ */
const LIPS = new Set([6, 7, 8, 17]);

/** 글자마다 입을 벌린 정도와 너비. 띄어 쓴 데와 문장 부호에서는 다문다 */
export const syllablesOf = (text: string): (readonly [open: number, wide: number, isLips: boolean])[] =>
  [...text].slice(0, Math.floor(SAY_MAX / SYLLABLE)).map(letter => {
    const code = letter.charCodeAt(0) - 0xac00;
    if (code >= 0 && code < 11172) return [...VOWELS[Math.floor(code / 28) % 21]!, LIPS.has(Math.floor(code / 588))];
    return /[\p{L}\p{N}]/u.test(letter) ? [0.8, 1, false] : [...CLOSED, false];
  });

/** 이번 프레임의 몸. headTo는 고개가 앞으로 더 돌아갈 정도고 look은 고개를 돌리고 있는 정도다 */
export interface IExpressionCue {
  headTo: { x: number; y: number };
  look: { x: number; y: number };
  /** 얼굴에서 잰, 눈으로만 좇는 것의 자리. 손가락에 잡혔을 때 쓴다 */
  chase?: { x: number; y: number };
  /** 아무것도 하지 않고 서 있는지 */
  isIdle: boolean;
  isTired: boolean;
  /** 동작이 눈을 감게 했는지 */
  isShut: boolean;
  /** 먹는 것처럼 입을 다른 데 쓰고 있지 않은지 */
  canSpeak: boolean;
  /** 움직임 줄이기 */
  isStill: boolean;
}

/** 표정과 눈길만 쓰는 난수. 돌아다닐 데를 고르는 난수와 나눠서, 얼굴을 고쳐도 몸이 하는 일은 그대로다 */
export const dice = (seed: number) => {
  let state = Math.floor(seed * 1e4) | 1;
  return () => {
    state = (Math.imul(state ^ (state >>> 15), state | 1) + 0x6d2b79f5) | 0;
    return ((state ^ (state >>> 14)) >>> 0) / 4294967296;
  };
};

/** 지금까지 만든 얼굴의 수. 나란히 선 캐릭터들이 한꺼번에 깜빡이지 않게 씨앗을 다르게 준다 */
let made = 0;

export const createExpression = (seed = made++) => {
  const random = dice(seed);
  let wanted: { eyes: string; mouth: string } | undefined;
  let shown = { eyes: "dot", mouth: "smile" };
  let feel: IFeel = {};
  let isStill = false;
  let isCalm = true;
  let time = 0;
  /** 1이면 얼굴이 다 펴진 것이고 0이면 눈을 감고 입을 다문 것이다 */
  let [eyeFold, mouthFold] = [1, 1];
  /** 동작이 감게 한 눈. 0이면 다 감은 것이다 */
  let held = 1;
  let poppedAt = -1;
  let blink: { t: number; shape: typeof BLINK; isSecond: boolean } | undefined;
  let isSecondDue = false;
  // 함께 나타난 둘이 처음부터 한꺼번에 깜빡이지 않게 한다.
  let blinkAt = 1 + random() * 1.3;
  let turnedAt = -TURN_BLINK.rest;
  let wasTurning = false;
  const gaze = { x: 0, y: 0 };
  let wander = { x: 0, y: 0, until: 0 };
  let glance: { side: number; down: number; until: number } | undefined;
  let passing: { face: TFace; until: number } | undefined;
  let speech: { t: number; syllables: ReturnType<typeof syllablesOf> } | undefined;
  let isSpeaking = false;
  const springs = Object.fromEntries(FEEL_KEYS.map(key => [key, { p: 0, v: 0 }])) as Record<(typeof FEEL_KEYS)[number], ISpring>;

  const gapOf = () => {
    const spread = (random() + random() + random() - 1.5) * 1.6;
    return clamp(BLINK_GAP.usual * Math.exp(spread * BLINK_GAP.spread), BLINK_GAP.min, BLINK_GAP.max);
  };

  const stepFolds = (dt: number) => {
    if (!wanted) return;
    const [isEyeNew, isMouthNew] = [wanted.eyes !== shown.eyes, wanted.mouth !== shown.mouth];
    const fold = (now: number, isNew: boolean) => clamp(now + (isNew ? -dt / FOLD.shut : dt / FOLD.open), 0, 1);
    eyeFold = fold(eyeFold, isEyeNew);
    mouthFold = fold(mouthFold, isMouthNew);
    if (!isEyeNew && !isMouthNew) return;
    // 눈과 입을 한꺼번에 바꿔야 잠깐만 쓰는 얼굴을 따로 굽지 않는다.
    if (!isStill && ((isEyeNew && eyeFold > 0) || (isMouthNew && mouthFold > 0))) return;
    if (isEyeNew) {
      poppedAt = time;
      // 방금 감았다 떴으니 곧바로 또 깜빡이지 않는다.
      blinkAt = Math.max(blinkAt, time + BLINK_GAP.min);
      blink = undefined;
    }
    shown = wanted;
  };

  const lidOf = (dt: number, { headTo, isTired }: IExpressionCue) => {
    const isTurning = Math.abs(headTo.x) > TURN_BLINK.from;
    if (isTurning && !wasTurning && time - turnedAt > TURN_BLINK.rest && random() < TURN_BLINK.chance) blinkAt = Math.min(blinkAt, time + TURN_BLINK.after);
    if (isTurning) turnedAt = time;
    wasTurning = isTurning;
    if (!blink && time >= blinkAt) {
      blink = { t: 0, shape: isTired || DROWSY_EYES.has(shown.eyes) ? SLOW_BLINK : BLINK, isSecond: isSecondDue || time - turnedAt < TURN_BLINK.rest };
      isSecondDue = false;
    }
    if (!blink) return 1;
    blink.t += dt;
    const { t, shape, isSecond } = blink;
    if (t < shape.shut) return 1 - t / shape.shut;
    if (t < shape.shut + shape.hold) return 0;
    const open = (t - shape.shut - shape.hold) / shape.open;
    if (open < 1) return 1 - (1 - open) ** 2;
    blink = undefined;
    isSecondDue = !isSecond && random() < TWICE;
    blinkAt = time + (isSecondDue ? TWICE_GAP : gapOf());
    return 1;
  };

  const stepGaze = (dt: number, { headTo, look, chase, isIdle }: IExpressionCue) => {
    if (glance && time > glance.until) glance = undefined;
    const isLooking = Math.abs(look.x) + Math.abs(look.y) > 0.12 || Math.abs(headTo.x) > 0.2;
    if (!isIdle || isLooking || glance) wander = { x: 0, y: 0, until: time + 0.4 };
    else if (time > wander.until) {
      const isHome = random() < WANDER.home;
      wander = { x: isHome ? 0 : (random() * 2 - 1) * WANDER.x, y: isHome ? 0 : (random() * 2 - 1) * WANDER.y, until: time + WANDER.min + random() * WANDER.spread };
    }
    const own = feelNow();
    const turned = { x: clamp(headTo.x, -1, 1) * LEAD + look.x * STAY + wander.x, y: clamp(headTo.y, -1, 1) * LEAD + look.y * STAY + wander.y };
    const goal = chase ?? (glance ? { x: glance.side, y: glance.down } : turned);
    const x = own.away && !chase ? -(Math.sign(Math.round(look.x * 5)) || 1) * own.away : goal.x;
    const k = 1 - Math.exp(-dt * SACCADE);
    gaze.x += (clamp(x, -1, 1) - gaze.x) * k;
    gaze.y += (clamp(own.down && !chase ? own.down : goal.y, -1, 1) - gaze.y) * k;
  };

  const feelNow = () => (passing && isCalm ? (FEEL[passing.face] ?? {}) : feel);

  const mouthOf = (dt: number, canSpeak: boolean): readonly [open: number, wide: number] => {
    if (!speech) return [1, 1];
    speech.t += dt;
    const at = speech.t / SYLLABLE;
    const now = speech.syllables[Math.floor(at)];
    isSpeaking = !!now && canSpeak;
    if (!now) speech = undefined;
    if (!now || !canSpeak) return [1, 1];
    const from = speech!.syllables[Math.floor(at) - 1] ?? CLOSED;
    const t = at % 1;
    // 입술소리는 다물었다가 벌린다.
    const start = now[2] ? CLOSED[0] : from[0];
    const k = Math.min(1, t / 0.45);
    const fade = t > 0.7 ? 1 - ((t - 0.7) / 0.3) * 0.35 : 1;
    return [Math.max(CLOSED[0], (start + (now[0] - start) * k) * fade), from[1] + (now[1] - from[1]) * k];
  };

  return {
    /** 지을 얼굴을 받아 지금 보일 얼굴로 바꿔 준다. face는 동작이 정한 얼굴의 이름이다. 그리기 전에 프레임마다 부른다 */
    wear(spec: ICharacterSpec, face?: TFace): ICharacterSpec {
      isCalm = !face && !spec.effect && CALM_EYES.has(spec.eyes ?? "dot");
      const lit = passing && isCalm ? { ...spec, ...FACES[passing.face] } : spec;
      feel = face ? (FEEL[face] ?? {}) : {};
      const eyes = lit.eyes ?? "dot";
      const mouth = lit.mouth ?? "smile";
      const next = { eyes, mouth: isSpeaking && !OPEN_MOUTHS.has(mouth) ? "say" : mouth };
      if (!wanted || isStill) shown = next;
      wanted = next;
      return lit.eyes === shown.eyes && lit.mouth === shown.mouth ? lit : { ...lit, eyes: shown.eyes, mouth: shown.mouth };
    },
    /** 아무 표정도 정하지 않은 동안 잠깐 짓는 얼굴 */
    flash(face: TFace, seconds: number) {
      passing = { face, until: time + seconds };
    },
    /** 고개는 두고 눈동자만 돌린다. side는 -1이 왼쪽, 1이 오른쪽이다 */
    glance(side: number, seconds: number, down = 0) {
      glance = { side, down, until: time + seconds };
    },
    speak(text: string) {
      const syllables = syllablesOf(text);
      speech = syllables.length ? { t: 0, syllables } : undefined;
      isSpeaking = false;
    },
    step(dt: number, cue: IExpressionCue) {
      time += dt;
      isStill = cue.isStill;
      if (passing && time > passing.until) passing = undefined;
      if (isStill) {
        speech = undefined;
        isSpeaking = false;
        glance = undefined;
        return { blink: cue.isShut ? 0 : 1, lidLine: 1, gazeX: 0, gazeY: 0, squint: 0, browUp: 0, browIn: 0, grin: 0, mouthOpen: 1, mouthWide: 1 };
      }
      stepFolds(dt);
      held = clamp(held + (cue.isShut ? -dt / FOLD.shut : dt / FOLD.open), 0, 1);
      const blinked = Math.min(lidOf(dt, cue), held);
      stepGaze(dt, cue);
      const own = feelNow();
      for (const key of FEEL_KEYS) springTo(springs[key], own[key] ?? 0, FEEL_HZ, 0.75, dt);
      const [speaking, wide] = mouthOf(dt, cue.canSpeak);
      const since = (time - poppedAt) / 0.34;
      const pop = poppedAt >= 0 && since < 1 ? Math.sin(since * Math.PI) * (shown.eyes === "big" ? POP : POP * 0.3) : 0;
      const isLine = LINE_EYES.has(shown.eyes);
      const open = 1 - (1 - eyeFold) ** 2;
      // 내려다보면 위 눈꺼풀도 따라 내려온다.
      const lid = Math.min(blinked, isLine ? 1 : open) * (1 - 0.2 * Math.max(0, gaze.y)) + (blinked === 1 ? pop : 0);
      return {
        blink: lid,
        lidLine: isLine ? 0.45 + 0.55 * open + pop : 1,
        gazeX: gaze.x,
        gazeY: gaze.y,
        squint: springs.squint.p,
        browUp: springs.browUp.p + 0.5 * pop,
        browIn: springs.browIn.p,
        grin: springs.grin.p,
        mouthOpen: (0.32 + 0.68 * mouthFold) * speaking,
        mouthWide: wide,
      };
    },
  };
};
export type TExpression = ReturnType<typeof createExpression>;

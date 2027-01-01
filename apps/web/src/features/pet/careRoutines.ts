import type { IMindset } from "./actor";
import type { TPetAction } from "./api";
import { CROWN, M } from "./body.js";
import { CARE_FOODS, LIGHT_STICK, LOVE_HEART } from "./careFood";
import type { IHeldArt } from "./heldProp";
import type { IPoint } from "./ink";
import { towardHead, type IMoves, type IRoutine, type THand, type TPathKey } from "./routine";
import { clamp, ease, easeBack, easeIn, easeOut, pulse, track } from "./timing";

/**
 * 돌보기 버튼을 눌렀을 때 캐릭터가 하는 안무. routine.ts의 도구로 적고, 돌보는 시간은 화면(useCare)이 정해서 부를 때마다 길이를 읽는다.
 * 안아주기, 쓰다듬기, 사랑해는 이어서 누르면 길어지니 앞은 시작한 때부터, 끝은 남은 시간부터 세고 그 사이를 되풀이한다.
 * 몸을 옮기는 일(침대로 뛰기, 의자에 앉기)은 petStage.ts가 한다
 */
export type TCareRoutine = "eat" | "sleep" | "hug" | "pat" | "love" | "listen" | "full" | "savor" | "shy" | "bask";

export interface ICareBody {
  /** 지금까지 정해진 전체 길이(초) */
  seconds: () => number;
  /** 그 손에 든 것이 없어서 움직여도 되는지 */
  isFree: (hand: THand) => boolean;
  mind: () => { fullness: number; energy: number; happiness: number };
  food?: string;
  isSnack?: boolean;
  /** 재울 때 이불 끝의 화면 높이와, 쥐는 손이 침대 가운데에서 떨어진 거리 */
  edge?: () => { x: number; y: number; half: number };
  /** 움직임을 줄여서 침대에 누운 데부터 보여 준다 */
  isStill?: boolean;
}

const HANDS: readonly THand[] = ["near", "far"];
/** 손이 k만큼 간 자리. 곧게 가면 팔꿈치 위를 지나면서 아래팔이 뒤집혀서, 가운데에서 옆으로 out만큼 돌아간다 */
const arc = (from: IPoint, to: IPoint, k: number, out: number): IPoint => ({ x: from.x + (to.x - from.x) * k + out * Math.sin(Math.PI * clamp(k, 0, 1)), y: from.y + (to.y - from.y) * k });
/** 앞 동작이 어디서 끝났든 처음에는 천천히 따라붙게 하는 팔의 빠르기 */
const settling = (t: number) => 3 + 9 * ease(t / 0.4);
/** 게이지가 이보다 낮으면 반응이 달라진다 */
const LOW = 30;

/** 두 손 사이에 든다. 손보다 뒤에 그려서 손가락이 물건의 옆을 덮는다 */
const carryBetween = (m: IMoves, art: IHeldArt, scale: number, up = 0) => {
  const [near, far] = [m.palm("near"), m.palm("far")];
  const [dx, dy] = [(far.x - near.x) / 2, (far.y - near.y) / 2 - up];
  const [cos, sin] = [Math.cos(near.angle), Math.sin(near.angle)];
  m.carry("near", art, { follow: 0, grip: "cover", scale, x: -m.side * (dx * cos + dy * sin), y: dy * cos - dx * sin });
};

/** 음식을 받아 가슴 앞까지 올리는 때(초) */
const TAKEN = 0.34;
/** 세 입을 베어 무는 때(초). 배고프면 들여다보지 않고 바로 먹기 시작한다 */
export const biteTimesOf = (seconds: number, isHungry: boolean) => {
  const [from, to] = [isHungry ? 0.62 : 0.84, seconds - 0.78];
  return [0, 1, 2].map(i => from + ((to - from) * i) / 2);
};
/** 돌보기를 누르고 안무에서 효과가 나는 때까지의 시간(초). 이어 누르는 돌보기는 누르는 손에 바로 답해야 해서 0이다 */
export const effectAtOf = (action: TPetAction, seconds: number, { fullness }: Pick<IMindset, "fullness">, isStill: boolean) => {
  if (action === "feed" || action === "snack") return biteTimesOf(seconds, fullness < LOW)[0]!;
  // 움직임을 줄이면 처음부터 잠든 모습이다.
  if (action === "sleep") return isStill ? 0 : SLEEP.drift;
  return action === "walk" ? 1 : action === "sing" ? 0.6 : 0;
};
/** 얼굴 아래에서 음식을 들고 있는 높이 */
const PLATE_Y = 84;
const GRIP_TOP = 64;

const eat = (body: ICareBody): IRoutine => ({
  seconds: body.seconds(),
  hit: 0.6,
  play(m) {
    const { t } = m;
    const food = CARE_FOODS[body.food ?? ""] ?? CARE_FOODS.onigiri!;
    const isHungry = body.mind().fullness < LOW;
    const bites = biteTimesOf(body.seconds(), isHungry);
    const last = bites.at(-1)!;
    const taken = bites.filter(at => t >= at).length;
    const look = m.hold(0.12, bites[0]! - 0.3, 0.2, 0.16);
    const bite = Math.max(...bites.map(at => m.hold(at - 0.13, at + 0.05, 0.13, 0.13)));
    const chewing = Math.max(...bites.map((at, i) => m.hold(at + 0.12, i < bites.length - 1 ? bites[i + 1]! - 0.24 : last + 0.5, 0.08, 0.12)));
    const chew = chewing * Math.sin(t * (isHungry ? 25 : 20));
    const swallow = pulse(t, last + 0.48, 0.28);
    const sway = Math.sin(t * 5.2);

    // 받아 들면 발돋움하며 들여다보고, 베어 물 때는 고개가 음식으로 마중 나간다.
    m.pose({
      rise: 2.4 * look * Math.abs(Math.sin((t - 0.1) * 9)) + (isHungry ? 0 : 1.2 * chewing * Math.abs(sway)),
      crouch: 3 * pulse(t, 0, 0.26) + 2.2 * bite,
      bow: 2.6 * bite + 1.4 * look,
      bend: 1.6 * sway * chewing,
      lean: 0.016 * sway * chewing,
      tilt: 0.09 * look - 0.03 * bite + 0.06 * sway * chewing,
      headY: 1.6 * bite + 0.55 * chew - 1.4 * swallow,
      yaw: 0.1 * look,
      pitch: 0.46 * look + 0.1 * bite - 0.12 * swallow + 0.05 * chewing,
      mouth: bite > 0.05 ? 0.35 + 1.05 * bite : 1 + 0.5 * chew,
    });
    if (chewing > 0.2) m.cheek((isHungry ? 4.4 : 3.4) * chewing + 0.5 * chew, taken % 2 === 0 ? "far" : "near");
    m.face(t < bites[0]! - 0.17 ? "eager" : bite > 0.12 ? "bite" : t > last + 0.5 ? "yum" : "munch");

    const appear = track(t, [[0.04, 0.15], [0.3, 1, easeBack]]);
    // 막대나 뼈째 쥔 것은 손 위로 길어서, 들여다보는 동안 입을 가리지 않게 더 내려 든다.
    const plate = PLATE_Y + (food.hold === "one" ? 9 : 0);
    const rest = m.body(3, plate);
    const isBowl = food.hold === "bowl";
    /** 음식을 얼마나 들어 입에 대는지 적은 길. 입에 대고 멈췄다 물고 가슴까지 내린다 */
    const toMouth = (at: (up: number, bites: number) => { x: number; y: number }): TPathKey[] => [
      [0, m.body(8, 122)],
      [TAKEN, rest, easeOut],
      ...bites.flatMap((when, i): TPathKey[] => [
        [when - 0.28, rest],
        [when - 0.08, at(-3, i)],
        [when, at(0, i), easeIn],
        [when + 0.06, at(0, i)],
        [when + 0.3, i === bites.length - 1 ? m.body(3, plate + 6) : rest],
      ]),
    ];
    const mouth = m.mouth();
    const end = last + 0.34;
    const lowered = m.span(end, end + 0.34);
    // 이어지는 여운에서 밥은 배를 두드리고 간식은 볼을 감싸니, 손을 다 내리지 않고 그리로 간다.
    const settle = (hand: THand, from: { x: number; y: number }) => {
      const to = m.body(hand === "near" ? 10 : -10, body.isSnack ? 84 : 108);
      return { x: from.x + (to.x - from.x) * lowered, y: from.y + (to.y - from.y) * lowered };
    };

    if (isBowl) {
      // 그릇은 가슴 앞에 받쳐 두고, 떠서 입으로 나르는 손만 오간다.
      const dish = m.body(-7, 88 - 5 * bite);
      const from = m.hang("far");
      const k = m.span(0, TAKEN, easeOut);
      m.hand("far", settle("far", { x: from.x + (dish.x - from.x) * k, y: from.y + (dish.y - from.y) * k }), { layer: 1 });
      if (lowered < 0.5) m.carry("far", food.stages[taken]!, { follow: 0, grip: "rest", scale: appear * (1 - m.span(end, end + 0.2)) });
      const isFull = bites.some(at => t > at - 0.36 && t < at);
      const scoop = m.body(6, 84);
      const reach = [
        [0, m.hang("near")],
        [TAKEN, m.body(14, 84), easeOut],
        ...bites.flatMap((when): TPathKey[] => [
          [when - 0.38, scoop],
          [when - 0.3, { x: scoop.x, y: scoop.y + 3 }],
          [when - 0.05, { x: mouth.x + m.side * 3, y: mouth.y + 19 }],
          [when + 0.06, { x: mouth.x + m.side * 3, y: mouth.y + 19 }],
          [when + 0.26, m.body(14, 84)],
        ]),
      ] satisfies TPathKey[];
      m.hand("near", settle("near", m.path(reach)), { elbow: lowered > 0 ? undefined : 0.5, layer: 2 });
      if (lowered < 0.4) m.carry("near", food.tool![isFull ? 1 : 0], { follow: 0, angle: -0.16 - 0.5 * (1 - bite) * (isFull ? 0.4 : 1), scale: appear });
    } else {
      const isBoth = food.hold === "both";
      const center = m.path(toMouth((up, i) => ({ x: mouth.x, y: mouth.y + 2 - food.tops[Math.min(i, food.tops.length - 1)]! - up })));
      const art = food.stages[taken];
      // 다 먹고 남은 막대는 잠깐 보여 준 뒤 거둔다.
      const gone = 1 - m.span(end, end + 0.2);
      if (isBoth) {
        // 두 손이 음식의 옆을 잡는다. 안무의 물건은 손을 따라다녀서 가까운 손이 들고, 다른 손은 옆에 댄다.
        const wide = taken === bites.length ? 9 : 12;
        // 손을 이보다 올리면 팔이 다 접혀 아래팔이 반대로 넘어간다. 작아진 음식은 손끝으로 밀어 올려 문다.
        const gripY = Math.max(center.y + 4, GRIP_TOP);
        for (const hand of HANDS) {
          const out = m.side * (hand === "near" ? 1 : -1);
          m.hand(hand, settle(hand, { x: center.x + out * wide, y: gripY }), { elbow: lowered > 0 ? undefined : 0.34, layer: hand === "near" ? 1 : 2, hz: 10 });
        }
        if (art) carryBetween(m, art, appear, gripY - center.y);
      } else {
        m.hand("near", settle("near", center), { elbow: lowered > 0 ? undefined : 0.42, layer: 1, hz: 10 });
        if (art && gone > 0.02) m.carry("near", art, { follow: 0, angle: 0.08 - 0.08 * bite, scale: appear * gone });
        // 쉬는 손은 기다리는 동안 들썩이고, 먹는 동안 흘리지 않게 아래를 받친다.
        m.hand("far", settle("far", { x: center.x - m.side * 9, y: Math.max(center.y + 11, 80) }), { elbow: lowered > 0 ? undefined : 0.3, layer: 1 });
      }
    }

    for (const at of bites)
      if (m.passed(at)) {
        m.sound("eat", { loudness: 0.85 });
        m.haptic("soft");
        // 얼굴 앞에 늘어서지 않게 음식의 양옆에서 튄다.
        for (const [out, vy, size] of [[-1, -30, 0.42], [1, -44, 0.5], [1, -18, 0.34]] as const) m.emit("crumb", { x: mouth.x + m.side * out * 13, y: mouth.y + 9 }, { vx: out * (34 - vy * 0.5), vy, size, color: food.crumb });
      }
    if (m.passed(0.3)) for (const out of [-1, 1]) m.emit("sparkle", m.body(out * 27, 66), { vx: out * 16, vy: -26, size: 0.7 });
  },
});

/** 배부르게 먹은 뒤. 몸을 뒤로 젖히고 배를 두드린다 */
const full = (body: ICareBody): IRoutine => ({
  seconds: body.seconds(),
  hit: 0.3,
  play(m) {
    const { t } = m;
    const end = body.seconds();
    const on = 1 - m.span(end - 0.42, end - 0.04);
    // 둥글게 쓸다가 두 번 두드린다.
    const rub = m.hold(0.1, 0.72, 0.1, 0.1);
    const pats = [0.9, 1.14];
    const pat = Math.max(...pats.map(at => m.hold(at - 0.02, at + 0.03, 0.08, 0.1)));
    const lift = m.hold(0.84, 1.14, 0.08, 0.1) * (1 - pat);
    m.pose({ bow: -2 * on, stretch: 0.018 * on - 0.014 * pat, crouch: 2.5 * on, knees: 0.3 * on, bend: 1.4 * rub * Math.sin(t * 9), tilt: 0.06 * on + 0.03 * rub * Math.sin(t * 9 - 0.6), headY: -1.2 * on + 1.1 * pat, pitch: -0.26 * on, lean: -0.012 * on });
    m.face(t < end - 0.3 ? "happy" : undefined);
    if (on > 0.4) m.shut();
    for (const hand of HANDS) {
      if (!body.isFree(hand)) continue;
      const isNear = hand === "near";
      const hang = m.hang(hand);
      // 한 손은 배에 얹어 두고 다른 손으로 쓸고 두드린다.
      const belly = isNear ? m.body(7 + 6 * rub * Math.cos(t * 9) + 7 * lift, 104 + 5 * rub * Math.sin(t * 9) - 3 * lift) : m.body(-7, 112);
      m.hand(hand, { x: hang.x + (belly.x - hang.x) * on, y: hang.y + (belly.y - hang.y) * on }, { elbow: 0.1 + 0.42 * on, layer: isNear ? 2 : 1, hz: settling(t) });
    }
    for (const at of pats)
      if (m.passed(at)) {
        m.sound("tap", { loudness: 0.45 });
        m.haptic("soft");
      }
    if (m.passed(0.5)) m.emit("note", m.body(30, 22), { vx: 18, vy: -34, size: 0.8 });
  },
});

/** 두 손으로 볼을 감싸고 몸을 좌우로 흔든다. 간식은 맛있어서, 사랑해는 쑥스러워서 한다 */
const cupped = (isShy: boolean) => (body: ICareBody): IRoutine => ({
  seconds: body.seconds(),
  hit: 0.3,
  play(m) {
    const { t } = m;
    const end = body.seconds();
    const on = 1 - m.span(end - 0.42, end - 0.04);
    const beat = Math.sin((t - 0.24) * (isShy ? 9 : 7.4)) * m.hold(0.24, end - 0.46, 0.2, 0.2);
    m.pose({ bend: 2.6 * beat, lean: 0.03 * beat, tilt: (isShy ? 0.1 : 0.04) * on + 0.07 * beat, crouch: (isShy ? 4 : 1.5) * on, rise: isShy ? 0 : 2.2 * Math.abs(beat), headY: 1.2 * on, pitch: (isShy ? 0.34 : -0.06) * on, yaw: isShy ? -0.3 * on : 0 });
    m.face(t < end - 0.24 ? (isShy ? "shy" : "happy") : undefined);
    for (const hand of HANDS) {
      if (!body.isFree(hand)) continue;
      const hang = m.hang(hand);
      const cheek = m.body(hand === "near" ? 15 : -15, 51);
      const out = m.side * (hand === "near" ? 1 : -1);
      const k = Math.min(on, ease(t / 0.3));
      // 간식을 다 먹은 손은 가슴 앞에 있어서 내리지 않고 바로 올린다.
      m.hand(hand, t < 0.4 && !isShy ? arc(m.body(hand === "near" ? 10 : -10, 84), cheek, k, -8 * out) : arc(hang, cheek, k, -14 * out), { elbow: 0.08 + 0.3 * k, layer: k > 0.25 ? 1 : 0, hz: settling(t) });
    }
    if (m.passed(0.36)) for (const out of [-1, 1]) m.emit(isShy ? "heart" : "sparkle", m.body(out * 29, 30), { vx: out * 26, vy: -40, size: 0.8 });
  },
});

/** 쓰다듬는 손이 캐릭터의 머리 위에서 놓인 자리. 안무와 그리는 쪽이 같이 본다. out은 가운데에서 잰 거리, y는 정수리에서 뜬 높이(그림판 단위)고, from은 팔이 들어오는 쪽이다 */
export const patHandAt = (t: number, left: number, from: -1 | 1 = 1) => {
  const come = track(t, [[0, 0], [0.24, 1, easeOut]]);
  const leave = ease((left - 0.06) / 0.28);
  const on = Math.min(come, leave);
  const stroke = Math.sin((t - 0.2) * 7.4) * clamp((t - 0.2) / 0.2, 0, 1);
  return {
    out: 9 * stroke + from * (20 * (1 - come) - 6 * (1 - leave)),
    // 머리의 둥근 데를 따라가서 가운데에서 가장 높다.
    y: 2.6 * stroke * stroke - 30 * (1 - on),
    angle: 0.13 * stroke - from * 0.35 * (1 - come),
    alpha: clamp(t / 0.1, 0, 1) * clamp((left - 0.04) / 0.16, 0, 1),
    press: clamp((on - 0.8) / 0.2, 0, 1) * (0.75 + 0.25 * (1 - stroke * stroke)),
    stroke,
  };
};

const pat = (body: ICareBody): IRoutine => ({
  seconds: body.seconds(),
  hit: 0.24,
  play(m) {
    const { t } = m;
    const left = body.seconds() - t;
    const now = patHandAt(t, left);
    // 손이 먼저 가고 머리가, 그다음에 몸이 끌려간다.
    const late = (seconds: number) => patHandAt(Math.max(0, t - seconds), left).stroke * now.press;
    const isSad = body.mind().happiness < LOW;
    m.pose({
      headX: m.side * 2.6 * late(0.05),
      headY: 2.4 * now.press,
      tilt: m.side * 0.085 * late(0.07),
      bend: m.side * 1.8 * late(0.16),
      lean: m.side * 0.014 * late(0.2),
      crouch: 3.4 * now.press,
      pitch: 0.24 * now.press - 0.3 * m.hold(0, 0.12, 0.1, 0.12) - 0.16 * m.hold(body.seconds() - 0.24, body.seconds(), 0.14, 0.2),
      stretch: -0.012 * now.press,
    });
    m.press({ x: 100 + now.out * 0.5, y: CROWN + 1 }, { dx: 1.6 * now.stroke * now.press, dy: 2.6 * now.press }, 15);
    m.face(t < 0.2 ? "eager" : isSad && t < 0.7 ? "focus" : left < 0.24 ? "happy" : "yum");
    if (now.press > 0.5 && t > (isSad ? 0.7 : 0.3)) m.shut();
    // 빈손은 가슴 앞에서 꼼지락거린다.
    if (HANDS.every(body.isFree)) {
      const on = m.span(0.16, 0.5) * ease((left - 0.02) / 0.3);
      for (const hand of HANDS) {
        const isNear = hand === "near";
        const hang = m.hang(hand);
        const chest = m.body(isNear ? 4.5 : -4.5, 96 + (isNear ? 1 : -1) * 1.2 * Math.sin(t * 11));
        m.hand(hand, { x: hang.x + (chest.x - hang.x) * on, y: hang.y + (chest.y - hang.y) * on }, { elbow: 0.08 + 0.34 * on, layer: 1 });
      }
    }
    if (t > 0.3 && left > 0.3 && m.every(0.62)) {
      const out = Math.floor(t / 0.62) % 2 === 0 ? 1 : -1;
      m.emit(out > 0 ? "heart" : "note", m.body(out * 31, 40), { vx: out * 22, vy: -36, size: 0.85 });
    }
  },
});

/** 쓰다듬던 손이 떠난 자리를 올려다보고, 제 손으로 머리를 만져 보며 웃는다 */
const bask = (body: ICareBody): IRoutine => ({
  seconds: body.seconds(),
  hit: 0.5,
  play(m) {
    const { t } = m;
    const end = body.seconds();
    const on = m.span(0, 0.3) * (1 - m.span(end - 0.46, end - 0.04));
    const look = m.hold(0.02, 0.4, 0.16, 0.3);
    const touch = m.hold(0.34, end - 0.66, 0.5, 0.52);
    const rub = Math.sin((t - 0.5) * 8) * touch;
    const sway = Math.sin(t * 2.6) * on;
    m.pose({ pitch: -0.2 * look + 0.12 * touch, tilt: m.side * (0.05 * look + 0.1 * touch + 0.015 * rub), bend: 1.5 * sway, lean: 0.01 * sway, headY: 1.1 * touch, crouch: 1.4 * on, stretch: 0.01 * look });
    m.face(t < 0.5 ? "happy" : t < end - 0.3 ? "tender" : undefined);
    if (touch > 0.7) m.shut();
    if (HANDS.every(body.isFree)) {
      const hang = m.hang("near");
      const crown = m.body(12 + 2.4 * rub, CROWN + 9);
      const { at, elbow } = towardHead(hang, crown, touch, m.side);
      m.hand("near", at, { elbow, layer: touch > 0.3 ? 1 : 0, hz: settling(t) });
    }
    if (m.passed(0.78)) m.emit("heart", m.body(30, 30), { vx: m.side * 18, vy: -34, size: 0.8 });
  },
});

const HUG_OPEN = 0.34;
const HUG_WRAP = 0.72;
/** 안은 채로 꼭 끌어안는 간격(초) */
const SQUEEZE_EVERY = 0.84;
const hug = (body: ICareBody): IRoutine => ({
  seconds: body.seconds(),
  hit: HUG_WRAP,
  play(m) {
    const { t } = m;
    const left = body.seconds() - t;
    const isSad = body.mind().happiness < LOW;
    const open = track(t, [[0, 0], [0.1, -0.15, easeOut], [HUG_OPEN - 0.04, 1, easeOut], [HUG_OPEN + 0.06, 1]]) * (1 - m.span(HUG_OPEN + 0.06, HUG_WRAP));
    const wrapped = m.span(HUG_OPEN + 0.08, HUG_WRAP, easeOut) * ease((left - 0.06) / 0.36);
    const beat = (t - HUG_WRAP) % SQUEEZE_EVERY;
    const squeeze = t > HUG_WRAP ? wrapped * track(beat, [[0, 0], [0.16, 1, easeOut], [0.46, 0.8], [0.8, 0]]) : 0;
    const rock = Math.sin((t - HUG_WRAP) * (Math.PI / SQUEEZE_EVERY)) * wrapped;

    // 팔을 활짝 벌려 반기고, 두 팔을 엇갈려 꼭 안으면서 어깨에 볼을 묻는다.
    m.pose(
      {
        rise: 3 * Math.max(0, open),
        stretch: 0.03 * open - 0.022 * squeeze,
        crouch: 3 * wrapped + 2.4 * squeeze,
        knees: -0.12 * wrapped,
        bow: 2.2 * wrapped + 1.6 * squeeze,
        bend: 3.4 * rock,
        lean: 0.04 * rock,
        tilt: -0.06 * open + (0.15 + 0.03 * squeeze) * wrapped + 0.04 * rock,
        headX: 3.2 * wrapped,
        headY: 2.6 * wrapped + 1.4 * squeeze,
        yaw: 0.22 * wrapped,
        pitch: -0.14 * open + 0.34 * wrapped,
        mouth: 1,
      },
      6,
    );
    m.face(isSad && t < HUG_WRAP + 0.3 ? "crying" : t < HUG_OPEN + 0.1 ? "happy" : left < 0.5 ? "shy" : "tender");
    if (wrapped > 0.5) m.shut();
    for (const hand of HANDS) {
      const isNear = hand === "near";
      const out = isNear ? 1 : -1;
      const hang = m.hang(hand);
      const wide = m.body(out * 64, 72);
      // 팔꿈치 바깥을 돌아 올려야 아래팔이 뒤집히지 않는다.
      const beside = m.body(out * 54, 112);
      const front = m.body(out * 20, 82);
      // 한 팔은 위팔을, 다른 팔은 옆구리를 감싸서 기도하는 손처럼 보이지 않는다.
      const around = isNear ? m.body(-17.5, 76 - 1.5 * squeeze) : m.body(16.5, 91 - 1.5 * squeeze);
      const late = isNear ? 0 : 0.05;
      const coming = m.path([
        [0, hang],
        [HUG_OPEN * 0.45 + late, beside, easeIn],
        [HUG_OPEN + late, wide, easeOut],
        [HUG_OPEN + 0.08 + late, wide],
        [HUG_OPEN + 0.24 + late, front],
        [HUG_WRAP + late, around, easeOut],
      ]);
      const going = 1 - ease((left - 0.02) / 0.36);
      m.hand(hand, { x: coming.x + (hang.x - coming.x) * going, y: coming.y + (hang.y - coming.y) * going }, { elbow: going > 0.1 ? undefined : track(t, [[0, 0.1], [HUG_OPEN, 0.95], [HUG_WRAP, 0.5]]), layer: t > HUG_OPEN + 0.1 && going < 0.9 ? (isNear ? 2 : 1) : 0, hz: settling(t) });
    }
    if (m.passed(HUG_WRAP)) m.sound("rustle", { loudness: 0.35 });
    if (t > HUG_WRAP && left > 0.4 && Math.floor((t - HUG_WRAP - 0.14) / SQUEEZE_EVERY) !== Math.floor((t - m.dt - HUG_WRAP - 0.14) / SQUEEZE_EVERY)) {
      m.haptic("soft");
      for (const out of [-1, 1]) m.emit("heart", m.body(out * 27, 44), { vx: out * 34, vy: -62, size: 0.95 });
    }
  },
});

const LOVE_OUT = 0.5;
const LOVE_GIVE = 0.98;
/** 하트를 거두기 시작해서 작은 하트로 흩어지기까지 남은 시간(초) */
const LOVE_BURST = 0.22;
const love = (body: ICareBody): IRoutine => ({
  seconds: body.seconds(),
  hit: LOVE_OUT,
  play(m) {
    const { t } = m;
    const left = body.seconds() - t;
    const gather = m.hold(0, LOVE_OUT - 0.08, 0.26, 0.2);
    const out = m.span(0.3, LOVE_OUT, easeBack);
    const give = track(t, [[LOVE_GIVE - 0.26, 0], [LOVE_GIVE - 0.12, -0.16, easeOut], [LOVE_GIVE + 0.1, 1, easeBack]]) * ease((left - 0.02) / 0.3);
    const beat = (t - LOVE_OUT) % 0.66;
    const thump = t > LOVE_OUT ? pulse(beat, 0, 0.18) + 0.6 * pulse(beat, 0.2, 0.18) : 0;
    const rock = Math.sin((t - LOVE_GIVE) * 4.8) * Math.max(0, give);
    const burst = left < LOVE_BURST;

    // 두 손을 모은 가슴에서 하트가 튀어나오고, 한 걸음 내디디며 앞으로 내민다.
    m.pose({
      crouch: 6 * gather + 2 * Math.abs(rock),
      bow: 3.4 * gather + 3 * Math.max(0, give),
      rise: 1.6 * thump * out,
      stretch: 0.014 * thump,
      bend: 2 * rock,
      lean: 0.03 * rock,
      tilt: 0.05 * out + 0.08 * rock,
      headY: 1.6 * gather,
      pitch: 0.42 * gather + 0.16 * (out - Math.max(0, give)) - 0.12 * give,
    });
    m.step("near", { x: 4 * Math.max(0, give), y: -3 * Math.max(0, give) + 7 * pulse(t, LOVE_GIVE - 0.14, 0.24) });
    m.face(t < 0.28 ? "shy" : t < LOVE_GIVE - 0.16 ? "eager" : left > 0.5 ? "happy" : "shy");
    if (gather > 0.6) m.shut();

    const chest = m.body(0, 84);
    const offered = m.body(0, 92);
    const k = clamp(give, -0.2, 1);
    const center = { x: chest.x + (offered.x - chest.x) * k, y: chest.y + (offered.y - chest.y) * k - 1.5 * thump };
    const scale = burst ? 0 : Math.max(0, out) * (0.82 + 0.44 * k + 0.1 * thump);
    const wide = 5 + 9 * clamp(out, 0, 1) * (0.8 + 0.44 * k);
    const going = 1 - ease((left - 0.02) / 0.24);
    for (const hand of HANDS) {
      const side = hand === "near" ? 1 : -1;
      const hang = m.hang(hand);
      const come = m.span(hand === "near" ? 0 : 0.04, 0.28);
      const to = { x: center.x + m.side * side * wide, y: center.y + 5 * clamp(out, 0, 1) };
      const at = { x: hang.x + (to.x - hang.x) * come, y: hang.y + (to.y - hang.y) * come };
      m.hand(hand, { x: at.x + (hang.x - at.x) * going, y: at.y + (hang.y - at.y) * going }, { elbow: 0.1 + 0.34 * come * (1 - going), layer: come > 0.3 && going < 0.9 ? (hand === "near" ? 1 : 2) : 0, hz: settling(t) });
    }
    if (scale > 0.02) carryBetween(m, LOVE_HEART, scale, 5);

    if (m.passed(LOVE_OUT)) m.sound("pop", { loudness: 0.6 });
    if (m.passed(LOVE_OUT - 0.1)) for (const out of [-1, 1]) m.emit("sparkle", m.body(out * 24, 72), { vx: out * 30, vy: -26, size: 0.75 });
    if (t > LOVE_GIVE && left > 0.4 && m.every(0.2)) {
      const out = Math.floor(t / 0.2) % 2 === 0 ? 1 : -1;
      // 얼굴을 가리지 않게 양옆으로 퍼진다.
      m.emit("heart", m.body(out * 26, 74), { vx: out * (46 + 18 * (Math.floor(t / 0.4) % 3)), vy: -92, size: 0.7 + 0.15 * (Math.floor(t / 0.2) % 4) });
    }
    if (burst && left + m.dt >= LOVE_BURST) {
      m.sound("twinkle", { loudness: 0.5 });
      for (let n = 0; n < 8; n++) {
        const out = n < 4 ? -1 : 1;
        const up = 0.1 + (n % 4) * 0.3;
        m.emit("heart", { x: center.x + out * 8, y: center.y }, { vx: out * Math.cos(up) * 150, vy: -Math.sin(up) * 150, size: 0.6 + (n % 2) * 0.25 });
      }
    }
  },
});

/** 노래의 한 박(초). 몸은 두 박에 한 번 좌우로 흔들리고 발끝은 박마다 까딱인다 */
const BEAT = 0.42;
const listen = (body: ICareBody): IRoutine => ({
  seconds: body.seconds(),
  hit: 0.4,
  play(m) {
    const { t } = m;
    const left = body.seconds() - t;
    const on = m.span(0.1, 0.6) * ease(left / 0.3);
    const cheer = m.hold(body.seconds() - 0.86, body.seconds(), 0.2, 0.2);
    const bar = Math.sin((t * Math.PI) / BEAT / 2);
    const tap = Math.abs(Math.sin((t * Math.PI) / BEAT));
    const swing = on * (1 - 0.6 * cheer);
    m.pose({ bend: 3.4 * bar * swing, tilt: 0.1 * Math.sin((t * Math.PI) / BEAT / 2 - 0.5) * swing, headY: 1.3 * tap * on, rise: 1.6 * tap * cheer, pitch: 0.1 * on - 0.22 * cheer, yaw: 0.16 * bar * swing });
    m.step("far", { y: 5 * tap * on });
    m.step("near", { y: 5 * (1 - tap) * cheer });
    m.face(cheer > 0.3 ? "happy" : "munch");
    if (cheer < 0.3 && t > 0.9) m.shut();

    // 응원봉은 팔꿈치를 축으로 크게 흔들고, 봉은 손보다 늦게 넘어간다.
    const late = Math.sin((t * Math.PI) / BEAT / 2 - 0.45);
    const raised = m.span(0.1, 0.56) * ease((left - 0.02) / 0.24);
    const stick = m.body(34 + 7 * bar * (1 - cheer), 48 - 16 * cheer - 3 * tap * cheer + 2.4 * bar * bar);
    const lap = m.body(M.hipX * 1.4, M.yc);
    m.hand("near", arc(lap, stick, raised, -16 * m.side), { elbow: 0.16 + 0.5 * raised, layer: 1 });
    if (raised > 0.02) m.carry("near", LIGHT_STICK, { follow: 0, grip: "wrap", angle: (0.1 + 0.4 * late * (1 - 0.5 * cheer)) * raised, scale: 1.1 * clamp(raised * 1.6, 0, 1) });
    const knee = m.body(-M.hipX * 1.4, M.yc - 5 * tap * on);
    const fist = m.body(-26, 40 - 4 * tap);
    m.hand("far", arc(knee, fist, cheer, 16 * m.side), { elbow: 0.16 + 0.5 * cheer, layer: cheer > 0.1 ? 1 : 0 });
    if (m.passed(body.seconds() - 0.7)) m.haptic("soft");
  },
});

/** 재우기의 차례(초). 몸을 옮기고 침대를 올리는 petStage.ts가 같이 본다. wake와 hop은 끝에서부터 센다 */
export const SLEEP = { bed: 0.62, jump: 0.94, land: 1.44, lay: 1.72, laid: 2.3, pull: 2.16, pulled: 2.78, drift: 3.02, wake: 0.95, hop: 0.46 } as const;
/** 이불이 허리에서 턱까지 올라온 정도 */
export const blanketAt = (t: number, left: number) => track(t, [[SLEEP.pull, 0], [SLEEP.pulled, 1]]) * ease((left - SLEEP.wake + 0.34) / 0.34);
/** 이불 끝을 쥔 손가락이 보이는 정도. 잠들면 이불 속으로 넣는다 */
export const gripAlphaAt = (t: number) => clamp((t - SLEEP.pull + 0.06) / 0.08, 0, 1) * (1 - ease((t - SLEEP.drift - 0.5) / 0.3));

const sleep = (body: ICareBody): IRoutine => ({
  seconds: body.seconds(),
  hit: SLEEP.land,
  play(m) {
    const t = body.isStill ? Math.max(m.t, SLEEP.drift + 1) : m.t;
    const left = body.seconds() - m.t;
    const isTired = body.mind().energy < LOW;
    const hold = (from: number, to: number, rise = 0.2, fall = 0.25) => ease((t - from) / rise) * (1 - ease((t - to) / fall));
    const yawn = hold(0.04, SLEEP.jump - 0.3, 0.26, 0.2);
    const coil = Math.max(pulse(t, SLEEP.jump - 0.2, 0.26), pulse(left, SLEEP.hop - 0.06, 0.26));
    const thud = pulse(t, SLEEP.land - 0.02, 0.24);
    const back = pulse(t, SLEEP.laid - 0.12, 0.3);
    const pulling = pulse(t, SLEEP.pull, SLEEP.pulled - SLEEP.pull);
    const isAsleep = t > SLEEP.drift && left > SLEEP.wake;
    const woken = ease((SLEEP.wake - left) / 0.2);
    // 졸린 눈은 감겼다 떠졌다 하다가 감긴다.
    const nod = hold(SLEEP.land, SLEEP.lay, 0.2, 0.2) * (isTired ? 1 : 0.5);
    m.pose({
      stretch: 0.03 * yawn - 0.02 * thud - 0.014 * back,
      rise: 2 * yawn,
      crouch: 9 * coil + 4 * thud,
      tilt: 0.1 * yawn + 0.07 * nod * Math.sin(t * 5) + (isAsleep ? 0.06 * ease((t - SLEEP.drift) / 0.5) : 0),
      headY: -0.8 * yawn + 2 * nod + 2.2 * back - 1.6 * pulling,
      pitch: -0.3 * yawn + 0.3 * nod + 0.24 * pulling - 0.1 * woken,
      mouth: 0.4 + 0.9 * yawn + (isAsleep ? 0.6 : 0),
    });
    m.face(yawn > 0.3 ? "sleepy" : isAsleep ? "asleep" : left < SLEEP.wake ? "eager" : t < SLEEP.jump ? "drowsy" : isTired || t > SLEEP.pulled ? "drowsy" : "munch");

    // 하품하는 입은 한 손으로 가리고, 이불은 두 손으로 끝을 쥐고 끌어 올린다.
    const cover = hold(0.1, SLEEP.jump - 0.34, 0.24, 0.24);
    const swing = hold(SLEEP.jump, SLEEP.land - 0.14, 0.16, 0.2) + hold(body.seconds() - SLEEP.hop, body.seconds() - 0.16, 0.12, 0.14);
    for (const hand of HANDS) {
      const isNear = hand === "near";
      const out = isNear ? 1 : -1;
      const hang = m.hang(hand);
      const lips = { x: m.mouth().x + m.side * 7, y: m.mouth().y + 5 };
      const aloft = m.body(out * 56, 60);
      const fold = body.edge?.();
      const edge = fold && m.spot(fold.x + m.side * out * fold.half, fold.y);
      const k = isNear ? cover : 0;
      const at = arc(hang, lips, k, -10 * out * m.side);
      const up = arc(at, aloft, clamp(swing, 0, 1), 20 * out * m.side);
      const grab = edge ? hold(SLEEP.land + 0.1, body.seconds() - SLEEP.hop - 0.1, 0.24, 0.1) : 0;
      m.hand(hand, { x: up.x + ((edge?.x ?? 0) - up.x) * grab, y: up.y + ((edge?.y ?? 0) - up.y) * grab }, { elbow: 0.1 + 0.4 * Math.max(k, swing * 2, grab * 0.5), layer: k > 0.2 ? 1 : 0 });
      const tuck = pulse(t, SLEEP.jump + 0.04, SLEEP.land - SLEEP.jump - 0.06) + pulse(left, 0.04, SLEEP.hop - 0.06);
      m.step(hand, { y: (isNear ? 14 : 9) * tuck });
    }
    if (m.passed(SLEEP.land)) {
      m.sound("thud", { loudness: 0.3 });
      m.haptic("soft");
    }
    if (m.passed(SLEEP.pull)) m.sound("rustle", { loudness: 0.5 });
  },
});

const ROUTINES: Record<TCareRoutine, (body: ICareBody) => IRoutine> = { eat, sleep, hug, pat, love, listen, full, savor: cupped(false), shy: cupped(true), bask };
export const careRoutineOf = (name: TCareRoutine, body: ICareBody) => ROUTINES[name](body);

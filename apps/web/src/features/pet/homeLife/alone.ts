import { M, MOUTH_Y } from "@/features/pet/body.js";
import type { IMoves, IRoutine, THand, TPathKey } from "@/features/pet/routine";
import { clamp, ease, easeBack, easeOut, pulse, track } from "@/features/pet/timing";
import { chin, clasp, during, lap, pocket, raise, routine, shown } from "./body";
import { DUSTER, MUG, OPEN_BOOK, TURNING_BOOK } from "./things";

/** 가구 없이 혼자 하는 것과, 자리에 앉아서 하는 것. 앉은 몸은 actor.ts가 접어 두어서 여기서는 윗몸과 손만 움직인다 */

const HANDS: readonly THand[] = ["near", "far"];

/** 깍지 끼고 기지개를 켠 뒤 어깨를 툭 떨어뜨린다 */
export const stretch = (): IRoutine =>
  routine(4.4, (m, seconds) => {
    const { t } = m;
    const up = track(t, [[0.5, 0], [1.35, 1], [2.75, 1], [3.15, 0]]);
    const sway = Math.sin((t - 1.3) * 2.3) * m.hold(1.3, 2.7, 0.3, 0.3);
    const drop = pulse(t, 3, 0.6);
    m.pose({ rise: 7 * up, stretch: 0.045 * up - 0.03 * drop, bend: 5 * sway, lean: 0.03 * sway, tilt: -0.05 * sway, bow: 3.5 * drop, headY: 1.5 * drop - 1.5 * up, pitch: -0.3 * up + 0.2 * drop, mouth: 1 + 0.5 * pulse(t, 1.2, 1.3) });
    for (const hand of HANDS) {
      const out = hand === "near" ? 1 : -1;
      const top = m.body(out * 5, -12);
      m.hand(hand, m.path([[0, m.hang(hand)], [0.55, m.body(out * 7, 108)], [0.95, m.body(out * 22, 62)], [1.4, top, easeOut], [2.75, top], [3.1, m.body(out * 40, 52)], [3.7, m.hang(hand)]]), { elbow: 0.5 + 1.5 * up, layer: up < 0.5 && t < 1.2 ? 1 : 0 });
    }
    m.face(up > 0.6 && t < 2.8 ? "wince" : t > 2.9 && t < seconds - 0.4 ? "happy" : undefined);
  });

/** 눈을 감고 몸을 좌우로 흔들며 콧노래를 부른다 */
export const hum = (): IRoutine =>
  routine(6.2, (m, seconds) => {
    const on = during(m, seconds);
    const beat = Math.sin(m.t * 3.4);
    m.pose({ bend: 3.4 * beat * on, lean: 0.022 * beat * on, tilt: 0.07 * Math.sin(m.t * 3.4 - 0.5) * on, turn: 0.18 * Math.sin(m.t * 1.7) * on, shift: 2.5 * beat * on, pitch: -0.08 * on, yaw: 0.16 * beat * on });
    // 뒷짐 진 손은 몸에 가려 보이지 않는다.
    for (const hand of HANDS) m.hand(hand, raise(m, hand, [0.1, 0.8, seconds - 0.8, seconds - 0.1], m.body(hand === "near" ? 9 : -9, 112 + 1.5 * beat)), { elbow: 0.34, layer: 1 });
    m.step("near", { y: 3 * Math.max(0, -beat) * on });
    if (m.every(1.05) && m.t > 0.8 && m.t < seconds - 1) m.emit("note", m.body(m.round % 2 ? -20 : 24, 20), { vx: 14, vy: -32, size: 0.75 });
    m.face(on > 0.8 ? "yum" : undefined);
  });

/** 먼지떨이를 꺼내 벽 쪽을 위에서 아래로 턴다 */
export const dustWall = (): IRoutine =>
  routine(6.4, (m, seconds) => {
    const { t } = m;
    const on = m.hold(0.9, 4.7, 0.35, 0.35);
    const row = clamp((t - 1) / 3.7, 0, 1);
    const flick = Math.sin(t * 13);
    const dusty = m.hold(4.75, 5.6, 0.2, 0.2);
    m.pose({ turn: 0.62 * on, rise: 5 * on * (1 - row), bow: 9 * on * row, bend: 4 * on, lean: 0.02 * on, twist: 0.06 * flick * on, tilt: 0.05 * on - 0.05 * dusty, headY: 0.8 * dusty });
    const at = m.body(46 + 4 * flick, 24 + 62 * row);
    m.hand("near", m.path([[0, m.hang("near")], [0.4, pocket(m, "near")], [0.95, m.body(40, 40)], [1.1, at], [4.7, at], [5.05, m.body(30, 100)], [5.5, pocket(m, "near")], [6.1, m.hang("near")]]), { hz: on > 0.5 ? 12 : 8 });
    m.hand("far", raise(m, "far", [0.7, 1.2, 4.6, 5.2], m.body(-15, 112)));
    const size = shown(m, 0.32, 5.55);
    if (size > 0) m.carry("near", DUSTER, { scale: size, angle: 0.5, follow: 0.9, grip: "wrap" });
    if (on > 0.8 && m.every(0.48)) m.emit("dust", m.body(66, 30 + 62 * row), { vx: 10, vy: 12, size: 0.5 });
    m.look(m.floor(60, 150 - 80 * row), 0);
    m.face(dusty > 0.3 ? "wince" : on > 0.5 ? "focus" : t > 5.7 && t < seconds - 0.2 ? "munch" : undefined);
  });

/** 옷매무새를 만지고 자락을 턴다 */
export const tidyUp = (): IRoutine =>
  routine(4, (m, seconds) => {
    const { t } = m;
    const on = during(m, seconds);
    const pat = Math.abs(Math.sin((t - 1.7) * 8)) * m.hold(1.7, 2.9, 0.1, 0.1);
    m.pose({ bow: 5 * on * m.hold(0.3, 2.9, 0.3, 0.3), pitch: 0.55 * m.hold(0.2, 2.9, 0.25, 0.3), tilt: 0.05 * Math.sin(t * 2), twist: 0.1 * Math.sin(t * 3.2) * on, bend: 1.5 * Math.sin(t * 3.2) * on, rise: 2 * pulse(t, 3, 0.5) });
    for (const hand of HANDS) {
      const out = hand === "near" ? 1 : -1;
      m.hand(hand, m.path([[0, m.hang(hand)], [0.5, m.body(out * 13, 84)], [0.9, m.body(out * 12, 92)], [1.5, m.body(out * 13, 112), easeOut], [2, m.body(out * (17 + 5 * pat), 120)], [2.9, m.body(out * (17 + 5 * pat), 122)], [3.5, m.hang(hand)]]), { elbow: 0.42, layer: 1, hz: 11 });
    }
    m.face(t > 2.9 && t < seconds - 0.2 ? "happy" : undefined);
  });

/** 얼굴 앞에서 책을 받친 두 손의 가운데. 책은 가까운 손에 달아 그린다 */
export const holdBook = (m: IMoves, k: number, y: number, flip: number | undefined) => {
  const middle = m.body(0, y);
  const [near, far] = [m.palm("near"), m.palm("far")];
  const art = flip === undefined ? OPEN_BOOK : TURNING_BOOK[clamp(Math.floor(flip * TURNING_BOOK.length), 0, TURNING_BOOK.length - 1)]!;
  const center = { x: (near.x + far.x) / 2, y: middle.y };
  m.carry("far", art, { follow: 0, scale: k, grip: "cover", x: m.side * (center.x - far.x), y: center.y - far.y });
};

const PAGE_EVERY = 5.2;
const PAGE_TURN = 0.6;
/** 책을 읽는 동안의 머리와 손. from부터 to까지 몇 초마다 한 장씩 넘긴다 */
export const reading = (m: IMoves, from: number, to: number, y: number) => {
  const { t } = m;
  const since = (t - from - 2.4) % PAGE_EVERY;
  const isTurning = t > from + 2.4 && t < to - 0.8 && since < PAGE_TURN;
  const flip = isTurning ? since / PAGE_TURN : undefined;
  const line = (((t - from) * 0.55) % 1) * 2 - 1;
  const smile = Math.sin((t - from) * 0.83) > 0.55;
  const grip = (hand: THand) => m.body((hand === "near" ? 1 : -1) * 16.5, y + 6);
  const near = grip("near");
  return {
    far: grip("far"),
    near: flip === undefined ? near : { x: near.x - m.side * 26 * Math.sin(flip * Math.PI), y: near.y - 13 * Math.sin(flip * Math.PI) },
    flip,
    yaw: 0.1 * line,
    face: smile ? ("munch" as const) : undefined,
  };
};

/** 앉아서 책을 읽는다 */
export const readSeated = (seconds: number): IRoutine =>
  routine(
    seconds,
    (m, total) => {
      const { t } = m;
      const [open, close] = [1.5, total - 1.5];
      const on = m.hold(0.7, close, 0.6, 0.5);
      const book = reading(m, open, close, 96);
      const breath = Math.sin(t * 1.3);
      m.pose({ bow: 4 * on, pitch: 0.5 * on, yaw: book.yaw * on, tilt: 0.04 * Math.sin(t * 0.5) * on, bend: 0.8 * breath, headY: 1 * on });
      for (const hand of HANDS) {
        const out = hand === "near" ? 1 : -1;
        const to = hand === "near" ? book.near : book.far;
        const keys: TPathKey[] = [[0.1, lap(m, hand)], [0.55, m.body(out * 20, 124)], [1.25, to, easeOut], [close, to], [close + 0.55, m.body(out * 20, 124)], [total - 0.3, lap(m, hand)]];
        m.hand(hand, m.path(keys), { elbow: 0.3, layer: 1 });
      }
      const size = m.span(0.45, 0.75) * (1 - m.span(close + 0.35, close + 0.6));
      if (size > 0) holdBook(m, 0.9 * size, 96, book.flip);
      m.face(on > 0.8 ? book.face : undefined);
    },
    { calm: [2, seconds - 2] },
  );

/** 두 손으로 머그잔을 감싸고 몇 모금 마신다 */
export const sipSeated = (seconds: number): IRoutine =>
  routine(
    seconds,
    (m, total) => {
      const { t } = m;
      const end = total - 1.2;
      const gap = 4.6;
      const since = t > 1.6 && t < end - 1.6 ? (t - 1.6) % gap : 99;
      const sip = track(since, [[0, 0], [0.7, 1], [1.5, 1], [2.1, 0]]);
      const warm = track(since, [[1.9, 0], [2.3, 1], [3.4, 1], [3.9, 0]]);
      m.pose({ pitch: 0.2 * (1 - sip) * during(m, total) - 0.16 * sip, headY: -0.6 * sip, tilt: 0.05 * warm, bend: 0.8 * Math.sin(t * 1.2), bow: 1.4 * warm });
      const rest = { x: 0, y: 92 };
      const at = { x: rest.x, y: rest.y + (MOUTH_Y + 10 - rest.y) * sip };
      for (const hand of HANDS) {
        const out = hand === "near" ? 1 : -1;
        const to = m.body(out * 7, at.y + 2);
        m.hand(hand, m.path([[0.1, lap(m, hand)], [0.5, m.body(out * 20, 122)], [1.1, to, easeOut], [end, to], [end + 0.5, m.body(out * 20, 122)], [total - 0.2, lap(m, hand)]]), { elbow: 0.3, layer: 1 });
      }
      const size = m.span(0.45, 0.72) * (1 - m.span(end + 0.3, end + 0.5));
      if (size > 0) m.carry("far", MUG, { follow: 0, scale: 1.05 * size, grip: "cover", x: m.side * (m.body(0, 0).x - m.palm("far").x), y: m.body(0, at.y).y - m.palm("far").y });
      if (sip > 0.8) m.shut();
      m.face(warm > 0.4 ? "yum" : undefined);
    },
    { calm: [1.8, seconds - 1.8] },
  );

/** 꾸벅꾸벅 존다. 고개가 천천히 떨어지다 화들짝 들린다 */
export const doze = (seconds: number): IRoutine =>
  routine(
    seconds,
    (m, total) => {
      const { t } = m;
      const gap = 4.8;
      const since = t % gap;
      const isLast = t > total - gap;
      const sink = ease(since / 3.4) * (1 - ease((since - 3.6) / 0.22));
      const jerk = pulse(since, 3.6, 0.5);
      const out = ease((total - t) / 0.6);
      m.pose({ pitch: 0.62 * sink * out, headY: 4 * sink * out - 2 * jerk, tilt: 0.16 * sink * out, bow: 4 * sink * out, bend: 2 * sink * out, stretch: 0.02 * jerk });
      for (const hand of HANDS) m.hand(hand, lap(m, hand), { elbow: 0.16 });
      if (m.every(1.5) && sink > 0.5) m.emit("sleep", m.body(20, 18), { vx: 12, vy: -24, size: 0.7 });
      m.face(isLast && since > 3.7 ? undefined : since > 3.62 && since < 4.1 ? "surprised" : sink > 0.3 ? "asleep" : "drowsy");
    },
    { calm: [1, seconds - 1] },
  );

/** 앉아서 창가나 방을 둘러보며 쉰다. 무릎을 토닥이고 발끝을 까딱인다 */
export const restSeated = (seconds: number): IRoutine =>
  routine(
    seconds,
    (m, total) => {
      const { t } = m;
      const on = during(m, total);
      const glance = track(t % 9, [[1.4, 0], [1.9, 1], [3.6, 1], [4.1, 0], [5.6, 0], [6.1, -0.8], [7.6, -0.8], [8.2, 0]]);
      const pat = Math.max(0, Math.sin(t * 5.4)) * m.hold(3.8, 5.6, 0.3, 0.3);
      m.pose({ yaw: 0.34 * glance * on, turn: 0.2 * track((t - 0.15) % 9, [[1.4, 0], [1.9, 1], [3.6, 1], [4.1, 0], [5.6, 0], [6.1, -0.8], [7.6, -0.8], [8.2, 0]]) * on, tilt: 0.05 * Math.sin(t * 0.8) * on, bend: 1.3 * Math.sin(t * 1.1) * on, pitch: -0.05 * on });
      m.hand("far", lap(m, "far"), { elbow: 0.16 });
      m.hand("near", { x: lap(m, "near").x, y: lap(m, "near").y - 4 * pat }, { elbow: 0.16 });
      m.face(glance > 0.8 ? "munch" : undefined);
    },
    { calm: [0.8, seconds - 0.8] },
  );

/** 앉은 채로 텔레비전을 보다가 깔깔 웃는다 */
export const watchSeated = (seconds: number, at: { x: number; y: number }, poke: () => void): IRoutine =>
  routine(
    seconds,
    (m, total) => {
      const { t } = m;
      const on = during(m, total);
      const laugh = m.hold(4.4, 5.9, 0.15, 0.4) + m.hold(total - 4, total - 2.8, 0.15, 0.4);
      const shake = Math.sin(t * 17) * laugh;
      if (m.every(1.5) && t > 0.5 && t < total - 1.5) poke();
      m.pose({ turn: 0.5 * on, tilt: 0.05 * Math.sin(t * 0.7) * on - 0.05 * laugh, bow: 3 * on - 3 * laugh + shake, bend: 2 * on, headY: 0.8 * shake });
      m.look(at, 0.8 * on);
      m.hand("far", lap(m, "far"), { elbow: 0.16 });
      m.hand("near", raise(m, "near", [4.2, 4.6, 5.9, 6.5], m.body(4, MOUTH_Y + 8), lap(m, "near")), { elbow: 0.3, layer: laugh > 0.3 ? 1 : 0 });
      m.face(laugh > 0.3 ? "happy" : Math.sin(t * 0.9) > 0.8 ? "eager" : undefined);
    },
    { calm: [1, seconds - 1] },
  );

/** 창가나 천장을 올려다본다. isNight면 하늘을 오래 보며 손을 모은다 */
export const gaze = (at: { x: number; y: number }, seconds: number, isPointing = false): IRoutine =>
  routine(
    seconds,
    (m, total) => {
      const { t } = m;
      const on = during(m, total, 0.6, 0.7);
      const body = m.span(0.15, 0.85) * (1 - m.span(total - 0.75, total - 0.1));
      const sway = Math.sin(t * 0.9);
      const wonder = m.hold(total * 0.45, total - 1.2, 0.3, 0.3);
      m.pose({ turn: 0.6 * body, lean: 0.012 * sway * on, bend: 1.4 * sway * on, rise: 2.4 * pulse(t, total * 0.42, 0.7), tilt: 0.09 * wonder, headY: -1 * on });
      m.look({ x: at.x + 9 * Math.sin(t * 0.7), y: at.y }, on);
      if (isPointing) {
        const up = m.hold(1, 2.1, 0.3, 0.35);
        m.hand("near", m.path([[0.5, m.hang("near")], [0.85, m.body(38, 96)], [1.25, m.body(46, 30), easeOut], [2.1, m.body(46, 30)], [2.6, m.body(22, 92)], [3.1, clasp(m, "near")], [total - 1, clasp(m, "near")], [total - 0.4, m.hang("near")]]), { layer: up > 0.5 ? 0 : 1 });
        m.hand("far", raise(m, "far", [2.3, 3, total - 1, total - 0.4], clasp(m, "far")), { layer: 1 });
      } else {
        // 한 팔로 반대쪽 팔꿈치를 받치고 턱을 괸다.
        m.hand("near", raise(m, "near", [0.9, 1.7, total - 1.1, total - 0.3], chin(m)), { elbow: 0.25, layer: 1 });
        m.hand("far", raise(m, "far", [0.8, 1.5, total - 1.1, total - 0.3], m.body(8, M.yw + 4)), { elbow: 0.3, layer: 1 });
      }
      if (m.passed(total * 0.5)) m.emit("sparkle", m.body(22, 12), { vx: 8, vy: -16, size: 0.7 });
      m.face(wonder > 0.5 ? "munch" : undefined);
    },
    { calm: [1.9, seconds - 1.3] },
  );

/** 집에서도 이쪽을 보고 손을 흔드는 대신 손가락 하트처럼 작게 인사한다 */
export const peekaboo = (): IRoutine =>
  routine(3.2, (m, seconds) => {
    const on = during(m, seconds);
    const pop = track(m.t, [[0.7, 0], [1, 1, easeBack], [2.5, 1], [2.9, 0]]);
    m.pose({ bend: 4 * on, tilt: 0.1 * on, lean: 0.02 * on, rise: 2 * pop * Math.abs(Math.sin((m.t - 1) * 5)) });
    m.hand("near", raise(m, "near", [0.15, 0.8, seconds - 0.8, seconds - 0.2], m.body(20, 46 - 2 * Math.sin(m.t * 9) * pop)), { elbow: 0.5, layer: 1, hz: 11 });
    m.face(pop > 0.5 ? "happy" : undefined);
  });

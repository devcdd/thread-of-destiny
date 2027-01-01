import { M, MOUTH_Y } from "@/features/pet/body.js";
import type { IHeldArt } from "@/features/pet/heldProp";
import type { IMoves, IRoutine, TPathKey } from "@/features/pet/routine";
import { clamp, ease, easeIn, easeOut, pulse, track } from "@/features/pet/timing";
import { holdBook, reading } from "./alone";
import { carryAt, chin, clasp, during, levelAt, pocket, raise, routine, shown, TOWARD, visit, type IGrip } from "./body";
import { BRUSH, CAN_TIP, CANDY, CLOSED_BOOK, CLOTH, DART, GUITAR, MILK, MUG, PALETTE, POURING_CAN, RECORD, SNACK, SNOWGLOBE, SODA, STICK, TEDDY, toward, WATERING_CAN } from "./things";

/** 가구를 쓰는 안무. 눈이 먼저 가고, 다가서서 손이 닿고, 바라보다가 손을 거둔다 */

export type TChore = (grip: IGrip) => IRoutine;

/** 손이 닿는 데의 그림판 좌표. 방에 붙어 있어서 몸이 움직여도 그 자리다 */
const spot = (m: IMoves, { at }: IGrip, dx = 0, dy = 0) => m.spot(at.x + m.side * dx, at.y + dy);

/** 물뿌리개를 드는 가장 높은 데(그림판). 가슴께다 */
const WATER_HIGH = 80;
/** 잎 사이로 내리는 깊이. 키가 작으면 가슴께가 화분보다 낮아서 더 내리면 물이 빗나간다 */
const LEAF_DEEP = 26;

/** 물뿌리개로 물을 준다 */
export const water: TChore = grip =>
  routine(
    6.2,
    (m, seconds) => {
      const { t } = m;
      const pour = m.hold(1.75, 3.7, 0.3, 0.3);
      const sweep = Math.sin((t - 1.8) * 2.2) * pour;
      const glad = m.hold(4.1, 5.5, 0.25, 0.3);
      m.pose({ ...levelAt(m, { x: grip.at.x, y: grip.at.y - 26 }, m.hold(0.9, 4, 0.5, 0.5)), turn: TOWARD * during(m, seconds), bend: 3 * pour + 2 * sweep, lean: 0.02 * pour, tilt: 0.06 * pour + 0.07 * glad, shift: 3 * pour });
      // 주둥이가 손보다 앞에 있어서 그만큼 물러서 든다.
      const over = spot(m, grip, -19 * m.scale, -34 * m.scale);
      // 잎이 높은 화분은 잎 사이로 물을 준다. 잎 위까지 들면 물뿌리개가 얼굴을 가린다.
      over.y += clamp(m.body(0, WATER_HIGH).y - over.y, 0, LEAF_DEEP * m.scale);
      const above = { x: over.x + m.side * 4 * sweep, y: over.y };
      m.hand("near", m.path([[0, m.hang("near")], [0.45, pocket(m, "near")], [1, m.body(30, 112)], [1.6, above, easeOut], [3.9, above], [4.5, m.body(26, 114)], [5.1, pocket(m, "near")], [5.8, m.hang("near")]]), { layer: t > 0.8 && t < 4.7 ? 1 : 0 });
      m.hand("far", raise(m, "far", [0.9, 1.5, 4, 4.7], m.body(6, 112)), { elbow: 0.3, layer: 1 });
      const size = shown(m, 0.38, 5.2);
      if (size > 0) m.carry("near", toward(m.side, pour > 0.85 ? POURING_CAN[Math.floor(t * 12) % 2]! : WATERING_CAN), { follow: 0, angle: CAN_TIP * pour, scale: size, grip: "wrap" });
      if (m.passed(2.2)) grip.poke();
      m.look(grip.at, m.hold(0, 5, 0.3, 0.4));
      m.face(glad > 0.5 ? "happy" : pour > 0.5 ? "munch" : undefined);
    },
    { hit: 1.9 },
  );

/** 책을 꺼내 선 채로 몇 쪽 읽고 도로 꽂는다 */
export const browse: TChore = grip => {
  const [open, close] = [2.1, 12.4];
  return routine(
    15.2,
    m => {
      const { t } = m;
      const y = 90;
      const on = m.hold(1.8, close, 0.4, 0.4);
      const book = reading(m, open, close, y);
      const low = Math.max(m.hold(0.2, 1.1, 0.4, 0.5), m.hold(13.3, 14, 0.4, 0.5));
      const aside = Math.max(m.hold(0.1, 1.2, 0.4, 0.5), m.hold(13.1, 14.3, 0.4, 0.5));
      m.pose({ ...levelAt(m, grip.at, low), turn: TOWARD * aside + 0.12 * on, bend: 3 * aside + 0.8 * Math.sin(t * 1.1) * on, lean: 0.012 * Math.sin(t * 0.8) * on, tilt: 0.05 * Math.sin(t * 0.45) * on, yaw: on > 0.2 ? book.yaw * on : undefined, pitch: on > 0.2 ? 0.48 * on : undefined });
      const shelf = spot(m, grip);
      const keys: TPathKey[] = [[0.1, m.hang("near")], [0.5, m.body(36, 100)], [0.95, shelf, easeOut], [1.15, shelf], [1.6, m.body(30, 96)], [open, book.near], [close, book.near], [12.9, m.body(36, 112)], [13.5, shelf, easeOut], [13.75, shelf], [14.3, m.body(34, 112)], [14.9, m.hang("near")]];
      // 책을 꽂으러 갈 때 팔꿈치를 옆구리에 붙여 둬야 손이 팔꿈치 밖으로 나가 그 위로 올라간다.
      m.hand("near", m.path(keys), { elbow: on > 0.4 && t < close ? 0.34 : t > close ? track(t, [[close, 0.34], [close + 0.5, 0.12]]) : undefined, layer: on > 0.2 ? 1 : 0 });
      m.hand("far", raise(m, "far", [1.1, 1.9, close + 0.1, 13.2], book.far), { elbow: 0.34, layer: 1 });
      if (t > 1.9 && t < 12.7) holdBook(m, 0.9, y, book.flip);
      else if (t >= 1.05 && t < 13.65) m.carry("near", CLOSED_BOOK, { scale: 0.85, follow: 0.5 });
      if (on < 0.2) m.look(grip.at, Math.max(m.hold(0, 1.2, 0.3, 0.4), m.hold(13, 14.2, 0.4, 0.4)));
      if (m.passed(13.6)) grip.poke();
      m.face(on > 0.8 ? book.face : undefined);
    },
    { hit: 1.05, calm: [2.6, 12] },
  );
};

/** 거울 앞에서 앞머리를 빗어 넘기고 이쪽저쪽 비춰 본다 */
export const mirror: TChore = grip =>
  routine(
    6.4,
    (m, seconds) => {
      const { t } = m;
      const on = during(m, seconds);
      const comb = m.hold(0.9, 2.9, 0.3, 0.3);
      const pose = m.hold(3.7, 5.5, 0.3, 0.35);
      const stroke = (t * 1.25) % 1;
      const turn = Math.sin((t - 3.7) * 2.6) * pose;
      m.pose({ ...levelAt(m, grip.at, 0.35 * on), turn: TOWARD * on + 0.14 * turn, tilt: -0.07 * comb + 0.1 * turn, bend: 2.5 * on + 1.4 * turn, headY: 0.8 * comb, rise: 1.5 * pulse(t, 3.5, 0.5), twist: 0.08 * turn });
      m.look({ x: grip.at.x, y: grip.at.y - 20 }, on);
      const down = ease(stroke / 0.7) * (1 - ease((stroke - 0.78) / 0.2));
      const hair = m.body(M.a + 2, 30 + 24 * down);
      m.hand("near", m.path([[0.1, m.hang("near")], [0.6, m.body(36, 92)], [1, hair], [2.9, hair], [3.5, m.body(18, 88)], [5.5, m.body(18, 88)], [6.2, m.hang("near")]]), { elbow: 0.4 + 0.5 * Math.max(comb, pose), layer: 1, hz: 10 });
      m.hand("far", m.path([[0.5, m.hang("far")], [0.9, m.body(-32, 92)], [1.3, m.body(-M.a - 2, 42 + 3 * down)], [2.9, m.body(-M.a - 2, 42)], [3.5, m.body(-15, 108)], [5.5, m.body(-15, 108)], [6.2, m.hang("far")]]), { elbow: 0.35 + 0.35 * Math.max(comb, pose), layer: 1 });
      if (m.passed(4.1)) m.emit("sparkle", m.body(24, 16), { vx: 10, vy: -22, size: 0.8 });
      m.face(pose > 0.5 ? "proud" : comb > 0.5 ? "focus" : undefined);
    },
    { hit: 1 },
  );

/** 불을 켰다 끈다. 꺼져 있으면 켜서 보다가 끄고, 켜져 있으면 껐다가 깜짝 놀라 다시 켠다 */
export const lamp: TChore = grip => {
  const { isLit } = grip;
  const first = 1.15;
  const second = isLit ? 2.75 : 4.5;
  return routine(
    second + 1.9,
    (m, seconds) => {
      const { t } = m;
      const touch = Math.max(m.hold(first - 0.3, first + 0.16, 0.3, 0.35), m.hold(second - 0.3, second + 0.16, 0.3, 0.35));
      const between = m.hold(first + 0.3, second - 0.5, 0.3, 0.3);
      const start = isLit ? pulse(t, first + 0.2, 0.5) : 0;
      m.pose({ ...levelAt(m, grip.at, touch), turn: TOWARD * during(m, seconds), bend: 3.5 * touch - 3 * start, lean: 0.025 * touch - 0.02 * between, tilt: isLit ? 0 : 0.08 * between, stretch: 0.03 * start, headY: -2 * start });
      const at = spot(m, grip);
      const wait = m.body(20, 88);
      m.hand("near", m.path([[0.1, m.hang("near")], [0.6, m.body(36, 104)], [first, at, easeOut], [first + 0.14, at], [first + 0.65, wait], [second - 0.55, wait], [second, at, easeOut], [second + 0.14, at], [second + 0.7, m.body(34, 110)], [second + 1.3, m.hang("near")]]), { layer: between > 0.5 ? 1 : 0 });
      m.hand("far", raise(m, "far", [first + 0.2, first + 0.7, second - 0.5, second + 0.2], m.body(isLit ? -10 : 8, 90)), { elbow: 0.3, layer: 1 });
      if (t >= first && t < second) grip.light(!isLit);
      if (m.passed(isLit ? second : first)) m.emit("sparkle", m.body(46, 40), { vx: 6, vy: -18, size: 0.6 });
      m.look(grip.at, m.hold(0, seconds - 0.9, 0.3, 0.4));
      m.face(start > 0.2 ? "surprised" : (between > 0.5 && !isLit) || (t > second + 0.3 && t < seconds - 0.3) ? "munch" : undefined);
    },
    { hit: first },
  );
};

/** 인형을 들어 품에 꼭 안았다가 제자리에 앉혀 둔다 */
export const cuddle: TChore = grip =>
  routine(
    9,
    m => {
      const { t } = m;
      const [take, put] = [1.05, 7.6];
      const down = Math.max(m.hold(0.1, take + 0.1, 0.6, 0.6), m.hold(put - 0.6, put + 0.1, 0.6, 0.6));
      const held = m.hold(take + 0.5, put - 0.8, 0.4, 0.4);
      const rock = Math.sin((t - 1.6) * 2.5) * held;
      const squeeze = m.hold(2.4, 3.5, 0.25, 0.3) + m.hold(4.9, 5.9, 0.25, 0.3);
      const at = spot(m, grip);
      m.pose({ ...levelAt(m, grip.at, down), turn: TOWARD * down + 0.1 * rock, bend: 5 * down + 2 * rock, lean: 0.03 * down + 0.02 * rock, tilt: 0.1 * squeeze + 0.03 * rock, headY: 1.6 * squeeze, shift: 4 * down });
      const hug = m.body(0, 120 - 2 * squeeze);
      const middle = m.path([[take, at], [take + 0.8, hug], [put - 0.9, hug], [put, at]]);
      // 안을 때는 두 손이 가운데를 지나 엇갈려서 아래팔이 곰의 배를 감싼다.
      const half = m.side * (17 - 25 * held);
      const near = { x: middle.x + half, y: middle.y + 1 * held };
      const far = { x: middle.x - half, y: middle.y + 9 * held };
      const shape = { elbow: held > 0.5 ? 0.5 : undefined, hz: 11 } as const;
      m.hand("near", m.path([[0.1, m.hang("near")], [0.6, m.body(38, 120)], [take, near], [put + 0.08, near], [put + 0.7, m.body(34, 126)], [put + 1.2, m.hang("near")]]), { ...shape, layer: 1 });
      m.hand("far", m.path([[0.1, m.hang("far")], [0.6, m.body(4, 124)], [take, far], [put + 0.08, far], [put + 0.6, m.body(0, 128)], [put + 1.2, m.hang("far")]]), { ...shape, layer: 2 });
      if (t >= take && t < put) {
        grip.lift();
        carryAt(m, "near", TEDDY, middle, { scale: (grip.k / m.scale) * (1 - 0.1 * held), angle: 0.06 * rock });
      }
      if (m.passed(put)) grip.poke();
      if (m.passed(2.7) || m.passed(5.2)) m.emit("heart", m.body(20, 30), { vx: 12, vy: -30, size: 0.9 });
      m.look(grip.at, m.hold(0, take, 0.3, 0.3) + m.hold(put - 0.5, put + 0.7, 0.3, 0.4));
      m.face(squeeze > 0.4 ? "happy" : held > 0.6 ? "munch" : undefined);
    },
    { hit: 1.05 },
  );

/** 천천히 세 번 쓰다듬는다 */
export const stroke: TChore = grip =>
  routine(
    6,
    (m, seconds) => {
      const { t } = m;
      const on = m.hold(0.1, 4.6, 0.6, 0.65);
      const isOn = t > 1.15 && t < 4.45;
      const since = clamp((t - 1.15) / 1.1, 0, 2.999) % 1;
      const along = isOn ? ease(since / 0.62) * (1 - ease((since - 0.66) / 0.32)) : 0;
      const up = isOn ? 4 * pulse(since, 0.64, 0.36) : 0;
      m.pose({ ...levelAt(m, grip.at, on), turn: TOWARD * on, bend: 5 * on + 2 * along, lean: 0.02 * on, tilt: 0.08 * on + 0.03 * Math.sin(t * 2) * on, shift: 4 * on });
      const at = spot(m, grip, 12 * along - 5, -up);
      m.hand("near", m.path([[0.1, m.hang("near")], [0.6, m.body(38, 112)], [1.1, at, easeOut], [4.5, at], [5, m.body(36, 120)], [5.6, m.hang("near")]]), { hz: 11 });
      m.hand("far", raise(m, "far", [0.2, 0.9, 4.5, 5.2], m.body(-6, 140)), { elbow: 0.3 });
      if (m.passed(1.25) || m.passed(3.4)) grip.poke();
      m.look(grip.at, m.hold(0, 4.9, 0.3, 0.4));
      m.face(t > 1.2 && t < seconds - 0.6 ? "happy" : undefined);
    },
    { hit: 1.2 },
  );

/** 고개를 들이밀고 들여다본다 */
export const peek: TChore = grip =>
  routine(
    5.6,
    (m, seconds) => {
      const { t } = m;
      const on = m.hold(0.2, 4.3, 0.6, 0.65);
      const shift = track(t, [[1.8, 0], [2.2, 1], [3, 1], [3.4, -0.4]]);
      m.pose({ ...levelAt(m, { x: grip.at.x, y: grip.at.y + 22 }, on), turn: TOWARD * on, bend: (6 + 3 * shift) * on, lean: 0.03 * on, tilt: (0.04 + 0.1 * shift) * on, headX: 2.5 * shift * on, shift: 4 * on });
      m.hand("near", raise(m, "near", [0.3, 1, 4.1, 4.9], m.body(17, 128)), { elbow: 0.45 });
      m.hand("far", raise(m, "far", [0.3, 1, 4.1, 4.9], m.body(-8, 130)), { elbow: 0.4 });
      if (m.passed(1.9)) grip.poke();
      m.look(grip.at, m.hold(0, 4.5, 0.3, 0.4));
      m.face(t > 2.2 && t < seconds - 0.8 ? "happy" : on > 0.6 ? "eager" : undefined);
    },
    { hit: 1.9 },
  );

/** 어항에 먹이를 세 번 뿌린다 */
export const feedFish: TChore = grip =>
  routine(
    6.2,
    (m, seconds) => {
      const { t } = m;
      const on = m.hold(0.2, 4.9, 0.6, 0.65);
      const rub = Math.sin(t * 17) * m.hold(1.3, 3.3, 0.1, 0.1);
      const watch = m.hold(3.5, 4.9, 0.3, 0.4);
      m.pose({ ...levelAt(m, { x: grip.at.x, y: grip.at.y + 10 }, on), turn: TOWARD * on, bend: 4 * on + 3 * watch, tilt: 0.05 * on + 0.07 * watch, shift: 3 * on });
      const above = spot(m, grip, 0, -16 * grip.k);
      m.hand("near", m.path([[0.1, m.hang("near")], [0.45, pocket(m, "near")], [0.85, m.body(34, 96)], [1.25, above, easeOut], [3.3, { x: above.x + rub, y: above.y }], [3.9, m.body(24, 108)], [5.6, m.hang("near")]]), { hz: 11 });
      m.hand("far", raise(m, "far", [0.4, 1.1, 4.8, 5.6], m.body(5, 120)), { elbow: 0.3, layer: 1 });
      for (const when of [1.5, 2.2, 2.9]) if (m.passed(when)) for (const dx of [-5, 1, 6]) m.emit("crumb", { x: above.x + dx, y: above.y + 9 }, { vx: dx * 2, vy: 16, size: 0.5 });
      if (m.passed(1.7) || m.passed(3.5)) grip.poke();
      m.look(grip.at, m.hold(0, 5, 0.3, 0.4));
      m.face(t > 3.6 && t < seconds - 0.7 ? "happy" : on > 0.6 ? "munch" : undefined);
    },
    { hit: 1.5 },
  );

/** 단추를 눌러 음악을 틀고 박자에 고개를 까딱인다. 이어서 actor.ts가 춤을 춘다 */
export const playTune: TChore = grip =>
  routine(
    3.6,
    m => {
      const { t } = m;
      const touch = m.hold(0.3, 1.3, 0.5, 0.45);
      const nod = Math.sin(t * 7.5) * m.hold(1.9, 3.3, 0.3, 0.25);
      m.pose({ ...levelAt(m, grip.at, touch), turn: TOWARD * m.hold(0.1, 2.9, 0.4, 0.5), bend: 4 * touch + 1.5 * nod, tilt: 0.05 * touch + 0.05 * nod, headY: 1.2 * Math.abs(nod), shift: 3 * touch });
      m.hand("near", visit(m, "near", [0.1, 1, 1.3, 2.1], spot(m, grip), [[1.12, spot(m, grip, 0, 2)]]));
      if (m.passed(1.1)) grip.poke();
      m.look(grip.at, m.hold(0, 1.9, 0.3, 0.4));
      m.face(t > 1.6 && t < 3.4 ? "happy" : touch > 0.5 ? "focus" : undefined);
    },
    { hit: 1.1 },
  );

/** 피아노를 두 손으로 친다 */
export const piano: TChore = grip =>
  routine(
    9.4,
    (m, seconds) => {
      const { t } = m;
      const on = m.hold(0.3, 8.1, 0.7, 0.6);
      const beat = (phase: number) => Math.max(0, Math.sin(t * 8.2 + phase)) * m.hold(1.3, 8, 0.15, 0.15);
      const phrase = Math.sin(t * 1.15);
      m.pose({ ...levelAt(m, grip.at, on), turn: TOWARD * on, bend: (5 + 3.4 * phrase) * on, lean: 0.018 * phrase * on, tilt: (0.05 + 0.06 * Math.sin(t * 1.15 - 0.6)) * on, headY: 0.9 * beat(0), shift: 4 * on });
      for (const [hand, dx, phase] of [["near", 6 + 6 * phrase, 0], ["far", -7 + 3.5 * phrase, Math.PI]] as const) m.hand(hand, visit(m, hand, [0.2, 1.15, 8.1, 9], spot(m, grip, dx, -5 * beat(phase))), { hz: 14 });
      if (m.passed(1.3)) grip.poke();
      m.look(grip.at, m.hold(0, 8.2, 0.3, 0.4) * (phrase > 0.7 ? 0.4 : 1));
      m.face(phrase > 0.5 && on > 0.8 ? "yum" : t > 8.3 && t < seconds - 0.2 ? "happy" : on > 0.8 ? "focus" : undefined);
    },
    { hit: 1.3 },
  );

/** 드럼 채를 두 손에 쥐고 두드린다 */
export const drums: TChore = grip =>
  routine(
    8.6,
    (m, seconds) => {
      const { t } = m;
      const on = m.hold(0.9, 7, 0.4, 0.5);
      const beat = (phase: number) => Math.max(0, Math.sin(t * 9.4 + phase)) ** 2 * m.hold(1.5, 6.8, 0.15, 0.15);
      const crash = m.hold(6.5, 7, 0.14, 0.2);
      m.pose({ ...levelAt(m, { x: grip.at.x, y: grip.at.y - 14 }, on), turn: TOWARD * on, bend: 4 * on, twist: 0.1 * Math.sin(t * 9.4) * on, tilt: 0.06 * Math.sin(t * 4.7) * on, headY: 1.6 * beat(0), rise: 4 * crash });
      const size = shown(m, 0.38, 8);
      for (const [hand, dx, phase, out] of [["near", 4, 0, 30], ["far", -15, Math.PI, 2]] as const) {
        const at = spot(m, grip, dx * m.scale, (-22 - 15 * beat(phase) - 20 * crash) * m.scale);
        m.hand(hand, m.path([[0, m.hang(hand)], [0.45, pocket(m, hand)], [1, m.body(out, 92)], [1.4, at], [7, at], [7.5, m.body(out - 6, 110)], [7.9, pocket(m, hand)], [8.4, m.hang(hand)]]), { hz: 16, layer: on > 0.5 ? 1 : 0 });
        if (size > 0) m.carry(hand, STICK, { scale: size, follow: 0, angle: 0.75 - 0.5 * beat(phase), grip: "wrap" });
      }
      if (m.passed(1.5)) grip.poke();
      m.look(grip.at, m.hold(0, 7, 0.3, 0.4) * 0.8);
      m.face(t > 7 && t < seconds - 0.2 ? "happy" : on > 0.6 ? (Math.sin(t * 1.4) > 0 ? "happy" : "focus") : undefined);
    },
    { hit: 1.5 },
  );

/** 기타를 안고 줄을 튕긴다 */
export const guitar: TChore = grip =>
  routine(
    10.4,
    m => {
      const { t } = m;
      const [take, put] = [1, 9.1];
      const down = Math.max(m.hold(0.1, take, 0.5, 0.5), m.hold(put - 0.5, put + 0.1, 0.5, 0.5));
      const on = m.hold(take + 0.5, put - 0.8, 0.4, 0.4);
      const strum = Math.sin(t * 7.2) * m.hold(2, put - 1, 0.2, 0.2);
      const sway = Math.sin(t * 1.8) * on;
      m.pose({ ...levelAt(m, grip.at, 0.7 * down), turn: TOWARD * down + 0.08 * sway, bend: 4 * down + 2.4 * sway, lean: 0.022 * sway, tilt: 0.07 * sway + 0.05 * on, pitch: on > 0.3 ? 0.3 * on : undefined, yaw: on > 0.3 ? -0.15 * on : undefined, headY: 0.8 * Math.abs(strum) });
      const at = spot(m, grip);
      const body = m.body(8, 116);
      const middle = m.path([[take, at], [take + 0.7, body], [put - 0.8, body], [put, at]]);
      const neck = m.body(-34, 90);
      m.hand("near", m.path([[0.1, m.hang("near")], [0.6, m.body(36, 108)], [take, at], [take + 0.7, body], [put - 0.8, { x: body.x, y: body.y + 7 * strum }], [put, at], [put + 0.6, m.body(34, 116)], [put + 1.1, m.hang("near")]]), { layer: 2, hz: 14, elbow: on > 0.4 ? 0.9 : undefined });
      m.hand("far", raise(m, "far", [take + 0.1, take + 0.8, put - 0.8, put - 0.1], { x: neck.x + m.side * 3 * Math.sin(t * 1.9), y: neck.y }), { elbow: 0.9, layer: 1 });
      if (t >= take && t < put) {
        grip.lift();
        const slant = track(t, [[take, 0], [take + 0.7, 1], [put - 0.8, 1], [put, 0]]);
        carryAt(m, "near", GUITAR, middle, { angle: -1.05 * slant, scale: (grip.k / m.scale) * (1 - 0.22 * on) });
      }
      if (t > 2 && t < put - 1 && m.every(0.9)) m.emit("note", m.body(26, 84), { vx: 20, vy: -40, size: 0.8 });
      m.look(grip.at, down);
      m.face(on > 0.6 ? (sway > 0.3 ? "yum" : "munch") : undefined);
    },
    { hit: 1 },
  );

/** 마실 것을 집어 두 모금 마신 뒤 내려놓는다. 뜨거우면 먼저 후 분다 */
const drink =
  (art: IHeldArt, isHot: boolean): TChore =>
  grip =>
    routine(
      8.6,
      (m, seconds) => {
        const { t } = m;
        const [take, put] = [1.05, 7.1];
        const low = Math.max(m.hold(0.1, take + 0.1, 0.55, 0.55), m.hold(put - 0.5, put + 0.1, 0.5, 0.6));
        const sip = m.hold(3, 3.7, 0.35, 0.4) + m.hold(4.9, 5.6, 0.35, 0.4);
        const blow = isHot ? m.hold(2.1, 2.7, 0.2, 0.2) : 0;
        const ah = m.hold(5.9, 6.5, 0.2, 0.25);
        m.pose({ ...levelAt(m, grip.at, low), turn: TOWARD * low, bend: 4 * low, shift: 4 * low, pitch: low > 0.4 ? undefined : 0.18 * blow - 0.2 * sip, headY: blow - 0.8 * sip + 0.8 * ah, tilt: 0.06 * ah, rise: 1.5 * ah });
        const at = spot(m, grip);
        const rest = m.body(5, 90);
        const mouth = m.body(1, MOUTH_Y + 10);
        m.hand("near", m.path([[0.1, m.hang("near")], [0.6, m.body(36, 112)], [take, at, easeOut], [take + 0.12, at], [take + 0.8, rest], [2.65, rest], [3.05, mouth], [3.7, mouth], [4.1, rest], [4.55, rest], [4.95, mouth], [5.6, mouth], [6, rest], [put - 0.7, rest], [put, at, easeOut], [put + 0.14, at], [put + 0.7, m.body(34, 118)], [put + 1.2, m.hang("near")]]), { layer: t > 1.5 && t < put - 0.3 ? 1 : 0, elbow: t > 1.6 && t < put - 0.5 ? 0.36 : undefined });
        m.hand("far", raise(m, "far", [take + 0.3, take + 0.95, put - 0.8, put - 0.1], { x: m.palm("near").x - m.side * 9, y: m.palm("near").y + 4 }), { elbow: 0.32, layer: 1 });
        if (t >= take && t < put + 0.05) m.carry("near", art, { follow: 0, grip: "wrap", angle: 0.3 * sip });
        if (m.passed(take)) grip.poke();
        if (blow > 0.5 && m.every(0.24)) m.emit("dust", m.body(8, MOUTH_Y + 2), { vx: 16, vy: -10, size: 0.35 });
        m.look(grip.at, low);
        if (sip > 0.7) m.shut();
        m.face(ah > 0.3 ? "yum" : t > 6.9 && t < seconds - 0.3 ? "munch" : undefined);
      },
      { hit: 1.05 },
    );
export const sip = drink(MUG, true);
export const milk = drink(MILK, false);
export const soda = drink(SODA, false);

/** 하나씩 집어 세 번 먹는다 */
const nibble =
  (art: IHeldArt): TChore =>
  grip =>
    routine(
      7,
      m => {
        const { t } = m;
        const picks = [0.95, 2.55, 4.15];
        const low = Math.max(...picks.map(at => m.hold(at - 0.45, at + 0.05, 0.4, 0.45)));
        const on = m.hold(0.1, 5.4, 0.5, 0.6);
        const chew = Math.max(...picks.map(at => m.hold(at + 0.72, at + 1.35, 0.08, 0.14)));
        m.pose({ ...levelAt(m, grip.at, low), turn: 0.4 * on + 0.22 * low, bend: 3 * low, shift: 3 * low, headY: 0.6 * Math.sin(t * 20) * chew, tilt: 0.05 * Math.sin(t * 3) * on, mouth: 1 + 0.5 * Math.sin(t * 20) * chew });
        const at = spot(m, grip);
        const mouth = { x: m.mouth().x + m.side * 2, y: m.mouth().y + 6 };
        const bites = picks.flatMap((when): TPathKey[] => [[when, at, easeOut], [when + 0.12, at], [when + 0.42, m.body(26, 82)], [when + 0.68, mouth, easeIn], [when + 0.8, mouth], [when + 1.15, m.body(30, 92)]]);
        m.hand("near", m.path([[0.1, m.hang("near")], [0.5, m.body(36, 104)], ...bites, [6.4, m.hang("near")]]), { layer: low < 0.5 ? 1 : 0, hz: 11 });
        m.hand("far", raise(m, "far", [0.4, 1, 5.3, 6.1], m.body(-9, 112)), { elbow: 0.36 });
        for (const when of picks) {
          if (t >= when && t < when + 0.76) m.carry("near", art, { follow: 0, y: 4 });
          if (m.passed(when)) grip.poke();
          if (m.passed(when + 0.78)) for (const dx of [-3, 3]) m.emit("crumb", { x: mouth.x + dx, y: mouth.y }, { vx: dx * 8, vy: -10, size: 0.45 });
        }
        if (chew > 0.3) m.cheek(3 * chew);
        m.look(grip.at, low);
        m.face(chew > 0.2 ? "yum" : on > 0.5 ? "eager" : undefined);
      },
      { hit: 0.95 },
    );
export const popcorn = nibble(SNACK);
export const gumball = nibble(CANDY);

/** 막대와 단추를 바쁘게 누르다가 이기고 좋아한다 */
export const arcade: TChore = grip =>
  routine(
    9,
    m => {
      const { t } = m;
      const on = m.hold(0.3, 6.7, 0.6, 0.35);
      const busy = m.hold(1.1, 6.6, 0.2, 0.15);
      const jab = (phase: number) => Math.max(0, Math.sin(t * 15 + phase) * Math.sin(t * 2.3 + phase)) * busy;
      const win = m.hold(7, 8.2, 0.2, 0.3);
      const dodge = Math.sin(t * 2.1) * on;
      m.pose({ ...levelAt(m, grip.at, on), turn: TOWARD * on, bend: 5 * on + 2.5 * dodge, lean: 0.02 * dodge, tilt: 0.06 * dodge, rise: 7 * win * Math.abs(Math.sin((t - 7) * 7)) });
      const fist = m.body(26, 46);
      const button = spot(m, grip, 5, 3 * jab(0));
      const lever = spot(m, grip, -6 + 3 * Math.sin(t * 9) * busy, 2 * jab(2));
      m.hand("near", m.path([[0.1, m.hang("near")], [0.5, m.body(38, 104)], [1, button, easeOut], [6.7, button], [7.1, fist, easeOut], [8.1, fist], [8.8, m.hang("near")]]), { hz: 14, elbow: win > 0.3 ? 0.8 : undefined });
      m.hand("far", m.path([[0.1, m.hang("far")], [0.5, m.body(6, 112)], [1, lever, easeOut], [6.7, lever], [7.1, m.body(-14, 84)], [8.1, m.body(-14, 84)], [8.8, m.hang("far")]]), { hz: 14 });
      if (busy > 0.5 && m.every(1.7)) grip.poke();
      if (m.passed(7.1)) m.emit("star", m.body(24, 14), { vx: 16, vy: -40 });
      m.look({ x: grip.at.x, y: grip.at.y - 22 }, m.hold(0, 6.9, 0.3, 0.3));
      m.face(win > 0.3 ? "happy" : busy > 0.5 ? (Math.sin(t * 1.7) > 0.75 ? "surprised" : "focus") : undefined);
    },
    { hit: 1.1 },
  );

const DART_FLIES = 0.2;
/** 겨누고 세 번 던진다 */
export const darts: TChore = grip =>
  routine(
    7.4,
    m => {
      const { t } = m;
      const throws = [1.35, 3.05, 4.75];
      const wind = Math.max(...throws.map(at => m.hold(at - 0.7, at - 0.14, 0.3, 0.14)));
      const fling = Math.max(...throws.map(at => m.hold(at - 0.08, at + 0.25, 0.1, 0.4)));
      const on = m.hold(0.2, 5.6, 0.5, 0.6);
      const glad = m.hold(5.3, 6.6, 0.25, 0.3);
      m.pose({ turn: TOWARD * on, twist: -0.16 * wind + 0.14 * fling, bend: -2 * wind + 5 * fling, lean: -0.015 * wind + 0.035 * fling, rise: 2 * fling + 3 * glad * Math.abs(Math.sin(t * 6)), tilt: 0.04 * on });
      m.step("near", { x: 6 * on });
      const [ready, back, out] = [m.body(25, 58), m.body(18, 50), m.body(62, 42)];
      const flings = throws.flatMap((when): TPathKey[] => [[when - 0.7, ready], [when - 0.2, back], [when, out, easeOut], [when + 0.22, out], [when + 0.75, m.body(28, 92)]]);
      m.hand("near", m.path([[0, m.hang("near")], [0.3, pocket(m, "near")], ...flings, [5.7, m.body(18, 92)], [6.5, m.body(18, 92)], [7.2, m.hang("near")]]), { hz: 16, elbowHz: 12, layer: wind > 0.2 ? 1 : 0 });
      m.hand("far", raise(m, "far", [0.4, 1, 5.5, 6.2], m.body(-14, 112)), { elbow: 0.4 });
      const board = spot(m, grip);
      for (const [i, when] of throws.entries()) {
        const k = (t - when) / DART_FLIES;
        if (k < 0 && t > Math.max(0.3, when - 0.95)) m.carry("near", toward(m.side, DART), { follow: 0, scale: i ? m.span(when - 0.95, when - 0.75) : m.span(0.3, 0.5), y: 2 });
        // 손을 떠난 다트는 손에서 판까지의 거리만큼 옮겨 그린다.
        else if (k >= 0 && k < 1) {
          const palm = m.palm("near");
          carryAt(m, "near", toward(m.side, DART), { x: palm.x + (board.x + (i - 1) * 4 - palm.x) * k, y: palm.y + (board.y + (i - 1) * 5 - palm.y) * k }, { grip: "rest" });
        }
        if (m.passed(when + DART_FLIES)) grip.poke();
      }
      m.look(grip.at, on);
      m.face(glad > 0.4 ? "happy" : wind > 0.3 ? "focus" : undefined);
    },
    { hit: 1.35 },
  );

/** 턱을 괴고 생각하다가 말을 하나 옮긴다 */
export const chess: TChore = grip =>
  routine(
    8,
    (m, seconds) => {
      const { t } = m;
      const low = m.hold(0.1, 6.4, 0.7, 0.7);
      const think = m.hold(0.9, 3.6, 0.4, 0.3);
      const idea = pulse(t, 3.5, 0.6);
      m.pose({ ...levelAt(m, grip.at, low), turn: TOWARD * low, bend: 4 * low, shift: 4 * low, tilt: 0.1 * think * Math.sin(t * 1.3), headY: -1.5 * idea });
      const at = spot(m, grip);
      const moved = spot(m, grip, 9, 0);
      m.hand("near", m.path([[0.2, m.hang("near")], [0.6, m.body(28, 92)], [1, chin(m)], [3.5, chin(m)], [3.9, m.body(36, 104)], [4.5, at, easeOut], [4.7, at], [5, spot(m, grip, 4, -9)], [5.4, moved], [5.6, moved], [6.2, m.body(34, 116)], [7.2, m.hang("near")]]), { elbow: think > 0.5 ? 0.3 : undefined, layer: think > 0.3 ? 1 : 0 });
      m.hand("far", raise(m, "far", [0.3, 1, 5.8, 6.8], m.body(2, 126)), { elbow: 0.3, layer: 1 });
      if (m.passed(3.55)) m.emit("surprise", m.body(22, 10), { vy: -14, size: 0.8 });
      if (m.passed(5.45)) grip.poke();
      m.look(grip.at, m.hold(0, 6.2, 0.3, 0.4));
      m.face(t > 5.6 && t < seconds - 0.5 ? "happy" : idea > 0.3 ? "eager" : think > 0.5 ? "focus" : undefined);
    },
    { hit: 4.5, calm: [1.4, 3.3] },
  );

/** 접안렌즈에 눈을 대고 한쪽 눈을 찡그린다 */
export const telescope: TChore = grip =>
  routine(
    8.2,
    (m, seconds) => {
      const { t } = m;
      const on = m.hold(0.3, 6.5, 0.7, 0.6);
      const pan = Math.sin((t - 1.5) * 1.3) * on;
      m.pose({ ...levelAt(m, { x: grip.at.x, y: grip.at.y + 52 }, on), turn: TOWARD * on, bend: 9 * on + 1.5 * pan, lean: 0.03 * on, tilt: 0.12 * on, headX: 3 * on, shift: 5 * on });
      m.hand("near", visit(m, "near", [0.2, 1.1, 6.2, 7.2], spot(m, grip, 12, -4 + pan)), { layer: 1 });
      m.hand("far", raise(m, "far", [0.4, 1.2, 6.2, 7], spot(m, grip, 2, 8)), { elbow: 0.3, layer: 1 });
      if (m.passed(1.4)) grip.poke();
      if (m.passed(4)) m.emit("star", m.body(34, 10), { vx: 20, vy: -30, size: 0.8 });
      m.look({ x: grip.at.x + m.side * 20, y: grip.at.y - 20 }, m.hold(0, 6.6, 0.3, 0.4));
      m.face(t > 6.7 && t < seconds - 0.2 ? "happy" : t > 4 && t < 4.7 ? "surprised" : on > 0.7 ? "wince" : undefined);
    },
    { hit: 1.2, calm: [1.9, 6] },
  );

/** 팔레트를 들고 붓질하다가 몸을 젖혀 본다 */
export const paint: TChore = grip =>
  routine(
    11,
    (m, seconds) => {
      const { t } = m;
      const on = m.hold(1, 9.2, 0.4, 0.5);
      const check = m.hold(5, 6.3, 0.35, 0.35);
      const brush = on * (1 - check);
      const swish = Math.sin(t * 5.6) * brush;
      m.pose({ ...levelAt(m, grip.at, 0.8 * brush), turn: TOWARD * during(m, seconds), bend: 4 * brush - 3.5 * check + 1.2 * swish, lean: 0.02 * brush - 0.03 * check, tilt: 0.04 * brush + 0.12 * check, shift: 3 * brush - 2 * check });
      const canvas = spot(m, grip, 7 * swish - 13 * m.scale, 11 * Math.sin(t * 0.8) - 6);
      m.hand("near", m.path([[0, m.hang("near")], [0.4, pocket(m, "near")], [0.9, m.body(30, 96)], [1.3, canvas], [4.9, canvas], [5.3, m.body(28, 84)], [6.2, m.body(28, 84)], [6.6, canvas], [9, canvas], [9.5, m.body(30, 104)], [9.9, pocket(m, "near")], [10.6, m.hang("near")]]), { hz: 11 });
      m.hand("far", m.path([[0, m.hang("far")], [0.4, pocket(m, "far")], [1, m.body(6, 108)], [9.2, m.body(6, 108)], [9.9, pocket(m, "far")], [10.6, m.hang("far")]]), { elbow: 0.3, layer: 1 });
      const size = shown(m, 0.34, 10);
      if (size > 0) {
        m.carry("near", BRUSH, { scale: size, follow: 0.2, angle: 1.1 });
        m.carry("far", PALETTE, { scale: size, follow: 0 });
      }
      if (m.passed(8.9)) grip.poke();
      m.look(grip.at, m.hold(0, 9.4, 0.3, 0.4));
      m.face(check > 0.4 ? "smile" : t > 9.2 && t < seconds - 0.3 ? "proud" : brush > 0.6 ? "focus" : undefined);
    },
    { hit: 1.3 },
  );

/** 불 쪽에 두 손바닥을 내밀어 쬐고 비빈다 */
export const warm: TChore = grip =>
  routine(
    8.4,
    (m, seconds) => {
      const { t } = m;
      const on = m.hold(0.3, 6.9, 0.7, 0.7);
      const rub = m.hold(3.1, 4.5, 0.25, 0.25);
      const shiver = Math.sin(t * 30) * m.hold(0.6, 1.3, 0.2, 0.2);
      m.pose({ ...levelAt(m, { x: grip.at.x, y: grip.at.y - 14 }, 0.85 * on), turn: TOWARD * on, bend: 3 * on, tilt: 0.04 * on + 0.05 * Math.sin(t * 1.1) * on, headX: 0.5 * shiver });
      // 불에는 손을 넣지 않고 앞에서 쬔다.
      const out = clamp((spot(m, grip).x - 100) * m.side - 24, 24, 42);
      const grind = 4 * Math.sin(t * 15) * rub;
      for (const [hand, dx, up, turn] of [["near", 4, -4, 1], ["far", -7, 5, -1]] as const) {
        const to = m.body(out + dx * (1 - 0.7 * rub), 104 + up * (1 - rub) + 2 * Math.sin(t * 1.6) + turn * grind);
        m.hand(hand, visit(m, hand, [0.2, 1.1, 6.7, 7.7], to), { elbow: 0.35, layer: 1, hz: 11 });
      }
      m.look(grip.at, m.hold(0, 7, 0.3, 0.5) * 0.9);
      m.face(t > 2 && t < seconds - 0.8 ? "munch" : undefined);
    },
    { hit: 1.1, calm: [1.9, 6.4] },
  );

/** 삐뚤어진 데를 살짝 밀어 맞추고, 고개를 갸웃하며 본다 */
export const straighten: TChore = grip =>
  routine(
    6,
    (m, seconds) => {
      const { t } = m;
      const touch = m.hold(0.6, 2.9, 0.45, 0.5);
      const check = m.hold(3.4, 4.9, 0.3, 0.35);
      const nudge = Math.sin((t - 1.3) * 4.4) * m.hold(1.3, 2.7, 0.15, 0.15);
      m.pose({ ...levelAt(m, grip.at, touch), turn: TOWARD * during(m, seconds), bend: 3 * touch - 3 * check, lean: 0.02 * touch - 0.03 * check, tilt: 0.03 * nudge + 0.11 * check, shift: 3 * touch });
      m.hand("near", visit(m, "near", [0.2, 1.15, 2.9, 3.7], spot(m, grip, 3 * nudge, -1.5 * nudge)));
      m.hand("far", raise(m, "far", [2.9, 3.6, 4.9, 5.7], m.body(-15, 110)), { elbow: 0.45 });
      if (m.passed(1.45) || m.passed(2.4)) grip.poke();
      m.look(grip.at, m.hold(0, 5.1, 0.3, 0.4));
      m.face(check > 0.6 && t > 4 ? "proud" : touch > 0.5 ? "focus" : undefined);
    },
    { hit: 1.2 },
  );

/** 시계를 올려다보고 손가락으로 시각을 꼽아 본다 */
export const checkTime: TChore = grip =>
  routine(
    4.8,
    m => {
      const { t } = m;
      const on = m.hold(0.1, 3.5, 0.4, 0.5);
      const count = m.hold(1.5, 2.9, 0.3, 0.3);
      const tap = Math.max(0, Math.sin((t - 1.6) * 8)) * count;
      const nod = pulse(t, 3.1, 0.35) + pulse(t, 3.45, 0.35);
      m.pose({ turn: TOWARD * on, rise: 2.5 * m.hold(0.4, 1.4, 0.3, 0.3), tilt: 0.1 * count, headY: 2 * nod, bend: 1.5 * on, bow: nod });
      m.hand("near", raise(m, "near", [0.9, 1.5, 3, 3.9], m.body(12, 76 - 3 * tap)), { elbow: 0.45, layer: 1, hz: 11 });
      m.hand("far", raise(m, "far", [0.9, 1.5, 3, 3.9], m.body(3, 92)), { elbow: 0.35, layer: 1 });
      m.look(grip.at, on * (1 - 0.5 * count));
      m.face(nod > 0.2 ? "munch" : undefined);
    },
    { hit: 1 },
  );

/** 천을 꺼내 둥글게 문질러 닦고 입김을 분다 */
export const wipe: TChore = grip =>
  routine(
    7,
    (m, seconds) => {
      const { t } = m;
      const on = m.hold(0.9, 5.2, 0.5, 0.5);
      const huff = m.hold(2.9, 3.4, 0.2, 0.2);
      const scrub = m.hold(1.3, 5.1, 0.2, 0.2) * (1 - huff);
      const [cx, cy] = [Math.cos(t * 7.5) * scrub, Math.sin(t * 7.5) * scrub];
      m.pose({ ...levelAt(m, grip.at, on), turn: TOWARD * during(m, seconds), bend: 4 * on + 1.3 * cx + 3 * huff, twist: 0.05 * cx, tilt: 0.05 * on, shift: 3 * on, headX: 2 * huff });
      const rub = spot(m, grip, 7 * cx, 9 * cy);
      m.hand("near", m.path([[0, m.hang("near")], [0.4, pocket(m, "near")], [0.85, m.body(36, 100)], [1.25, rub, easeOut], [5.1, rub], [5.6, m.body(30, 108)], [6, pocket(m, "near")], [6.6, m.hang("near")]]), { hz: 13 });
      m.hand("far", raise(m, "far", [0.6, 1.2, 5.1, 5.8], m.body(-13, 112)), { elbow: 0.45 });
      const size = shown(m, 0.34, 6.1);
      if (size > 0) m.carry("near", CLOTH, { scale: size, follow: 0, grip: "cover", y: 2 });
      if (m.passed(5.2)) m.emit("sparkle", spot(m, grip, 0, -8), { vy: -12, size: 0.9 });
      m.look(grip.at, m.hold(0, 5.5, 0.3, 0.4));
      m.face(huff > 0.4 ? "yum" : t > 5.3 && t < seconds - 0.3 ? "proud" : scrub > 0.6 ? "focus" : undefined);
    },
    { hit: 1.3 },
  );

/** 입가에 손을 모으고 위로 후 분다. 매달린 것이 바람에 흔들린다 */
export const blow: TChore = grip =>
  routine(
    6.2,
    (m, seconds) => {
      const { t } = m;
      const on = m.hold(0.1, 5, 0.5, 0.6);
      const breathe = m.hold(1, 1.5, 0.4, 0.15) + m.hold(3, 3.4, 0.3, 0.15);
      const puff = m.hold(1.7, 2.4, 0.12, 0.3) + m.hold(3.6, 4.2, 0.12, 0.3);
      m.pose({ turn: TOWARD * on, rise: 3 * breathe + 4 * puff, stretch: 0.03 * breathe - 0.015 * puff, bend: -2 * breathe + 3.5 * puff, lean: -0.01 * breathe + 0.025 * puff, mouth: 1 + 0.3 * puff });
      for (const hand of ["near", "far"] as const) m.hand(hand, raise(m, hand, [0.3, 1, 4.3, 5.1], m.body(hand === "near" ? 15 : 3, MOUTH_Y + 11)), { elbow: 0.45, layer: 1 });
      if (m.passed(1.95) || m.passed(3.85)) grip.poke();
      if (puff > 0.6 && m.every(0.14)) m.emit("dust", m.body(20, MOUTH_Y - 8), { vx: 26, vy: -70, size: 0.5 });
      m.look(grip.at, m.hold(0, 5.3, 0.3, 0.4));
      m.face(puff > 0.4 ? "yum" : t > 4.4 && t < seconds - 0.3 ? "happy" : undefined);
    },
    { hit: 1.95 },
  );

/** 꽃에 얼굴을 대고 두 번 향을 맡는다 */
export const smell: TChore = grip =>
  routine(
    6.2,
    (m, seconds) => {
      const { t } = m;
      const on = m.hold(0.4, 4.3, 0.6, 0.6);
      const sniff = m.hold(1.4, 2, 0.35, 0.3) + m.hold(2.9, 3.6, 0.35, 0.3);
      const bloom = m.hold(4.3, 5.4, 0.25, 0.3);
      m.pose({ ...levelAt(m, { x: grip.at.x, y: grip.at.y + 42 }, on), turn: TOWARD * on, bend: 6 * on + 2 * sniff, lean: 0.025 * on, headX: 2.5 * sniff, tilt: 0.05 * on + 0.1 * bloom, stretch: 0.02 * sniff, rise: 2 * bloom, shift: 4 * on });
      m.hand("near", visit(m, "near", [0.3, 1.1, 4, 4.9], spot(m, grip, 0, 10)));
      m.hand("far", raise(m, "far", [0.4, 1.2, 4, 5], m.body(-6, 112)), { elbow: 0.36 });
      if (sniff > 0.6) m.shut();
      if (m.passed(2)) grip.poke();
      if (m.passed(4.35)) for (const dx of [-16, 18]) m.emit("flower", m.body(dx, 16), { vx: dx, vy: -26, size: 0.7 });
      m.look(grip.at, on * 0.8);
      m.face(bloom > 0.3 ? "yum" : t > 5.4 && t < seconds - 0.2 ? "munch" : undefined);
    },
    { hit: 1.3 },
  );

/** 스노우볼을 들어 흔들고 눈이 내리는 것을 들여다본다 */
export const shake: TChore = grip =>
  routine(
    7.6,
    m => {
      const { t } = m;
      const [take, put] = [1, 6.2];
      const low = Math.max(m.hold(0.2, take, 0.5, 0.5), m.hold(put - 0.5, put + 0.1, 0.5, 0.5));
      const wag = Math.sin(t * 19) * m.hold(1.9, 2.8, 0.1, 0.1);
      const watch = m.hold(3.1, 5.3, 0.3, 0.35);
      m.pose({ ...levelAt(m, grip.at, low), turn: TOWARD * low, bend: 3 * low + wag, headY: 1.2 * watch, tilt: 0.05 * wag + 0.07 * watch, pitch: watch > 0.2 ? 0.4 * watch : undefined });
      const at = spot(m, grip);
      const rest = m.body(2 + 6 * wag, 84 - 7 * watch);
      const middle = m.path([[take, at], [take + 0.7, rest], [put - 0.7, rest], [put, at]]);
      const beside = (out: number) => ({ x: middle.x + m.side * out, y: middle.y + 4 });
      m.hand("near", m.path([[0.1, m.hang("near")], [0.6, m.body(36, 96)], [take, at], [take + 0.7, beside(9)], [put - 0.7, beside(9)], [put, at], [put + 0.55, m.body(34, 108)], [put + 1.2, m.hang("near")]]), { hz: 14, layer: t > 1.3 && t < put - 0.3 ? 1 : 0 });
      m.hand("far", raise(m, "far", [take + 0.1, take + 0.75, put - 0.8, put - 0.1], beside(-9)), { elbow: 0.36, layer: 1, hz: 14 });
      if (t >= take && t < put) {
        grip.lift();
        carryAt(m, "near", SNOWGLOBE, middle, { scale: (grip.k / m.scale) * (1 - 0.15 * m.hold(take + 0.5, put - 0.5)), angle: 0.2 * wag });
      }
      if (watch > 0.5 && m.every(0.5)) m.emit("sparkle", m.body(6 * Math.sin(t * 9), 72), { vy: -8, size: 0.45 });
      if (m.passed(put)) grip.poke();
      m.look(grip.at, low);
      m.face(watch > 0.5 ? "eager" : Math.abs(wag) > 0.1 ? "happy" : undefined);
    },
    { hit: 1 },
  );

/** 복고양이를 따라 손을 까딱인다 */
export const copyPaw: TChore = grip =>
  routine(
    5.4,
    (m, seconds) => {
      const { t } = m;
      const on = m.hold(0.3, 4, 0.4, 0.5);
      const paw = Math.sin(t * 8) * m.hold(1.2, 3.8, 0.15, 0.15);
      m.pose({ turn: TOWARD * on, tilt: (0.06 + 0.07 * paw) * on, bend: 2 * on + 1.5 * paw, rise: 1.5 * Math.abs(paw), headY: 0.6 * Math.abs(paw) });
      // 손을 바깥으로 접어 올려야 팔꿈치가 손 아래에 남는다.
      const curled = m.body(45, 98);
      const raised = m.body(38, 45 + 6 * paw);
      m.hand("near", m.path([[0.3, m.hang("near")], [0.62, curled], [1, raised], [4, raised], [4.4, curled], [4.9, m.hang("near")]]), { elbow: 0.08 + 0.5 * m.hold(0.6, 4, 0.4, 0.4), hz: 13, layer: on > 0.3 ? 1 : 0 });
      m.hand("far", raise(m, "far", [0.4, 1.1, 4, 4.9], m.body(-8, 92)), { elbow: 0.4, layer: 1 });
      if (m.passed(1.1)) grip.poke();
      m.look(grip.at, on);
      m.face(t > 1 && t < seconds - 0.6 ? "happy" : undefined);
    },
    { hit: 1.1 },
  );

/** 선인장을 톡 건드렸다가 따가워서 손을 턴다 */
export const prick: TChore = grip =>
  routine(
    5.2,
    m => {
      const { t } = m;
      const creep = m.hold(0.3, 1.55, 0.7, 0.1);
      const ouch = m.hold(1.6, 2.2, 0.06, 0.4);
      const flap = Math.sin(t * 26) * m.hold(1.75, 2.7, 0.1, 0.2);
      const cool = m.hold(3, 3.9, 0.25, 0.3);
      m.pose({ ...levelAt(m, grip.at, creep), turn: TOWARD * m.hold(0.1, 2.6, 0.4, 0.6), bend: 4 * creep - 5 * ouch, lean: 0.02 * creep - 0.035 * ouch, rise: 5 * ouch, headY: -1.5 * ouch, tilt: 0.05 * creep - 0.05 * cool });
      const at = spot(m, grip);
      const finger = m.body(7, MOUTH_Y + 11);
      m.hand("near", m.path([[0.1, m.hang("near")], [0.6, m.body(36, 96)], [1.5, at], [1.6, at], [1.85, m.body(24, 74), easeOut], [2.7, m.body(24 + 5 * flap, 76 + 3 * flap)], [3.1, finger], [3.9, finger], [4.9, m.hang("near")]]), { hz: 15, layer: t > 1.7 ? 1 : 0, elbow: t > 1.8 && t < 4 ? 0.45 : undefined });
      m.hand("far", raise(m, "far", [1.9, 2.5, 3.9, 4.7], m.body(3, 84)), { elbow: 0.35, layer: 1 });
      if (m.passed(1.58)) {
        grip.poke();
        m.emit("surprise", m.body(24, 12), { vy: -18, size: 0.9 });
      }
      if (cool > 0.6 && m.every(0.25)) m.emit("dust", m.body(12, MOUTH_Y + 6), { vx: 14, vy: -6, size: 0.3 });
      m.look(grip.at, m.hold(0, 2.2, 0.3, 0.5));
      m.face(ouch > 0.2 ? "ouch" : cool > 0.4 ? "yum" : creep > 0.5 ? "focus" : undefined);
    },
    { hit: 1.55 },
  );

/** 음반을 하나씩 넘기다 한 장을 꺼내 본다 */
export const rummage: TChore = grip =>
  routine(
    8,
    (m, seconds) => {
      const { t } = m;
      const low = m.hold(0.1, 3, 0.6, 0.5) + m.hold(5.5, 6.2, 0.45, 0.6);
      const flip = (t * 1.9) % 1;
      const riffle = m.hold(1.1, 2.9, 0.1, 0.1);
      const view = m.hold(3.6, 5.1, 0.25, 0.3);
      m.pose({ ...levelAt(m, grip.at, low), turn: TOWARD * low, bend: 4 * low, shift: 4 * low, tilt: 0.05 * low + 0.1 * view, rise: 2 * view, pitch: view > 0.3 ? 0.35 * view : undefined });
      const at = spot(m, grip, 8 * (1 - 2 * flip) * riffle, -5 * Math.sin(flip * Math.PI) * riffle);
      m.hand("near", m.path([[0.1, m.hang("near")], [0.5, m.body(38, 118)], [1, at, easeOut], [3, at], [3.6, m.body(9, 92)], [5.1, m.body(9, 92)], [5.8, at, easeOut], [6.05, at], [6.6, m.body(34, 124)], [7.4, m.hang("near")]]), { layer: view > 0.2 ? 1 : 0, hz: 11 });
      m.hand("far", raise(m, "far", [2.9, 3.6, 5, 5.7], m.body(-10, 90)), { elbow: 0.35, layer: 1 });
      if (t > 2.95 && t < 6) m.carry("near", RECORD, { follow: 0, scale: 1.05 });
      if (m.passed(1.1) || m.passed(5.9)) grip.poke();
      m.look(grip.at, low);
      m.face(view > 0.5 ? "eager" : t > 6.2 && t < seconds - 0.4 ? "munch" : riffle > 0.5 ? "focus" : undefined);
    },
    { hit: 1 },
  );

/** 풍선을 톡톡 쳐 올린다 */
export const bat: TChore = grip =>
  routine(
    5.6,
    (m, seconds) => {
      const { t } = m;
      const hits = [1.15, 2.05, 2.95];
      const on = m.hold(0.2, 3.9, 0.5, 0.6);
      const tap = Math.max(...hits.map(at => pulse(t, at - 0.22, 0.44)));
      m.pose({ ...levelAt(m, grip.at, 0.6 * on), turn: TOWARD * on, bend: 2 * on + 3 * tap, rise: 5 * tap, tilt: 0.06 * on, headY: -1.5 * tap });
      const [low, high] = [spot(m, grip, -4, 16), spot(m, grip, 0, 2)];
      m.hand("near", m.path([[0.1, m.hang("near")], [0.5, m.body(36, 108)], ...hits.flatMap((when): TPathKey[] => [[when - 0.28, low], [when, high, easeOut], [when + 0.3, low]]), [4, m.body(34, 110)], [4.9, m.hang("near")]]), { hz: 15 });
      m.hand("far", raise(m, "far", [0.4, 1, 3.6, 4.5], m.body(-8, 94)), { elbow: 0.4, layer: 1 });
      for (const when of hits) if (m.passed(when)) grip.poke();
      m.look({ x: grip.at.x, y: grip.at.y - 14 }, on);
      m.face(on > 0.5 && t < seconds - 1 ? "happy" : undefined);
    },
    { hit: 1.15 },
  );

/** 올려다보며 손을 모은다. 손이 닿지 않는 벽 장식과 천장 장식에 쓴다 */
export const admire: TChore = grip =>
  routine(
    5.8,
    (m, seconds) => {
      const { t } = m;
      const on = m.hold(0.1, 4.6, 0.5, 0.6);
      const bob = Math.max(0, Math.sin((t - 1.4) * 5)) * m.hold(1.4, 2.9, 0.2, 0.3);
      m.pose({ turn: TOWARD * on, rise: 3 * bob, tilt: 0.08 * Math.sin(t * 1.5) * on, bend: 2 * on, lean: 0.01 * on, headY: -1 * on });
      for (const hand of ["near", "far"] as const) m.hand(hand, raise(m, hand, [0.5, 1.2, 4.3, 5.2], clasp(m, hand, 88 - bob)), { elbow: 0.32, layer: 1 });
      if (m.passed(2.4)) m.emit("sparkle", m.body(24, 12), { vx: 10, vy: -20, size: 0.8 });
      m.look(grip.at, on);
      m.face(t > 1.3 && t < seconds - 1.2 ? "happy" : on > 0.5 ? "eager" : undefined);
    },
    { hit: 1.2 },
  );

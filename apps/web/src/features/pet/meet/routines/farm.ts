import { windmill } from "./pulls";
import { heldArt } from "@/features/pet/heldProp";
import type { IHeldProp } from "@/features/pet/rig";
import { easeOut, track } from "@/features/pet/timing";
import { fitTo, scaleAt, type IVenue } from "@/features/pet/meet/venues";
import { sheepA, sheepB } from "./petting";
import { apple } from "./picks";
import { sunflowers } from "./blooms";
import type { TRoutines } from "./types";

// 물뿌리개의 손잡이 꼭대기가 (0, 0)이고 물은 놀 것 쪽(x가 음수)으로 나온다. 밭에 놓인 WateringCan과 같은 그림이고 크기도 장소의 좌표 그대로다.
const CAN_ART =
  `<path d="M16.5 15 C39.5 11 39.5 36 17.5 33" fill="none" stroke="#6d92c8" stroke-width="5"/>` +
  `<path d="M-9.5 18 C-18.5 16 -24.5 10 -29.5 4 L-35.5 9 C-29.5 18 -20.5 28 -9.5 31 Z" fill="#8fb4e3"/>` +
  `<path d="M-25.5 2 C-28.5 -4 -43.5 8 -39.5 13 C-35.5 16 -23.5 7 -25.5 2 Z" fill="#a9c7ec"/>` +
  `<path d="M17.5 37 C20.5 29 20.5 19 18.5 12 C9.5 9 -4.5 9 -12.5 12 C-14.5 19 -14.5 29 -11.5 37 C-3.5 40 9.5 40 17.5 37 Z" fill="#8fb4e3"/>` +
  `<path d="M11.5 11 C9.5 -4 -3.5 -4 -5.5 11" fill="none" stroke="#6d92c8" stroke-width="3.6"/>` +
  `<path d="M3.5 31 c5 -3 7 -5 7 -8 c0 -2 -2 -3.5 -4 -3.5 c-1.5 0 -2.5 1 -3 2 c-0.5 -1 -1.5 -2 -3 -2 c-2 0 -4 1.5 -4 3.5 c0 3 2 5 7 8 Z" fill="#fff6ec" stroke="none"/>`;
const CAN = heldArt("watering-can", CAN_ART);

/** 물을 줄 때 물뿌리개를 기울이는 각(rad) */
const TIP = 0.62;
/** 물이 나오는 구멍. 물뿌리개 그림의 좌표다 */
const ROSE = [[-41, 11], [-36, 6], [-31, 2]] as const;
/** 물방울이 흙에 닿기까지의 장수와, 한 구멍에서 다음 방울이 나오는 간격 */
const FALL = 5;
const GAP = 2;
const FRAME = 1 / 15;

/** 물이 나온 지 step장째의 물방울. 물은 곧게 떨어져야 해서 기울인 만큼 되돌려 그린다 */
const dropsAt = (step: number, isOpen: (born: number) => boolean) =>
  ROSE.flatMap(([x, y], hole) =>
    Array.from({ length: FALL }, (_, age) => age).flatMap(age => {
      const born = step - age;
      if (born < 0 || !isOpen(born) || (born + hole) % GAP !== 0) return [];
      const u = (age + 0.5) / FALL;
      const [aside, down] = [-(6 + hole * 3) * u, 50 * u * u + 4];
      const [cos, sin] = [Math.cos(TIP), Math.sin(TIP)];
      return `<ellipse cx="${(x + aside * cos - down * sin).toFixed(1)}" cy="${(y + aside * sin + down * cos).toFixed(1)}" rx="3" ry="4.8" transform="rotate(${((TIP * 180) / Math.PI).toFixed(1)} ${(x + aside * cos - down * sin).toFixed(1)} ${(y + aside * sin + down * cos).toFixed(1)})" fill="#8cc4ee" stroke-width="0.9"/>`;
    }),
  ).join("");

const STARTS = Array.from({ length: FALL }, (_, step) => heldArt(`watering-start-${step}`, dropsAt(step, () => true) + CAN_ART));
const POURS = Array.from({ length: GAP }, (_, step) => heldArt(`watering-pour-${step}`, dropsAt(FALL + 1 + step, () => true) + CAN_ART));
const STOPS = Array.from({ length: FALL - 1 }, (_, step) => heldArt(`watering-stop-${step}`, dropsAt(FALL + 1 + step, born => born <= FALL) + CAN_ART));

const GRAB = 0.46;
const LIFTED = 1;
const POUR = 1.22;
/** 되풀이하는 물방울의 첫 장에서 그쳐야 이어져 보인다 */
const STOP = POUR + 18 * FRAME;
const DROP = 3.3;
/** 물이 흙에 닿는 동안 소리를 내는 때. 첫 방울이 닿을 때부터 마지막 방울이 닿을 때까지다 */
export const SPLASHES = [0, 0.36, 0.72, 1.08].map(after => POUR + FALL * FRAME + after);

const canAt = (t: number) => {
  const step = Math.floor((t - POUR) / FRAME + 1e-6);
  if (step < 0) return CAN;
  if (t < STOP) return STARTS[step] ?? POURS[(step - FALL - 1 + GAP) % GAP]!;
  return STOPS[Math.floor((t - STOP) / FRAME + 1e-6)] ?? CAN;
};

const CANS = new Set([CAN, ...STARTS, ...POURS, ...STOPS]);
/** 물뿌리개를 들고 있으면 밭에 놓인 것은 그리지 않는다 */
export const holdsCan = (held: readonly IHeldProp[] = []) => held.some(({ art }) => CANS.has(art));

/** 장소에 놓거나 손에 든 물뿌리개의 크기 */
export const CAN_SCALE = 0.72;
/** 물뿌리개를 놓아 두는 자리. 밭의 가운데에서 오른쪽과 화면 앞쪽으로 잰 장소 좌표다 */
export const CAN_AT = { x: 78, front: 20 } as const;
const HANDLE = 38 * CAN_SCALE;
/** 물뿌리개에서 떨어져 서는 거리(그림판 단위)와, 밭의 가운데보다 앞으로 나와 서는 거리(장소 좌표) */
const [BESIDE, FRONT] = [30, 14];

/** 물을 주러 설 자리. 물뿌리개가 밭의 오른쪽에 있어서 어느 쪽에서 와도 그 옆에 선다 */
export const besideCan = (venue: IVenue, toy: { x: number; ground: number }, stature: number) => {
  const ground = toy.ground + FRONT;
  return fitTo(venue, toy.x + CAN_AT.x + BESIDE * scaleAt(venue, ground) * stature, ground);
};

/** 물을 주고 나서 일어설 때까지의 시간(초) */
export const WATERING_SECONDS = 3.95;

export const farm: TRoutines = {
  sunflowers,
  apple,
  sheepA,
  sheepB,
  windmill,
  /**
   * 텃밭에 물 주기. 쪼그려 물뿌리개를 들고 일어나, 기울인 채 이랑을 따라 앞뒤로 옮기며 물을 뿌리고 제자리에 내려놓는다.
   * 물이 흙을 적신 뒤에 자란다
   */
  sprout: {
    seconds: WATERING_SECONDS,
    hit: 1.95,
    onlook: [{ do: "clap", from: STOP + 0.2 }],
    play(m) {
      const { t } = m;
      const down = Math.max(m.hold(0, GRAB + 0.05, 0.36, 0.34), m.hold(DROP - 0.34, DROP + 0.04, 0.32, 0.36));
      const tip = track(t, [[LIFTED, 0], [POUR - 0.04, 1], [STOP + 0.06, 1], [STOP + 0.3, 0]]);
      // 이랑을 따라 멀리 갔다가 돌아온다.
      const sweep = track(t, [[POUR, 0], [POUR + 0.55, 1], [STOP, 0.15], [STOP + 0.3, 0]]);
      const glad = m.hold(STOP + 0.05, DROP - 0.2, 0.2, 0.2) + m.hold(DROP + 0.2, WATERING_SECONDS - 0.15, 0.15, 0.15);

      m.pose({
        crouch: 26 * down,
        bow: 24 * down + 7 * tip,
        knees: 0.55 * down,
        bend: 7 * down + 6 * tip + 7 * sweep * tip,
        lean: 0.03 * down + 0.03 * tip,
        shift: 5 * down + 5 * tip + 3 * sweep,
        tilt: 0.05 * down + 0.05 * tip,
        headX: 2 * tip,
      });

      const rest = m.spot(m.stood.x + m.side * BESIDE * m.scale, m.stood.ground + CAN_AT.front - FRONT - HANDLE);
      const held = m.body(36, 124);
      const pouring = m.body(50 + 10 * sweep, 84 + 2 * Math.sin(t * 9) * tip);
      m.hand("near", m.path([[0, m.hang("near")], [GRAB, rest, easeOut], [GRAB + 0.08, rest], [LIFTED, held], [POUR, pouring], [STOP + 0.1, pouring], [STOP + 0.3, held], [DROP - 0.04, rest], [DROP + 0.05, rest], [DROP + 0.45, m.hang("near")]]), { layer: t > LIFTED - 0.2 && t < STOP + 0.4 ? 1 : 0 });
      // 반대쪽 손은 물이 든 통을 밑에서 받친다.
      const under = m.body(30 + 9 * sweep, 112);
      m.hand("far", m.path([[0, m.hang("far")], [GRAB, m.body(-20, 140)], [LIFTED, m.body(12, 138)], [POUR, under], [STOP + 0.1, under], [STOP + 0.36, m.body(10, 140)], [DROP - 0.1, m.body(-20, 140)], [DROP + 0.45, m.hang("far")]]), { layer: t > LIFTED - 0.1 && t < STOP + 0.3 ? 1 : 0 });

      if (t >= GRAB && t < DROP) m.carry("near", canAt(t), { follow: 0, angle: TIP * tip, scale: CAN_SCALE / m.scale, grip: "wrap" });
      if (m.passed(GRAB) || m.passed(DROP)) m.sound("tap", { loudness: 0.6 });
      for (const [i, at] of SPLASHES.entries()) if (m.passed(at)) m.sound("splash", i ? { loudness: 0.42 - i * 0.04, step: i % 2 ? 2 : 1 } : { loudness: 0.8 });
      if (m.passed(STOP + 0.25)) m.emit("note", m.body(-26, 14), { vx: -12, vy: -40, size: 0.8 });

      m.look(t < LIFTED - 0.2 || t > STOP + 0.4 ? { x: m.stood.x + m.side * BESIDE * m.scale, y: m.stood.ground } : { x: m.stood.x + m.side * 80 * m.scale, y: m.stood.ground - 40 }, m.hold(0, DROP, 0.25, 0.3));
      m.face(glad > 0.4 ? "proud" : undefined);
      m.lens(0.45 * m.hold(0.2, DROP, 0.7, 0.5), { x: m.stood.x + m.side * 58 * m.scale, y: m.stood.ground - 100 * m.scale });
    },
  },
};

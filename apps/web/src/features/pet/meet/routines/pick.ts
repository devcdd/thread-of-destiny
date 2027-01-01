import type { IHeldArt } from "@/features/pet/heldProp";
import type { ICarry, IHandShape, IMoves, IRoutine, IRoutineStand, IStance } from "@/features/pet/routine";
import { easeIn, easeOut, track } from "@/features/pet/timing";
import type { IPoint } from "@/features/pet/ink";

/**
 * 줍고 따는 안무의 공통 부분. 무엇이든 눈이 먼저 가고, 몸을 낮추거나 뻗어 손이 물건에 닿고, 집은 것을 가슴 앞까지 가져온 뒤, 들여다보고 주머니에 넣는다.
 * 손을 뻗는 자세(reach)와 집은 것을 들여다보는 몸짓(admire)만 놀 것마다 다르게 적는다
 */

/** 집은 것을 들여다보는 동안의 몸과 손. 시간은 가슴 앞에 가져온 때부터 잰다 */
export interface IAdmiring {
  stance: IStance;
  /** 집은 손이 갈 점 */
  near: IPoint;
  nearShape?: IHandShape;
  far?: IPoint;
  farShape?: IHandShape;
  held?: IHeldArt;
  how?: ICarry;
  /** 눈이 가는 점(그림판의 점)을 놓고 있는 것에서 이만큼 본다 */
  gaze?: number;
}

interface IPick {
  /** 손가락이 닿아 집는 때와 가슴 앞까지 오는 때 */
  grab: number;
  raised: number;
  /** 들여다보는 시간(초) */
  admires: number;
  stand: IRoutineStand;
  art: IHeldArt;
  /** 집을 물건의 쥐는 자리 */
  at: (m: IMoves) => IPoint;
  /** 손을 뻗는 자세. k는 0에서 1까지 뻗은 정도다 */
  reach: (m: IMoves, k: number) => IStance;
  /** 뻗는 동안 반대쪽 손이 짚는 점 */
  rest: (m: IMoves) => IPoint;
  /** 손이 물건까지 가는 길 가운데의 점 */
  through?: (m: IMoves) => IPoint;
  /** 주머니에 들어갈 만큼 작아 보이게 하는 배율. 장소의 물건은 눈에 띄게 크게 그려 두었다 */
  small: number;
  grip?: ICarry["grip"];
  /** 물건 쪽으로 돌아서는 정도 */
  faces?: number;
  /** 집은 뒤에도 몸을 조금 돌린 채로 있는다. 손이 가슴 앞에 있을 때 몸이 바로 서면 팔꿈치가 반대쪽으로 넘어가면서 팔이 뒤집힌다 */
  isTurned?: boolean;
  /** 손이 물건까지 갔다가 가슴 앞으로 오는 길. 비우면 아래로 뻗어 집고 곧장 올린다 */
  way?: (m: IMoves, thing: IPoint, chest: IPoint) => IPoint;
  admire: (m: IMoves, at: number) => IAdmiring;
  /** 소리와 표시처럼 물건마다 다른 것 */
  extra?: (m: IMoves) => void;
  target?: IRoutine["target"];
}

const STOW = 0.36;
const SETTLE = 0.34;
const HEELS_UP = 9;

export const mixPoints = (a: IPoint, b: IPoint, k: number): IPoint => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
export const sumOf = (...parts: readonly (readonly [IStance, number])[]): IStance => {
  const sum: Record<string, number> = {};
  for (const [stance, k] of parts) for (const [name, value] of Object.entries(stance) as [string, number][]) sum[name] = (sum[name] ?? 0) + value * k;
  return sum;
};

export const pickUp = ({ grab, raised, admires, stand, art, at, reach, rest, through, small, grip = "pinch", faces = 0.85, isTurned = false, way, admire, extra, target }: IPick): IRoutine => {
  const stow = raised + admires;
  const pocketed = stow + STOW;
  const seconds = pocketed + SETTLE;
  return {
    seconds,
    hit: grab,
    stand,
    target,
    play(m) {
      const { t } = m;
      const down = m.hold(0.05, grab + 0.06, grab - 0.16, raised - grab - 0.04);
      const held = m.hold(grab + 0.12, stow, raised - grab - 0.1, STOW);
      const pocketing = m.hold(stow, pocketed + 0.02, STOW * 0.8, 0.26);
      // 뻗기 전에 무게를 뒷발로 옮기며 숨을 들이쉰다.
      const ready = m.hold(0, 0.1, 0.1, 0.18);
      const admiring = admire(m, t - raised);
      const reaching = reach(m, down);
      // 발돋움보다 높이 뜨면 뛰어오른 것이라 두 발도 같이 뜬다.
      const air = Math.max(0, (reaching.rise ?? 0) - HEELS_UP);

      m.pose(
        sumOf(
          [{ rise: 2, lean: -0.03, shift: -3, headY: -1 }, ready],
          [reaching, 1],
          [{ turn: faces }, m.hold(0, grab + 0.1, 0.22, raised - grab)],
          [admiring.stance, held],
          [{ turn: isTurned ? 0.3 : 0.08, bend: -2, tilt: 0.05, shift: -2, headY: 1, bow: 2 }, pocketing],
        ),
        air > 0 ? 16 : t < grab ? 9 : 5,
      );

      const thing = at(m);
      const chest = admiring.near;
      const pocket = m.body(19, 127);
      m.hand(
        "near",
        t < stow
          ? t < raised
            ? way?.(m, thing, chest) ?? m.path([[0, m.hang("near")], [0.1, m.hang("near")], [grab * 0.62, through?.(m) ?? m.body(36, 118), easeIn], [grab - 0.03, thing, easeOut], [grab + 0.07, thing], [raised, chest]])
            : chest
          : m.path([[stow, chest], [stow + STOW * 0.55, m.body(31, 104)], [pocketed, pocket, easeOut], [pocketed + 0.08, pocket], [seconds - 0.06, m.hang("near")]]),
        { layer: t > grab && t < pocketed ? 1 : 0, ...(t >= raised && t < stow ? admiring.nearShape : t >= stow && t < pocketed + 0.1 && !isTurned ? { elbow: 0.85 } : undefined) },
      );
      const resting = rest(m);
      const idle = m.hang("far");
      const other = admiring.far ?? idle;
      m.hand("far", t < raised ? m.path([[0.04, m.hang("far")], [grab, resting], [grab + 0.1, resting], [raised, other]]) : m.path([[stow, other], [seconds - 0.1, m.hang("far")]]), t >= raised && t < stow ? admiring.farShape : undefined);

      // 놀 것 쪽 발을 반 걸음 내디디며 몸을 낮춘다.
      const stepped = track(t, [[0.06, 0], [0.3, 1], [raised - 0.1, 1], [raised + 0.22, 0]]);
      m.step("near", { x: 7 * stepped, y: air + 5 * m.hold(0.06, 0.2, 0.1, 0.1) + 3 * m.hold(raised - 0.04, raised + 0.06, 0.1, 0.12) });
      m.step("far", { y: 1.2 * air });

      if (t >= grab && t < pocketed) {
        const size = track(t, [[grab, 1], [raised, small], [stow, small], [pocketed, small * 0.72]]) / m.scale;
        m.carry("near", admiring.held ?? art, { follow: 0, ...admiring.how, grip: t > pocketed - 0.1 ? "cover" : grip, scale: size * (admiring.how?.scale ?? 1) });
      }

      const from = { x: m.stood.x, y: m.stood.ground };
      if (t < grab + 0.15) m.look(target ? { x: m.target.x, y: m.target.ground - 110 } : { x: m.target.x, y: m.target.ground }, m.span(0, 0.2));
      else if (t < pocketed) m.look({ x: from.x + m.side * 34 * m.scale, y: from.y - 128 * m.scale }, (admiring.gaze ?? 1) * 1.6 * held);
      extra?.(m);
      m.lens(0.4 * m.hold(0.1, stow, 0.6, 0.5), { x: from.x + m.side * 14 * m.scale, y: from.y - 112 * m.scale });
    },
  };
};

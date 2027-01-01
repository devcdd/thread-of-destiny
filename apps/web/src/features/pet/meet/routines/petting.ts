import { GROUND, M } from "@/features/pet/body.js";
import type { IPoint } from "@/features/pet/ink";
import type { IMoves, IRoutine, IRoutineStand, IStance } from "@/features/pet/routine";
import { RUB_SECONDS } from "@/features/pet/meet/critters/mind";
import { clamp, ease, easeOut, track } from "@/features/pet/timing";

/**
 * 동물을 쓰다듬는 안무. 옆에 몸을 낮추고, 손을 코앞에 내밀어 먼저 냄새를 맡게 하고, 닿은 손으로 세 번 쓸어 준 뒤 웃으며 일어난다.
 * 동물마다 몸을 낮추는 깊이와 만질 자리, 손길만 다르게 적는다
 */

/** 손바닥이 놓일 자리. 머리에서 등 쪽으로 along만큼(1이 등이다) 간 데에서 내 쪽(near)과 위(up)로 비켜난 거리(장소 좌표)다 */
interface IPat {
  along?: number;
  near?: number;
  up?: number;
}

interface IHandling {
  /** 냄새를 맡게 손을 내미는 자리 */
  offer: IPat;
  /** 첫 손길에 잘게 긁어 주는 자리. 비우면 처음부터 쓸어 준다 */
  scratch?: IPat;
  /** 털의 결을 따라 한 번 쓸어 주는 손길의 처음과 끝 */
  stroke: readonly [from: IPat, to: IPat];
  /** 쓸어 주는 가운데에서 손이 내 쪽으로 비켜 도는 거리(장소 좌표). 정면을 보는 얼굴의 눈을 손이 지나지 않게 한다 */
  arc?: number;
}

interface IPetting extends IHandling {
  stand: IRoutineStand;
  /** 손이 닿을 높이(장소 좌표). 어깨가 이보다 조금 위에 오게 몸을 낮춘다 */
  height: number;
  /** 몸을 낮출 때 무릎을 굽히는 몫. 나머지는 허리를 숙인다 */
  squats: number;
  lean: IStance;
  /** 몸을 낮추는 데 드는 시간(초) */
  sinks: number;
  /** 반대쪽 손이 짚는 자리. 몸에 붙은 점이다 */
  rest: readonly [out: number, y: number];
  /** 머리가 내 반대쪽에 있는 동물을 등 뒤에서 만질 때의 손길 */
  behind?: IHandling;
}

const OFFER = 0.62;
const SNIFFED = 0.86;
const TOUCH = 1.04;
const STROKES = 3;
const LEAVE = TOUCH + STROKES * RUB_SECONDS;
const UP = LEAVE + 0.3;
const SECONDS = UP + 0.66;
/** 한 번 쓸 때 털의 결을 따라 가는 시간의 비율. 나머지는 손을 조금 들어 처음 자리로 돌아온다 */
const ALONG = 0.64;
const LIFTED = 2.4;
/** 긁어 줄 때 손이 도는 반지름(장소 좌표). 한 박자에 두 번 돈다 */
const SCRATCH = 1.1;

/** 선 자세에서 어깨가 바닥에서 떨어진 높이와, 낮춘 뒤에 어깨를 손보다 위에 두는 높이. 이 아래로 숙이는 높이의 한도까지 모두 그림판 단위다 */
const SHOULDER_UP = GROUND - M.ys;
const OVER = 36;
const LEAST = 10;
const CROUCH_MAX = 48;
const BOW_MAX = 26;
/** 몸째로 동물 쪽을 보는 정도 */
const TURN = 0.75;

const between = (a: IPoint, b: IPoint, k: number): IPoint => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
/** 그림판의 점을 m.look이 읽는 장소의 점으로 되돌린다 */
const placeOf = (m: IMoves, { x, y }: IPoint): IPoint => {
  const from = m.spot(m.stood.x, m.stood.ground);
  return { x: m.stood.x + (x - from.x) * m.scale, y: m.stood.ground + (y - from.y) * m.scale };
};

const petting = ({ stand, height, squats, lean, sinks, rest, behind, ...front }: IPetting): IRoutine => ({
  seconds: SECONDS,
  hit: TOUCH,
  stand,
  // 동물은 놀 것의 값만큼(초) 손이 닿아 있는 것으로 본다.
  roll: () => Math.round((LEAVE - TOUCH) * 10) / 10,
  again: { from: TOUCH, to: LEAVE },
  play(m) {
    const { t } = m;
    const [head, back] = [m.touch("head"), m.touch("back")];
    const { offer, scratch, stroke, arc = 0 } = behind && (head.x - back.x) * m.side > 0 ? behind : front;
    const at = ({ along = 0, near = 0, up = 0 }: IPat): IPoint => {
      const on = between(head, back, along);
      return { x: on.x - (m.side * near) / m.scale, y: on.y - up / m.scale };
    };

    const beat = clamp((t - TOUCH) / RUB_SECONDS, 0, STROKES - 1e-4);
    const since = beat % 1;
    const isScratching = !!scratch && beat < 1;
    const sweep = since < ALONG ? ease(since / ALONG) : 1 - ease((since - ALONG) / (1 - ALONG));
    const lift = since < ALONG ? 0 : Math.sin(((since - ALONG) / (1 - ALONG)) * Math.PI) * LIFTED;
    const round = beat * Math.PI * 4;

    const down = track(t, [[0.02, 0], [sinks, 1], [UP, 1], [SECONDS - 0.08, 0]]);
    const touching = m.hold(SNIFFED, LEAVE, 0.2, 0.24);
    const swing = touching * (isScratching ? 0.16 * Math.sin(round) : sweep - 0.5);
    // 이어서 쓰다듬을 때는 웃던 얼굴을 그대로 둔다.
    const glad = m.round > 0 && t < UP ? 1 : m.hold(TOUCH + 0.7, UP + 0.3, 0.3, 0.3);
    // 일어설 때 손을 다 거둔 뒤에 정면으로 돌아선다. 먼저 돌면 팔꿈치가 뒤집힌다.
    const facing = track(t, [[0, 0], [0.34, 1], [UP + 0.24, 1], [SECONDS - 0.06, 0]]);
    const { bend = 0, tilt = 0, shift = 0 } = lean;
    const drop = clamp(SHOULDER_UP - OVER - height / m.scale, LEAST, CROUCH_MAX / squats);
    const crouch = drop * squats;
    m.pose(
      {
        crouch: crouch * down,
        bow: Math.min(BOW_MAX, drop - crouch) * down,
        ahead: (0.35 + (0.55 * crouch) / CROUCH_MAX) * down,
        turn: TURN * facing,
        shift: shift * down,
        bend: bend * down + 2.4 * touching + 2.4 * swing,
        tilt: tilt * down + 0.05 * glad + 0.03 * swing,
        headY: 0.9 * Math.sin((t - TOUCH) * 3.4) * glad,
      },
      4.6,
    );

    const offered = at(offer);
    const first = at(scratch ?? stroke[0]);
    const pat = isScratching
      ? at({ ...scratch, near: (scratch.near ?? 0) + SCRATCH * Math.sin(round), up: (scratch.up ?? 0) + SCRATCH * (Math.cos(round) - 1) })
      : between(at(stroke[0]), at(stroke[1]), sweep);
    if (!isScratching) pat.x -= (m.side * arc * Math.sin(sweep * Math.PI)) / m.scale;
    pat.y -= lift / m.scale;
    // 손이 어깨 가까이를 지나면 팔꿈치가 반대로 접혀서, 팔을 거의 편 채로 아래로 돌아 나가고 들어온다.
    const [hang, aside] = [m.hang("near"), m.body(34, 126)];
    m.hand(
      "near",
      t < TOUCH
        ? m.path([[0.14, hang], [0.38, aside], [OFFER, offered, easeOut], [SNIFFED, offered], [TOUCH, first]])
        : t < LEAVE
          ? pat
          : m.path([[LEAVE, pat], [LEAVE + 0.26, aside], [UP + 0.2, hang]]),
      { hz: t > TOUCH && t < LEAVE ? 11 : 7.5 },
    );
    const knee = m.body(...rest);
    m.hand("far", m.path([[0.1, m.hang("far")], [sinks, knee], [UP, knee], [UP + 0.4, m.hang("far")]]));

    m.look(placeOf(m, head), track(t, [[0, 0], [0.16, 1], [UP + 0.2, 1], [SECONDS, 0]]));
    if (glad > 0.5) m.face("tender");
    if (t < TOUCH) m.tell({});
    m.lens(0.5 * m.hold(0.1, UP, 0.6, 0.5), { x: (m.stood.x + m.toy.x) / 2, y: m.stood.ground - 84 * m.scale });
  },
});

const KNEE = [11, 150] as const;
const THIGH = [8, 148] as const;
/** 웅크려 앉는 자세와, 무릎과 허리를 조금 굽혀 기대는 자세 */
const LOW = { squats: 0.66, lean: { bend: 4, shift: 3, tilt: 0.05 }, sinks: 0.56, rest: KNEE } as const;
const BENT = { squats: 0.52, lean: { bend: 6, shift: 4, tilt: 0.05 }, sinks: 0.5, rest: THIGH } as const;

/** 고양이는 볼과 턱을 먼저 긁어 주고 정수리에서 목덜미로 쓸어 준다 */
export const cat = petting({ ...LOW, height: 34, stand: { out: 72, front: 6 }, offer: { near: 15, up: -9 }, scratch: { near: 7, up: -8 }, stroke: [{ near: 3, up: 1 }, { near: 8, up: -12 }] });
/** 토끼는 등 쪽에 섰으면 이마에서 귀 뒤를 지나 등으로, 얼굴 쪽에 섰으면 팔이 얼굴을 덮지 않게 이마에서 귀 사이까지만 쓸어 준다 */
export const rabbit = petting({
  ...LOW,
  height: 20,
  stand: { out: 66, front: 8 },
  offer: { near: 14, up: -4 },
  stroke: [{ near: 3, up: 1 }, { along: 0.3, up: 3 }],
  behind: { offer: { near: 14, up: -4 }, stroke: [{ up: 1 }, { along: 1, up: 1 }] },
});
/** 갈매기는 부리 쪽에 섰으면 정수리만 짧게, 등 쪽에 섰으면 접은 날개를 따라 쓸어 준다 */
export const gull = petting({ ...LOW, height: 24, stand: { out: 68, front: 8 }, offer: { near: 16, up: -4 }, stroke: [{ near: 4, up: 2 }, { along: 0.2, near: 1, up: 3 }], behind: { offer: { along: 0.7, up: 5 }, stroke: [{ along: 0.55, up: 1 }, { along: 1.1, up: 1 }] } });
/** 개구리는 등을 짧고 가볍게 쓸어 준다 */
export const frog = petting({ ...LOW, height: 18, stand: { out: 64, front: 8 }, offer: { near: 15, up: -7 }, stroke: [{ up: 1 }, { near: 4, up: -2 }] });
/** 양은 턱 밑을 긁어 주고 목을 쓸어내린다. 엉덩이 쪽에 섰으면 등의 털을 쓸어 준다. faces는 양이 보는 쪽이다 */
const sheep = (faces: 1 | -1) =>
  petting({
    ...BENT,
    height: 40,
    stand: { at: () => 12 * faces, out: 70, apart: 18, front: 9 },
    offer: { near: 15, up: -12 },
    scratch: { near: 4, up: -19 },
    stroke: [{ near: 6, up: -6 }, { near: 3, up: -20 }],
    behind: { offer: { along: 0.8, up: 5 }, stroke: [{ along: 0.38, up: -9 }, { along: 1.1, up: -2 }] },
  });
export const sheepA = sheep(1);
export const sheepB = sheep(-1);
/** 펭귄은 정수리에서 목덜미로 쓸어 준다 */
export const penguin = petting({ ...BENT, height: 48, stand: { out: 78, front: 8 }, offer: { near: 15, up: -11 }, stroke: [{ near: 2, up: 1 }, { near: 9, up: -14 }], arc: 4.5 });
/** 카피바라는 콧등에서 이마로 쓸어 주고, 등 쪽에 섰으면 귀 뒤를 긁고 목을 쓸어 준다. 물이 무릎 위까지 차 있어서 허리만 숙인다 */
export const capybara = petting({
  ...BENT,
  squats: 0.2,
  height: 42,
  stand: { at: () => 14, out: 88, front: 12 },
  offer: { near: 32, up: -5 },
  scratch: { near: 16, up: -10 },
  stroke: [{ near: 15, up: -3 }, { near: 5, up: 0 }],
  behind: { offer: { near: 3, up: 3 }, scratch: { near: 5, up: -5 }, stroke: [{ near: 3, up: -3 }, { along: 0.7, up: 1 }] },
});

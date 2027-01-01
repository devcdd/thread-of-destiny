import type { IWorld, TMark } from "./actor";
import type { TFace } from "./expression";
import { CHEEK, CX, GROUND, HANDS, HEAD_CENTER, M, MOUTH_Y } from "./body.js";
import type { IHeldArt, TGrip } from "./heldProp";
import type { IPoint } from "./ink";
import type { IOnlookCue } from "./onlook";
import { aboveWaist, handTo, palmOf, toRest, toStage, trailOf, type IArmTrail, type IHeldProp, type IPlace, type IPose, type IPull, type TArmLayer } from "./rig";
import { armHang } from "./turn";
import type { THeldPart } from "./meet/venues";
import type { TSound } from "./sound/recipes";
import { clamp, ease, springTo, track, type ISpring, type TEase } from "./timing";

/**
 * 만나기의 놀 것을 쓰는 안무. 놀 것마다 몸을 어떻게 움직일지를 meet/routines/ 아래에 하나씩 적고, actor.ts는 그것을 읽어 돌리기만 한다.
 * 좌표는 세 가지를 쓴다. 그림판(200 x 220, 발바닥이 y = 211)의 점, 장소의 바닥 좌표, 놀 것 쪽을 양수로 잰 거리(out)다.
 * 그림판의 점으로 바꿔 주는 body, spot, mate에 맡기면 배율과 키가 달라도 맞는다
 */

/** 놀 것 쪽 손이 near, 반대쪽 손이 far다 */
export type THand = "near" | "far";

/** 몸에서 움직일 수 있는 데. 한 프레임에 한 번만 적고, 적지 않은 것은 선 자세로 돌아간다. turn, twist, bend, lean, shift, tilt, headX, yaw는 놀 것 쪽이 양수다 */
export interface IStance {
  /** 앞으로 숙여 어깨와 머리가 내려오는 높이. 30을 넘으면 허리가 접혀 보인다 */
  bow?: number;
  /** 두 발을 바닥에 둔 채 무릎을 굽혀 몸을 낮추는 높이. 45쯤이 가장 깊다 */
  crouch?: number;
  /** 굽힌 무릎이 양옆으로 벌어지는 정도. 0이면 이쪽을 향해 들린다 */
  knees?: number;
  /** 두 무릎을 놀 것 쪽으로 굽히는 정도. 돌아선 몸으로 쪼그려 앉을 때 쓴다 */
  ahead?: number;
  /** 몸째로 돌아서는 정도. 1이면 놀 것 쪽을 보는 3/4 옆모습이다 */
  turn?: number;
  /** 골반을 두고 어깨만 더 돌리는 정도. 던지거나 챌 때 뒤로 뺀다 */
  twist?: number;
  /** 허리 위를 옆으로 미는 폭 */
  bend?: number;
  /** 발을 축으로 몸 전체가 기우는 각(rad) */
  lean?: number;
  /** 무게를 옮겨 몸이 옆으로 가는 거리. 발은 제자리에 남는다 */
  shift?: number;
  /** 발돋움하는 높이 */
  rise?: number;
  stretch?: number;
  tilt?: number;
  headX?: number;
  headY?: number;
  yaw?: number;
  pitch?: number;
  /** 입을 벌린 정도. 1이 그려 둔 그대로다 */
  mouth?: number;
}

export interface IHandShape {
  /** 내린 팔에서 팔꿈치를 바깥으로 든 각(rad). 비우면 팔이 접힌 만큼 저절로 정한다 */
  elbow?: number;
  /** 팔을 그리는 차례. 입에 가져가면 1, 다른 손에 든 것을 만지면 2다 */
  layer?: TArmLayer;
  /** 손이 따라오는 빠르기. 휘두를 때는 12쯤으로 올린다 */
  hz?: number;
  /** 팔꿈치가 따라오는 빠르기. 도구를 크게 휘두르면 손만 앞서가서 팔이 뒤집히니 손만큼 올린다 */
  elbowHz?: number;
}

export interface ICarry {
  /** 손이 내려져 있을 때를 0으로 본 각(rad). 물건의 위쪽이 놀 것 쪽으로 기우는 것이 양수다 */
  angle?: number;
  /** 1이면 손과 같이 돌고 0이면 손이 돌아도 각을 지킨다 */
  follow?: number;
  scale?: number;
  grip?: TGrip;
  /** 손바닥 가운데에서 몸 쪽(x)과 손끝 쪽(y)으로 옮겨 쥐는 거리 */
  x?: number;
  y?: number;
}

/** 손을 떠나 장소의 바닥으로 날아가는 물건 */
export interface IToss {
  art: IHeldArt;
  /** 떠난 자리(장소 좌표)와 떨어질 바닥 */
  from: IPoint;
  /** 던진 사람이 선 바닥 */
  ground: number;
  to: { x: number; ground: number };
  /** 가장 높이 뜨는 높이(장소 좌표). 떠난 자리와 떨어질 자리를 잇는 선에서 잰다 */
  arc: number;
  seconds: number;
  angle: number;
  /** 1초에 도는 각(rad) */
  spin: number;
  scale: number;
  /** 떨어졌을 때 놀 것의 효과를 낸다 */
  isEffect: boolean;
  /** 날아온 길에 남는 흰 꼬리의 길이(초) */
  tail: number;
}

/** 안무가 놀 것의 그림에 넘기는 값. 낚싯줄처럼 손과 장소를 잇는 그림은 놀 것이 그린다. 손에 든 것의 자리는 그릴 때 읽어야 몸보다 한 프레임 늦지 않아서 함수로 넘긴다 */
export type TTold = Readonly<Record<string, number | (() => IPoint)>>;

/** 안무에서 설 자리. 놀 것의 가운데에서 잰다 */
export interface IRoutineStand {
  /** 다루는 것에서 떨어져 설 거리(그림판 단위) */
  out: number;
  /** 놀 것보다 화면 앞쪽으로 나와 설 거리(장소 좌표) */
  front?: number;
  /** 다루는 것이 놀 것의 가운데에서 옆으로 떨어진 거리(장소 좌표) */
  at?: (value: number) => number;
  /** 쓸 것이 놀 것의 가운데에서 양옆으로 이만큼씩 떨어져 하나씩 있다(장소 좌표). 둘이 한쪽씩 쓴다 */
  apart?: number;
  /** 늘 이쪽에 선다. 1이 오른쪽이고, 비우면 다가온 쪽에 선다 */
  from?: -1 | 1;
}

/** 안무가 노는 자리. 장면을 움직이는 쪽(meetStage)이 채운다 */
export interface IScenery {
  /** 놀 것의 가운데. 장소의 바닥 좌표다 */
  toy: { x: number; ground: number };
  /** 겨누는 자리. 안무에 target이 없으면 놀 것의 가운데다 */
  target: { x: number; ground: number };
  /** 놀 것의 결과 값. 안무를 시작할 때 이미 정해져 있다 */
  value: number;
  /** 같이 있는 상대가 그려지는 자리 */
  mate?: () => IPlace | undefined;
  /** 안무가 hit에 닿았다. isBuzzed는 안무가 같은 때에 진동을 울렸는지다. Android는 나중 진동이 앞의 것을 끊어서 겹쳐 울리면 안 된다 */
  onHit: (isBuzzed: boolean) => void;
  sound: (sound: TSound, options?: { loudness?: number; step?: number }) => void;
  /** 물건을 날리고, 떠 있는 동안 그 자리(장소 좌표)를 알려 주는 함수를 돌려준다 */
  toss: (toss: IToss) => () => IPoint | undefined;
  /** 이번 프레임에 카메라가 다가갈 정도(0에서 1)와 비출 가운데, 그쪽으로 옮겨 갈 정도(0에서 1) */
  lens: (close: number, at: IPoint, pan: number) => void;
  /** 놀 것의 그림을 움직일 값을 놀 것에 넘긴다 */
  tell?: (told: TTold) => void;
  /** 동물의 머리나 등, 상대가 쥔 얼레가 지금 있는 자리(장소 좌표). 쓰다듬는 동안 움직인 만큼이 들어 있다 */
  touch?: (part: THeldPart) => IPoint | undefined;
  /** 같은 놀 것을 먼저 쓰고 있는 사람의 안무가 지난 시간(초) */
  lead?: () => number | undefined;
}

/** 안무가 프레임마다 쓰는 도구. 몸과 손은 부른 프레임에만 먹어서, 부르지 않으면 선 자세로 돌아간다 */
export interface IMoves {
  /** 안무를 시작한 뒤 지난 시간(초)과 지난 프레임부터의 시간 */
  readonly t: number;
  readonly dt: number;
  /** 놀 것이 있는 쪽. 오른쪽이 1이다 */
  readonly side: -1 | 1;
  readonly value: number;
  readonly toy: { x: number; ground: number };
  readonly target: { x: number; ground: number };
  /** 내가 선 자리 */
  readonly stood: { x: number; ground: number };
  /** 방금 던진 물건이 떠 있는 자리(장소 좌표). 떨어지면 비운다 */
  readonly flying: IPoint | undefined;
  /** 이어지는 동작을 몇 번째 도는지 */
  readonly round: number;
  /** 지금 몸의 배율. 장소 좌표의 길이에 곱한다 */
  readonly scale: number;
  /** from에서 to까지 0에서 1로 간다 */
  span: (from: number, to: number, easing?: TEase) => number;
  /** from부터 올라와 to까지 머물다 내려간다 */
  hold: (from: number, to: number, rise?: number, fall?: number) => number;
  /** 이번 프레임에 그때를 지났는지 */
  passed: (at: number) => boolean;
  every: (gap: number) => boolean;
  /** 몸에 붙은 점. out은 몸 가운데에서 놀 것 쪽으로 잰 거리고 y는 선 자세의 높이다. 숙이거나 밀린 몸을 따라간다 */
  body: (out: number, y: number) => IPoint;
  mouth: () => IPoint;
  /** 내린 손의 자리 */
  hang: (hand: THand) => IPoint;
  /** 내가 선 자리에서 놀 것 쪽으로 out만큼 떨어진 바닥에서 up만큼 뜬 점. 몸이 움직여도 장소에 붙어 있다 */
  floor: (out: number, up?: number) => IPoint;
  /** 장소의 한 점 */
  spot: (x: number, y: number) => IPoint;
  /** 동물의 머리나 등이 지금 있는 자리. 손이 이것을 따라가야 비비는 머리에서 떨어지지 않는다 */
  touch: (part: THeldPart) => IPoint;
  /** 끼어든 안무에서, 먼저 하던 사람의 안무가 지난 시간(초). 둘이 같은 박자로 움직일 때 쓴다 */
  readonly lead: number;
  /** lead가 from부터 gap마다 돌아오는 때를 이번 프레임에 지났는지 */
  leadEvery: (gap: number, from: number) => boolean;
  /** 상대의 그림판에서 가운데에서 내 쪽으로 inward만큼, y 높이인 점 */
  mate: (inward: number, y: number) => IPoint | undefined;
  /** 때마다 지날 점을 차례로 이은 길에서 지금의 점 */
  path: (keys: readonly TPathKey[]) => IPoint;
  hand: (hand: THand, to: IPoint, shape?: IHandShape) => void;
  /** 손이 갈 점 대신 관절을 바로 정한다. raise는 팔을 바깥으로 든 각, fold는 팔꿈치를 굽힌 각이고 양수면 위로 꺾는다 */
  arm: (hand: THand, joints: { raise: number; fold?: number; reach?: number; fore?: number }, shape?: Omit<IHandShape, "elbow">) => void;
  /** 지금 손바닥이 놓인 그림판의 점과, 내린 손을 0으로 본 각(rad) */
  palm: (hand: THand) => IPoint & { angle: number };
  pose: (stance: IStance, hz?: number) => void;
  /** 한 발을 선 자리에서 옮긴 거리. x는 놀 것 쪽, y는 위쪽이 양수다. 부르지 않은 발은 몸이 어디로 가든 바닥에 붙어 있다 */
  step: (foot: THand, to: { x?: number; y?: number }) => void;
  /** 장소의 한 점을 본다 */
  look: (at: IPoint, k?: number) => void;
  face: (face: TFace | undefined) => void;
  shut: () => void;
  /** 놀 것 쪽 볼을 바깥으로 민다. 음식을 물고 있는 볼이다 */
  cheek: (amount: number, hand?: THand) => void;
  /** 그림판의 한 점을 둘레와 함께 누른다. 쓰다듬는 손에 눌린 머리카락이다 */
  press: (at: IPoint, by: { dx: number; dy: number }, reach: number) => void;
  /** 이번 프레임에 손에 쥔 물건. 부르지 않으면 손이 빈다 */
  carry: (hand: THand, art: IHeldArt, how?: ICarry) => void;
  /** 손에 쥔 것을 장소의 바닥으로 던진다. 안무의 effect가 landing이면 떨어질 때 놀 것의 효과가 나니, 껍질처럼 그냥 흘리는 것은 isEffect를 끈다 */
  toss: (hand: THand, art: IHeldArt, to: { x: number; ground: number }, flight: { arc: number; seconds: number; spin?: number; scale?: number; angle?: number; isEffect?: boolean; tail?: number; follow?: number }) => void;
  /** 손에 쥔 것의 한 점이 장소에서 놓이는 자리를 알려 주는 함수. how에는 carry에 준 것과 같은 값을 준다 */
  held: (hand: THand, point: IPoint, how?: Pick<ICarry, "angle" | "follow" | "scale">) => () => IPoint;
  /** 놀 것의 그림을 프레임마다 움직인다. 부르지 않으면 놀 것이 제 모습으로 돌아간다 */
  tell: (told: TTold) => void;
  /** 그림판의 한 점에서 표시를 낸다. 빠르기는 놀 것 쪽과 아래가 양수다 */
  emit: (mark: TMark, at: IPoint, options?: { vx?: number; vy?: number; color?: string; size?: number }) => void;
  sound: IScenery["sound"];
  haptic: IWorld["haptic"];
  /** 카메라를 다가가게 한다. close가 1이면 두 배쯤 커진다. at은 비출 가운데(장소의 점)이고 비우면 얼굴이다. 다가가지 않고 옆만 보여 줄 때는 pan을 따로 준다 */
  lens: (close: number, at?: IPoint, pan?: number) => void;
}

export type TPathKey = readonly [at: number, point: IPoint, easing?: TEase];

export interface IRoutine {
  /** 처음부터 선 자세로 돌아올 때까지의 시간(초). loop를 한 번 돈 길이다 */
  seconds: number;
  /** 손이 닿거나 놓는 때. 이 전에 그만두면 아무 일도 없던 것이 되고, 지나면 그만둬도 효과가 남는다 */
  hit: number;
  /** 이때까지는 다시 눌러도 처음부터 하지 않는다. 비우면 hit까지다 */
  busy?: number;
  /** 놀 것의 효과(venueProps의 apply)와 소리를 내는 때. landing이면 던진 것이 떨어질 때다 */
  effect?: "hit" | "landing";
  /** 설 자리. 비우면 손이 닿는 데서 바로 한다 */
  stand?: IRoutineStand;
  /** 손이 닿는 데서 바로 하는 안무에서, 놀 것 뒤로 이만큼(장소 좌표)까지만 물러나 선다. 더 뒤에 서면 그 앞에 놓인 것이 얼굴을 가린다 */
  behind?: number;
  /** 누워서 놀 것 쪽으로 차지하는 길이(캐릭터 좌표). 그 안에 서 있던 사람은 비켜난다 */
  spread?: number;
  /** 결과 값을 선 자리에 맞춰 고른다. 비우면 놀 것의 roll을 쓴다 */
  roll?: (from: { x: number; ground: number; scale: number }, toy: { x: number; ground: number }, random: () => number) => number;
  /** 놀 것의 가운데가 아닌 데를 겨누면 그 바닥. 이 자리가 있는 쪽이 near다 */
  target?: (value: number, toy: { x: number; ground: number }) => { x: number; ground: number };
  /** 낚시나 연날리기처럼 이어지는 동작에서 되풀이할 사이. 다시 누르거나 rounds번을 돌면 to부터 이어서 마친다 */
  loop?: { from: number; to: number; rounds: number };
  /** 이어지는 동안 버튼이 "그만하기" 대신 하는 일. 일어서지 않고 이 값의 안무로 넘어간다 */
  next?: { verb: string; value: number };
  /** 놀 것의 상태(venueProps의 state)가 이러면 이어지던 것을 마친다. 쬐던 불을 상대가 껐을 때다 */
  isOver?: (state: number) => boolean;
  /** 상대가 이것을 이어 하는 동안 곁에서 같이 하는 것. 상대 뒤로 back만큼(음수면 앞으로) 떨어져 서고, 비우면 설 자리는 stand를 따른다 */
  join?: { verb: string; value: number; back?: (side: -1 | 1) => number };
  /** 손이 닿은 뒤 to에 이르기 전에 다시 누르면 from으로 돌아가 이어서 한다. 효과도 다시 낸다 */
  again?: { from: number; to: number };
  /** 거의 움직이지 않고 이어지는 사이(초). 배터리를 아끼려고 이때는 덜 그린다 */
  calm?: readonly [from: number, to: number];
  /** 곁에 가만히 있는 사람이 하는 반응. 먼저 적은 것이 앞서고, 적지 않은 사이에는 쳐다본다 */
  onlook?: readonly IOnlookCue[];
  /** 비 오는 날 우산을 두는 데. 비우면 어깨에 걸친다. 두 팔을 머리 위로 들거나 긴 것을 휘두르거나 누울 때는 뒤에 펴 둔다 */
  umbrella?: "aside";
  play: (moves: IMoves) => void;
  /** 모래성을 쌓는 단계나 불을 켜고 끄는 것처럼 놀 것의 값마다 하는 동작이 다르면, 그 값에서 달라지는 것 */
  by?: (value: number) => Partial<Pick<IRoutine, "seconds" | "hit" | "busy" | "loop" | "spread" | "onlook" | "play">>;
}

/** 상대가 하는 데 끼어든 안무의 값. 놀 것에는 아무 효과도 내지 않고, 상대가 마치면 같이 마친다 */
export const JOINED = -1;

export const routineFor = (routine: IRoutine, value: number): IRoutine => (routine.by ? { ...routine, ...routine.by(value) } : routine);

/** 안무가 정하는 몸의 채널. actor.ts의 CHANNELS에 있는 이름이다 */
export type TRoutineChannel =
  | "turn" | "twist" | "yaw" | "pitch" | "tilt" | "headX" | "headY" | "bend" | "bow" | "crouch" | "kneeL" | "kneeR" | "sway" | "nudge" | "rise" | "stretch" | "mouth"
  | `${"arm" | "reach" | "fold" | "fore" | "grip"}${"L" | "R"}`;

/** actor.ts가 넘겨주는 몸 */
export interface IPuppet {
  place: IPlace;
  pose: IPose;
  /** 선 자리 */
  standing: () => { x: number; ground: number };
  now: (channel: TRoutineChannel) => number;
  aim: (channel: TRoutineChannel, value: number, hz?: number) => void;
  /** 용수철을 거치지 않고 바로 놓는다 */
  put: (channel: TRoutineChannel, value: number) => void;
}

/** 안무가 이번 프레임에 정한 것 가운데 용수철을 거치지 않는 것 */
export interface IShown {
  held: IHeldProp[];
  overL: TArmLayer;
  overR: TArmLayer;
  /** 발을 선 자리에서 옮긴 거리. y는 아래가 양수다 */
  footL: IPoint;
  footR: IPoint;
  face?: TFace;
  isShut: boolean;
  dent?: IPull;
}

const HAND_HZ = 8;
const POSE_HZ = 5;
/** 팔꿈치가 정한 자리로 옮겨 가는 빠르기 */
const ELBOW_HZ = 3.2;
/** 팔꿈치나 손을 이보다 빨리 옮기라고 한 안무는 움직이는 물건을 쥐고 있는 것이라 팔이 도는 한도도 그만큼 올린다 */
const SWIFT_HZ = 12;
const GRIP_HZ = 14;
/** 볼을 부풀릴 때 따라 나오는 둘레의 크기 */
const CHEEK_REACH = 7;
/** 고개를 다 돌려서 보는 거리. 그림판 단위다 */
const GAZE_ASIDE = 190;
const GAZE_DOWN = 210;

/** 내린 팔(k가 0)에서 만세(1)까지. 팔꿈치를 먼저 접고 나서 펴야, 중간에 두 팔을 옆으로 벌린 허수아비가 되지 않는다. bounce는 든 채로 흔드는 정도다 */
export const cheerArm = (k: number, bounce = 0) => ({
  raise: track(k, [[0, 0.06], [0.45, 0.3], [1, 2.3]]) + 0.12 * bounce * k,
  fold: track(k, [[0, 0], [0.45, 2.65], [1, 0.3]]) - 0.15 * bounce * k,
});

/** 길목마다 멎지 않고 지나가게 한다 */
const glide: TEase = k => k;

/**
 * 손을 from에서 머리의 to로 올리는 길과 그때의 팔꿈치. 곧게 올리면 손과 아래팔이 얼굴 앞을 지나니, 손을 바깥으로 먼저 접어 올리고 팔꿈치를 들면서 머리 옆에서 들어온다.
 * 손이 팔꿈치보다 안쪽으로 올라가면 팔꿈치가 손 위로 밀려 올라갔다가 한 번에 뒤집힌다.
 * out은 그 손이 화면에서 있는 쪽이고 k는 0(from)에서 1(to)까지다
 */
export const towardHead = (from: IPoint, to: IPoint, k: number, out: number): { at: IPoint; elbow: number } => {
  const keys = [[0, from], [0.24, { x: CX + out * 43, y: 98 }], [0.46, { x: CX + out * 43, y: 72 }], [0.72, { x: CX + out * (M.a + 15), y: 38 }], [1, to]] as const;
  return {
    at: { x: track(k, keys.map(([at, { x }]) => [at, x, glide] as const)), y: track(k, keys.map(([at, { y }]) => [at, y, glide] as const)) },
    elbow: track(k, [[0, 0.06], [0.24, 0.12], [0.46, 0.5], [0.72, 1], [1, 1.35]]),
  };
};

const nothing = (): IShown => ({ held: [], overL: 0, overR: 0, footL: { x: 0, y: 0 }, footR: { x: 0, y: 0 }, isShut: false });

/** 안무 하나를 도는 중인 상태. actor.ts가 프레임마다 step을 부른다 */
export const createPerformance = (routine: IRoutine, scenery: IScenery, side: -1 | 1, { place, pose, standing, now, aim, put }: IPuppet) => {
  let t = 0;
  let last = -1;
  let dt = 0;
  /** scenery.lead가 마지막으로 알려 준 값과, 그것으로 센 지금과 바로 앞의 시간 */
  let heard: number | undefined;
  let lead = 0;
  let leadLast = 0;
  let round = 0;
  let isEnding = false;
  let isHit = false;
  let isBuzzed = false;
  let isAgain = false;
  let shown = nothing();
  let world!: IWorld;
  let flying: (() => IPoint | undefined) | undefined;
  /**
   * 점을 따라가는 손의 자리와 팔꿈치. 각도가 아니라 자리를 용수철로 옮기고 팔은 프레임마다 새로 푼다.
   * 각도를 옮기면 팔꿈치가 안팎으로 바뀔 때 팔이 곧게 펴지면서 밖으로 휘둘린다
   */
  const reaches: Partial<Record<THand, { x: ISpring; y: ISpring; elbow: ISpring; trail: IArmTrail }>> = {};

  const isRight = (hand: THand) => (hand === "near") === side > 0;
  const named = <T extends string>(name: T, hand: THand) => `${name}${isRight(hand) ? "R" : "L"}` as `${T}${"L" | "R"}`;
  const passed = (at: number) => last < at && t >= at;
  const span: IMoves["span"] = (from, to, easing = ease) => easing(clamp((t - from) / (to - from), 0, 1));
  const body: IMoves["body"] = (out, y) => ({ x: CX + side * out + now("bend") * aboveWaist(y), y: y + now("bow") * aboveWaist(y) });
  const stagePoint = (point: IPoint) => toStage(place, point.x, point.y);
  const face = () => stagePoint(body(0, HEAD_CENTER[1]));

  const moves: IMoves = {
    get t() {
      return t;
    },
    get dt() {
      return dt;
    },
    side,
    value: scenery.value,
    toy: scenery.toy,
    target: scenery.target,
    get stood() {
      return standing();
    },
    get flying() {
      return flying?.();
    },
    get round() {
      return round;
    },
    get lead() {
      return lead;
    },
    get scale() {
      return place.scale;
    },
    span,
    hold: (from, to, rise = 0.2, fall = 0.25) => ease((t - from) / rise) * (1 - ease((t - to) / fall)),
    passed,
    leadEvery: (gap, from) => Math.floor((lead - from) / gap) > Math.floor((leadLast - from) / gap),
    every: gap => t >= 0 && Math.floor(t / gap) !== Math.floor(last / gap),
    body,
    mouth: () => {
      const point = body(0, MOUTH_Y);
      return { x: point.x + now("headX") + now("yaw") * 5, y: point.y + now("headY") + now("pitch") * 4 };
    },
    hang: hand => ({ x: isRight(hand) ? CX * 2 - HANDS.down[0] : HANDS.down[0], y: HANDS.down[1] + now("bow") }),
    floor: (out, up = 0) => {
      const from = standing();
      return toRest(place, from.x + side * out * place.scale, from.ground - up * place.scale);
    },
    spot: (x, y) => toRest(place, x, y),
    touch: part => {
      const { x, y } = scenery.touch?.(part) ?? { x: scenery.toy.x, y: scenery.toy.ground };
      return toRest(place, x, y);
    },
    mate: (inward, y) => {
      const mate = scenery.mate?.();
      if (!mate) return undefined;
      const point = toStage(mate, CX - side * inward, y);
      return toRest(place, point.x, point.y);
    },
    path: keys => {
      let [at, point] = keys[0]!;
      for (const [nextAt, next, easing = ease] of keys) {
        if (t < nextAt) {
          const k = easing(clamp((t - at) / (nextAt - at || 1), 0, 1));
          return { x: point.x + (next.x - point.x) * k, y: point.y + (next.y - point.y) * k };
        }
        [at, point] = [nextAt, next];
      }
      return point;
    },
    hand: (hand, to, { elbow, layer = 0, hz = HAND_HZ, elbowHz = ELBOW_HZ } = {}) => {
      const from = palmOf(pose, isRight(hand));
      const turn = now("turn") + now("twist");
      const raised = now(named("arm", hand)) - armHang(turn);
      const at = (reaches[hand] ??= { x: { p: from.x, v: 0 }, y: { p: from.y, v: 0 }, elbow: { p: raised, v: 0 }, trail: trailOf(raised, now(named("fold", hand)), now(named("reach", hand)), now(named("fore", hand)), turn) });
      springTo(at.x, to.x, hz, 1, dt);
      springTo(at.y, to.y, hz, 1, dt);
      const solve = (way: { elbow?: number; trail?: IArmTrail; dt?: number; hurry?: number } = {}) => handTo(isRight(hand), at.x.p, at.y.p, { ...way, bend: now("bend"), bow: now("bow"), turn });
      springTo(at.elbow, elbow ?? solve().angle - armHang(turn), elbowHz, 1, dt);
      const { angle, reach, fold, fore } = solve({ elbow: at.elbow.p, trail: at.trail, dt, hurry: Math.max(1, elbowHz / SWIFT_HZ, hz / GRIP_HZ) });
      put(named("arm", hand), angle);
      put(named("reach", hand), reach);
      put(named("fold", hand), fold);
      put(named("fore", hand), fore);
      shown[named("over", hand)] = layer;
    },
    arm: (hand, { raise, fold = 0, reach = 1, fore = 0 }, { layer = 0, hz = HAND_HZ } = {}) => {
      delete reaches[hand];
      aim(named("arm", hand), raise, hz);
      aim(named("reach", hand), reach, hz);
      aim(named("fold", hand), fold, hz);
      aim(named("fore", hand), fore, hz);
      shown[named("over", hand)] = layer;
    },
    palm: hand => palmOf(pose, isRight(hand)),
    pose: ({ bow = 0, crouch = 0, knees = 0, ahead = 0, turn = 0, twist = 0, bend = 0, lean = 0, shift = 0, rise = 0, stretch = 0, tilt = 0, headX = 0, headY = 0, yaw, pitch, mouth = 1 }, hz = POSE_HZ) => {
      for (const [channel, value] of [["bow", bow], ["crouch", crouch], ["kneeL", side * ahead - knees], ["kneeR", side * ahead + knees], ["turn", side * turn], ["twist", side * twist], ["bend", side * bend], ["sway", side * lean], ["nudge", side * shift], ["rise", rise], ["stretch", stretch], ["tilt", side * tilt], ["headX", side * headX], ["headY", headY]] as const) aim(channel, value, hz);
      if (yaw !== undefined) aim("yaw", side * yaw, hz);
      if (pitch !== undefined) aim("pitch", pitch, hz);
      aim("mouth", mouth);
    },
    step: (foot, { x = 0, y = 0 }) => {
      shown[named("foot", foot)] = { x: side * x, y: -y };
    },
    look: (at, k = 1) => {
      const from = face();
      aim("yaw", clamp((at.x - from.x) / (GAZE_ASIDE * place.scale), -0.95, 0.95) * k);
      aim("pitch", clamp((at.y - from.y) / (GAZE_DOWN * place.scale), -0.8, 0.9) * k);
    },
    face: next => {
      shown.face = next;
    },
    shut: () => {
      shown.isShut = true;
    },
    cheek: (amount, hand = "near") => {
      const out = isRight(hand) ? 1 : -1;
      // CHEEK은 왼쪽 볼이다.
      shown.dent = { x: CX - out * (CHEEK[0] - CX) * 1.1 + now("headX"), y: CHEEK[1] + 3 + now("bow") + now("headY"), dx: out * amount, dy: amount * 0.2, reach: CHEEK_REACH };
    },
    press: (at, { dx, dy }, reach) => {
      shown.dent = { ...at, dx, dy, reach };
    },
    carry: (hand, art, { angle = 0, follow = 1, scale = 1, grip = "pinch", x = 0, y = 0 } = {}) => {
      shown.held.push({ art, isRight: isRight(hand), angle: side * angle, follow, scale, grip, x, y });
      if (grip !== "rest") aim(named("grip", hand), 1);
    },
    toss: (hand, art, to, { arc, seconds, spin = 0, scale = 1, angle = 0, isEffect = true, tail = 0.13, follow = 1 }) => {
      const palm = palmOf(pose, isRight(hand));
      flying = scenery.toss({ art, from: stagePoint(palm), ground: standing().ground, to, arc, seconds, angle: palm.angle * follow + side * angle + place.angle, spin: side * spin, scale: scale * place.scale, isEffect, tail });
    },
    held: (hand, point, { angle = 0, follow = 1, scale = 1 } = {}) => () => {
      const palm = palmOf(pose, isRight(hand));
      const turned = palm.angle * follow + side * angle;
      const [x, y] = [point.x * scale, point.y * scale];
      return stagePoint({ x: palm.x + x * Math.cos(turned) - y * Math.sin(turned), y: palm.y + x * Math.sin(turned) + y * Math.cos(turned) });
    },
    tell: told => scenery.tell?.(told),
    emit: (mark, at, { vx = 0, ...rest } = {}) => {
      const point = stagePoint(at);
      world.emit(mark, point.x, point.y, { vx: side * vx, ...rest });
    },
    sound: (sound, options) => scenery.sound(sound, options),
    haptic: kind => {
      isBuzzed = true;
      world.haptic(kind);
    },
    lens: (close, at = face(), pan = close) => scenery.lens(close, at, pan),
  };

  return {
    get shown() {
      return shown;
    },
    get isHit() {
      return isHit;
    },
    get isCalm() {
      return !!routine.calm && t > routine.calm[0] && t < routine.calm[1];
    },
    /** 이어지는 동작을 다시 눌러서 멈출 수 있는지 */
    get isLooping() {
      return !!routine.loop && !isEnding && t >= routine.hit;
    },
    /** 일어나지 않고 이어서 한 번 더 할 수 있는지 */
    get canRepeat() {
      return !!routine.again && isHit && t < routine.again.to;
    },
    /** 한 번 더 한다. 이미 눌러 둔 것이 있으면 아무 일도 없고 false를 돌려준다 */
    repeat() {
      if (isAgain) return false;
      isAgain = true;
      return true;
    },
    /** 이어지는 동작을 마친다 */
    finish() {
      isEnding = true;
    },
    /** at초의 자세를 잡고, 이어지는 동작이 되돌아갔으면 되돌아간 때를 돌려준다 */
    step(at: number, seconds: number, next: IWorld) {
      world = next;
      dt = seconds;
      t = at;
      const { loop } = routine;
      if (loop && t >= loop.from && t < loop.to && isEnding && last < loop.to) [t, last] = [loop.to, loop.to - 1e-6];
      else if (loop && t >= loop.to && last < loop.to && !isEnding) {
        round += 1;
        if (round >= loop.rounds) isEnding = true;
        else [t, last] = [loop.from + (t - loop.to), loop.from - 1e-6];
      }
      const { again } = routine;
      if (again && isAgain && t >= again.to && last < again.to) {
        [t, last] = [again.from + (t - again.to), again.from - 1e-6];
        isAgain = isHit = false;
        round += 1;
      }
      const told = scenery.lead?.();
      // 상대의 시간은 한 프레임에 한 번만 바뀌는데 이 안무는 한 프레임을 여러 번에 나눠 그린다.
      leadLast = heard === undefined && told !== undefined ? told : lead;
      lead = told === undefined ? t : told === heard ? lead + seconds : told;
      heard = told;
      shown = nothing();
      isBuzzed = false;
      routine.play(moves);
      if (!isHit && t >= routine.hit) {
        isHit = true;
        scenery.onHit(isBuzzed);
      }
      last = t;
      return t;
    },
  };
};

export type TPerformance = ReturnType<typeof createPerformance>;

/** 발목이 그림판에서 놓인 자리. 발을 바닥에 붙여 둘 때 기준으로 삼는다 */
export const FOOT = { left: { x: CX - M.ax, y: M.ya }, right: { x: CX + M.ax, y: M.ya }, ground: GROUND } as const;

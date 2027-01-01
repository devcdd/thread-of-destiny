import { CHEER_VARIANTS, createActor, DUET_VARIANTS, DUO_GAP, HOP_BESIDE, LINK_GAP, springTo, type ISpring, type IWorld, type TActor } from "@/features/pet/actor";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { GROUND, HEAD_CENTER, M } from "@/features/pet/body.js";
import { FACES } from "@/features/pet/expression";
import { frameGapOf } from "@/features/pet/framePace";
import { EMPTY_HANDS, holdingOf, IN_BOWL } from "@/features/pet/petStage";
import { figureOf, rearOf, toStage } from "@/features/pet/rig";
import { onlookOf } from "@/features/pet/onlook";
import { JOINED, routineFor, type IRoutine, type TPerformance } from "@/features/pet/routine";
import { createMarks } from "@/features/pet/stageMarks";
import { statureOf } from "@/features/pet/stature";
import { bathLookOf } from "./bathLook";
import { closeZoomOf, createCamera, HOME_PAD, restZoomOf, tenderZoomOf, wideZoomOf, type ICameraSubject } from "./camera";
import type { TFindId } from "./finds";
import { createFlights, flightAt } from "./flights";
import { createFootsteps } from "./footsteps";
import type { IGarden, TGardenNews } from "./garden";
import { createGlances, lookAtFace } from "./glances";
import { KEEPSAKES, type IKeepsakeCounts, type TKeepsakeKind } from "./keepsakes";
import type { TSky } from "@/features/pet/stageRoom";
import { createMeetPainter, TITLE_DELAY, type IMeetFrame, type IMeetGpu, type IShownActor } from "./meetPainter";
import { createMateCue, type IBlock } from "./mateCue";
import { playDuoSound, playMeetSound, playRoutineSound, playToySound } from "./meetSound";
import { routineOf } from "./routines";
import { besideCan, holdsCan } from "./routines/farm";
import { rollBall } from "./routines/ball";
import { standBy } from "./routines/stand";
import { isSeatDuo, isSeatEmote, SEAT_ACTS, seatDuoPose, seatEmotePose, seatWatchPose, type TSeatDuo, type TSeatEmote } from "./seatActs";
import { alonePose, COZY_FROM, isCozySeat, type ISeatedPair, pairedPose, sightOf, startCue } from "./seatLife";
import { createUmbrellas, type ISheltered } from "./umbrellas";
import { createScene, type IScene } from "./venueScene";
import {
  approachOf,
  arrivalOf,
  besideOf,
  DEPTH,
  depthAt,
  detourOf,
  distanceOf,
  fitTo,
  freeSlotOf,
  isMovingSeat,
  isPoolside,
  handSpotOf,
  nearbyOf,
  pickedOf,
  poolAt,
  PORTAL_REACH,
  scaleAt,
  SEAT_REACH,
  venueLabelOf,
  venueOf,
  type IHomes,
  type ISeat,
  type ISpotAt,
  type IToy,
  type IVenue,
  type TNearby,
  type TToyKind,
  type TVenueId,
} from "./venues";

/**
 * 만나기 화면을 움직인다. 내 캐릭터는 조이스틱과 손가락으로 몰고, 상대 캐릭터는 상대가 들어와 있으면 받은 자리를 따라가고 없으면 제집에서 혼자 논다.
 * React는 무엇을 보여 줄지만 넘기고, 서버와 주고받는 것은 onSend와 remote로만 드나든다
 */

export type TEmote = "wave" | "hop" | "dance" | "love" | "cheer";
/** 둘이 붙어서 하는 것. 건 사람과 받는 사람의 동작이 다르다 */
export type TDuo = "embrace" | "kiss" | "stroke" | "five";

export type TMeetEvent =
  /** n은 만세의 변주 번호다. 두 화면이 같은 동작을 하게 보낸다 */
  | { k: "act"; a: TEmote; n?: number }
  | { k: "duo"; a: TDuo; n?: number }
  | { k: "say"; t: string }
  /** 놀 것을 쓰기 시작했다. 안무가 있으면 받은 화면도 같은 안무를 하고 같은 때에 효과를 낸다 */
  | { k: "toy"; id: string; v: number }
  /** 이어지는 안무를 마치기 시작했다 */
  | { k: "done"; id: string }
  | { k: "ball"; x: number; g: number; vx: number; vg: number; vz: number }
  | { k: "poke"; id: string }
  | { k: "find"; id: TFindId }
  | { k: "sync"; s: Record<string, number> }
  | { k: "link"; on: 0 | 1 }
  /** 손을 잡은 채 제 뜻으로 걷기 시작했거나 멈췄다 */
  | { k: "lead"; on: 0 | 1 };

/** 주기마다 상대에게 보내는 내 자리 */
export interface IMeetState {
  v: TVenueId;
  x: number;
  g: number;
  /** 앉은 자리와 칸 */
  s?: string;
  slot?: number;
  /** 잡은 손을 바꾼 차례. 홀수면 잡고 있다. 둘 중 큰 쪽이 나중에 바꾼 것이라, link를 잃어도 이것을 보고 맞춘다. 바꾼 적이 없거나 예전 화면이면 없다 */
  h?: number;
}

export interface IMeetInput {
  me?: ICharacterSpec;
  mate?: ICharacterSpec;
  /** 물에 들어갈 때 수건을 어떻게 두를지 고른다. 없으면 속눈썹을 보고 고른다 */
  genders?: { me?: "male" | "female" | null; mate?: "male" | "female" | null };
  names: { me: string; mate: string };
  /** 상대와 겹쳐 섰을 때 내가 비켜서는지. 두 화면 가운데 한쪽만 켠다 */
  givesWay: boolean;
  homes: IHomes;
  weather: { mine?: TSky | null; partner?: TSky | null };
  /** 날씨와 우리 방을 다 받았는지. 받기 전에 열면 장면이 한 번 더 바뀐다 */
  isLoaded: boolean;
}

/** 화면의 버튼이 지금 보여 줄 것 */
export interface IMeetHud {
  venue: TVenueId;
  /** 가까이 있는 것에 할 수 있는 일. 없으면 버튼을 숨긴다 */
  verb?: string;
  isSeated: boolean;
  /** 상대 캐릭터가 손 닿는 데 있다 */
  isMateNear: boolean;
  isLinked: boolean;
  /** 상대가 지금 만나기에 들어와 있으면 그 장소 */
  mateAt?: TVenueId;
}

/** 사진을 찍는 네모. canvas 왼쪽 위에서 잰 CSS 픽셀이다 */
export interface IFinder {
  left: number;
  top: number;
  width: number;
  height: number;
  /** 캐릭터를 당겨 담는다. 아니면 평소 화면의 배율로 풍경을 넓게 담는다 */
  isNear: boolean;
}

export interface IMeetEvents {
  onHud: (hud: IMeetHud) => void;
  onSend: (event: TMeetEvent) => void;
  /** 장소를 옮기거나 앉았을 때처럼 내 자리를 바로 알려야 할 때 */
  onFlush: () => void;
  /** 상대 캐릭터를 안거나 쓰다듬어서 돌보기로 셀 때 */
  onCare: (action: "hug" | "pat" | "love") => void;
  onHaptic: IWorld["haptic"];
  /** 내가 놀 것을 썼을 때. 줍도감에 넣을 것을 찾은 것인지는 받는 쪽이 가린다. 켜 둔 불을 끄거나 다 쌓은 것을 무너뜨린 것처럼 앞서 한 일을 되돌렸으면 isUndo다 */
  onUse: (venue: TVenueId, toyId: string, value: number, isUndo: boolean) => void;
  /** 같은 장소에 있는 상대가 줍도감에 넣을 것을 찾았을 때 */
  onMateFind: (id: TFindId) => void;
  /** 상대가 건 둘의 동작이 시작됐다 */
  onMateDuo?: (name: TDuo) => void;
  /** 글을 남기는 놀 것이나 텃밭처럼 시트를 여는 놀 것을 썼을 때. 시트에서 무언가 하기 전에는 바뀐 것이 없어서 onUse와 onSend는 부르지 않는다 */
  onWrite: (toyId: string) => void;
}

const DUO_ACTS: Record<TDuo, readonly [mine: Parameters<TActor["begin"]>[0], theirs: Parameters<TActor["begin"]>[0]]> = {
  embrace: ["embrace", "embrace"],
  kiss: ["kiss", "blush"],
  stroke: ["caress", "petted"],
  five: ["five", "five"],
};
const TOY_ACTS: Record<Exclude<TToyKind, "ball" | "write" | "garden">, Parameters<TActor["begin"]>[0]> = { pet: "stroke", build: "stroke", pick: "admire", look: "admire", eat: "eat", play: "cheer", touch: "reach" };
/** 음식을 입에 대고 베어 먹는 시간(초). 다른 놀 것처럼 짧으면 한 입 베어 물고 사라진다 */
const EAT_SECONDS = 1.9;
const DUO_CARE: Partial<Record<TDuo, "hug" | "pat" | "love">> = { embrace: "hug", kiss: "love", stroke: "pat" };
/** 같은 돌보기를 이 간격(초)보다 자주 세지 않는다 */
const CARE_GAP = 4;
/** 앉은 채로 하는 동작을 누르고 나서 다시 누를 수 있기까지(초) */
const SEAT_TAP_GAP = 1;

/** 상대와 이만큼 가까우면 둘이 하는 버튼이 나온다 */
const NEAR = 150;
/** 나온 버튼은 이만큼 멀어져야 들어간다. 나오는 거리와 같으면 경계에 섰을 때 깜빡인다 */
const FAR = 205;
/** 둘이 이보다 가깝게 서 있으면 한쪽이 비켜선다. 캐릭터 배율을 곱해 쓴다 */
const CROWDED = 36;
/** 나란히 설 때의 간격. 양갈래처럼 넓은 머리끼리도 얼굴을 덮지 않는 거리다. 캐릭터 배율을 곱해 쓴다 */
const ASIDE_GAP = 74;
/** 발에서 얼굴 가운데와 몸 가운데까지의 높이. 캐릭터 좌표다 */
const FACE_UP = GROUND - HEAD_CENTER[1];
/** 둘레의 놀 것을 볼 때 바닥에서 이만큼 위를 본다 */
const SIGHT_UP = 40;
const BODY_UP = GROUND - M.yw;
/** 둘이 붙어 다정하게 있는 동작. 이 동안에는 카메라가 두 사람에게 다가간다 */
const TENDER_ACTS = new Set<string | undefined>([...DUO_ACTS.embrace, ...DUO_ACTS.kiss, ...DUO_ACTS.stroke]);
/** 다정하게 있을 때의 배율이 평소와 비슷해지는 큰 화면에서도 이만큼은 다가간다 */
const LEAN_MIN = 1.12;
/** 안무가 카메라를 옆으로 옮겨도 내 캐릭터에서 화면 끝까지 남기는 폭. 캐릭터 배율을 곱해 쓴다 */
const ACTOR_SIDE = 75;
/** 구워 둔 그림을 이 범위의 배율 안에서는 늘이거나 줄여 쓴다. 시트를 열 때마다 장소의 그림을 모두 다시 굽지 않게 한다 */
const BAKED_SLACK = { min: 0.72, max: 1.05 };
/** 안무가 카메라를 옮길 때 비추는 가운데가 따라가는 빠르기 */
const LENS_RATE = 3.2;

/** 안무를 하러 설 자리에서 이만큼(장소 좌표) 안에 있으면 걸어가지 않고 그 자리에서 한다 */
const STAND_SLACK = 7;
/** 걷다가 공에 닿는 거리. 차려고 공 뒤에 설 때는 이보다 떨어져 서야 다가가다 건드리지 않는다 */
const BALL_TOUCH = 26;
/** 상대가 안무를 그만둔 소식은 늦게 온다. 손이 닿기 이만큼(초) 전에 그만둔 것으로 보이면 이미 닿은 것으로 본다 */
const LATE_STOP = 0.25;
/** 놀 것을 쓰는 사람이나 그 놀 것에서 이 안에 가만히 있으면 거기에 반응한다 */
const ONLOOK_REACH = 250;
/** 둘이 하는 동작 중에 받은 상대의 자리가 이 안에서 어긋나면 동작이 끝난 뒤에 고친다 */
const DUET_SLACK = 90;
/** 내가 건 지 이만큼(초) 안에 상대도 걸어 왔으면 둘이 같은 때에 서로 부른 것이다 */
const CROSSED_WITHIN = 1.2;
/** 내가 장소를 옮긴 지 이만큼(초) 안에 상대도 다른 데로 갔으면 둘이 같은 때에 갈라진 것이다 */
const PARTED_WITHIN = 3;
/** 내가 이어 하는 놀 것에 상대 캐릭터가 끼어들기까지 걸리는 시간(초) */
const JOIN_AFTER = 1.4;
/** 누운 사람의 앞이나 뒤로 비켜나는 거리 */
const SPREAD_CLEAR = 52;
/** 같은 놀 것을 쓰는 둘이 이보다 가까우면 한자리에 겹친 것이다 */
const STAND_TAKEN = 34;
/** 본 것에 반응하기까지 걸리는 시간(초) */
const ONLOOK_LAG = 0.12;

/** 한 번 가 본 장소의 장면. initial은 아무도 만지지 않았을 때의 상태다 */
interface IKeptScene {
  scene: IScene;
  key: string;
  initial: Record<string, number>;
}

/** 놀 것을 쓰는 안무 하나. 둘이 하나씩 할 수 있다 */
interface IShowing {
  toy: IToy;
  routine: IRoutine;
  value: number;
  /** 상대 것은 소식을 받은 때, 내 것은 시작한 때 */
  from: number;
  /** 상대가 안무를 하는 자리. 걸어가는 동안 다른 데로 옮기지 않았는지 본다 */
  at: ISpotAt;
  /** 자리까지 걸어간 뒤에 생긴다 */
  show?: TPerformance;
  /** 놀 것의 효과를 냈거나, 던진 것이 날아가는 중이다 */
  isDone: boolean;
  /** 내가 하는 것에 끼어든 상대 캐릭터의 것이다 */
  isGuest?: boolean;
  /** 상대 캐릭터가 끼어들었다. 한 번만 온다 */
  isAsked?: boolean;
  effect: (isSilent: boolean) => void;
}

/** 앉으러 가거나 앉아 있는 자리 */
interface IHeldSeat {
  seat: ISeat;
  slot: number;
  isDown: boolean;
  /** 앉은 칸에서 상대 쪽으로 다가앉은 거리(캐릭터 좌표). 상대가 일어나도 그 자리에 남는다 */
  nudge: number;
  /** 앉은 때와 상대가 곁에 온 때 */
  from: number;
  calledAt?: number;
}

/** 시트를 여는 놀 것 옆에 비켜설 때 그 그림의 끝에서 떨어지는 거리. 머리가 그림을 가리지 않는 만큼이다 */
const ASIDE_TOY = 34;
/** 텃밭에서 이만큼 안에 서 있어야 물을 주러 걸어가거나 거두며 몸짓을 한다 */
const GARDEN_NEAR = 260;
/** 글을 남기는 놀 것에서 이만큼 안에 있어야 직접 달러 간다 */
const LEFT_NEAR = 260;
/** 손을 잡고 앞서 걷던 쪽이 멈춰서 상대를 기다리는 시간(초) */
const LEAD_SECONDS = 2.5;
/** 손을 잡은 둘의 거리가 LINK_GAP에서 이만큼 벗어나면 따라가는 쪽이 자리를 고친다. 캐릭터 배율을 곱해 쓴다 */
const LINK_SLACK = 6;
/** 손을 잡고 따라 걷는 캐릭터는 앞선 쪽이 이만큼(초) 뒤에 가 있을 자리로 걷는다. 다 와서 걸음을 늦추는 만큼 뒤처지지 않게 한다 */
/** 받은 자리까지 걸어가는 데 들이는 시간(초). 자리가 이보다 드물게 오면 그 간격의 TOLD_STRETCH배를 들인다. TOLD_GAP_MAX보다 오래 안 왔으면 서 있다가 새로 걷는 것으로 본다 */
const TOLD_WITHIN = 0.32;
const TOLD_STRETCH = 1.4;
const TOLD_GAP_MAX = 1.2;
const LINK_AHEAD = 0.27;
/** 손을 잡은 상대의 반대쪽으로 넘어갈 때 앞뒤로 비켜 가는 폭과, 그렇게 비킨 채로 지나가는 좌우 폭. 손이 닿는 거리의 배수다 */
const LINK_AROUND = 0.4;
const LINK_PASS = 0.5;
/** 손을 잡고 따라 걷는 캐릭터가 낼 수 있는 빠르기를 장소의 빠르기에 견준 비율. 조이스틱으로 걷는 쪽은 속도가 바로 붙어서, 같은 빠르기로는 발을 뗄 때 벌어진 거리를 좁히지 못한다 */
const LINK_PACE = 1.5;
/** 손을 잡은 채 이보다 멀어지면 손을 놓는다 */
const LINK_BREAK = 520;
/** 손을 잡고 내가 끄는 동안 들어와 있는 상대가 받은 자리로 이 안에서 따라오고 있으면, 받은 자리 대신 내 옆에 세운다. 자리는 늦게 와서 그대로 그리면 걷는 내내 잡은 손이 떨어져 있다 */
const LED_REACH = 440;
const SAY_SECONDS = 3.6;
/** 이 안에 상대가 있으면 그쪽을 보며 말하고 몸짓한다 */
const TALK_NEAR = 320;
/** 폴짝 뛰며 치켜올린 손이 몸 가운데에서 옆으로 나가는 거리와, 양갈래처럼 넓은 머리의 반. 캐릭터 배율을 곱해 쓴다 */
const HOP_ARM = 70;
const HOP_HEAD = 45;
/** 말풍선이 나오고 들어가는 움직임이 이어지는 시간(초) */
const SAY_EASE = 0.3;
/** 사진에서 캐릭터의 키 가운데를 네모의 가운데보다 이만큼(네모 높이의 배수) 아래에 둔다. 머리 위의 풍경이 더 많이 담긴다 */
const AIM_LOW = 0.1;
/** 두 캐릭터가 사진에 같이 담길 때 양옆에 남길 폭. 캐릭터 배율을 곱해 쓴다 */
const AIM_SIDE = 150;
/** 사진에 담을 그림이 다 구워지기를 기다리는 시간의 상한(초) */
const SNAP_SECONDS = 0.6;
const SIT_SECONDS = 3600;
/** 움직임 줄이기에서 나란히 앉은 둘이 멈춰 있는 때(초). 기댄 모습이다 */
const STILL_COZY = 7;
/** 물속 아무 데나 앉아 몸을 담근 자리의 id. 상대 화면은 이 이름과 받은 자리로 같은 데에 앉힌다 */
const SOAK = "soak";
/** 혼자 노는 상대가 내 옆자리에 와서 앉기까지 걸리는 시간(초)과, 그만큼 가까이 있어야 하는 거리 */
const SIT_BESIDE_AFTER = 1.6;
const SIT_BESIDE_REACH = 320;
/** 이보다 낮은 자리는 몸을 담근 탕이라서 뛰어서 나온다 */
const DEEP_SEAT = -12;
/** 몸을 담그고 앉으면 어깨까지 잠긴다. 캐릭터 좌표다 */
const SOAK_DEPTH = 112;
/** 물이 이만큼(가장 깊은 데에 견준 비율) 깊어야 앉아서 몸을 담근다 */
const SOAK_FROM = 0.7;
/** 물에서 나와도 물가에서 이만큼 벗어나기 전에는 수건 차림으로 둔다 */
const BATH_SIDE = 110;
/** 물속을 걸을 때 물방울이 튀는 간격(초) */
const SPLASH_GAP = 0.24;
const IRIS_SECONDS = 0.28;
/** 새 장소를 닫은 채 준비하는 시간의 상한(초). 그림이 많거나 느린 기기에서도 이만큼만 기다리고 연다 */
const DRESS_SECONDS = 1.8;
/** 처음 들어와서 GPU를 켜고 날씨와 우리 방을 받는 동안 기다리는 시간의 상한(초) */
const ENTER_SECONDS = 3.2;
/** 날씨나 낮밤이 바뀔 때 앞의 화면이 옅어지는 시간(초) */
const FADE_SECONDS = 1.1;
/** 장소 이름을 띄웠으면 적어도 이때까지는 둔다 */
const TITLE_SECONDS = 0.7;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export const createMeetStage = (canvas: HTMLCanvasElement, events: IMeetEvents, start: TVenueId, isStill: boolean, awaitsGpu: boolean) => {
  const painter = createMeetPainter(canvas);
  const marks = createMarks();
  const footsteps = createFootsteps();
  const umbrellas = createUmbrellas(isStill);
  const flights = createFlights();
  const mateCue = createMateCue(isStill);
  const notices = new Set<IBlock>();
  const me = createActor({ x: 0, ground: 0 });
  const mate = createActor({ x: 0, ground: 0, phase: 2.2 });
  me.setDriven(true);
  me.setStill(isStill);
  mate.setStill(isStill);

  let input: IMeetInput | undefined;
  let venueId = start;
  let venue!: IVenue;
  let scene!: IScene;
  const scenes = new Map<TVenueId, IKeptScene>();

  const css = { width: 0, height: 0, ratio: 1, clear: { top: 0, bottom: 0 } };
  const camera = createCamera(isStill);
  const glances = createGlances();
  /** 장면마다 그림을 구운 배율 */
  const baked = new WeakMap<IScene, number>();
  /** 카메라가 두 사람에게 다가간 정도. 0이면 평소 화면이다 */
  const lean: ISpring = { p: 0, v: 0 };
  let leanAt = { x: 0, y: 0 };
  /** 두 사람이 다정하게 붙어 있어서 다가간 정도. 안무 때문에 다가갈 때는 화면을 물들이지 않는다 */
  const warmth: ISpring = { p: 0, v: 0 };
  /** 내 안무가 이번 프레임에 비춰 달라는 정도와 자리 */
  let lens: { close: number; at: { x: number; y: number }; pan: number } | undefined;
  /** 비추는 가운데를 leanAt으로 옮긴 정도. 안무는 다가가지 않고 옆만 더 보여 줄 수 있어서 lean과 따로 둔다 */
  const pan: ISpring = { p: 0, v: 0 };
  let myShowing: IShowing | undefined;
  let mateShowing: IShowing | undefined;
  let wasPerforming = { me: false, mate: false };
  /** 사진을 찍는 네모. 있는 동안 카메라가 이 안에 캐릭터를 담는다 */
  let finder: IFinder | undefined;
  /** 네모의 가운데가 비추는 자리와 당긴 정도 */
  const aim = { x: { p: 0, v: 0 }, y: { p: 0, v: 0 }, near: { p: 0, v: 0 } } satisfies Record<string, ISpring>;
  let snapping: { until: number; side: number; done: (image: HTMLCanvasElement | undefined) => void } | undefined;
  let time = 0;
  let frameId = 0;
  let lastAt = 0;
  let isRunning = false;
  let isPaused = false;
  let isBehind = false;

  /** 상대가 만나기에 들어와 있어서 받은 자리대로 움직이는지. 아니면 혼자 노는 캐릭터다 */
  let isMateLive = false;
  let mateLast: IMeetState | undefined;
  let mateAt: TVenueId = "partnerHome";
  /** 상대가 받은 자리까지 다 오면 할 일이 있을 때 그 자리 */
  let mateDue: ISpotAt | undefined;
  /** 내가 마지막으로 둘이 하는 동작을 건 때 */
  let duoAt = -10;
  /** 손을 잡은 둘 가운데 내가 먼저 이 장소로 왔으면 그때. 상대를 기다리고, 되돌아가지 않는다 */
  let aheadAt: number | undefined;
  let mySeat: IHeldSeat | undefined;
  let mateSeat: IHeldSeat | undefined;
  /** 둘이 한 자리에 나란히 앉기 시작한 때(ms). 화면이 잠깐 멈췄어도 상대 화면과 어긋나지 않게 무대의 시각이 아니라 실제 시각으로 잰다 */
  let pairedAt: number | undefined;
  /** 나란히 앉아 기댄 정도. 그동안 이름표를 거둔다 */
  const hush: ISpring = { p: 0, v: 0 };
  /** 앉은 채로 하고 있는 것과 시작한 때(초) */
  let seatDuo: { name: TSeatDuo; by: "me" | "mate"; at: number; variant: number } | undefined;
  let seatEmotes: Partial<Record<"me" | "mate", { name: TSeatEmote; at: number }>> = {};
  const isActing = () => !!seatDuo || !!seatEmotes.me || !!seatEmotes.mate;
  /** 물에 들어가서 수건 차림으로 갈아입었는지 */
  let amBathing = false;
  let isMateBathing = false;
  let splashAt = 0;
  let isLinked = false;
  /** 내가 아는 가장 나중 차례와 상대가 마지막으로 알려 준 차례(IMeetState의 h) */
  let linkTurn = 0;
  let mateTurn = 0;
  let steerAt = -10;
  /** 들어와 있는 상대가 마지막으로 자리를 옮긴 때. 손을 잡고 있을 때 나중에 움직인 쪽을 다른 쪽이 따라간다 */
  let mateMovedAt = -10;
  let myWas: ISpotAt | undefined;
  let mateWas: ISpotAt | undefined;
  /** 손을 잡은 들어와 있는 상대를 받은 자리 대신 내 옆에 세우고 있는지 */
  let isLed = false;
  /** 내가 멈춘 뒤에 상대가 받은 자리로도 내 옆에 다 왔거나 다른 데로 가는지 */
  let hasMateCome = true;
  /** 내가 멈춘 뒤에 상대의 받은 자리가 나와 가장 가까웠던 거리 */
  let toldNear = Infinity;
  /** 내 머리가 상대 머리보다 옆으로 덜 나왔는지. 손을 잡고 나란히 서면 덜 나온 쪽을 앞에 그린다. 양갈래처럼 넓은 머리가 앞에 오면 상대 얼굴을 가린다 */
  let amSlimmer = false;
  /** 손을 잡은 상대의 옆자리로 걷는 중인지. 다 올 때까지 갈 자리를 고쳐 준다 */
  let isTrailing = false;
  let isMateTrailing = false;
  /** 손을 잡은 채 제 뜻으로 걷는 중이라고 상대가 알려 왔는지와 내가 그렇게 알렸는지. 서로 상대를 따라 걷는 것을 끄는 것으로 알면 둘이 끝없이 끌려다닌다 */
  let isMateLeading = false;
  /** 손을 잡은 채 너무 붙어서 비켜서는 걸음의 목적지. 내가 모는 걸음으로 세면 그 뒤 LEAD_SECONDS 동안 상대를 따라가지 않는다 */
  let asideTo: ISpotAt | undefined;
  let hasToldLead = false;
  /** 마지막으로 걸을 때 상대가 끄는 대로 따라갔는지. 너무 붙어 섰을 때 벌려 서는 쪽을 하나로 정한다. 둘이 같이 비키면 서로를 쫓는다 */
  let hasFollowed = false;
  /** 조이스틱이 지금 미는 방향. 장소를 옮기는 동안에는 걷지 않다가, 도착하면 쥐고 있던 대로 이어서 걷는다 */
  let push = { dx: 0, dy: 0 };
  let isMateNear = false;
  /** 혼자 노는 상대와 하는 미니게임의 판이 펴져 있는지 */
  let hasPlaymate = false;
  /** 그 상대를 내 옆으로 데려와야 하는지 */
  let isPlaymateDue = false;
  /** 미니게임을 하려고 제집이 아닌 데로 데려온 상대인지 */
  let isMateGuest = false;
  /** 혼자 노는 상대가 내 곁에서 다음 몸짓을 할 때 */
  let fidgetAt = 0;
  /** 손을 잡은 상대가 다른 장소에 가 있은 시간(초) */
  let awayFor = 0;
  /** 들어오거나 도착해서 화면이 닫혀 있는 동안 고른 장소. 화면이 열리면 간다 */
  let wanted: TVenueId | undefined;
  /** 그동안 누른 놀 것. 화면이 열리면 걸어가서 쓴다 */
  let errand: (() => void) | undefined;
  /** 마지막으로 산 음식. 먹는 동작을 하는 동안만 손에 들려 보인다 */
  let eaten: string | undefined;
  let caredAt: Partial<Record<TDuo, number>> = {};
  let lastVariant: Partial<Record<TDuo, number>> = {};
  let greetedAt = -100;
  const lines: Partial<Record<"me" | "mate", { text: string; from: number; until: number }>> = {};
  /** 장소를 옮길 때 화면을 동그랗게 닫았다 연다. t가 0.5를 지날 때 장소를 바꾼다 */
  let iris: { t: number; to?: { venue: TVenueId; portal?: string }; x: number; y: number; /** 다 닫고 새 장소의 그림이 준비되기를 기다린 시간(초) */ held?: number } | undefined;
  /** GPU로 그리는 쪽이 아직 오지 않아서, 지금 그리면 곧 다른 모습으로 바뀐다 */
  let isGpuComing = awaitsGpu;
  /** 만나기에 처음 들어와서 아직 화면을 열지 않았다 */
  let isEntering = true;
  /** 마지막으로 그린 프레임에서 빠진 그림이 없었는지 */
  let isDressed = false;
  let past: { image: HTMLCanvasElement; age: number; fade: number } | undefined;
  let lastHud = "";
  let nearby: TNearby | undefined;
  let keepsakes: IKeepsakeCounts | undefined;
  let garden: IGarden | undefined;

  const worldOf = (isMine: boolean): IWorld => ({
    ...venue.floor,
    top: scene.frame.top,
    scaleAt: ground => scaleAt(venue, ground),
    emit: marks.emit,
    say: () => {},
    haptic: isMine ? events.onHaptic : () => {},
    sound: (sound, options) => playDuoSound(sound, options, isMine ? "me" : "mate"),
    life: isMine || isMateLive ? undefined : scene.life,
    hasMusic: scene.hasMusic,
    showsBack: true,
    random: Math.random,
    fit: (x, ground) => fitTo(venue, x, ground),
    depthAt: (x, ground) => depthAt(venue, { x, ground }),
  });
  let myWorld!: IWorld;
  let mateWorld!: IWorld;

  const skyOf = (id: TVenueId) => (id === "partnerHome" ? input?.weather.partner : input?.weather.mine);

  /** 바뀌면 장면을 새로 만들어야 하는 것 */
  const lookKeyOf = (id: TVenueId) => {
    const homes = input!.homes;
    const sky = skyOf(id);
    // 동네의 집들은 그 집 방의 벽지와 커튼 색으로 칠한다.
    const look = id === "myHome" ? homes.mine : id === "partnerHome" ? homes.partner : id === "village" ? [homes.mine.wall, homes.mine.curtain, homes.partner.wall, homes.partner.curtain, homes.ours.look.wall, homes.ours.look.curtain] : 0;
    return JSON.stringify([sky?.kind, sky?.night, sky?.golden, look]);
  };

  const sceneOf = (id: TVenueId) => {
    const homes = input!.homes;
    const sky = skyOf(id);
    const key = lookKeyOf(id);
    const kept = scenes.get(id);
    if (kept?.key === key) {
      if (id === "ourRoom") kept.scene.setRoom?.(homes.ours);
      return kept.scene;
    }
    kept?.scene.release();
    const made = createScene(venueOf(id, homes), { ...homes, sky }, isStill);
    const initial = made.states();
    if (kept) carryOver(kept, made, initial);
    bake(made);
    scenes.set(id, { scene: made, key, initial });
    return made;
  };

  /** 날씨나 낮밤이 바뀌어 장면을 새로 만들어도 쌓던 모래성과 피운 불, 굴러간 공은 그대로 둔다. 아무도 만지지 않은 것은 새 장면을 따라서, 밤이면 켜지는 등은 켜진다 */
  const carryOver = (kept: IKeptScene, made: IScene, initial: Record<string, number>) => {
    for (const [id, value] of Object.entries(kept.scene.states())) if (value !== kept.initial[id] && value !== initial[id]) made.apply(id, value, { ...mateWorld, emit: () => {} });
    if (made.ball && kept.scene.ball) Object.assign(made.ball, kept.scene.ball);
  };

  /** 장면의 그림을 지금 화면에서 보일 크기로 굽는다 */
  const bake = (made: IScene) => {
    if (css.height === 0) return;
    const ratio = css.ratio * (camera.isClose ? closeZoomOf : restZoomOf)(css, made.venue);
    const was = baked.get(made);
    if (was && ratio >= was * BAKED_SLACK.min && ratio <= was * BAKED_SLACK.max) return;
    baked.set(made, ratio);
    made.resize(ratio);
  };

  /** 지금 비추는 자리와 배율. 다가가는 동안에도 평소 화면 밖은 비추지 않아서 그림이 끝나는 데가 드러나지 않는다 */
  const lensOf = (): Pick<IMeetFrame, "zoom" | "view" | "lean" | "cut"> => {
    if (finder) return finderLensOf(finder);
    const { zoom } = camera;
    const view = camera.view(scene);
    const [amount, aside] = [clamp(lean.p, 0, 1), clamp(pan.p, 0, 1)];
    if (amount < 0.002 && aside < 0.002) return { zoom, view, lean: 0 };
    const near = 1 + (Math.max(LEAN_MIN, tenderZoomOf(css, venue) / zoom) - 1) * amount;
    const width = (view.right - view.left) / near;
    const height = (view.bottom - view.top) / near;
    const [first, last] = venue.isHome ? [view.left, view.right] : [Math.min(view.left, venue.span[0]), Math.max(view.right, venue.span[1])];
    // 멀리 던진 것을 비추는 동안에도 던진 내가 화면 끝에 잘리지 않게 한다.
    const edge = Math.min(ACTOR_SIDE * me.place.scale, width / 2);
    const left = clamp(clamp(view.left + (leanAt.x - width / 2 - view.left) * aside, me.x + edge - width, me.x - edge), first, last - width);
    const top = clamp(view.top + (leanAt.y - height * 0.46 - view.top) * aside, view.top, view.bottom - height);
    return { zoom: zoom * near, view: { left, right: left + width, top, bottom: top + height }, lean: Math.min(amount, clamp(warmth.p, 0, 1)) };
  };

  /** 사진의 배율. 평소 화면이 당겨져 있어도 넓게 담을 때는 풍경이 다 들어간다 */
  const finderZoomOf = (near: number) => wideZoomOf(css, venue) + (tenderZoomOf(css, venue) - wideZoomOf(css, venue)) * near;

  /** 네모가 그림이 끝나는 데를 비추지 않게 가운데를 옮긴다. 네모 밖은 화면이 가리고 있어서 보지 않는다 */
  const finderLensOf = ({ left, top, width, height }: IFinder) => {
    const at = finderZoomOf(clamp(aim.near.p, 0, 1));
    const [halfWidth, halfHeight] = [width / at / 2, height / at / 2];
    const inside = (v: number, min: number, max: number) => (min > max ? (min + max) / 2 : clamp(v, min, max));
    const pad = venue.isHome ? HOME_PAD : 0;
    const x = inside(aim.x.p, venue.span[0] - pad + halfWidth, venue.span[1] + pad - halfWidth);
    const y = inside(aim.y.p, scene.frame.top + halfHeight, scene.frame.bottom - halfHeight);
    const [viewLeft, viewTop] = [x - halfWidth - left / at, y - halfHeight - top / at];
    return {
      zoom: at,
      view: { left: viewLeft, right: viewLeft + css.width / at, top: viewTop, bottom: viewTop + css.height / at },
      lean: 0,
      cut: { left: x - halfWidth, right: x + halfWidth, top: y - halfHeight, bottom: y + halfHeight },
    };
  };

  const followFinder = (dt: number) => {
    if (!finder) return;
    const at = finderZoomOf(finder.isNear ? 1 : 0);
    const isPair = isMateHere() && Math.abs(me.x - mate.x) < finder.width / at - AIM_SIDE * scaleAt(venue, me.ground);
    const ground = isPair ? (me.ground + mate.ground) / 2 : me.ground;
    const goals = { x: isPair ? (me.x + mate.x) / 2 : me.x, y: ground - 108 * scaleAt(venue, ground) - (finder.height / at) * AIM_LOW, near: finder.isNear ? 1 : 0 };
    for (const key of ["x", "y", "near"] as const) {
      if (dt === 0) Object.assign(aim[key], { p: goals[key], v: 0 });
      else springTo(aim[key], goals[key], 1.6, 1, dt);
    }
  };

  const dropSnap = () => {
    snapping?.done(undefined);
    snapping = undefined;
  };

  /** 방금 그린 프레임을 사진으로 넘긴다. 아직 굽지 못한 그림이 있으면 잠깐 기다린다 */
  const takeSnap = () => {
    if (!snapping || (!iris && !isDressed && time < snapping.until)) return;
    const { done, side } = snapping;
    snapping = undefined;
    if (!finder || iris) return done(undefined);
    const { ratio } = css;
    done(painter.capture({ left: Math.round(finder.left * ratio), top: Math.round(finder.top * ratio), width: Math.round(finder.width * ratio), height: Math.round(finder.height * ratio) }, side));
  };

  const followTender = (dt: number) => {
    const isTender = !isStill && !camera.isClose && !iris && isMateHere() && (!!seatDuo || (TENDER_ACTS.has(me.act) && TENDER_ACTS.has(mate.act)));
    if (isTender) {
      const ground = Math.max(me.ground, mate.ground);
      leanAt = { x: (me.x + mate.x) / 2, y: ground - gapOf(FACE_UP * 0.86, ground) };
    }
    const wanted = !isTender && !isStill && !camera.isClose && !iris ? lens : undefined;
    if (wanted) {
      const k = Math.max(lean.p, pan.p) < 0.02 ? 1 : 1 - Math.exp(-dt * LENS_RATE);
      leanAt = { x: leanAt.x + (wanted.at.x - leanAt.x) * k, y: leanAt.y + (wanted.at.y - leanAt.y) * k };
    }
    springTo(lean, isTender ? 1 : (wanted?.close ?? 0), 0.8, 1, dt);
    springTo(pan, isTender ? 1 : (wanted?.pan ?? 0), 0.8, 1, dt);
    springTo(warmth, isTender ? 1 : 0, 0.8, 1, dt);
  };

  /** 상대가 화면 밖에 있으면 어느 쪽에 있는지 띄운다. 만나기에 들어와 있지 않아서 혼자 노는 상대도 이 장소에 있으면 똑같이 찾는다 */
  const followMate = (dt: number) => {
    const { zoom, view } = lensOf();
    const spec = isMateHere() && !finder && !iris ? wornBy("mate") : undefined;
    mateCue.follow(dt, css, view, spec && { x: mate.place.x, row: (mate.place.y - FACE_UP * 0.7 * mate.place.scale - view.top) * zoom, spec });
  };

  const subjectOf = (drift = 0): ICameraSubject => ({
    me: spotOf(me),
    mate: isMateHere() ? spotOf(mate) : undefined,
    link: isLinked ? { reach: gapOf(LINK_GAP) } : undefined,
    isMateNear,
    drift,
    isWalking: me.isWalking,
    toy: me.show && myShowing ? scene.toyAt(myShowing.toy) : undefined,
  });

  const snapCamera = () => {
    camera.snap(subjectOf(), scene);
    Object.assign(lean, { p: 0, v: 0 });
    Object.assign(pan, { p: 0, v: 0 });
    Object.assign(warmth, { p: 0, v: 0 });
    followFinder(0);
  };

  const use = (id: TVenueId) => {
    const next = sceneOf(id);
    if (scene && venueId !== id) {
      flights.settle();
      if (mateShowing) stopShowing(mateShowing, true);
      myShowing = mateShowing = undefined;
    }
    // 떠난 장소의 구운 그림은 버리고, 돌아오면 보이는 것부터 다시 굽는다.
    if (scene && scene !== next) scene.release();
    venueId = id;
    scene = next;
    if (keepsakes) scene.setKeepsakes?.(keepsakes);
    if (garden) scene.setGarden?.(garden);
    venue = scene.venue;
    myWorld = worldOf(true);
    mateWorld = worldOf(false);
    footsteps.enter(id, scene.surface);
    if (iris?.held !== undefined) scene.kiln.hurry(true);
  };

  const isMateHere = () => !!input?.mate && mateAt === venueId;
  // 둘이 하는 동작 중에는 그리는 자리(place)가 선 자리에서 벗어나서, 어디 서 있는지는 x로 본다.
  const sideTo = (from: TActor, to: TActor): -1 | 1 => (to.x >= from.x ? 1 : -1);
  const spotOf = (actor: TActor): ISpotAt => ({ x: actor.x, ground: actor.ground });
  /** 둘의 키가 다르면 가운데 배율로 잰다 */
  const gapOf = (gap: number, ground = me.ground) => (gap * scaleAt(venue, ground) * (me.stature + mate.stature)) / 2;

  const settleMate = () => {
    mateSeat = undefined;
    mate.settle(mateWorld);
  };

  /** 떠난 상대가 하던 안무를 그만두게 한다. 그리지 않는 상대는 멈춘 채로 남아서, 두면 같이 하던 내가 끝내지 못하고 효과는 돌아올 때 난다 */
  const dropShow = () => {
    if (!mateShowing) return;
    stopShowing(mateShowing);
    mateShowing = undefined;
    mate.settle(mateWorld);
  };

  /** 상대가 들어와 있지 않을 때 상대 캐릭터를 제집에 데려다 놓는다 */
  const restMate = () => {
    if (isMateHere()) dropShow();
    isMateLive = false;
    mateLast = undefined;
    isMateLeading = false;
    setLinked(false);
    mateAt = "partnerHome";
    isMateGuest = false;
    isPlaymateDue = hasPlaymate;
    mate.setDriven(false);
    mateSeat = undefined;
    if (venueId === "partnerHome" && venue.rest) {
      mate.settle(mateWorld);
      mate.moveTo(venue.rest.x, venue.rest.ground);
    }
  };

  /** 물이 깊은 데에 서 있어서 그 자리에 앉아 몸을 담글 수 있는지 */
  const canSoak = () => {
    const pool = poolAt(venue, spotOf(me));
    return !!pool && !mySeat && !iris && me.mode === "free" && me.sunk > pool.depth * scaleAt(venue, me.ground) * SOAK_FROM;
  };

  const hud = () => {
    const verb = mySeat ? "일어나기" : me.show?.isLooping ? (myShowing?.routine.next?.verb ?? "그만하기") : nearby?.kind === "portal" ? nearby.portal.verb : nearby?.kind === "seat" ? "앉기" : nearby?.kind === "toy" ? verbFor(nearby.toy) : canSoak() ? "몸 담그기" : undefined;
    const next: IMeetHud = {
      venue: venueId,
      verb,
      isSeated: !!mySeat,
      isMateNear,
      isLinked,
      mateAt: isMateLive ? mateAt : undefined,
    };
    const key = JSON.stringify(next);
    if (key === lastHud) return;
    lastHud = key;
    events.onHud(next);
  };

  const arrive = (to: TVenueId, portal?: string) => {
    const wasHere = isMateHere();
    use(to);
    // 다른 장소에 있는 상대는 그리지 않아서 자리가 옛것이다. 그 장소로 들어갈 때 마지막으로 받은 자리에 세운다.
    const joined = isMateLive && !wasHere && mateLast?.v === to ? { x: mateLast.x, ground: mateLast.g } : undefined;
    if (joined) {
      mate.settle(mateWorld);
      mate.moveTo(joined.x, joined.ground);
    }
    // moveTo로 옮긴 자리는 다음 프레임에야 place에 담겨서, 방금 옮긴 상대는 받은 자리로 잰다.
    const mateSpot = joined ?? (isMateHere() ? spotOf(mate) : undefined);
    // 장소 목록이나 "에게 가기"로 왔으면 상대 옆에 서고, 문으로 왔으면 문 앞에 서되 상대와 겹치지 않게 비킨다.
    let at = mateSpot && isMateLive && !portal ? fitTo(venue, mateSpot.x - ASIDE_GAP * scaleAt(venue, mateSpot.ground), mateSpot.ground) : arrivalOf(venue, portal);
    if (mateSpot && distanceOf(at, mateSpot) < CROWDED) at = fitTo(venue, at.x + ASIDE_GAP * scaleAt(venue, at.ground), at.ground);
    mySeat = undefined;
    amBathing = false;
    mateKick = undefined;
    holdMine();
    me.settle(myWorld);
    me.moveTo(at.x, at.ground);
    snapCamera();
    // 손을 잡은 혼자 노는 캐릭터는 문을 같이 지난다. 들어와 있는 상대는 상대의 화면이 따라오게 한다.
    if (!isMateLive && input?.mate) {
      if (isLinked && wasHere) {
        mateAt = to;
        settleMate();
        const beside = fitTo(venue, at.x - gapOf(LINK_GAP, at.ground), at.ground);
        mate.moveTo(beside.x, beside.ground);
      } else {
        // 데려온 상대를 그대로 두면 상대 집에 가도 아무도 없다.
        if (isMateGuest) mateAt = "partnerHome";
        if (to === "partnerHome" && venue.rest && mateAt === "partnerHome") {
          mate.settle(mateWorld);
          mate.moveTo(venue.rest.x, venue.rest.ground);
        }
      }
      isMateGuest = false;
    }
    events.onFlush();
    if (isMateLive && isMateHere()) {
      events.onSend({ k: "sync", s: scene.states() });
      // 손을 잡자마자 상대가 떠났으면 상대는 잡은 줄 모른다.
      if (isLinked) events.onSend({ k: "link", on: 1 });
    }
  };

  /** 혼자 노는 상대를 내 옆에 세운다. 같은 장소에 있으면 걸어오고, 화면이 닫혀 있거나 다른 장소에 있으면 바로 옮긴다 */
  const bringMate = () => {
    isPlaymateDue = false;
    const wasHere = isMateHere();
    if (wasHere && (isLinked || (mateSeat && mateSeat.seat.id === mySeat?.seat.id))) return;
    const gap = gapOf(ASIDE_GAP);
    // 양갈래처럼 넓은 머리가 앞에 오면 옆 사람 얼굴을 가려서, 머리가 덜 나온 쪽이 반걸음 앞에 선다.
    const ahead = gap * (amSlimmer ? -0.08 : 0.08);
    const isBeside = wasHere && !mate.isSeated && Math.abs(mate.x - me.x) > gap * 0.8 && distanceOf(spotOf(me), spotOf(mate)) < gap * 1.3;
    if (isBeside && (mate.ground - me.ground) * ahead > 0) return;
    const beside = besideOf(venue, spotOf(wasHere ? mate : me), spotOf(me), gap, 1);
    const at = fitTo(venue, beside.x, beside.ground + ahead);
    if (wasHere && !iris) return mate.walkTo(at, undefined, true, venue.pace, detourOf(venue, spotOf(mate), at));
    if (!wasHere) isMateGuest = venueId !== "partnerHome";
    mateAt = venueId;
    settleMate();
    mate.moveTo(at.x, at.ground);
    if (!iris) marks.emit("sparkle", at.x, at.ground - BODY_UP * scaleAt(venue, at.ground));
  };

  /** 화면을 닫은 채 지금 장소의 그림을 굽는다 */
  /** 장면이 새로 구워지는 동안 직전 화면을 덮어 두었다가 천천히 걷는다. 지금 화면을 찍어야 해서 input을 바꾸기 전에 부른다 */
  const keepPast = () => {
    draw();
    past = { image: painter.capture(), age: 0, fade: 0 };
  };

  const dropPast = () => {
    if (past) past.image.width = past.image.height = 0;
    past = undefined;
  };

  const cover = () => {
    dropPast();
    iris = { t: 0.5, held: 0, x: me.place.x, y: me.place.y - BODY_UP * me.place.scale };
    isDressed = false;
    scene.kiln.hurry(true);
  };

  const travel = (to: TVenueId, portal?: string) => {
    if (iris || !input) return;
    me.steer(0, 0, venue.pace);
    iris = { t: isStill ? 0.5 : 0, to: { venue: to, portal }, x: me.place.x, y: me.place.y - BODY_UP * me.place.scale };
    events.onHaptic("light");
    playMeetSound("travel");
    wake();
  };

  const heldOf = (seat: ISeat, slot: number): IHeldSeat => ({ seat, slot, isDown: false, nudge: 0, from: time });

  const sit = (seat: ISeat) => {
    const slot = freeSlotOf(seat, me.place.x, isMateHere() && mateSeat?.seat.id === seat.id ? mateSeat.slot : undefined);
    if (slot === undefined) return;
    mySeat = heldOf(seat, slot);
    me.sitAt({ x: seat.x + seat.slots[slot]!, ground: seat.ground, lift: seat.lift }, SIT_SECONDS);
    events.onFlush();
  };

  const soakSeatAt = (at: ISpotAt, actor: TActor): ISeat => ({ id: SOAK, kind: "bath", x: at.x, ground: at.ground, lift: -SOAK_DEPTH * scaleAt(venue, at.ground) * actor.stature, slots: [0] });

  /** 서 있던 자리에 앉아 몸을 담근다 */
  const soak = () => {
    // 상대 화면이 받는 자리는 정수라서 같은 자리에 앉게 맞춘다.
    const seat = soakSeatAt({ x: Math.round(me.x), ground: Math.round(me.ground) }, me);
    mySeat = heldOf(seat, 0);
    me.sitAt({ x: seat.x, ground: seat.ground, lift: seat.lift }, SIT_SECONDS);
    events.onFlush();
  };

  const standUp = () => {
    if (!mySeat) return;
    mySeat = undefined;
    // 몸을 담근 데서는 물 밖으로 나오듯 뛰어서 일어난다.
    if (me.isSeated && me.lift > DEEP_SEAT) me.rise();
    else me.settle(myWorld);
    events.onFlush();
  };

  const kick = (power: number, by: TActor, isMine: boolean, isRolled = false) => {
    const { ball } = scene;
    if (!ball) return;
    mateKick = undefined;
    scene.kick(spotOf(by), power);
    // 두 손으로 민 것은 떠오르지 않고 굴러간다.
    if (isRolled) ball.vz = 0;
    marks.emit("dust", ball.x, ball.ground - 6, { size: 0.7 });
    if (!isMine) return;
    events.onHaptic("light");
    events.onSend({ k: "ball", x: Math.round(ball.x), g: Math.round(ball.ground), vx: Math.round(ball.vx), vg: Math.round(ball.vg), vz: Math.round(ball.vz) });
  };

  /** 공에서 이만큼 떨어져 서야 발이나 손이 닿는다(장소 좌표) */
  const ballGap = (routine: IRoutine, actor: TActor) => Math.max(BALL_TOUCH + 4, (routine.stand?.out ?? 50) * scaleAt(venue, actor.ground) * actor.stature);
  const swingAt = (actor: TActor, routine: IRoutine, ball: ISpotAt, onHit: () => void) =>
    actor.perform(routine, { toy: { ...ball }, target: { ...ball }, value: 1, onHit, sound: (sound, options) => playRoutineSound(sound, options, actor === me ? "me" : "mate"), toss: () => () => undefined, lens() {} }, ball.x >= actor.x ? 1 : -1);

  /** 공 뒤로 걸어가서 찬다. 다가온 쪽에서 반대쪽으로 굴러가고, 차기 전에 걸어 나가면 공은 그대로다 */
  const playBall = (toy: IToy, routine: IRoutine) => {
    const { ball } = scene;
    if (!ball || (me.show && !me.show.isHit)) return;
    const from = spotOf(me);
    const far = distanceOf(from, ball) || 1;
    const gap = ballGap(routine, me) / far;
    const to = fitTo(venue, ball.x + (from.x - ball.x) * gap, ball.ground + (from.ground - ball.ground) * gap);
    const start = () => {
      if (iris || !scene.ball || distanceOf(spotOf(me), scene.ball) > toy.reach) return;
      swingAt(me, routine, scene.ball, () => {
        playToySound(toy, false);
        kick(560, me, true, routine === rollBall);
      });
    };
    if (distanceOf(from, to) <= STAND_SLACK && !me.isWalking) start();
    else walkMe(to, start);
  };

  let mateKick: { at: number; event: Extract<TMeetEvent, { k: "ball" }> } | undefined;
  const moveBall = ({ x, g, vx, vg, vz }: Extract<TMeetEvent, { k: "ball" }>) => {
    mateKick = undefined;
    if (scene.ball) Object.assign(scene.ball, { x, ground: g, vx, vg, vz });
  };
  /** 상대가 찬 공. 공 앞에 서 있던 상대는 발을 휘두르고, 발이 닿는 때에 맞춰 공을 움직인다 */
  const takeBall = (event: Extract<TMeetEvent, { k: "ball" }>) => {
    const toy = venue.toys.find(({ kind }) => kind === "ball");
    const routine = toy && routineOf(venueId, toy.id);
    const at = { x: event.x, ground: event.g };
    if (!routine || mateSeat || mate.isWalking || mate.act || mate.mode !== "free" || distanceOf(spotOf(mate), at) > ballGap(routine, mate) + 20) return moveBall(event);
    mateKick = { at: time + routine.hit, event };
    swingAt(mate, routine, at, () => {});
  };

  /** 안무를 시작한다. 상대 것도 같은 안무를 그려서 손이 닿는 때와 던진 것이 떨어지는 때가 같다 */
  const perform = (who: "me" | "mate", showing: IShowing, value: number) => {
    const isMine = who === "me";
    const [actor, world, other] = isMine ? [me, myWorld, mate] : [mate, mateWorld, me];
    const { toy, routine } = showing;
    const at = scene.toyAt(toy);
    // 끼어든 사람은 놀 것이 아니라 먼저 하던 사람을 보고 선다.
    const target = value === JOINED ? spotOf(other) : (routine.target?.(value, at) ?? at);
    actor.perform(
      routine,
      {
        toy: { x: at.x, ground: at.ground },
        target,
        value,
        mate: () => (isMateHere() ? other.place : undefined),
        onHit: isBuzzed => {
          showing.isDone = true;
          if (isMine) {
            if (!isBuzzed) events.onHaptic("soft");
            // 텃밭에 물을 주고 글을 남긴 것은 그 요청에서 서버가 이미 셌다.
            if (toy.kind !== "garden" && toy.kind !== "write" && value !== JOINED) events.onUse(venueId, toy.id, value, scene.verbOf(toy) !== toy.verb);
          }
          if (routine.effect !== "landing") showing.effect(false);
        },
        sound: (sound, options) => playRoutineSound(sound, options, who),
        tell: told => scene.tell?.(toy.id, told, who),
        touch: part => scene.touchOf?.(toy.id, part),
        lead: () => ((isMine ? mateShowing : myShowing)?.toy.id === toy.id && other.show ? other.actTime : undefined),
        toss: toss => {
          const from = time;
          let isLanded = false;
          flights.add(toss, isSilent => {
            isLanded = true;
            if (!toss.isEffect) return;
            showing.effect(isSilent);
            if (isMine && !isSilent) events.onHaptic("light");
          });
          return () => {
            if (isLanded) return undefined;
            const now = flightAt(toss, (time - from) / toss.seconds);
            return { x: now.x, y: now.ground - now.lift };
          };
        },
        lens: (close, point, aside) => {
          if (isMine) lens = { close, at: point, pan: aside };
        },
      },
      target.x >= actor.x ? 1 : -1,
    );
    showing.show = actor.show;
    actor.update(0, world);
  };

  const showingOf = (who: "me" | "mate", toy: IToy, routine: IRoutine, value: number, at: ISpotAt): IShowing => {
    const [own, world] = [scene, who === "me" ? myWorld : mateWorld];
    return {
      toy,
      routine: routineFor(routine, value),
      value,
      from: time,
      at,
      isDone: false,
      effect: isSilent => {
        if (value === JOINED) return;
        // 날씨가 바뀌어 장면을 새로 만들었으면 지금 장면에 낸다.
        const place = own.venue.id === venueId ? scene : own;
        // 텃밭의 소리는 안무가 낸다.
        if (!isSilent && toy.kind !== "garden") playToySound(toy, toy.kind !== "write" && place.verbOf(toy) !== toy.verb, who);
        place.apply(toy.id, value, isSilent ? { ...world, emit: () => {} } : world);
      },
    };
  };

  /** 상대가 안무를 도중에 그만뒀을 때, 그쪽 화면에서 이미 손이 닿았을 것이면 효과를 내고 아니면 없던 일로 한다 */
  const stopShowing = (showing: IShowing, isSilent = false) => {
    if (showing.isDone) return;
    showing.isDone = true;
    // 끼어들러 오던 혼자 노는 상대는 소식을 받은 것이 아니라서, 걸어온 시간으로 손이 닿았는지 알 수 없다.
    if (isSilent || (!showing.isGuest && time - showing.from >= showing.routine.hit - LATE_STOP)) showing.effect(isSilent);
  };

  const standOf = (toy: IToy, { stand, behind = Infinity }: IRoutine): ISpotAt => {
    if (toy.kind === "garden") return besideCan(venue, toy, me.stature);
    return stand ? standBy(venue, scene.toyAt(toy), stand, { x: me.x, stature: me.stature, value: stand.at ? scene.roll(toy, myWorld) : 0, taken: isMateHere() && (toy.kind === "pet" || !stand.from || mate.show) ? spotOf(mate) : undefined }) : me.ground < toy.ground - behind ? fitTo(venue, me.x, toy.ground - behind) : spotOf(me);
  };

  const startMine = (toy: IToy, routine: IRoutine, value: number) => {
    myShowing = showingOf("me", toy, routine, value, spotOf(me));
    perform("me", myShowing, value);
    events.onSend({ k: "toy", id: toy.id, v: value });
    events.onFlush();
  };

  /** showing이 놀 것을 이어 쓰고 있어서 곁에서 같이 할 수 있는지 */
  const isHosting = (actor: TActor, showing: IShowing | undefined): showing is IShowing => !!showing?.show && showing.show === actor.show && showing.value !== JOINED && actor.show.isLooping;
  const joinOf = (toy: IToy) => (isMateHere() && isHosting(mate, mateShowing) && mateShowing.toy.id === toy.id ? mateShowing.routine.join : undefined);
  /** 한 사람이 누워 있는 자리에는 같이 누울 수 없다 */
  const isLainOn = (toy: IToy) => isMateHere() && mateShowing?.toy.id === toy.id && mateShowing.show === mate.show && !!mate.show && !!mateShowing.routine.spread;
  const verbFor = (toy: IToy) => joinOf(toy)?.verb ?? (isLainOn(toy) ? undefined : scene.verbOf(toy));

  /** 놀 것을 쓰는 host의 뒤쪽 곁. 손이 얼레에 닿고 몸은 겹치지 않는 만큼 떨어져서, 가리지 않게 조금 앞에 선다 */
  const joinStandOf = (host: TActor, guest: TActor, toy: IToy, back: (side: -1 | 1) => number): ISpotAt => {
    const side = toy.x >= host.x ? 1 : -1;
    return fitTo(venue, host.x - side * back(side) * scaleAt(venue, host.ground) * ((host.stature + guest.stature) / 2), host.ground + 5);
  };

  const joinMate = (toy: IToy, routine: IRoutine, back: (side: -1 | 1) => number) =>
    walkMe(joinStandOf(mate, me, toy, back), () => {
      if (!iris && joinOf(toy)) startMine(toy, routine, JOINED);
    });

  /** 혼자 노는 상대 캐릭터는 내가 이어 하는 것에 곧 끼어들고, 내가 마치면 같이 마친다 */
  const joinMe = () => {
    if (isMateLive || !isMateHere() || isLinked || hasPlaymate || mateSeat || mateShowing || !isHosting(me, myShowing) || myShowing.isAsked) return;
    const { toy, routine, from } = myShowing;
    if (!routine.join || time - from < routine.hit + JOIN_AFTER || mate.mode !== "free" || mate.act || mate.isWalking || distanceOf(spotOf(me), spotOf(mate)) > ONLOOK_REACH) return;
    myShowing.isAsked = true;
    const { value, back } = routine.join;
    const at = back ? joinStandOf(me, mate, toy, back) : standBy(venue, scene.toyAt(toy), routine.stand!, { x: mate.x, stature: mate.stature, value: 0, taken: spotOf(me) });
    const showing = { ...showingOf("mate", toy, routineOf(venueId, toy.id)!, value, at), isGuest: true };
    mateShowing = showing;
    mate.walkTo(at, () => (isHosting(me, myShowing) ? perform("mate", showing, value) : undefined), true, venue.pace * 0.7, detourOf(venue, spotOf(mate), at));
  };

  /** 같이 하던 사람이 마쳤거나 쬐던 불이 꺼졌으면 이어지던 것을 마친다. 두 화면이 저마다 알아서 상대에게 따로 알리지 않는다 */
  const checkLoops = () => {
    for (const [actor, showing, host, hosted] of [[me, myShowing, mate, mateShowing], [mate, mateShowing, me, myShowing]] as const) {
      if (!showing?.show?.isLooping || showing.show !== actor.show) continue;
      const { toy, routine } = showing;
      const isLeft = (showing.value === JOINED || showing.isGuest) && !(isHosting(host, hosted) && hosted.toy.id === toy.id);
      if (isLeft || routine.isOver?.(scene.states()[toy.id] ?? 0)) showing.show.finish();
    }
  };

  /** 누워서 하는 안무의 몸이 놓이는 데에 가만히 서 있으면 뒤로 비켜난다. 들어와 있는 상대는 제 화면에서 비킨다 */
  const clearSpread = () => {
    for (const [host, showing, other, isSeated] of [[mate, mateShowing, me, !!mySeat], [me, myShowing, mate, isMateLive || !!mateSeat]] as const) {
      const spread = showing?.show === host.show ? showing?.routine.spread : undefined;
      if (!spread || isSeated || other.isSeated || other.act || other.isWalking || other.mode !== "free" || (other === me && (push.dx || push.dy))) continue;
      const scale = scaleAt(venue, host.ground) * host.stature;
      const [side, dx, dg] = [showing!.toy.x >= host.x ? 1 : -1, other.x - host.x, other.ground - host.ground];
      if (side * dx < -24 * scale || side * dx > spread * scale || Math.abs(dg) > SPREAD_CLEAR * 0.8) continue;
      const [behind, front] = [-1, 1].map(way => fitTo(venue, other.x, host.ground + way * SPREAD_CLEAR)) as [ISpotAt, ISpotAt];
      other.walkTo(Math.abs(behind.ground - host.ground) > SPREAD_CLEAR * 0.8 ? behind : front, undefined, true, venue.pace * 0.7);
    }
  };

  /** 둘이 거의 같은 때에 같은 자리에서 시작했으면, 비키기로 한 쪽이 손이 닿기 전에 남은 자리로 옮겨 다시 한다 */
  const yieldSpot = (id: string) => {
    if (!input?.givesWay || !me.show || me.show.isHit || !myShowing || myShowing.toy.id !== id || myShowing.value === JOINED || distanceOf(spotOf(me), spotOf(mate)) > STAND_TAKEN) return;
    const { toy } = myShowing;
    const routine = routineOf(venueId, id);
    me.settle(myWorld);
    myShowing = undefined;
    if (routine) playRoutine(toy, routine);
  };

  const playRoutine = (toy: IToy, routine: IRoutine) => {
    if (me.show && myShowing?.toy.id === toy.id) {
      if (me.show.isLooping) return leaveLoop();
      if (me.show.canRepeat) {
        if (me.show.repeat()) {
          events.onSend({ k: "toy", id: toy.id, v: myShowing.value });
          events.onFlush();
        }
        return;
      }
      // 손이 닿기 전에 연타하면 처음부터 다시 하느라 끝나지 않는다.
      if (!me.show.isHit || time - myShowing.from < (routine.busy ?? 0)) return;
    }
    const besideOf = () => routine.stand?.at?.(scene.roll(toy, myWorld));
    const beside = besideOf();
    const start = (isMoved = false) => {
      if (iris || !verbFor(toy)) return;
      // 걸어가는 사이에 상대가 사과를 먼저 따서 딸 것이 바뀌었으면 그 밑으로 다시 간다.
      if (besideOf() !== beside) return playRoutine(toy, routine);
      // 같은 자리로 걸어오던 상대가 먼저 시작했으면 남은 쪽으로 옮겨 선다.
      const left = standOf(toy, routine);
      if (!isMoved && mate.show && isMateHere() && distanceOf(spotOf(me), left) > STAND_SLACK) return walkMe(left, () => start(true));
      const from = spotOf(me);
      const value = routine.roll?.({ ...from, scale: me.place.scale }, scene.toyAt(toy), Math.random) ?? scene.roll(toy, myWorld);
      // 옆으로 떨어진 거리를 값으로 쓰는 놀 것에서는 JOINED와 같은 수도 나온다. 그대로 두면 효과도 없고 세지도 않는다.
      startMine(toy, routine, value === JOINED ? 0 : value);
    };
    const to = standOf(toy, routine);
    if (distanceOf(spotOf(me), to) <= STAND_SLACK && !me.isWalking) start();
    else walkMe(to, () => start());
  };

  /** 이어지는 동안 누른 버튼. 불을 쬐다가는 일어서지 않고 바로 끈다 */
  const leaveLoop = () => {
    const routine = myShowing && routineOf(venueId, myShowing.toy.id);
    if (!myShowing?.routine.next || !routine) return finishRoutine();
    startMine(myShowing.toy, routine, myShowing.routine.next.value);
  };

  /** 이어지는 안무를 마치고 일어선다 */
  const finishRoutine = () => {
    if (!me.show || !myShowing) return;
    me.show.finish();
    events.onSend({ k: "done", id: myShowing.toy.id });
    events.onFlush();
  };

  /** 상대가 놀 것을 쓰기 시작했다. 안무가 없거나 지금 할 수 없으면 효과만 바로 낸다 */
  const playMates = (id: string, value: number) => {
    const toy = venue.toys.find(each => each.id === id);
    const routine = toy && routineOf(venueId, id);
    if (mateShowing?.toy.id === id && mateShowing.show === mate.show && mateShowing.show?.canRepeat) return void mateShowing.show.repeat();
    if (mateShowing) {
      if (!mateShowing.isDone) mateShowing.effect(false);
      mateShowing = undefined;
    }
    if (!toy || !routine || mateSeat || iris || mate.mode !== "free") return value === JOINED ? undefined : scene.apply(id, value, mateWorld);
    const at = mateLast ? { x: mateLast.x, ground: mateLast.g } : spotOf(mate);
    const showing = showingOf("mate", toy, routine, value, at);
    mateShowing = showing;
    const start = () => {
      // 걸어오는 사이에 그만뒀거나 다른 안무로 넘어갔으면 되살리지 않는다.
      if (mateShowing !== showing) return;
      perform("mate", showing, value);
      yieldSpot(id);
    };
    // 상대 캐릭터는 받은 자리를 조금 늦게 따라와서, 다 온 뒤에 시작해야 놀 것에서 떨어진 채로 손을 뻗지 않는다.
    const gap = distanceOf(spotOf(mate), at);
    if (gap > 10 && gap < 700) mate.walkTo(at, start, true, clamp(gap / 0.25, 140, 460));
    else start();
  };

  /** 안무를 도중에 그만뒀는지 본다. 내 것은 손이 닿기 전이면 아무 일도 없던 것이 되고, 상대 것은 늦게 온 소식인지 가린다 */
  const checkShowings = () => {
    if (myShowing && me.show !== myShowing.show) myShowing = undefined;
    // 아직 걸어가는 중이면 가던 데가 바뀌었는지로 안다. 소식이 온 사이에 옆으로 비켜 선 만큼은 봐준다.
    if (mateShowing && (mateShowing.show ? mate.show !== mateShowing.show : distanceOf(mate.heading ?? spotOf(mate), mateShowing.at) > 12 || (!mate.heading && mate.lift < 1))) {
      stopShowing(mateShowing);
      mateShowing = undefined;
    }
    const isPerforming = { me: !!me.show, mate: !!mate.show };
    if (wasPerforming.me && !isPerforming.me) me.popItem();
    if (wasPerforming.mate && !isPerforming.mate) mate.popItem();
    wasPerforming = isPerforming;
  };

  /**
   * 곁에 가만히 있는 사람이 노는 사람에게 반응한다. 노는 사람의 안무가 어디까지 갔는지로 정해서, 상대에게 따로 알리지 않아도 두 화면에서 같은 때에 같은 반응을 한다
   */
  const followOnlook = (who: "me" | "mate") => {
    const [watcher, player, showing] = who === "me" ? [me, mate, mateShowing] : [mate, me, myShowing];
    const isSeen = showing?.show && showing.show === player.show && isMateHere() && !iris && Math.min(distanceOf(spotOf(watcher), spotOf(player)), distanceOf(spotOf(watcher), showing.toy)) < ONLOOK_REACH;
    if (!isSeen) return watcher.setOnlook(undefined);
    const { toy, routine } = showing;
    const cue = onlookOf(routine.onlook, player.actTime - ONLOOK_LAG);
    const side = toy.x >= player.x ? 1 : -1;
    const { scale } = player.place;
    const onClap = () => playRoutineSound("clap", { loudness: 0.22 }, who);
    watcher.setOnlook({ kind: cue.do, onClap, at: cue.at ? { x: toy.x + side * cue.at[0], y: toy.ground - cue.at[1] } : { x: player.x + side * 26 * scale, y: player.place.y - 96 * scale } });
  };

  /** 미니게임의 결과처럼 두 화면이 저마다 아는 일에 캐릭터가 반응한다. 상대에게 보내지 않아서 seed에는 두 화면이 같이 아는 수를 넘긴다 */
  const react = (who: "me" | "mate", name: "hop" | "cheer" | "sulk", seed = 0) => {
    const actor = who === "me" ? me : mate;
    if (!input || iris || (who === "me" ? mySeat : mateSeat) || actor.isSeated || actor.mode !== "free" || (who === "mate" && !isMateHere())) return;
    actor.settle(who === "me" ? myWorld : mateWorld);
    // 삐지면 상대를 등지고 돌아선다.
    const other = who === "me" ? mate : me;
    actor.begin(name, undefined, isMateHere() ? sideTo(actor, other) : 1, undefined, undefined, name === "hop" ? hopVariant(actor, other) : seed % CHEER_VARIANTS);
    wake();
  };

  const useThing = (thing: TNearby) => {
    if (iris) return;
    if (thing.kind === "portal") return travel(thing.portal.to, thing.portal.at);
    if (thing.kind === "seat") return sit(thing.seat);
    const { toy } = thing;
    const verb = verbFor(toy);
    if (!verb) return;
    const at = scene.toyAt(toy);
    me.lookAt(at.x, at.ground - 40, 2);
    if (toy.kind === "write" || toy.kind === "garden") {
      // 앞에 서 있으면 나무나 철망에 새로 달리는 글과 텃밭에서 자라는 것이 머리에 가린다.
      const side = me.x < toy.x ? -1 : 1;
      const routine = routineOf(venueId, toy.id);
      // 설 쪽이 정해진 우체통은 편지를 넣을 자리로 바로 가서, 시트가 내려간 뒤에 다시 걷지 않는다.
      walkMe(toy.kind === "garden" ? besideCan(venue, toy, me.stature) : routine?.stand?.from ? standOf(toy, routine) : fitTo(venue, toy.x + side * ((toy.box?.[0] ?? 0) + ASIDE_TOY), toy.ground + 16), () => me.lookAt(at.x, at.ground - 40, 2));
      // 놀 것의 소리는 글을 남기거나 물을 줬을 때 낸다. 여기서는 시트만 연다.
      playMeetSound("open");
      return events.onWrite(toy.id);
    }
    const routine = routineOf(venueId, toy.id);
    if (toy.kind === "ball") return routine && playBall(toy, routine);
    const join = joinOf(toy);
    if (join?.back && !me.show) return joinMate(toy, routine!, join.back);
    if (routine) return playRoutine(toy, routine);
    playToySound(toy, verb !== toy.verb);
    const side = at.x >= me.place.x ? 1 : -1;
    eaten = toy.food;
    me.begin(TOY_ACTS[toy.kind], toy.kind === "eat" ? EAT_SECONDS : 1.2, side, undefined, handSpotOf(toy, at, side));
    const value = scene.use(toy, myWorld);
    events.onHaptic("soft");
    events.onSend({ k: "toy", id: toy.id, v: value });
    events.onUse(venueId, toy.id, value, verb !== toy.verb);
  };

  /** 앉아 있는 동안 우리 방의 가구가 옮겨지거나 치워지면 일어난다. 상대는 제 화면에서 일어난 자리를 곧 보내온다 */
  const checkSeats = () => {
    const isGone = ({ seat }: { seat: ISeat }) => seat.id !== SOAK && !venue.seats.some(each => each.id === seat.id && each.x === seat.x && each.ground === seat.ground);
    if (mySeat && isGone(mySeat)) standUp();
    if (mateSeat && isMateHere() && isGone(mateSeat)) settleMate();
  };

  /** 장면을 새로 만들면 혼자 지내던 상대가 쓰던 가구는 옛 장면의 것이라, 두면 허공에 앉아 있거나 든 물건이 방에 하나 더 보인다 */
  const quitHomeLife = (isMoved: boolean) => {
    if (isMateLive || !isMateHere() || mateShowing || mateSeat || mate.isDuet) return;
    if (isMoved && mate.isSeated) settleMate();
    else mate.quitErrand();
  };

  /** 가까이 있는 것에 할 일을 한다. 화면의 큰 버튼과 스페이스가 부른다 */
  const act = () => {
    if (iris || !input?.me) return;
    if (mySeat) {
      playMeetSound("seat");
      return standUp();
    }
    if (me.show?.isLooping) return leaveLoop();
    if (nearby) useThing(nearby);
    else if (canSoak()) soak();
  };

  const leaveSeat = () => {
    if (!mySeat) return;
    mySeat = undefined;
    events.onFlush();
  };

  /** 누른 데로 걸어간다. 곧게 가면 연못이나 탕에 막혀 서 버려서 돌아간다 */
  const walkMe = (to: ISpotAt, then?: () => void) => me.walkTo(to, then, true, venue.pace, detourOf(venue, spotOf(me), to));

  /** 화면에서 누른 것까지 걸어가서 쓴다. 이미 손이 닿으면 바로 쓴다 */
  const goUse = (thing: TNearby) => {
    if (thing.kind === "seat" && mySeat?.seat.id === thing.seat.id) return standUp();
    if (thing.kind === "toy" && !verbFor(thing.toy)) return;
    const [at, reach] = thing.kind === "portal" ? [thing.portal, PORTAL_REACH] : thing.kind === "seat" ? [thing.seat, SEAT_REACH] : [scene.toyAt(thing.toy), thing.toy.reach];
    const from = spotOf(me);
    if (!mySeat && distanceOf(from, at) <= reach) return useThing(thing);
    leaveSeat();
    const arrived = () => {
      // 공은 걸어가는 사이에 굴러갈 수 있다.
      if (thing.kind !== "toy" || distanceOf(spotOf(me), scene.toyAt(thing.toy)) <= reach) useThing(thing);
    };
    walkMe(approachOf(venue, from, at, reach), arrived);
  };

  /** 내가 있던 쪽의 상대 옆으로 걸어가서 쳐다본다 */
  const goToMate = () => {
    if (iris || !input?.me || !isMateHere()) return;
    steerAt = time;
    leaveSeat();
    walkMe(besideMate(ASIDE_GAP), () => me.lookAt(mate.place.x, mate.place.y - FACE_UP * mate.place.scale, 2));
    wake();
  };

  /** 지금 쓰면 그 놀 것의 할 일이 되는지. 켜 둔 등불처럼 한 번 더 쓰면 되돌려지거나 상대가 쓰고 있어서 못 쓰면 아니다 */
  const isReady = (toy: IToy) => !!verbFor(toy) && (toy.kind === "write" || toy.kind === "garden" || verbFor(toy) === toy.verb);

  /** 이 장소의 놀 것까지 걸어가서 쓴다 */
  const goTo = (toyId: string) => {
    if (iris) {
      errand = () => goTo(toyId);
      return;
    }
    const toy = venue.toys.find(({ id }) => id === toyId);
    if (!toy || !input?.me) return;
    steerAt = time;
    goUse({ kind: "toy", toy });
    wake();
  };

  /** 넘긴 놀 것 가운데 지금 쓸 수 있는 가까운 것으로 데려가서 쓴다. 쓸 수 있는 것이 없으면 가까운 것 곁에 서기만 한다 */
  const guideTo = (toyIds: readonly string[]) => {
    if (iris) {
      errand = () => guideTo(toyIds);
      return;
    }
    if (!input?.me) return;
    const from = spotOf(me);
    const farOf = (toy: IToy) => distanceOf(from, scene.toyAt(toy));
    const [toy] = venue.toys.filter(({ id }) => toyIds.includes(id)).sort((a, b) => Number(isReady(b)) - Number(isReady(a)) || farOf(a) - farOf(b));
    if (!toy) return;
    if (isReady(toy)) return goTo(toy.id);
    steerAt = time;
    leaveSeat();
    if (farOf(toy) > toy.reach) walkMe(approachOf(venue, from, scene.toyAt(toy), toy.reach));
    wake();
  };

  /** 상대 옆자리. 내가 지금 있는 쪽에 선다 */
  const besideMate = (gap: number) => {
    const side = me.x <= mate.x ? -1 : 1;
    return fitTo(venue, mate.x + side * gapOf(gap), mate.ground);
  };

  const playDuo = (name: TDuo, from: TActor, to: TActor, variant: number) => {
    const [mine, theirs] = DUO_ACTS[name];
    from.begin(mine, undefined, sideTo(from, to), { x: to.x, ground: to.ground, place: to.place, isLead: true, variant });
    to.begin(theirs, undefined, sideTo(to, from), { x: from.x, ground: from.ground, place: from.place, isLead: false, variant });
  };

  let lastCheer = 0;
  /** 같은 동작을 잇달아 해도 방금 한 변주는 다시 고르지 않는다 */
  const nextVariant = (name: TDuo) => {
    const count = DUET_VARIANTS[DUO_ACTS[name][0] as keyof typeof DUET_VARIANTS];
    const last = lastVariant[name];
    const picked = last === undefined ? Math.floor(Math.random() * count) : (last + 1 + Math.floor(Math.random() * (count - 1))) % count;
    lastVariant = { ...lastVariant, [name]: picked };
    return picked;
  };

  /** 둘이 붙어 앉아 있는지. 상대에게 묻지 않고 이 화면에 보이는 대로 정한다 */
  const isCozy = () => isMateHere() && !!mySeat?.isDown && !!mateSeat?.isDown && mySeat.seat.id === mateSeat.seat.id && isCozySeat(mySeat.seat, scaleAt(venue, me.ground));

  /** 붙어 앉아 있으면 일어나지 않고 그 자리에서 한다. 서서 해야 하면 false를 돌려준다 */
  const playSeatDuo = (name: TDuo, by: "me" | "mate", variant: number) => {
    if (!isSeatDuo(name) || !isCozy()) return false;
    setSeatDuo({ name, by, at: time, variant });
    seatEmotes = {};
    wake();
    return true;
  };
  /** 앉은 채로 팔만 써서 표현한다. 몸이 따로 움직이는 그네와 탈것에서는 손을 뗄 수 없어서 일어선다 */
  const playSeatEmote = (name: TEmote, who: "me" | "mate") => {
    const held = who === "me" ? mySeat : mateSeat;
    if (!isSeatEmote(name) || !held?.isDown || isMovingSeat(held.seat)) return false;
    setSeatDuo(undefined);
    seatEmotes = { ...seatEmotes, [who]: { name, at: time } };
    wake();
    return true;
  };

  const sendDuo = (name: TDuo, variant: number) => {
    events.onSend({ k: "duo", a: name, n: variant });
    events.onFlush();
    const care = DUO_CARE[name];
    if (care && time - (caredAt[name] ?? -100) > CARE_GAP) {
      caredAt = { ...caredAt, [name]: time };
      events.onCare(care);
    }
  };

  const duo = (name: TDuo) => {
    if (iris || !input?.me || !isMateHere()) return;
    if (isSeatDuo(name) && isCozy()) {
      // 연달아 누르면 앞의 동작이 몸에 닿기도 전에 처음으로 돌아간다.
      if (seatDuo && time - seatDuo.at < SEAT_TAP_GAP) return;
      const variant = nextVariant(name);
      playSeatDuo(name, "me", variant);
      return sendDuo(name, variant);
    }
    if (distanceOf(spotOf(me), spotOf(mate)) > NEAR * 1.4) return;
    standUp();
    if (!isMateLive) settleMate();
    me.walkTo(
      besideMate(DUO_GAP[name]),
      () => {
        if (!isMateHere()) return;
        const variant = nextVariant(name);
        // 앉은 채로 안으면 자리의 높이에 떠 있거나 물에 잠겨 있다.
        if (mateSeat) settleMate();
        duoAt = time;
        playDuo(name, me, mate, variant);
        sendDuo(name, variant);
      },
      true,
      venue.pace,
    );
    wake();
  };

  /** turn은 상대가 바꾼 것을 따를 때 그 차례다. 없으면 내가 바꾼 것이라 다음 차례로 넘어간다 */
  const setLinked = (next: boolean, turn?: number) => {
    const was = isLinked;
    isLinked = next && isMateHere();
    if (turn !== undefined) linkTurn = turn;
    else if (was !== isLinked) {
      const after = Math.max(linkTurn, mateTurn) + 1;
      linkTurn = after % 2 === (isLinked ? 1 : 0) ? after : after + 1;
    }
    if (!isLinked) {
      me.setLink(0);
      mate.setLink(0);
      isMateLeading = hasToldLead = hasFollowed = false;
    }
  };

  /** 가까이 있는 상대가 선 쪽. 멀거나 없으면 앞을 보고 한다 */
  const facing = (from: TActor, to: TActor): -1 | 0 | 1 => (isMateHere() && distanceOf(spotOf(from), spotOf(to)) < TALK_NEAR ? sideTo(from, to) : 0);

  /** 뛰기 시작할 때 치켜올린 팔이 상대 머리에 닿을 거리면 그쪽 팔을 접는다. 두 화면이 저마다 보이는 거리로 정한다 */
  const hopVariant = (from: TActor, to: TActor) => {
    const reach = (HOP_ARM * from.stature + HOP_HEAD * to.stature) * scaleAt(venue, from.ground);
    return isMateHere() && Math.hypot(from.x - to.x, from.ground - to.ground) < reach ? HOP_BESIDE : 0;
  };

  const say = (who: "me" | "mate", text: string) => {
    lines[who] = { text, from: time, until: time + SAY_SECONDS };
    const [speaker, listener] = who === "me" ? [me, mate] : [mate, me];
    speaker.talk(facing(speaker, listener), text.length);
    speaker.speak(text);
    if (!isStill && facing(speaker, listener) !== 0) {
      lookAtFace(speaker, listener, 1.6);
      lookAtFace(listener, speaker, 2.4);
      listener.flash("smile", 2.2);
    }
    wake();
  };

  /** 상대 캐릭터는 받은 자리를 조금 늦게 따라와서, 다 온 뒤에 시작해야 떨어진 채로 안거나 다음 자리를 받고 걷느라 그만두지 않는다 */
  const onceMateCame = (start: () => void) => {
    const to = mateLast && { x: mateLast.x, ground: mateLast.g };
    const gap = to ? distanceOf(spotOf(mate), to) : 0;
    mateDue = undefined;
    if (!to || gap <= 10 || gap >= 700 || (mate.isDuet && gap < DUET_SLACK)) return start();
    mateDue = to;
    mate.walkTo(to, start, true, clamp(gap / 0.25, 140, 460));
  };
  const isMateDue = () => !!mateDue && !!mate.heading && distanceOf(mate.heading, mateDue) < 1;

  const applyEvent = (event: TMeetEvent) => {
    if (!isMateHere()) return;
    // 우리 방을 꾸미는 동안에는 풍경이 멈춰 있어서, 받아 두면 꾸미기를 마친 뒤에 몰아서 나온다.
    if (isPaused && (event.k === "act" || event.k === "duo")) return;
    switch (event.k) {
      case "act":
        if (playSeatEmote(event.a, "mate")) break;
        mateSeat = undefined;
        mate.settle(mateWorld);
        onceMateCame(() => mate.begin(event.a, undefined, facing(mate, me) || 1, undefined, undefined, event.a === "hop" ? hopVariant(mate, me) : (event.n ?? 0)));
        break;
      case "duo":
        // 둘이 같은 때에 서로 불렀으면 비키지 않는 쪽이 건 것으로 맞춘다. 저마다 상대 것으로 바꾸면 두 화면이 서로 다른 것을 한다.
        if (!input!.givesWay && ((me.isDuet && time - duoAt < CROSSED_WITHIN) || (isCozy() && seatDuo?.by === "me" && time - seatDuo.at < CROSSED_WITHIN))) break;
        if (playSeatDuo(event.a, "mate", event.n ?? 0)) {
          events.onMateDuo?.(event.a);
          break;
        }
        if (mySeat) standUp();
        const start = () => {
          playDuo(event.a, mate, me, event.n ?? 0);
          events.onMateDuo?.(event.a);
        };
        // 상대는 앉은 채로 보냈는데 여기서는 아직 나란히 앉지 않았다. 받은 자리가 의자 위라 걸어서는 닿지 못하니 그 자리에서 세워 바로 시작한다.
        if (mateSeat) {
          settleMate();
          start();
        } else onceMateCame(start);
        break;
      case "say":
        say("mate", event.t);
        playMeetSound("say", "mate");
        break;
      case "toy":
        playMates(event.id, event.v);
        break;
      case "done":
        if (mateShowing?.toy.id === event.id) mate.show?.finish();
        break;
      case "ball":
        takeBall(event);
        break;
      case "poke":
        scene.pokeNamed(event.id, mateWorld);
        break;
      case "find":
        events.onMateFind(event.id);
        break;
      case "sync": {
        // 서로 자기 상태를 보내서, 더 쌓은 모래성과 켜 둔 모닥불 쪽으로 맞춘다.
        const mine = scene.states();
        for (const [id, value] of Object.entries(event.s)) if (value > (mine[id] ?? 0)) scene.apply(id, value, { ...mateWorld, emit: () => {} });
        break;
      }
      case "link":
        // 차례를 싣는 화면이면 remote가 그것으로 맞춘다.
        if (mateLast?.h !== undefined) break;
        if (event.on === 1 && !isLinked) playMeetSound("hold", "mate");
        setLinked(event.on === 1);
        break;
    }
  };

  /** 혼자 노는 상대는 내가 앉으면 옆 칸에 와서 앉고, 내가 일어나면 같이 일어난다 */
  const sitBeside = () => {
    if (isMateLive || !isMateHere()) return;
    if (mateSeat) {
      if (mySeat?.seat.id === mateSeat.seat.id) return;
      mateSeat = undefined;
      return mate.rise();
    }
    if (!mySeat?.isDown || hasPlaymate || iris || time - mySeat.from < SIT_BESIDE_AFTER || mate.isWalking || mate.act || mate.mode !== "free") return;
    const held = mySeat;
    const { seat } = held;
    const slot = freeSlotOf(seat, mate.x, held.slot);
    if (slot === undefined || distanceOf(spotOf(mate), seat) > SIT_BESIDE_REACH) return;
    const at = { x: seat.x + seat.slots[slot]!, ground: seat.ground };
    const front = fitTo(venue, at.x, at.ground + 6);
    mate.walkTo(
      front,
      () => {
        if (mySeat !== held || isMateLive) return;
        mateSeat = heldOf(seat, slot);
        mate.sitAt({ ...at, lift: seat.lift }, SIT_SECONDS);
      },
      true,
      venue.pace * 0.7,
      detourOf(venue, spotOf(mate), front),
    );
  };

  /** 앉아 있는 동안 기대거나 바라본다. 두 화면이 저마다 정해서 상대에게 보내지 않는다 */
  const followSeatLife = (dt: number) => {
    // 몸을 담근 자리는 서로 떨어져 있어도 id가 같다.
    const isPaired = isMateHere() && !!mySeat?.isDown && !!mateSeat?.isDown && mySeat.seat.id === mateSeat.seat.id && mySeat.seat.id !== SOAK;
    pairedAt = isPaired ? (pairedAt ?? lastAt) : undefined;
    const isHushed = pairedAt !== undefined && lastAt - pairedAt > COZY_FROM * 1000 && isCozySeat(mySeat!.seat, scaleAt(venue, me.ground));
    springTo(hush, isHushed ? 1 : 0, 0.9, 1, dt);
    if (seatDuo && (!isPaired || time - seatDuo.at > SEAT_ACTS[seatDuo.name].seconds)) setSeatDuo(undefined);
    for (const [who, held] of [["me", mySeat], ["mate", isMateHere() ? mateSeat : undefined]] as const) {
      const emote = seatEmotes[who];
      if (emote && (!held?.isDown || time - emote.at > SEAT_ACTS[emote.name].seconds)) seatEmotes = { ...seatEmotes, [who]: undefined };
    }
    for (const [who, actor, other, held, world] of [["me", me, mate, mySeat, myWorld], ["mate", mate, me, mateSeat, mateWorld]] as const) {
      if (!held?.isDown || (who === "mate" && !isMateHere())) continue;
      const { seat, slot } = held;
      const base = { seat: `${venueId}/${seat.id}`, kind: seat.kind, sight: sightOf(venue, seat.id, skyOf(venueId)) };
      const own = actor.place.scale;
      const side = sideTo(actor, other);
      const free = seat.slots.findIndex((_, each) => each !== slot);
      const isCalled = free >= 0 && isMateHere() && !other.isSeated && !(who === "me" ? mateSeat : mySeat) && distanceOf(spotOf(actor), spotOf(other)) < ONLOOK_REACH;
      held.calledAt = isCalled ? (held.calledAt ?? time) : undefined;
      const pair: ISeatedPair | undefined = pairedAt === undefined ? undefined : { ...base, t: isStill ? STILL_COZY : (lastAt - pairedAt) / 1000, apart: Math.abs(seat.slots[0]! - seat.slots[1]!) / own, taller: other.place.scale / own, isClose: isCozySeat(seat, scaleAt(venue, seat.ground)), side: slot === 0 ? 1 : -1, slot, isTalking: !!spokenBy("me") || !!spokenBy("mate"), umbrella: actor.shelter === side ? "own" : other.shelter === -side ? "other" : undefined };
      const calm = pair
        ? pairedPose(pair, dt)
        : isStill ? undefined : alonePose({ ...base, t: time - held.from, invite: held.calledAt === undefined ? undefined : { seat: free > slot ? 1 : -1, to: side, t: time - held.calledAt } }, dt);
      const emote = seatEmotes[who];
      const done = seatDuo && pair
        ? seatDuoPose({ ...calm!, nudge: held.nudge }, pair, seatDuo.name, { u: time - seatDuo.at, variant: seatDuo.variant, isLead: seatDuo.by === who, isArmFull: pair.umbrella === (seatDuo.by === who ? "own" : "other"), isStill }, dt)
        : emote && seatEmotePose(calm ?? startCue(time - held.from), emote.name, { u: time - emote.at, variant: 0, isStill, toward: facing(actor, other), isClose: !!pair?.isClose }, dt);
      const shownBy = seatEmotes[who === "me" ? "mate" : "me"];
      const cue = done ?? (shownBy && pair?.isClose ? seatWatchPose(calm!, pair, shownBy.name, { u: time - shownBy.at, variant: 0, isStill }, dt) : calm);
      for (const { haptic, sound } of done?.touches ?? []) {
        if (haptic) world.haptic(haptic);
        if (sound) world.sound?.(...sound);
      }
      if (cue && Math.abs(cue.nudge) > Math.abs(held.nudge)) held.nudge = cue.nudge;
      actor.setSeatPose(cue?.pose, held.nudge + (cue?.closer ?? 0));
      for (const { mark, x, y, vx, vy, size } of isStill ? [] : (cue?.marks ?? [])) {
        const at = toStage(actor.place, x, y);
        world.emit(mark, at.x, at.y, { vx, vy, size });
      }
    }
  };

  const followSeat = (actor: TActor, held: IHeldSeat) => {
    if (!held.isDown) {
      if (actor.isSeated) {
        held.isDown = true;
        if (actor === me) {
          events.onHaptic("soft");
          playMeetSound(held.seat.kind === "bath" ? "soak" : "seat");
        }
        if (held.seat.kind === "bath") for (let i = 0; i < 6; i++) marks.emit("bubble", actor.x + (i - 2.5) * 9, held.seat.ground - 10, { vx: (i - 2.5) * 34, vy: -90 - (i % 3) * 36, size: 0.45 + (i % 2) * 0.2 });
      }
      return true;
    }
    if (!actor.isSeated) return false;
    const shift = scene.seatShift(held.seat.id, held.slot, true);
    if (isMovingSeat(held.seat)) actor.moveTo(held.seat.x + held.seat.slots[held.slot]! + shift.dx, held.seat.ground + (shift.dg ?? 0), held.seat.lift + shift.lift);
    return true;
  };

  const advance = (dt: number) => {
    time += dt;
    if (!input) return;
    if (iris) {
      if (iris.held === undefined) iris.t += dt / (IRIS_SECONDS * 2);
      else {
        iris.held += dt;
        // 이름이 뜨기 전에 준비되면 바로 열고, 이름을 띄웠으면 읽을 만큼은 둔다.
        const isRead = iris.held < TITLE_DELAY || iris.held > TITLE_SECONDS;
        if ((isDressed && isRead) || iris.held > (isEntering ? ENTER_SECONDS : DRESS_SECONDS)) {
          iris = { t: isStill ? 1 : 0.5, x: me.place.x, y: me.place.y - BODY_UP * me.place.scale };
          isEntering = false;
          scene.kiln.hurry(false);
        }
      }
      if (iris.to && iris.t >= 0.5) {
        aheadAt = iris.to.venue === mateAt ? undefined : time;
        arrive(iris.to.venue, iris.to.portal);
        cover();
      }
      if (iris.t >= 1) {
        iris = undefined;
        const next = wanted;
        const go = errand;
        wanted = errand = undefined;
        if (next && next !== venueId) travel(next);
        else if (go) go();
        else if (push.dx || push.dy) me.steer(push.dx, push.dy, venue.pace);
      }
    }
    if (past) {
      past.age += dt;
      if (past.fade > 0 || isDressed || past.age > DRESS_SECONDS) past.fade += isStill ? 1 : dt / FADE_SECONDS;
      if (past.fade >= 1) {
        dropPast();
        scene.kiln.hurry(false);
      }
    }
    myWorld.hasMusic = mateWorld.hasMusic = scene.hasMusic;
    if (mateKick && time >= mateKick.at) {
      moveBall(mateKick.event);
    }
    // 손을 잡고 바닥을 눌러 걷는 동안에도 내가 모는 중이다. 상대를 따라가는 걸음은 빼야 서로 끌려다니지 않는다.
    if (asideTo && (!me.heading || distanceOf(me.heading, asideTo) >= 1)) asideTo = undefined;
    if (!iris && isLinked && me.isWalking && !isTrailing && !asideTo) steerAt = time;
    // 조이스틱은 방향이 바뀔 때만 steer를 부른다. 한 방향으로 밀고 있는 동안에도 내가 모는 중이다.
    if (!iris && (push.dx || push.dy)) {
      steerAt = time;
      // 스틱을 민 채로 놀거나 인사하면 그 동작이 걸음을 멈춘다. 동작이 끝나면 밀고 있던 쪽으로 마저 걷는다.
      if (!mySeat && !me.act && !me.isWalking && me.mode === "free") me.steer(push.dx, push.dy, venue.pace);
    }

    if (mySeat && !followSeat(me, mySeat)) {
      mySeat = undefined;
      events.onFlush();
    }
    if (mateSeat && isMateHere() && !followSeat(mate, mateSeat)) mateSeat = undefined;
    for (const seat of venue.seats) {
      if (!isMovingSeat(seat)) continue;
      for (const slot of seat.slots.keys()) {
        const isTaken = (mySeat?.isDown && mySeat.seat.id === seat.id && mySeat.slot === slot) || (isMateHere() && mateSeat?.isDown && mateSeat.seat.id === seat.id && mateSeat.slot === slot);
        if (!isTaken) scene.seatShift(seat.id, slot, false);
      }
    }

    if (isPlaymateDue && !isMateLive && input.mate && !me.isWalking && (!iris || iris.held !== undefined)) bringMate();
    const here = isMateHere();
    const apart = here ? distanceOf(spotOf(me), spotOf(mate)) : Infinity;
    const gap = gapOf(LINK_GAP);
    const slack = gapOf(LINK_SLACK);
    const isFree = (actor: TActor) => actor.mode === "free" && !actor.act;
    const wasNear = isMateNear;
    isMateNear = apart < (wasNear ? FAR : NEAR);
    if (!isMateLive && here) {
      // 혼자 노는 상대는 내가 곁에 있거나 손을 잡은 동안 딴 데로 가지 않고 나를 본다. 버튼을 누르려는 사이에 가 버리지 않게 한다.
      // 내가 놀 것을 쓰는 동안에는 조금 떨어져 있어도 서서 본다.
      const isKept = isMateNear || isLinked || hasPlaymate || (!!me.show && apart < ONLOOK_REACH);
      mate.setDriven(isKept);
      if (isMateNear && !wasNear) {
        // 게임을 하러 내 옆으로 걸어오는 중이면 다 와서 선다.
        if (mate.isWalking && !hasPlaymate) mate.settle(mateWorld);
        // 혼자 가구를 쓰던 상대는 하던 것을 놓고 곧 반긴다.
        const wasBusy = !!mate.show && !hasPlaymate;
        if (wasBusy) mate.quitErrand();
        fidgetAt = time + (wasBusy ? 0.9 : 5);
      }
      if (isKept && !mate.act && !mate.isWalking) {
        mate.lookAt(me.place.x, me.place.y - FACE_UP * me.place.scale, 0.4);
        // 게임을 하는 동안에는 폴짝 뛰는 것이 짝을 맞힌 반응이라서 까닭 없이 뛰지 않는다.
        if (me.show) fidgetAt = Math.max(fidgetAt, time + 2);
        else if (!isStill && !isLinked && !hasPlaymate && time > fidgetAt) {
          fidgetAt = time + 5 + Math.random() * 4;
          mate.begin(Math.random() < 0.5 ? "hop" : "wave", undefined, sideTo(mate, me), undefined, undefined, hopVariant(mate, me));
        }
      }
    }
    if (!isStill && !iris) glances.step(dt, { me, mate: here && isMateNear ? mate : undefined, sights: () => venue.toys.map(toy => ({ x: scene.toyAt(toy).x, y: scene.toyAt(toy).ground - SIGHT_UP })) });
    // 손을 잡은 둘은 손이 엇갈릴 만큼만 붙어 서도 비켜선다.
    if (here && !mySeat && !mateSeat && !iris && apart < (isLinked ? gap - slack * 1.4 : gapOf(CROWDED)) && time - steerAt > 0.35 && !me.isWalking && !mate.isWalking && !me.isSeated && !mate.isSeated && (!isMateLive || mate.show || (input?.givesWay && !me.show))) {
      // 혼자 노는 상대는 상대가 비킨다. 들어와 있는 상대와는 한 사람만 비켜야 둘이 같은 쪽으로 흘러가지 않는다. 놀 것을 쓰는 사람은 자리를 지켜야 해서 다른 쪽이 비킨다.
      const [mover, other] = isMateLive ? [me, mate] : [mate, me];
      if (isFree(mover)) mover.walkTo(besideOf(venue, spotOf(mover), spotOf(other), gapOf(isLinked ? LINK_GAP : ASIDE_GAP), Math.random() < 0.5 ? -1 : 1), undefined, true, venue.pace * 0.6);
      if (isLinked && mover === me) asideTo = me.heading && { ...me.heading };
    }
    if (here && !iris) clearSpread();
    if (isLinked) {
      // 손을 잡은 상대가 다른 장소로 가면 조이스틱을 놓고 있을 때 따라간다. 한동안 못 따라가면 손을 놓는다.
      awayFor = here ? 0 : awayFor + dt;
      const isLost = here ? apart > LINK_BREAK : !isMateLive || awayFor > 8;
      if (isLost) {
        setLinked(false);
        if (isMateLive) events.onSend({ k: "link", on: 0 });
      } else if (!here && !iris && aheadAt === undefined && time - steerAt > 0.5) travel(mateAt);
    }
    const driftOf = (actor: TActor, was: ISpotAt | undefined) =>
      was && dt > 0 ? { x: clamp((actor.x - was.x) / dt, -venue.pace, venue.pace), ground: clamp((actor.ground - was.ground) / dt, -venue.pace, venue.pace) } : { x: 0, ground: 0 };
    const drift = driftOf(me, myWas);
    const mateDrift = driftOf(mate, mateWas);
    myWas = spotOf(me);
    mateWas = spotOf(mate);
    const told = mateLast && mateLast.s === undefined ? { x: mateLast.x, ground: mateLast.g } : undefined;
    const amLeading = me.isWalking && !isTrailing && !asideTo;
    const toldApart = told ? distanceOf(spotOf(me), told) : Infinity;
    if (amLeading) {
      hasFollowed = false;
      hasMateCome = false;
      toldNear = Infinity;
    } else {
      toldNear = Math.min(toldNear, toldApart);
      // 내가 선 뒤에 상대가 멀어지면 상대가 끄는 것이라 받은 자리대로 보여 준다.
      if (!told || distanceOf(told, spotOf(mate)) < slack * 1.5 || toldApart > toldNear + slack * 4) hasMateCome = true;
    }
    isLed = isLinked && here && isMateLive && !mySeat && !mateSeat && !iris && toldApart < LED_REACH && (amLeading || (time - steerAt < LEAD_SECONDS && !hasMateCome));
    if (isLinked && isMateLive && amLeading !== hasToldLead) {
      hasToldLead = amLeading;
      events.onSend({ k: "lead", on: amLeading ? 1 : 0 });
    }
    const wasTrailing = isTrailing;
    const wasMateTrailing = isMateTrailing;
    isTrailing = isMateTrailing = false;
    if (isLinked && here) {
      const isClose = apart < gap + slack * 4;
      const reach = Math.abs(me.x - mate.x) / scaleAt(venue, me.ground);
      me.setLink(isClose && !mySeat ? sideTo(me, mate) : 0, amSlimmer, reach / me.stature, mate.stature / me.stature);
      mate.setLink(isClose && !mateSeat ? sideTo(mate, me) : 0, !amSlimmer, reach / mate.stature, me.stature / mate.stature);
      const off = Math.abs(apart - gap);
      // 앞선 쪽이 발을 떼자마자 같이 떼야 벌어지지 않는다. 제자리에서 자리를 고치는 작은 걸음에는 따라 움직이지 않는다.
      const isGoing = (going: { x: number; ground: number }) => Math.hypot(going.x, going.ground) > 20;
      /** follower가 leader의 옆자리로 걷는다. leader가 가고 있을 자리를 겨누고, 벽에 막힌 쪽이면 반대쪽에 선다 */
      const keepBeside = (follower: TActor, leader: TActor, going: { x: number; ground: number }) => {
        const beside = besideOf(venue, spotOf(follower), spotOf(leader), gap, 1);
        const [from, to] = [follower.x - leader.x, beside.x - leader.x];
        // 벽에 막혀 반대쪽으로 넘어갈 때는 leader의 앞으로 돌아서 간다. 곧게 건너가면 둘이 한자리에 포개진다. 앞이 막힌 데서는 뒤로 돈다.
        const isAcross = from * to < 0;
        const isPassing = isAcross || Math.abs(from) < gap * LINK_PASS;
        const depth = isPassing ? gap * LINK_AROUND * (fitTo(venue, leader.x, leader.ground + gap * LINK_AROUND).ground - leader.ground > gap * LINK_AROUND * 0.6 ? 1 : -1) : 0;
        const x = isAcross ? leader.x + Math.sign(to) * gap * LINK_PASS : beside.x;
        follower.walkTo(fitTo(venue, x + going.x * LINK_AHEAD, beside.ground + depth + going.ground * LINK_AHEAD), undefined, false, venue.pace * LINK_PACE);
      };
      // 혼자 노는 캐릭터는 늘 내 옆자리를 지키고, 들어와 있는 상대와는 걷지 않는 쪽이 걷는 쪽의 옆자리를 지킨다. 걷는 쪽이 다가오면 지나치게 두지 않고 앞서 걷는다.
      if ((!isMateLive || isLed) && isFree(mate) && !mySeat && !isMateDue()) {
        const isOff = apart > gap + slack || (me.isWalking && (isGoing(drift) || off > slack));
        isMateTrailing = isOff || (wasMateTrailing && mate.isWalking);
        if (isMateTrailing) keepBeside(mate, me, drift);
      } else if (isMateLive && !isLed && isFree(me) && !mySeat && !mateSeat && time - steerAt > LEAD_SECONDS && !iris) {
        // 방금까지 걸은 쪽은 상대가 올 때까지 기다린다. 선 채로 벌어져 있으면 둘이 같이 다가서다 엇갈려서, 상대가 나중에 움직였을 때만 간다.
        const isPulled = isMateLeading && mate.isWalking;
        if (isPulled) hasFollowed = true;
        // 벽까지 끌고 온 상대가 내게 바짝 붙어 서면 얼굴이 겹친다. 끌던 쪽은 나를 기다리며 서 있어서 따라가던 내가 벌려 선다.
        const isCrowded = hasFollowed && apart < gap - slack * 1.4 && !mate.isWalking;
        const isOff = apart > gap + 40 || isCrowded || (isPulled && (isGoing(mateDrift) || off > slack)) || (apart > gap + slack && !mate.isWalking && mateMovedAt > steerAt);
        isTrailing = isOff || (wasTrailing && me.isWalking);
        // 상대가 끄는 것이 아니면 가고 있을 자리를 겨누지 않는다. 나를 따라오는 상대를 앞질러 겨누면 둘이 같은 쪽으로 계속 걷는다.
        if (isTrailing) keepBeside(me, mate, isPulled ? mateDrift : { x: 0, ground: 0 });
      }
    }
    if (!isMateLive && here && !isLinked && !hasPlaymate && apart < NEAR && time - greetedAt > 40 && mate.mode === "free" && !mate.act) {
      greetedAt = time;
      mate.begin("wave", undefined, sideTo(mate, me));
    }

    const { ball } = scene;
    if (ball) {
      for (const [actor, isMine] of [[me, true], [mate, false]] as const) {
        if (!isMine && (isMateLive || !here)) continue;
        if (actor.speed > 30 && distanceOf(spotOf(actor), ball) < BALL_TOUCH && ball.lift < 30) kick(Math.max(280, actor.speed * 2.3), actor, isMine);
      }
    }

    lens = undefined;
    checkLoops();
    joinMe();
    followOnlook("me");
    followOnlook("mate");
    sitBeside();
    followSeatLife(dt);
    me.update(dt, myWorld);
    if (here) mate.update(dt, mateWorld);
    checkShowings();
    flights.update(dt);
    scene.update(dt, myWorld, here ? [me, mate] : [me]);
    marks.update(dt);
    if (umbrellas.update(dt, !venue.isHome && scene.weather === "rain", shelteredOf())) {
      const over = { x: (me.place.x + mate.place.x) / 2, y: Math.min(me.place.y, mate.place.y) - 190 * me.place.scale };
      for (const side of [-1, 0, 1]) myWorld.emit("heart", over.x + side * 26, over.y - (side === 0 ? 14 : 0), { size: 0.8 });
    }
    followBath(dt);
    if (!isStill) {
      // 물속을 걷는 발은 바닥에 자국을 남기지 않는다.
      if (me.sunk < 2) footsteps.follow(0, me);
      if (here && mate.sunk < 2) footsteps.follow(1, mate);
      footsteps.update(dt);
    }
    camera.step(dt, subjectOf(me.isWalking ? drift.x : 0), scene);
    followTender(dt);
    if (dt > 0) followFinder(dt);
    followMate(dt);

    // 상대가 하는 것을 같이 할 수 있으면 바로 옆 의자보다 그것을 먼저 권한다.
    const shared = mateShowing && joinOf(mateShowing.toy) && Math.min(distanceOf(spotOf(me), mateShowing.toy), distanceOf(spotOf(me), spotOf(mate))) < mateShowing.toy.reach + 30 ? ({ kind: "toy", toy: mateShowing.toy } as const) : undefined;
    const found = mySeat || iris ? undefined : (shared ?? nearbyOf(venue, spotOf(me), scene.toyAt));
    nearby = found?.kind === "toy" && !verbFor(found.toy) ? undefined : found?.kind === "seat" && freeSlotOf(found.seat, me.place.x, here && mateSeat?.seat.id === found.seat.id ? mateSeat.slot : undefined) === undefined ? undefined : found;
    hud();
  };

  /** 놀 것에서 산 음식을 두 손으로 들고 먹는 중인지 */
  const isEating = (actor: TActor) => actor === me && actor.act === "eat" && !!eaten;

  /** isSoaking이면 몸을 담그고 앉아 눈을 지그시 감고 볼이 달아오른다 */
  const dressed = (spec: ICharacterSpec, actor: TActor, isSoaking = false): ICharacterSpec => {
    const face = actor.face ?? (actor.act === "sulk" ? "sulky" : isSoaking ? "tender" : undefined);
    const look: ICharacterSpec = {
      ...spec,
      collapsed: false,
      name: "",
      ...(isSoaking ? { flushed: true } : {}),
      ...(face ? FACES[face] : {}),
      ...(isEating(actor) ? { ...EMPTY_HANDS, nibble: eaten } : {}),
      // 안무와 둘이 하는 동작은 두 손을 다 써서 차림으로 들고 있던 것을 잠깐 넣어 둔다.
      ...(actor.show || actor.isDuet || seatDuo ? EMPTY_HANDS : {}),
    };
    const shown = actor.wear(look, face);
    return actor.isBack ? rearOf(shown) : shown;
  };
  const isSoaking = (held: IHeldSeat | undefined) => !!held?.isDown && held.seat.kind === "bath";

  /** 지금 입고 있는 차림. 물에 들어가 있으면 수건 차림이다 */
  const wornBy = (who: "me" | "mate") => {
    const spec = input?.[who];
    if (!spec || !(who === "me" ? amBathing : isMateBathing)) return spec;
    const gender = input?.genders?.[who];
    return bathLookOf(spec, gender ? gender === "female" : !!spec.lashes);
  };

  const holdingFor = (who: "me" | "mate") => {
    const spec = wornBy(who);
    return spec && !seatDuo ? holdingOf(spec) : "none";
  };
  const holdMine = () => me.setHolding(holdingFor("me"));
  const holdMates = () => mate.setHolding(holdingFor("mate"));
  /** 앉은 채로 하는 동안에도 두 손을 다 써서, 들고 있던 것을 넣었다가 끝나면 다시 든다 */
  const setSeatDuo = (next: typeof seatDuo) => {
    if (seatDuo && !next) for (const actor of [me, mate]) actor.popItem();
    seatDuo = next;
    holdMine();
    holdMates();
  };

  /** 옷을 갈아입는 동안 몸을 가리는 김 */
  const puff = ({ place }: TActor) => {
    for (let i = 0; i < 8; i++) {
      const turn = (i / 8) * Math.PI * 2;
      marks.emit("dust", place.x + Math.cos(turn) * 24 * place.scale, place.y - (92 + Math.sin(turn) * 70) * place.scale, { vx: Math.cos(turn) * 34, vy: -18 + Math.sin(turn) * -22, size: 1.5 + (i % 3) * 0.35 });
    }
    marks.emit("sparkle", place.x, place.y - FACE_UP * place.scale, { size: 0.8 });
  };

  /** 물에 들어가면 수건 차림으로 갈아입고, 물가를 벗어나면 제 옷으로 돌아온다. 자리만 보고 정해서 두 화면이 따로 같은 답을 낸다 */
  const followBath = (dt: number) => {
    const bathingOf = (actor: TActor, was: boolean) => depthAt(venue, spotOf(actor)) > 1 || (was && isPoolside(venue, spotOf(actor), BATH_SIDE));
    const next = !!input?.me && bathingOf(me, amBathing);
    if (next !== amBathing) {
      amBathing = next;
      holdMine();
      if (!iris) puff(me);
      if (next) {
        events.onHaptic("light");
        playMeetSound("soak");
      }
    }
    const mateNext = isMateHere() && bathingOf(mate, isMateBathing);
    if (mateNext !== isMateBathing) {
      isMateBathing = mateNext;
      holdMates();
      if (isMateHere() && !iris) puff(mate);
    }
    splashAt -= dt;
    if (splashAt > 0 || isStill) return;
    splashAt = SPLASH_GAP;
    for (const actor of isMateHere() ? [me, mate] : [me]) {
      if (actor.sunk < 4 || actor.speed < 30) continue;
      for (const side of [-1, 1]) marks.emit("bubble", actor.x + side * (5 + Math.random() * 8) * actor.place.scale, actor.ground - 2, { vx: side * (24 + Math.random() * 30), vy: -46 - Math.random() * 40, size: 0.26 + Math.random() * 0.16, life: 0.5 });
    }
  };

  const shelteredOf = (): ISheltered[] => {
    if (!input) return [];
    return ([[wornBy("me"), me], [isMateHere() ? wornBy("mate") : undefined, mate]] as const).flatMap(([spec, actor]) => {
      if (!spec) return [];
      const hands = ([!spec.right && 1, !spec.left && -1] as const).filter(side => side !== false).map(side => (actor.isBack ? (-side as -1 | 1) : side));
      const showing = actor === me ? myShowing : mateShowing;
      const facing = (showing?.toy.x ?? actor.x) >= actor.x ? 1 : -1;
      const rest = actor.show ? ({ at: (showing?.show === actor.show && showing?.routine.umbrella) || "shoulder", away: facing > 0 ? -1 : 1 } as const) : undefined;
      return [{ actor, rest, hands: spec.both || isEating(actor) ? [] : hands, color: spec.top[1] ?? undefined, crown: figureOf(dressed(spec, actor)).crown }];
    });
  };

  /** 물에 들어가 있으면 몸에 물이 닿는 높이. 물은 바닥과 같은 높이에 있고 발이 그 밑으로 가라앉는다 */
  const waterlineOf = (actor: TActor) => (depthAt(venue, spotOf(actor)) > 0.5 ? actor.ground : undefined);

  const spokenBy = (who: "me" | "mate") => {
    const said = lines[who];
    return said && said.until > time ? { line: said.text, lineAge: time - said.from, lineLeft: said.until - time } : undefined;
  };
  const isLineMoving = (who: "me" | "mate") => {
    const said = spokenBy(who);
    return !!said && (said.lineAge < SAY_EASE || said.lineLeft < SAY_EASE);
  };

  const draw = () => {
    if (!input || css.width === 0) return;
    const actors: IShownActor[] = [];
    const [mine, theirs] = [wornBy("me"), wornBy("mate")];
    if (isEating(me) && IN_BOWL.has(eaten!)) me.pose.bites = 0;
    if (mine) actors.push({ actor: me, spec: dressed(mine, me, isSoaking(mySeat)), name: input.names.me, ...spokenBy("me"), waterline: waterlineOf(me), isMine: true });
    if (theirs && isMateHere()) actors.push({ actor: mate, spec: dressed(theirs, mate, isSoaking(mateSeat)), name: input.names.mate, ...spokenBy("mate"), waterline: waterlineOf(mate), isMine: false });
    const target = nearby && !mySeat && !me.show && !finder ? (nearby.kind === "portal" ? nearby.portal : nearby.kind === "seat" ? nearby.seat : scene.toyAt(nearby.toy)) : undefined;
    const next: IMeetFrame = {
      ...lensOf(),
      ratio: css.ratio,
      clearTop: css.clear.top,
      scene,
      actors,
      marks,
      footsteps,
      umbrellas,
      flights,
      mateCue,
      notices,
      partnerName: input.names.mate,
      time,
      hush: clamp(hush.p, 0, 1),
      darkness: scene.isNight ? (venue.isHome ? 0.36 : 0.46) : 0,
      iris: iris && { t: iris.t, x: iris.x, y: iris.y, held: iris.held },
      // 사진에는 날씨가 바뀌기 전의 화면이 비치지 않게 한다.
      past: snapping ? undefined : past && { image: past.image, alpha: 1 - past.fade * past.fade * (3 - 2 * past.fade) },
      title: venueLabelOf(venueId, input.names.mate),
      target,
      isStill,
    };
    const isComplete = painter.draw(next);
    isDressed = !scene.kiln.takeWaiting() && isComplete && !(isEntering && (isGpuComing || !input.isLoaded));
  };

  /** 움직이지 않는 자리에 가만히 앉아 있으면 그리는 횟수를 줄여도 끊겨 보이지 않는다 */
  const isResting = () => !!mySeat?.isDown && !isActing() && !isMovingSeat(mySeat.seat) && me.isCalm;

  const isQuick = () =>
    me.isWalking || (!!me.act && !isResting()) || me.isLively || (isMateHere() && (mate.isWalking || (!!mate.act && !mate.isCalm) || isActing() || mate.isLively)) || marks.isBusy || flights.isBusy || footsteps.isBusy || !!iris || !!past || isLineMoving("me") || isLineMoving("mate") || camera.isMoving || mateCue.isMoving || lean.p > 0.002 || pan.p > 0.002 || (!!finder && Object.values(aim).some(({ v }) => Math.abs(v) > 0.02)) || !!snapping || (!!scene.ball && (Math.abs(scene.ball.vx) > 1 || scene.ball.lift > 0));

  const tick = (now: number) => {
    if (!isRunning) return;
    const gap = now - lastAt;
    if (gap >= frameGapOf({ isQuick: isQuick(), isBehind, isBaking: !isDressed })) {
      lastAt = now;
      advance(Math.min(0.1, gap / 1000));
      draw();
      takeSnap();
    }
    frameId = requestAnimationFrame(tick);
  };

  const wake = () => {
    if (isRunning || isPaused) return;
    isRunning = true;
    lastAt = performance.now();
    frameId = requestAnimationFrame(tick);
  };

  const local = (cssX: number, cssY: number) => {
    const lens = lensOf();
    return { x: lens.view.left + cssX / lens.zoom, y: lens.view.top + cssY / lens.zoom };
  };

  return {
    set(next: IMeetInput) {
      const isFirst = !input;
      const before = input;
      const beforeKey = before && lookKeyOf(venueId);
      input = next;
      const isRedressed = !!before && !iris && css.width > 0 && lookKeyOf(venueId) !== beforeKey;
      if (isRedressed) {
        input = before;
        keepPast();
        input = next;
      }
      holdMine();
      holdMates();
      me.setStature(statureOf(next.me?.height));
      mate.setStature(statureOf(next.mate?.height));
      const headReachOf = (spec: ICharacterSpec) => figureOf({ ...spec, collapsed: false, name: "" }).headReach * statureOf(spec.height);
      amSlimmer = !!next.me && !!next.mate && headReachOf(next.me) < headReachOf(next.mate) - 2;
      if (isFirst) {
        use(venueId);
        const at = venue.id === "partnerHome" ? arrivalOf(venue, "door") : venue.spawn;
        me.moveTo(at.x, at.ground);
        snapCamera();
        restMate();
        cover();
      } else {
        const was = scene;
        use(venueId);
        checkSeats();
        if (scene !== was) quitHomeLife(JSON.stringify(next.homes) !== JSON.stringify(before?.homes));
        if (isRedressed) {
          isDressed = false;
          scene.kiln.hurry(true);
        }
      }
      if (isFirst) {
        advance(0);
        draw();
      }
      wake();
    },
    /** clear는 위아래에 뜬 버튼 줄이 가리는 높이(CSS px)다 */
    resize(width: number, height: number, clear = { top: 0, bottom: 0 }) {
      if (width === 0 || height === 0) return;
      const ratio = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
      if (css.width === width && css.height === height && css.ratio === ratio && css.clear.top === clear.top && css.clear.bottom === clear.bottom) return;
      const isFirst = css.width === 0;
      // 버튼 줄의 높이만 바뀌었으면 캔버스를 다시 잡지 않는다.
      const isResized = css.width !== width || css.height !== height || css.ratio !== ratio;
      if (isResized) dropPast();
      Object.assign(css, { width, height, ratio, clear });
      camera.resize(css);
      if (isResized) painter.resize(Math.round(width * ratio), Math.round(height * ratio));
      if (!input) return;
      for (const kept of scenes.values()) bake(kept.scene);
      // 화면을 덮고 있으면 미끄러질 까닭이 없다.
      if (isFirst || isStill || iris) snapCamera();
      draw();
      wake();
    },
    /** 캐릭터와 집 안을 GPU로 그리는 쪽을 끼우거나 뺀다 */
    setGpu(next: IMeetGpu | undefined) {
      isGpuComing = false;
      painter.setGpu(next);
      draw();
      wake();
    },
    /** GPU를 쓸 수 없는 기기라 기다리지 않는다 */
    giveUpGpu() {
      isGpuComing = false;
    },
    /** 두 캐릭터를 당겨 비춘다. 켜고 끌 때 canvas 크기도 함께 바뀐다 */
    setClose(next: boolean) {
      camera.setClose(next);
      wake();
    },
    /** 장면 위에 뜬 알림이 덮은 자리(CSS px)를 알린다. 알림이 사라지면 돌려준 함수를 부른다 */
    cover(block: IBlock) {
      notices.add(block);
      wake();
      return () => {
        notices.delete(block);
        wake();
      };
    },
    /** 사진을 찍는 네모를 놓거나 치운다 */
    setFinder(next: IFinder | undefined) {
      const isFirst = !finder;
      finder = next;
      if (!next) dropSnap();
      if (input && isFirst) followFinder(0);
      wake();
    },
    /** 네모 안의 지금 장면을 사진으로 담는다. 장소를 옮기는 중이거나 그리지 않고 있으면 undefined다. 긴 변은 side를 넘지 않는다 */
    snap: (side: number) =>
      new Promise<HTMLCanvasElement | undefined>(done => {
        if (!finder || !input?.me || iris || snapping || isPaused) return done(undefined);
        snapping = { until: time + SNAP_SECONDS, side, done };
        wake();
      }),
    /** 상대 캐릭터와 혼자 하는 미니게임의 판을 펴고 접을 때 부른다. 펴져 있는 동안 상대 캐릭터가 내 옆에 서 있다 */
    setPlaymate(next: boolean) {
      hasPlaymate = isPlaymateDue = next;
      wake();
    },
    /** 미니게임을 시작할 때 상대와 나란히 선다. 둘 다 부르면 자리가 엇갈려서 한 사람의 화면에서만 부른다 */
    gather() {
      if (!input?.me || iris || !isMateHere() || mySeat || me.mode !== "free") return;
      const apart = distanceOf(spotOf(me), spotOf(mate)) / gapOf(ASIDE_GAP);
      if (apart > 0.85 && apart < 1.6) return;
      walkMe(besideMate(ASIDE_GAP), () => me.lookAt(mate.place.x, mate.place.y - FACE_UP * mate.place.scale, 2));
      wake();
    },
    setPaused(next: boolean) {
      isPaused = next;
      if (next) {
        isRunning = false;
        dropSnap();
        cancelAnimationFrame(frameId);
        push = { dx: 0, dy: 0 };
        me.steer(0, 0, 0);
      } else wake();
    },
    /** 창이 풍경을 덮으면 덜 그린다 */
    setBehind(next: boolean) {
      isBehind = next;
    },
    destroy() {
      isPaused = true;
      isRunning = false;
      cancelAnimationFrame(frameId);
      dropSnap();
      dropPast();
      for (const kept of scenes.values()) kept.scene.release();
      painter.resize(0, 0);
    },
    /** 조이스틱이 미는 방향. 크기는 0부터 1이다 */
    steer(dx: number, dy: number) {
      push = { dx, dy };
      if (!input?.me || iris) return;
      if (Math.hypot(dx, dy) > 0.01) {
        steerAt = time;
        leaveSeat();
        wake();
      }
      me.steer(dx, dy, venue.pace);
    },
    /** 눌러서 걷던 것을 그만둔다. 조이스틱을 놓은 것으로는 멈추지 않는다 */
    halt() {
      if (input && !iris && me.isWalking) me.settle(myWorld);
    },
    /** 바닥을 누르면 그리로 걷고, 문이나 의자나 놀 것을 누르면 가서 쓴다. 상대를 누르면 옆에 서고, 가구를 누르면 가구가 답한다. 좌표는 canvas 왼쪽 위에서 잰다 */
    tap(cssX: number, cssY: number) {
      if (!input?.me || iris) return;
      const { x, y } = local(cssX, cssY);
      wake();
      steerAt = time;
      if (isMateHere() && (mate.contains(x, y) || mateCue.contains(cssX, cssY))) {
        goToMate();
        return;
      }
      const thing = pickedOf(venue, x, y, scene.toyAt);
      // 집 안의 의자는 눌렀을 때 가구가 답하게 두고, 앉기는 버튼으로 한다.
      if (thing && !(venue.isHome && thing.kind === "seat")) return goUse(thing);
      const poked = scene.poke(x, y, myWorld);
      if (poked) {
        me.lookAt(x, y, 2);
        events.onSend({ k: "poke", id: poked });
        return;
      }
      // 하늘이나 나무 윗부분을 누른 것이면 그 아래의 가장 먼 바닥으로 걷는다.
      leaveSeat();
      const to = fitTo(venue, x, y);
      marks.emit("sparkle", to.x, to.ground - 4, { vx: 0, vy: -14, size: 0.7 });
      walkMe(to);
    },
    act,
    emote(name: TEmote) {
      if (!input?.me || iris) return;
      if (playSeatEmote(name, "me")) return events.onSend({ k: "act", a: name });
      standUp();
      me.settle(myWorld);
      const isCheer = name === "cheer";
      if (isCheer) lastCheer = (lastCheer + 1 + Math.floor(Math.random() * (CHEER_VARIANTS - 1))) % CHEER_VARIANTS;
      me.begin(name, undefined, facing(me, mate) || 1, undefined, undefined, name === "hop" ? hopVariant(me, mate) : isCheer ? lastCheer : 0);
      events.onSend({ k: "act", a: name, ...(isCheer && { n: lastCheer }) });
      wake();
    },
    react,
    /** 만나기에 남긴 글. 처음 받은 것은 원래 달려 있던 것으로 그리고, 그 뒤에 늘어난 것은 달리는 모습을 보여 준다 */
    /** left는 방금 내가 남긴 글의 종류다. 그 놀 것 곁에 있으면 직접 매달고 거는 안무를 하고, 아니면 제자리에서 기뻐한다 */
    setKeepsakes(next: IKeepsakeCounts, left?: TKeepsakeKind) {
      const before = keepsakes;
      keepsakes = next;
      if (!input) return;
      wake();
      const kind = (["wish", "lock", "letter"] as const).find(each => KEEPSAKES[each].venue === venueId);
      const toy = venue.toys.find(({ id }) => kind && KEEPSAKES[kind].toy === id);
      const routine = toy && routineOf(venueId, toy.id);
      const isMine = !!kind && left === kind;
      const isFree = isMine ? !mySeat && !me.isSeated && me.mode === "free" : isMateHere() && isMateLive && !mateSeat;
      const isNear = !!toy && distanceOf(isMine ? spotOf(me) : (mate.heading ?? spotOf(mate)), toy) < LEFT_NEAR;
      const isAwaited = !!before && !iris && !!routine && isFree && isNear && !!kind && next[kind].count > before[kind].count;
      scene.setKeepsakes?.(next, !before || iris ? undefined : myWorld, isAwaited);
      if (!left) return;
      // 상대의 안무는 그 화면이 시작할 때 보내오는 toy 소식으로 돈다.
      if (isMine && isAwaited) return playRoutine(toy, routine);
      react("me", "cheer");
      playToySound({ id: KEEPSAKES[left].toy, kind: "write" }, false);
    },
    /** 둘이 키우는 텃밭. news를 넘기면 이 장소에 텃밭이 있을 때 물을 주거나 거두는 모습을 보여 준다 */
    setGarden(next: IGarden, news?: TGardenNews) {
      garden = next;
      if (!input) return;
      wake();
      const toy = venue.toys.find(({ kind }) => kind === "garden");
      if (!news || !toy || iris) return scene.setGarden?.(next);
      if (news.did === "harvest") {
        for (const actor of isMateHere() ? [me, mate] : [me]) {
          if (actor.isSeated || actor.mode !== "free" || distanceOf(spotOf(actor), toy) > GARDEN_NEAR) continue;
          actor.settle(actor === me ? myWorld : mateWorld);
          actor.begin("cheer", undefined, actor.x < toy.x ? 1 : -1);
        }
        return scene.setGarden?.(next, { world: myWorld, news });
      }
      const routine = routineOf(venueId, toy.id);
      const isFree = news.isMine ? !mySeat && !me.isSeated && me.mode === "free" : isMateHere() && isMateLive && !mateSeat;
      const isAwaited = !!routine && isFree && distanceOf(news.isMine ? spotOf(me) : (mate.heading ?? spotOf(mate)), toy) < GARDEN_NEAR;
      // 상대의 안무는 그 화면이 시작할 때 보내오는 toy 소식으로 돈다.
      if (news.isMine && isAwaited) playRoutine(toy, routine);
      if (!isAwaited) playMeetSound("water", news.isMine ? "me" : "mate");
      scene.setGarden?.(next, { world: myWorld, news, isAwaited, isCanHeld: () => [me, mate].some(actor => holdsCan(actor.show?.shown.held)) });
    },
    goTo,
    guideTo,
    goToMate,
    duo,
    /** 손을 잡거나 놓는다 */
    link() {
      if (!isMateHere()) return;
      const next = !isLinked;
      if (next && distanceOf(spotOf(me), spotOf(mate)) > NEAR * 1.4) return;
      setLinked(next);
      events.onHaptic("soft");
      playMeetSound(next ? "hold" : "letGo");
      if (next) {
        const at = spotOf(mate);
        marks.emit("heart", (me.place.x + at.x) / 2, me.place.y - 96 * scaleAt(venue, me.ground), { size: 0.9 });
        if (!isMateLive) settleMate();
        // 들어와 있는 상대는 제 화면에서만 움직여서, 누른 쪽이 손이 닿는 거리로 다가선다.
        else if (!mySeat && !mateSeat && me.mode === "free" && !me.act) me.walkTo(besideMate(LINK_GAP), undefined, false, venue.pace);
      }
      if (isMateLive) events.onSend({ k: "link", on: next ? 1 : 0 });
      hud();
      wake();
    },
    say(text: string) {
      say("me", text);
      playMeetSound("say");
      events.onSend({ k: "say", t: text });
    },
    /** 장소 목록에서 골라 바로 간다 */
    travel(to: TVenueId) {
      if (iris) wanted = to;
      else if (to !== venueId) travel(to);
    },
    /** 화면이 가려져서 상대에게 나갔다고 알릴 때 부른다. 상대 화면은 내가 나가면 손을 놓아서, 잡은 채로 두면 돌아왔을 때 내 화면만 잡고 있다 */
    letGo() {
      if (!isLinked || !isMateLive) return;
      setLinked(false);
      hud();
    },
    /** 상대가 보낸 자리와 사건. state가 없으면 상대가 만나기에서 나간 것이다 */
    remote(state: IMeetState | null, happened: TMeetEvent[] = []) {
      if (!input) return;
      wake();
      if (!state) {
        if (isMateLive) {
          if (isMateHere()) {
            marks.emit("dust", mate.place.x, mate.ground - 50);
            playMeetSound("leave", "mate");
          }
          restMate();
        }
        return;
      }
      const wasLive = isMateLive;
      const wasHere = isMateHere();
      // 상대가 다른 장소에 있는 동안 멈췄어도 놓치지 않게 장소를 보기 전에 읽는다.
      for (const event of happened) {
        if (event.k === "lead") isMateLeading = event.on === 1;
        // 놓은 것을 놓치면 나만 잡은 채로 상대를 따라다닌다.
        if (event.k === "link" && event.on === 0 && state.h === undefined) setLinked(false);
      }
      const turn = state.h ?? 0;
      mateTurn = turn;
      if (turn > linkTurn && turn % 2 === 0) setLinked(false, turn);
      // 상대가 뒤늦게 다른 데로 갔으면 내가 따라간다. 둘이 같은 때에 갈라졌으면 비키기로 한 쪽만 따라가야 자리를 바꿔 가며 엇갈리지 않는다.
      if (state.v !== mateAt && (state.v === venueId || input.givesWay || aheadAt === undefined || time - aheadAt > PARTED_WITHIN)) aheadAt = undefined;
      mateLast = state;
      isMateLive = true;
      mate.setDriven(true);
      if (wasHere && state.v !== venueId) dropShow();
      mateAt = state.v;
      mateWorld = worldOf(false);
      if (!isMateHere()) {
        mateSeat = undefined;
        if (wasHere) marks.emit("dust", mate.place.x, mate.ground - 50);
        // 혼자 놀던 캐릭터가 사라진 것은 상대가 나간 것이 아니라 다른 장소로 들어온 것이다.
        if (wasHere && wasLive) playMeetSound("leave", "mate");
        // 혼자 놀던 캐릭터와 잡은 손을 두면, 다른 장소로 들어온 상대는 잡은 줄 모르는데 나만 그 장소로 끌려간다.
        if (!wasLive) setLinked(false);
        return;
      }
      const to = { x: state.x, ground: state.g };
      if (!wasHere || !wasLive) {
        mateSeat = undefined;
        mate.settle(mateWorld);
        mate.moveTo(to.x, to.ground);
        marks.emit("sparkle", to.x, to.ground - BODY_UP * scaleAt(venue, to.ground));
        // 화면이 닫혀 있으면 상대가 온 것이 아니라 내가 상대 곁으로 가는 중이다.
        if (!iris) playMeetSound("arrive", "mate");
        events.onSend({ k: "sync", s: scene.states() });
        if (isLinked) events.onSend({ k: "link", on: 1 });
      }
      const seat = state.s === undefined ? undefined : state.s === SOAK ? (poolAt(venue, to) ? soakSeatAt(to, mate) : undefined) : venue.seats.find(each => each.id === state.s);
      const slot = state.slot ?? 0;
      // 안긴 상대가 일어났다는 소식은 조금 늦게 온다.
      if (seat && seat.slots[slot] !== undefined && !mate.isDuet) {
        if (mateSeat?.seat.id !== seat.id || mateSeat.slot !== slot || mateSeat.seat.x !== seat.x || mateSeat.seat.ground !== seat.ground) {
          mateSeat = heldOf(seat, slot);
          mate.sitAt({ x: seat.x + seat.slots[slot]!, ground: seat.ground, lift: seat.lift }, SIT_SECONDS);
        }
        // 둘이 같은 때에 같은 칸에 앉았으면 비키기로 한 쪽이 옆 칸으로 옮기고, 한 칸뿐이면 일어난다.
        if (input.givesWay && state.s !== SOAK && mySeat?.seat.id === seat.id && mySeat.slot === slot) {
          standUp();
          sit(seat);
        }
      } else {
        if (mateSeat?.isDown && mate.isSeated && mate.lift > DEEP_SEAT) {
          mateSeat = undefined;
          mate.rise();
        } else if (mateSeat) settleMate();
        const apart = Math.hypot(to.x - mate.x, (to.ground - mate.ground) * DEPTH);
        // 걷는 상대의 자리가 드문드문 오면 받은 자리에 먼저 닿아서, 다음 자리가 올 때까지 정면을 보고 섰다가 다시 걷는다. 지난 자리와의 간격보다 오래 걸리게 늦춰서 이어 걷는다.
        const since = time - mateMovedAt;
        const within = since < TOLD_GAP_MAX ? Math.max(TOLD_WITHIN, since * TOLD_STRETCH) : TOLD_WITHIN;
        if (apart > 8) mateMovedAt = time;
        // 내 옆에 세워 둔 동안에는 받은 자리로 끌고 가지 않는다.
        if (!isLed) {
          if (apart > 700) mate.moveTo(to.x, to.ground);
          // 안무를 하러 걸어가는 중에 같은 자리를 다시 받으면 걸음을 새로 시작하지 않는다.
          else if (apart > 8 && !(mateShowing && distanceOf(to, mateShowing.at) < 12) && !(isMateDue() && distanceOf(to, mateDue!) < 12) && !(mate.act && apart < (mate.isDuet ? DUET_SLACK : 12)) && !happened.some(event => event.k === "duo" || event.k === "act")) mate.walkTo(to, undefined, false, clamp(apart / within, 80, 460));
        }
      }
      for (const event of happened) applyEvent(event);
      if (turn > linkTurn) {
        if (!isLinked) playMeetSound("hold", "mate");
        setLinked(true, turn);
      }
    },
    /** 상대에게 보낼 내 자리 */
    state: (): IMeetState => ({
      v: venueId,
      x: Math.round(me.x),
      g: Math.round(me.ground),
      ...(mySeat ? { s: mySeat.seat.id, slot: mySeat.slot } : {}),
      ...(linkTurn > 0 ? { h: linkTurn } : {}),
    }),
    get isMoving() {
      return me.isWalking;
    },
    /** 상대가 만나기에 들어와 있는지 */
    get isMateLive() {
      return isMateLive;
    },
  };
};

export type TMeetStage = ReturnType<typeof createMeetStage>;

import { springTo, type ISpring } from "@/features/pet/timing";
import type { ISpotAt, IVenue } from "./venues";

/**
 * 만나기의 카메라. 내 캐릭터를 화면에서 읽기 좋은 크기로 담고, 걷는 쪽을 앞서 비추고, 둘이 가까이 서 있으면 조금 다가간다.
 * 그림을 모르고 숫자만 다뤄서 canvas 없이 시험할 수 있다. 안무와 포옹처럼 잠깐 다가가는 것과 사진의 네모는 meetStage가 이 위에 얹는다
 */

export interface IScreenSize {
  width: number;
  height: number;
  /** 위아래에 뜬 버튼 줄이 가리는 높이(CSS px) */
  clear?: { top: number; bottom: number };
}

type TCameraVenue = Pick<IVenue, "isHome" | "span" | "floor" | "scale" | "pace">;

/** 키를 따로 정하지 않은 캐릭터의 발에서 머리끝까지. 캐릭터 좌표다 */
const BODY = 200;
/** 서 있는 캐릭터의 키가 화면 높이에서 차지하는 몫. 바깥은 지붕과 하늘까지 보이게 방보다 덜 당긴다 */
const SHARE = { indoors: 0.24, outdoors: 0.19 };
/** 작은 폰이나 눕힌 폰에서도 표정이 보이는 키(CSS px) */
const MIN_BODY = 120;
/** 태블릿에서 이보다 크게 당기지 않는다 */
const MAX_BODY = 240;
/** 폭이 좁은 폰에서도 가로로 이만큼은 보여서 옆에 무엇이 있는지 안다. 장소 좌표다 */
const MIN_SEEN = { indoors: 310, outdoors: 315 };

/** 바닥의 맨 뒤와 맨 앞에 섰을 때 발이 놓이는 높이를 화면 높이에 견준 값 */
const FEET = { back: 0.65, front: 0.8 };
/** 발과 아래 버튼 줄 사이에 남기는 틈(CSS px) */
const FEET_GAP = 10;

/** 집에서는 방 옆의 마당까지 이만큼 비춘다 */
export const HOME_PAD = 44;

/** 걷는 동안 물러나는 배율과, 상대와 가까이 서 있을 때 다가가는 배율 */
const STROLL_ZOOM = 0.93;
const PAIR_ZOOM = 1.12;
/** 걷기 시작하거나 멈춘 뒤 이만큼(초) 지나야 배율을 바꾼다. 한 걸음씩 옮길 때마다 화면이 들썩이지 않게 한다 */
const SETTLE_SECONDS = 0.45;
/** 걷는 쪽으로 화면 폭의 이만큼을 더 열어 둔다 */
const LEAD = 0.13;

/** 미니게임이나 대화를 하느라 화면이 낮아졌을 때 화면 높이에 담는 그림의 높이. 캐릭터 키에 이름표와 말풍선 자리를 더한 만큼이다 */
const CLOSE_HEIGHT = 300;
/** 그때 발밑에 남기는 바닥 */
const CLOSE_FLOOR = 44;
/** 둘이 한 화면에 담길 때 바깥쪽 몸이 잘리지 않게 남길 폭 */
const PAIR_SIDE = 70;

/** 쓰고 있는 놀 것이 화면 폭의 이만큼보다 멀면 조금 물러나서 함께 담는다 */
const TOY_FAR = 0.35;

const FOLLOW_HZ = 1.6;
/** 앞을 여는 것은 더 느리게 해서, 방향을 바꿀 때 풍경이 걷는 것보다 훨씬 빨리 흐르지 않게 한다 */
const LEAD_HZ = 0.42;
const ZOOM_HZ = 0.5;

/** 목표까지 near 안으로 들어오고 거의 멎었으면 목표에 놓는다. 끝자락이 몇 초씩 남으면 배율이나 세로가 바뀔 때마다 집 안의 배경을 다시 그린다 */
const settleTo = (spring: ISpring, target: number, near: number) => {
  if (Math.abs(spring.p - target) < near && Math.abs(spring.v) < near * 6) Object.assign(spring, { p: target, v: 0 });
};

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const byPlace = <T,>({ isHome }: Pick<IVenue, "isHome">, of: { indoors: T; outdoors: T }) => (isHome ? of.indoors : of.outdoors);

/** 그림이 끝나는 데가 보이지 않는 가장 작은 배율. 집은 방이 화면보다 좁아도 마당을 보여 주면 된다 */
const fillZoomOf = ({ width }: IScreenSize, { isHome, span }: TCameraVenue) => (isHome ? 0 : width / (span[1] - span[0]));

/** 가만히 혼자 서 있을 때의 배율 */
export const restZoomOf = (screen: IScreenSize, venue: TCameraVenue) => {
  const body = clamp(screen.height * byPlace(venue, SHARE), MIN_BODY, MAX_BODY);
  const zoom = body / ((BODY * (venue.scale[0] + venue.scale[1])) / 2);
  return Math.max(Math.min(zoom, screen.width / byPlace(venue, MIN_SEEN)), fillZoomOf(screen, venue));
};

/** 장소의 풍경을 넓게 담는 배율. 사진을 넓게 찍을 때 쓴다 */
export const wideZoomOf = (screen: IScreenSize, venue: TCameraVenue) =>
  venue.isHome ? clamp(screen.height / 800, 0.6, 1.5) : Math.max(clamp(screen.height / 920, 0.5, 1.3), fillZoomOf(screen, venue));

/** 둘이 다정하게 붙어 있을 때와 사진을 가까이 찍을 때의 배율 */
export const tenderZoomOf = (screen: IScreenSize, venue: TCameraVenue) => wideZoomOf(screen, venue) * (venue.isHome ? 1.7 : 2);

/** 화면이 낮아진 동안 두 캐릭터를 당겨 비추는 배율 */
export const closeZoomOf = (screen: IScreenSize, venue: TCameraVenue) => Math.max(clamp(screen.height / CLOSE_HEIGHT, 0.55, venue.isHome ? 1.25 : 1.5), fillZoomOf(screen, venue));

/** ground에 선 발이 놓이는 높이(CSS px) */
export const feetRowOf = ({ height, clear }: IScreenSize, { floor }: TCameraVenue, ground: number) =>
  Math.min(height * (FEET.back + (FEET.front - FEET.back) * clamp((ground - floor.back) / (floor.front - floor.back), 0, 1)), height - (clear?.bottom ?? 0) - FEET_GAP);

/** 카메라가 따라가는 것 */
export interface ICameraSubject {
  me: ISpotAt;
  /** 같은 장소에 있는 상대 */
  mate?: ISpotAt;
  /** 손을 잡아서 늘 둘의 가운데를 비춘다. reach는 손이 닿는 거리다 */
  link?: { reach: number };
  isMateNear: boolean;
  /** 걷는 빠르기(장소 좌표/초). 오른쪽이 양수고 서 있으면 0이다 */
  drift: number;
  isWalking: boolean;
  /** 지금 쓰고 있는 놀 것. 나와 함께 화면에 담는다 */
  toy?: ISpotAt;
}

export interface ICameraPlace {
  venue: TCameraVenue;
  /** 그림이 그려진 세로 범위 */
  frame: { top: number; bottom: number };
}

export const createCamera = (isStill: boolean) => {
  const screen: IScreenSize = { width: 0, height: 0, clear: undefined };
  let isClose = false;
  /** 비추는 가운데의 x, 발을 놓을 자리(ground)와 그 자리가 놓이는 화면 높이(row) */
  const x: ISpring = { p: 0, v: 0 };
  const ground: ISpring = { p: 0, v: 0 };
  const row: ISpring = { p: 0, v: 0 };
  const zoom: ISpring = { p: 1, v: 0 };
  const lead: ISpring = { p: 0, v: 0 };
  /** 걷거나 서 있은 지(초) */
  let steadyFor = 0;
  let wasWalking = false;
  /** SETTLE_SECONDS를 넘긴 걸음만 친다 */
  let isStrolling = false;

  const fits = ({ me, mate }: ICameraSubject, at: number) => !!mate && Math.abs(me.x - mate.x) < screen.width / at - PAIR_SIDE;

  const zoomGoal = (subject: ICameraSubject, { venue }: ICameraPlace) => {
    if (isClose) return closeZoomOf(screen, venue);
    const rest = restZoomOf(screen, venue);
    if (isStill) return rest;
    if (subject.toy && Math.abs(subject.toy.x - subject.me.x) > (screen.width / rest) * TOY_FAR) return Math.max(rest * STROLL_ZOOM, fillZoomOf(screen, venue));
    const isPaired = !isStrolling && subject.isMateNear && fits(subject, rest * PAIR_ZOOM);
    return Math.max(rest * (isStrolling ? STROLL_ZOOM : isPaired ? PAIR_ZOOM : 1), fillZoomOf(screen, venue));
  };

  const focusOf = (subject: ICameraSubject, at: number) => {
    const { me, mate, link, toy, isMateNear, isWalking } = subject;
    const seen = screen.width / at;
    if (toy) return me.x + clamp((toy.x - me.x) / 2, -seen * 0.24, seen * 0.24);
    if (!mate) return me.x;
    if (isClose) return fits(subject, at) ? (me.x + mate.x) / 2 : me.x;
    // 손을 잡고 나만 가운데 두면 앞서 걷는 상대의 머리가 화면 끝에 잘린다. 멀리 떨어진 상대가 오는 동안에는 손이 닿는 거리만큼만 옮긴다.
    if (link) return me.x + clamp((mate.x - me.x) / 2, -link.reach, link.reach);
    return isMateNear && !isWalking && !isStrolling ? (me.x + mate.x) / 2 : me.x;
  };

  /** 비추는 가운데를 그림이 있는 데로 옮긴다 */
  const inside = (middle: number, at: number, { isHome, span: [left, right] }: TCameraVenue) => {
    const pad = isHome ? HOME_PAD : 0;
    const half = screen.width / at / 2;
    return half * 2 >= right - left + pad * 2 ? (left + right) / 2 : clamp(middle, left - pad + half, right + pad - half);
  };

  const goalsOf = (subject: ICameraSubject, place: ICameraPlace) => {
    const at = zoomGoal(subject, place);
    const isPair = isClose && fits(subject, at);
    const stood = isPair ? Math.max(subject.me.ground, subject.mate!.ground) : subject.me.ground;
    return { zoom: at, x: focusOf(subject, at), ground: stood, row: isClose ? screen.height - CLOSE_FLOOR * at : feetRowOf(screen, place.venue, stood) };
  };

  return {
    get zoom() {
      return zoom.p;
    },
    get isClose() {
      return isClose;
    },
    setClose(next: boolean) {
      isClose = next;
    },
    /** 걸음 없이 바로 목표에 놓는다. 장소를 옮겼을 때 쓴다 */
    snap(subject: ICameraSubject, place: ICameraPlace) {
      if (screen.height === 0) return;
      isStrolling = wasWalking = false;
      steadyFor = 0;
      const goals = goalsOf(subject, place);
      Object.assign(zoom, { p: goals.zoom, v: 0 });
      Object.assign(x, { p: inside(goals.x, goals.zoom, place.venue), v: 0 });
      Object.assign(ground, { p: goals.ground, v: 0 });
      Object.assign(row, { p: goals.row, v: 0 });
      Object.assign(lead, { p: 0, v: 0 });
    },
    /** 화면 크기가 바뀌면 왼쪽 위에 보이던 것을 그대로 둔다. 시트가 아래를 덮을 때 장면이 튀지 않고 그 자리에서 새 구도로 미끄러진다 */
    resize({ width, height, clear }: IScreenSize) {
      if (screen.width > 0) x.p += (width - screen.width) / 2 / zoom.p;
      Object.assign(screen, { width, height, clear });
    },
    step(dt: number, subject: ICameraSubject, place: ICameraPlace) {
      if (screen.height === 0 || dt === 0) return;
      const { drift, isWalking } = subject;
      steadyFor = isWalking === wasWalking ? steadyFor + dt : 0;
      wasWalking = isWalking;
      if (steadyFor > SETTLE_SECONDS) isStrolling = isWalking;
      const goals = goalsOf(subject, place);
      springTo(zoom, goals.zoom, isClose ? FOLLOW_HZ : ZOOM_HZ, 1, dt);
      const seen = screen.width / zoom.p;
      // 용수철은 걷는 것을 1 / (π * FOLLOW_HZ)초 늦게 따라가서, 그만큼을 더해야 앞이 열린다.
      const toward = isStill || isClose ? 0 : clamp(drift / place.venue.pace, -1, 1) * LEAD * seen + drift / (Math.PI * FOLLOW_HZ);
      springTo(lead, toward, LEAD_HZ, 1, dt);
      springTo(x, inside(goals.x + lead.p, zoom.p, place.venue), FOLLOW_HZ, 1, dt);
      springTo(ground, goals.ground, FOLLOW_HZ, 1, dt);
      springTo(row, goals.row, FOLLOW_HZ, 1, dt);
      settleTo(zoom, goals.zoom, 0.0008);
      settleTo(ground, goals.ground, 0.1);
      settleTo(row, goals.row, 0.1);
    },
    view({ venue, frame }: ICameraPlace) {
      const width = screen.width / zoom.p;
      const height = screen.height / zoom.p;
      const left = inside(x.p, zoom.p, venue) - width / 2;
      const bottom = Math.min(ground.p + (screen.height - row.p) / zoom.p, frame.bottom);
      return { left, right: left + width, top: bottom - height, bottom };
    },
    get isMoving() {
      return Math.abs(x.v) > 0.5 || Math.abs(ground.v) > 0.5 || Math.abs(row.v) > 0.5 || Math.abs(zoom.v) > 0.002;
    },
  };
};

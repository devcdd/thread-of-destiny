import type { IWeather } from "@/features/map/api";
import type { TPetAction } from "./api";
import { BODY_HALF, createActor, springTo, STROLL_PACE, type ISpring, type IWorld, type TAct, type THolding } from "./actor";
import { FACES } from "./expression";
import { CROWN, GROUND, M } from "./body.js";
import { blanketAt, gripAlphaAt, patHandAt, SLEEP, type TCareRoutine } from "./careRoutines";
import { createCanvasPainter } from "./canvasPainter";
import { frameGapOf } from "./framePace";
import type { ILamp } from "./gpu/light";
import { createHomeLife } from "./homeLife/homeLife";
import { createHomeDoor } from "./meet/homeDoor";
import { createStillKiln } from "./meet/stillKiln";
import { BAKE_RATIO, glow } from "./meet/venuePieces";
import { BLANKET_GRIP, blanketTopOf, type IPainter, type IStageFrame, type IStageInterior, type IView, type TScene } from "./painter";
import type { ICharacterSpec } from "./parts.js";
import { toStage } from "./rig";
import { HOME_ROOM, HOME_WALK, itemsIn, type IFurnishedHome } from "./room/homePlan";
import { createHouseCover, type ICoverSpot } from "./room/houseCover";
import { createRoomPainter } from "./room/roomPainter";
import type { TSound } from "./sound/recipes";
import { createMarks } from "./stageMarks";
import { statureOf } from "./stature";
import { isLampTime, type IBackdrop, type TSky } from "./stageRoom";
import { ease, track } from "./timing";
import { ART_HEIGHT, canvasRatioOf, CENTER_X, followPan, glideAt, isTallFraming, mixShot, panLimitsOf, seenSpanOf, STAGE_FLOOR_END, WALL_REACH, type IShot, type TFraming } from "./stageView";
import { FULL_VIEW_MS } from "./useFullView";

/** 연인 키우기 방을 움직이고 손가락을 받는다. React는 무엇을 보여 줄지만 넘기고 움직임은 모두 여기서 계산한다. 그리는 일은 painter가 맡는다 */

const HOME_GROUND = 296;
/** 의자에 앉았을 때 바닥에서 뜨는 높이 */
const CHAIR_SEAT = 34;
/** 앉은 캐릭터의 엉덩이가 발 디딘 자리에서 떠 있는 높이. 키에 따라 커지니 앉는 면에 맞춰 내려야 한다 */
const SIT_HIP = 40;
/** 침대에 누울 자리. 몸을 이불 뒤로 내려서 턱이 이불 끝에 온다 */
const BED = { x: CENTER_X, ground: 288, lift: -47 };
/** 침대에 서면 발바닥부터 턱까지의 높이. 키가 다르면 그만큼 더 내리거나 덜 내려야 턱이 이불 끝에 온다 */
const BED_CHIN = (GROUND - M.chin) * 0.79;
/** 침대에 앉아서 이불이 허리까지 오는 높이 */
const BED_SIT = -34;
const BED_WAIST = 72;
/** 침대로 뛰어오를 때와 바닥으로 뛰어내릴 때 떠오르는 높이 */
const BED_LEAP = 58;
const BED_DOWN = 34;
/** 바닥에 앉았을 때의 높이. 러그에 앉을 때처럼 엉덩이가 바닥에 닿게 내린다 */
const FLOOR_SEAT = -9;
/** 기다리면서 한 번에 앉아 있는 시간(초). 다 앉으면 일어나 두리번거리다 다시 앉는다 */
const WAIT_SECONDS = 14;

/** 그리는 쪽을 바꿨을 때 새 canvas가 앞의 canvas를 다 덮을 때까지 기다리는 시간 */
const COVER_MS = 400;

/** 다음 장면을 굽는 동안 앞 장면을 덮어 두는 가장 긴 시간(초) */
const HOLD_SECONDS = 1.6;

const ACT_OF: Record<TPetAction, TAct> = {
  feed: "eat",
  snack: "eat",
  sleep: "sleep",
  walk: "stroll",
  hug: "hug",
  pat: "pat",
  sing: "listen",
  love: "love",
};

/** 돌보기가 끝나면 이어서 하는 짧은 여운. 돌보기마다 달라야 무엇을 해 줬는지 남는다 */
const AFTER: Partial<Record<TPetAction, TCareRoutine | "yawn" | "wave" | "dance">> = { feed: "full", snack: "savor", sleep: "yawn", walk: "wave", sing: "dance", love: "shy", pat: "bask" };

export interface IStageInput {
  /** 아직 성별을 고르지 않아 캐릭터가 없으면 비운다 */
  spec?: ICharacterSpec;
  home: IFurnishedHome;
  scene: TScene;
  weather?: IWeather | null;
  reaction?: { action: TPetAction; key: number; ms: number };
  /** 산책할 때 옆에서 같이 걷는 캐릭터 */
  mate?: ICharacterSpec;
  stats: { fullness: number; energy: number; happiness: number };
  /** 꾸미는 동안처럼 돌아다니지 않고 앞을 보고 서 있게 한다 */
  staysPut: boolean;
  /** 돌아다니지 않고 바닥에 앉아 기다리게 한다 */
  isWaiting: boolean;
  /** 지금 떠 있는 말풍선. 바뀌면 입을 움직인다 */
  line?: string;
}

export interface IStageAnchor {
  x: number;
  /** 몸에서 가장 높은 곳과 가장 낮은 곳 */
  top: number;
  bottom: number;
  /** 들려 있거나 날고 있다. 머리 위에 자리가 없으면 이름표를 발밑에 둔다 */
  isUp: boolean;
  zoom: number;
}

export interface IStageEvents {
  onTap: () => void;
  /** 머리를 문질러 쓰다듬었을 때 */
  onRub: () => void;
  onSay: (line: string) => void;
  onHaptic: IWorld["haptic"];
  /** 씹거나 이불을 끄는 것처럼 동작이 닿는 때에 나는 소리 */
  onSound?: (sound: TSound, options?: { loudness?: number; step?: number }) => void;
  /** 이름표와 말풍선을 띄울 자리. canvas 왼쪽 위에서 잰 화면 좌표다 */
  onAnchor: (anchor: IStageAnchor) => void;
  /** 구경하는 동안 캐릭터가 아닌 데를 두 번 쳤을 때 */
  onDoubleTap?: () => void;
}

/** 쓰다듬는 손의 크기와, 높은 모자에서도 손이 이보다 위로 올라가지 않는 높이 */
const HAND_SCALE = 1.25;
/** 쓰다듬는 손의 소매 끝이 머리 가운데에서 벗어나는 거리(그림판 단위) */
const SLEEVE_END = 68;
const HAND_TOP = -8;
/** 모자를 안 쓴 머리의 맨 위. 이름표가 정수리에 붙지 않게 조금 띄운 값이다 */
const BARE_CROWN = 6;

/** canvas 위에 떠서 방을 가리는 버튼 묶음(px). bottom은 아래 묶음의 높이고 side는 양옆 버튼이 화면 끝에서 차지하는 폭이다 */
export interface IStageCover {
  bottom: number;
  side: number;
  /** 오른쪽 줄의 아래 끝. 위에서 잰다 */
  sideEnd: number;
}
export const NO_COVER: IStageCover = { bottom: 0, side: 0, sideEnd: 0 };
/** 카메라가 걷는 캐릭터를 따라잡는 빠르기. 가까이 볼 때보다 빨라야 캐릭터가 화면 끝까지 앞서 가지 않는다 */
const FOLLOW_HZ = 1.1;
/** 걷는 쪽으로 이만큼(초) 앞을 비춘다. 용수철은 움직이는 것을 이 시간만큼 뒤처져 따라가서, 그대로 두면 걷는 동안 버튼에 가린다 */
const FOLLOW_LEAD = 1 / (Math.PI * FOLLOW_HZ);
/** 앞을 비출 때 보는 걷는 빠르기의 상한. 던지거나 자리를 옮긴 것까지 따라 튀지 않게 한다 */
const LEAD_PACE = 140;
/** 이보다 많이(px) 움직이면 누르기가 아니라 끌기다 */
const DRAG_SLOP = 8;
/** 끌어서 민 자리에 적어도 이만큼(초) 머문다. 캐릭터는 쉬다가 몇 초마다 걸어서, 걷기 시작하자마자 따라가면 둘러볼 틈이 없다 */
const LOOK_SECONDS = 4;
/** 밀던 손을 떼면 방이 미끄러지다 멎는 빠르기 */
const SLIDE_DRAG = 6;
/** 두 번 치기로 보는 간격(ms)과 거리(px) */
const TWICE_MS = 320;
const TWICE_REACH = 44;
/** 방 전체를 볼 때 집 둘레는 구도보다 이만큼 빨리 나타나고 사라진다. 그려 둔 벽의 끝이 드러나기 전에 덮는다 */
const COVER_LEAD = 1.7;
/** 구도를 옮기는 동안 한 프레임에 나아가는 시간의 상한 */
const GLIDE_STEP_MS = 40;
/** 구경할 때 방의 양 끝에서 이만큼 안쪽까지만 걷는다 */
const CLOSE_MARGIN = 46;
/** 산책할 때 둘이 화면 가운데에서 떨어져 걷는 거리 */
const STROLL_HALF = 33;
/** 창에서 이만큼 떨어지면 벽과 바닥이 가장 어둡다. 방의 폭에 맞추면 창 가까이까지 밝아져서 정해 둔다 */
const DIM_AT = 420;

/** 문 옆 벽등의 불빛. 쉴 때 화면까지는 닿지 않는 크기다 */
const DOOR_LAMP = { r: 46, tint: "255, 206, 136", color: [1, 0.65, 0.28] } as const;

/** 그릇째 들고 먹는 음식. 베어 문 자국을 내면 그릇이 깨져 보인다 */
export const IN_BOWL = new Set(["ricebowl", "noodles", "pudding"]);

const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;

const LIFT_LINES = ["으아아, 높다!", "둥실둥실~", "어어, 발이 안 닿아!", "나 날고 있어?"];
const THROW_LINES = ["우와아아앙!", "나 날아간다~!", "꺄아아!"];
const PULL_LINES = ["아야야, 늘어나!", "볼은 안 돼애~", "쭈우욱…", "간지러워!"];

const lookKeyOf = ({ hair, back, hat, top, bottom, shoes, left, right, both, skin, glasses }: ICharacterSpec) => JSON.stringify([hair, back, hat, top, bottom, shoes, left, right, both, skin, glasses]);

export const EMPTY_HANDS = { left: undefined, right: undefined, both: undefined };
export const holdingOf = ({ left, right, both }: ICharacterSpec): THolding => (both ? "both" : left && right ? "each" : left ? "left" : right ? "right" : "none");

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** outside는 방 전체를 볼 때 집 둘레를 그려 방 위에 덮는 canvas다. 없으면 벽과 바닥이 그대로 이어진다 */
export const createPetStage = (canvas: HTMLCanvasElement, events: IStageEvents, isStill: boolean, outside?: HTMLCanvasElement) => {
  const canvasPainter = createCanvasPainter(canvas);
  let painter: IPainter = canvasPainter;
  /** 뒤에서 그림을 준비하는 다음 painter. 다 되면 갈아 끼우고 onReady를 부른다 */
  let coming: { painter: IPainter; onReady: () => void } | undefined;
  /** 빠뜨린 그림이 있어서 바로 다음 프레임에 이어서 준비해야 한다 */
  let isUnfinished = false;
  const house = createRoomPainter(HOME_ROOM, { floorEnd: STAGE_FLOOR_END, cordsTo: -WALL_REACH, dimAt: DIM_AT });
  const room = house.shell;
  let door = createHomeDoor(HOME_ROOM.door.x, undefined);
  /** canvas 2D로 그릴 문을 굽는 곳 */
  const kiln = createStillKiln();
  /** 외형과 상점에서는 입혀 본 옷이 다 보여야 해서, 캐릭터보다 앞에 놓은 가구도 뒤에 그린다 */
  const depthOf = (ground: number) => (input?.staysPut ? Math.min(ground, actor.ground) : ground);
  const interior: IStageInterior = {
    drawBack(ctx, isLove) {
      house.drawBack(ctx, isLove);
      door.draw(ctx, kiln);
    },
    drawables: () => house.drawables().map(each => ({ ...each, ground: depthOf(each.ground) })),
    drawCeiling: house.drawCeiling,
    drawLights(ctx, dark) {
      house.drawLights(ctx, dark);
      if (!door.isLampOn) return;
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      glow(ctx, door.glowAt.x, door.glowAt.y, DOOR_LAMP.r * 1.3, DOOR_LAMP.tint, 0.9);
      ctx.restore();
    },
  };
  const houseCover = outside && createHouseCover(outside);
  const marks = createMarks();
  const actor = createActor({ x: CENTER_X, ground: HOME_GROUND });
  const mate = createActor({ x: CENTER_X + STROLL_HALF, ground: HOME_GROUND, phase: 2.2 });
  actor.setStill(isStill);
  mate.setStill(isStill);

  let view: IView = { width: 0, height: 0, ratio: 1, originX: 0, originY: 0 };
  /** canvas의 CSS 크기와 기기 화소 배율 */
  const css = { width: 0, height: 0, ratio: 1 };
  let backdrop: IBackdrop | undefined;
  /** 지금 보이는 구도와 옮겨 갈 구도. 구도 종류가 바뀌는 동안만 둘이 다르다 */
  let wholeSpot: ICoverSpot | undefined;
  let shot: IShot = { zoom: 1, top: 0 };
  let nextShot = shot;
  /** t는 옮기기 시작해서 지난 비율이다. 아직 첫 프레임을 그리지 않았으면 undefined다 */
  let glide: { from: IShot; fromPan: number; fromCovered: number; t?: number } | undefined;
  let framing: TFraming = "home";
  let cover = NO_COVER;
  const isTall = () => isTallFraming(framing);
  /** 지금 차림의 머리 맨 위(그림 좌표) */
  let crown = BARE_CROWN;
  /** 캐릭터를 따라 카메라를 옆으로 민 거리와 그 한계 */
  const pan: ISpring = { p: 0, v: 0 };
  let panLimits = { left: 0, right: 0 };
  /** 손가락으로 밀어 둔 자리에 머무는 중이면 더 머물 시간(초). 이 시간이 지나고 캐릭터가 걸으면 다시 따라간다 */
  let stay: number | undefined;
  /** 집 둘레가 방 둘레를 덮은 정도(0~1) */
  let houseShown = 0;
  /** 카메라를 밀지 않고 캐릭터가 화면 가운데에서 벗어나도 되는 거리 */
  let standReach = 0;
  let input: IStageInput | undefined;
  let scene: TScene = "room";
  let time = 0;
  let strolled = 0;
  let before: { x: number; ground: number } | undefined;
  /** 침대가 아래에서 올라온 정도 */
  const bed: ISpring = { p: 0, v: 0 };
  const darkness: ISpring = { p: 0, v: 0 };
  /** 장면이 바뀔 때 앞 장면을 동그랗게 걷어 낸다 */
  let iris: IStageFrame["iris"];
  /** 앞 장면을 걷지 않고 기다린 시간(초) */
  let covered = 0;
  let frameId = 0;
  let lastAt = 0;
  let isRunning = false;
  let snore = 0;
  /** 돌보기 전에 입고 있던 차림. 잠옷은 침대로 뛰어오르는 사이에 갈아입고, 뛰어내리면서 도로 입는다 */
  let worn: ICharacterSpec | undefined;
  let pulledAt = -10;
  let reactedAt = 0;

  /** 창이 방을 덮었는지. 덮은 동안에는 새로 일을 벌이지 않는다 */
  let isBehind = false;
  const life = createHomeLife(house, { ...HOME_ROOM, weather: () => input?.weather?.kind });
  const world: IWorld = {
    left: 60,
    right: 300,
    back: 264,
    front: 312,
    top: 40,
    scaleAt: ground => 0.83 * (0.9 + (0.1 * (ground - 264)) / 48),
    emit: marks.emit,
    say: events.onSay,
    haptic: events.onHaptic,
    life: { next: (me, here) => (isBehind ? { side: 1, rest: 1 } : life.next(me, here)) },
    hasMusic: false,
    random: Math.random,
  };

  const paintRoom = (isAnimated: boolean) => {
    if (!input || view.width === 0) return;
    // 재우면 창밖도 밤이 된다.
    const sky: TSky | null | undefined = scene === "night" ? { kind: input.weather?.kind ?? "clear", night: true } : input.weather;
    if (door.isLampOn !== isLampTime(sky)) door = createHomeDoor(HOME_ROOM.door.x, sky);
    house.resize(backdrop!.ratio, backdrop!.box);
    kiln.setRatio(Math.min(backdrop!.ratio, BAKE_RATIO));
    house.set({ look: input.home, items: itemsIn(input.home) }, sky, isAnimated);
  };

  const frame = () => {
    const width = css.width / shot.zoom;
    const ratio = css.ratio * shot.zoom;
    // 화소에 맞춰 밀어야 그려 둔 뒤쪽 장면을 옮겨 쓸 때 흐려지지 않는다.
    const panned = Math.round(pan.p * ratio) / ratio;
    view = { width, height: css.height / shot.zoom, ratio, originX: width / 2 - CENTER_X - panned, originY: shot.top / shot.zoom };
  };

  const clampPan = (p: number) => clamp(p, panLimits.left, panLimits.right);

  /** 캐릭터가 x에 있을 때 카메라를 둘 자리 */
  const panGoal = (x = actor.place.x) => {
    if (isAway()) return 0;
    const dx = x - CENTER_X;
    return clampPan(framing === "home" ? followPan(dx, standReach) : dx);
  };

  /** 걷고 있으면 걷는 쪽을 앞서 비춘다 */
  const aheadOf = (fromX: number, dt: number) => (framing === "close" ? 0 : clamp((actor.place.x - fromX) / dt, -LEAD_PACE, LEAD_PACE) * FOLLOW_LEAD);

  /** 캐릭터가 걷는 범위와 들린 몸이 갈 수 있는 끝을 구도에 맞춘다 */
  const fitWorld = () => {
    const seen = css.width / nextShot.zoom / 2;
    const floorEnd = framing === "whole" ? HOME_ROOM.edge : isTall() ? (css.height - cover.bottom - nextShot.top) / nextShot.zoom : ART_HEIGHT;
    // 카메라를 끝까지 밀고도 버튼에 가리지 않는 데까지 간다. 움직임을 줄이면 카메라가 따라가지 않아서 지금 보이는 데서만 걷는다.
    const from = isStill ? { left: pan.p, right: pan.p } : panLimits;
    const reach = framing === "close" ? seen - CLOSE_MARGIN : standReach;
    let [left, right] = [CENTER_X + from.left - reach, CENTER_X + from.right + reach];
    // 구경할 때는 버튼이 없어서 방 끝 가까이까지 간다.
    if (framing === "whole" || (framing === "close" && !isStill)) [left, right] = [HOME_ROOM.left + CLOSE_MARGIN, HOME_ROOM.right - CLOSE_MARGIN];
    // 문 앞에 있다가 외형으로 들어오면 가운데까지 걸어온다. 가운데(CENTER_X)를 두 끝의 중간으로 찾으니 양옆을 같이 넓힌다.
    const far = Math.max(standReach, Math.abs(actor.place.x - CENTER_X));
    const isFitting = framing === "fitting";
    Object.assign(world, {
      left: isFitting ? CENTER_X - far : Math.max(HOME_WALK.left, left),
      right: isFitting ? CENTER_X + far : Math.min(HOME_WALK.right, right),
      front: 312 + (floorEnd - ART_HEIGHT) * 0.55,
      // 지붕과 마당은 방 위에 덮는 그림이라 들린 몸이 그 밑으로 들어가지 않게 한다.
      top: framing === "whole" ? HOME_ROOM.ceiling + 85 : 85 - nextShot.top / nextShot.zoom,
      floor: framing === "whole" || cover.bottom > 0 ? floorEnd : undefined,
    });
  };

  /** 카메라를 캐릭터에게 바로 옮긴다 */
  const lookAtActor = (x?: number) => {
    stay = undefined;
    Object.assign(pan, { p: panGoal(x), v: 0 });
    fitWorld();
  };

  /** 구도 종류가 바뀔 때는 구도를 부드럽게 옮기고, 화면 크기만 바뀌면 바로 맞춘다 */
  const resize = (width: number, height: number, target: IShot, nextFraming: TFraming, nextCover: IStageCover = NO_COVER) => {
    if (width === 0 || height === 0) return;
    const ratio = canvasRatioOf(width, height, window.devicePixelRatio);
    const isSameCanvas = css.width === width && css.height === height && css.ratio === ratio;
    const isSameCover = cover.bottom === nextCover.bottom && cover.side === nextCover.side;
    if (isSameCanvas && nextShot.zoom === target.zoom && nextShot.top === target.top && framing === nextFraming && isSameCover) return;
    // 패널이 붙은 방끼리는 canvas 높이가 바로 바뀌어서, 구도만 미끄러지면 캐릭터가 패널 밑으로 꺼졌다 올라온다.
    const isToggled = framing !== nextFraming && (isTall() || isTallFraming(nextFraming));
    // 아래 버튼 묶음을 펼치거나 접으면 방이 그만큼 비켜선다. 한 번에 옮기면 캐릭터가 튄다.
    const isRaised = isSameCanvas && framing === "home" && nextFraming === "home" && cover.bottom > 0 && cover.bottom !== nextCover.bottom;
    if (framing !== nextFraming) stay = undefined;
    Object.assign(css, { width, height, ratio });
    nextShot = target;
    framing = nextFraming;
    cover = nextCover;
    const seen = width / target.zoom / 2;
    // 양옆에 뜬 버튼에 몸이 가리지 않는 데까지만 걷는다. 패널이 붙은 방은 카메라가 따라가지 않아서 가운데에서 양옆으로 같은 만큼만 간다.
    standReach = Math.min(seen - Math.max(60, cover.side / target.zoom + BODY_HALF), isTall() ? 300 : CENTER_X - HOME_WALK.left);
    panLimits = panLimitsOf(width, target.zoom, HOME_ROOM);
    if ((isToggled || isRaised) && input && !isStill) glide = { from: shot, fromPan: pan.p, fromCovered: houseShown };
    else if (!glide) {
      shot = target;
      pan.p = stay === undefined ? panGoal() : clampPan(pan.p);
      houseShown = framing === "whole" ? 1 : 0;
    }
    const shots = glide ? [glide.from, target] : [target];
    // 방이 화면에 다 들어오면 카메라가 CENTER_X가 아니라 방 한가운데를 비춘다.
    const sides = shots.map(({ zoom }) => seenSpanOf(width, zoom, HOME_ROOM));
    backdrop = {
      ratio: ratio * Math.max(...shots.map(({ zoom }) => zoom)),
      box: {
        left: Math.min(...sides.map(({ left }) => left)),
        right: Math.max(...sides.map(({ right }) => right)),
        top: -Math.min(WALL_REACH, Math.max(...shots.map(({ zoom, top }) => top / zoom))),
        bottom: Math.min(STAGE_FLOOR_END, Math.max(ART_HEIGHT, ...shots.map(({ zoom, top }) => Math.ceil((height - top) / zoom)))),
      },
    };
    if (!isSameCanvas) {
      for (const each of [painter, coming?.painter]) each?.resize(Math.round(width * ratio), Math.round(height * ratio));
      iris = undefined;
    }
    fitWorld();
    actor.keepInside(world, !!glide);
    frame();
    if (input) {
      paintRoom(false);
      draw();
      drawHouse(0);
      wake();
    }
  };

  const takeSnapshot = () => {
    if (isStill || view.width === 0 || !input) return;
    painter.keepScene();
    iris = { t: 0, ...toStage(actor.place, 100, 100) };
    isUnfinished = true;
    covered = 0;
  };

  const isAway = () => scene === "park" || scene === "stage";

  const enter = (next: TScene) => {
    if (next === scene) return;
    const wasAway = isAway();
    const isSwap = next === "park" || next === "stage" || wasAway;
    if (isSwap) {
      takeSnapshot();
      // 장소와 구도가 같이 바뀌면 앞 장면에 가려진 동안 구도를 다 옮겨 둔다.
      if (glide) {
        shot = nextShot;
        houseShown = framing === "whole" ? 1 : 0;
        glide = undefined;
      }
      stay = undefined;
    }
    if (!wasAway && (next === "park" || next === "stage")) before = { x: Math.min(world.right, Math.max(world.left, actor.place.x)), ground: actor.ground };
    scene = next;
    // 장소가 바뀌면 캐릭터도 다른 자리에 서니, 앞 장면이 걷히기 전에 카메라를 그 자리로 옮겨 둔다.
    if (isSwap) {
      const moved = panGoal(before?.x) - pan.p;
      Object.assign(pan, { p: pan.p + moved, v: 0 });
      if (iris) iris.x += moved;
    }
    if (wasAway && before) {
      actor.settle(world);
      actor.moveTo(before.x, before.ground);
      before = undefined;
      actor.keepInside(world, false);
    }
  };

  /** 침대에 앉았을 때(0)부터 누웠을 때(1)까지 몸이 뜬 높이. 키가 달라도 앉으면 허리가, 누우면 턱이 이불 끝에 온다 */
  const bedLift = (lying: number) => {
    const [sitting, laid] = [BED_SIT + BED_WAIST * (1 - actor.stature), BED.lift + BED_CHIN * (1 - actor.stature)];
    return sitting + (laid - sitting) * lying;
  };
  const blanketNow = () => (isStill ? 1 : blanketAt(actor.actTime, actor.actLeft));
  /** 재우는 동안 몸을 옮긴다. 침대로 뛰어올라 앉았다가 눕고, 깨면 일어나 앉았다가 뛰어내린다 */
  const stepSleep = (dt: number) => {
    if (actor.act !== "sleep" || isStill) return;
    const [t, left] = [actor.actTime, actor.actLeft];
    if (t >= SLEEP.jump && t - dt < SLEEP.jump) actor.jumpTo({ ...BED, lift: bedLift(0) }, BED_LEAP, SLEEP.land - SLEEP.jump);
    else if (left <= SLEEP.hop && left + dt > SLEEP.hop) actor.jumpTo({ x: BED.x, ground: HOME_GROUND, lift: 0 }, BED_DOWN, SLEEP.hop - 0.06);
    else if (t > SLEEP.land + 0.04 && left > SLEEP.hop) actor.moveTo(BED.x, BED.ground, bedLift(track(t, [[SLEEP.lay, 0], [SLEEP.laid, 1]]) * ease((left - SLEEP.hop - 0.08) / 0.36)));
  };
  /** 뛰는 몸이 가장 높이 뜬 때를 지나 이불 뒤로 들어가 있는지 */
  const isInBed = () => isStill || (actor.actTime > (SLEEP.jump + SLEEP.land) / 2 && actor.actLeft > SLEEP.hop * 0.62);

  /** 산책하는 동안 둘이 손을 잡는다 */
  const holdHands = () => {
    const scale = world.scaleAt(HOME_GROUND);
    actor.setLink(1, false, (STROLL_HALF * 2) / (scale * actor.stature), mate.stature / actor.stature);
    mate.setLink(-1, false, (STROLL_HALF * 2) / (scale * mate.stature), actor.stature / mate.stature);
  };

  const react = (reaction: NonNullable<IStageInput["reaction"]>, isRepeat: boolean) => {
    const seconds = reaction.ms / 1000;
    const act = ACT_OF[reaction.action];
    reactedAt = time;
    // 손가락으로 머리를 문지르는 중이면 그 손가락이 쓰다듬는 손이라서 따로 손을 그리지 않는다.
    if (act === "pat" && actor.isGrabbed) return;
    if (isRepeat && actor.act === act && actor.mode === "free") {
      actor.extend(seconds);
      actor.jolt(-1.6);
      return;
    }
    actor.settle(world);
    actor.setLink(0);
    if (act === "stroll") {
      const hasMate = !!input?.mate;
      if (hasMate) holdHands();
      actor.moveTo(CENTER_X - (hasMate ? STROLL_HALF : 0), HOME_GROUND);
      mate.settle(world);
      mate.moveTo(CENTER_X + STROLL_HALF, HOME_GROUND - 6);
      mate.begin("stroll", seconds + 1);
      strolled = 0;
    } else if (act === "listen") actor.moveTo(CENTER_X, HOME_GROUND, CHAIR_SEAT - SIT_HIP * actor.stature);
    if (act === "stroll") actor.begin(act, seconds);
    else actor.care(act as TCareRoutine, seconds, { food: input?.spec?.right?.[0], isSnack: reaction.action === "snack", edge: () => ({ x: CENTER_X, y: blanketTopOf(blanketNow()), half: BLANKET_GRIP * actor.stature }), isStill, sound: events.onSound });
    if (act === "sleep") {
      snore = 0.5;
      if (isStill) actor.moveTo(BED.x, BED.ground, bedLift(1));
    }
    // 딴 데를 보고 있었어도 돌보는 모습은 보여야 한다.
    stay = undefined;
    if (isStill) lookAtActor(act === "sleep" ? CENTER_X : undefined);
  };

  const set = (next: IStageInput) => {
    const previous = input;
    input = next;
    if (next.line && next.line !== previous?.line) actor.speak(next.line);
    if (!next.reaction) worn = next.spec;
    actor.setMind({ ...next.stats, staysPut: next.staysPut, isDown: !!next.spec?.collapsed && !next.reaction });
    // 음식은 안무가 쥐여 줘서 두 손이 비어 있는 것으로 본다.
    const isFed = next.reaction?.action === "feed" || next.reaction?.action === "snack";
    actor.setHolding(next.spec && !isFed ? holdingOf(next.spec) : "none");
    actor.setStature(statureOf(next.spec?.height));
    mate.setStature(statureOf(next.mate?.height));
    enter(next.reaction || !previous ? next.scene : "room");
    paintRoom(!!previous && !isStill);
    // 쓰던 가구를 치우거나 옮기면 빈 데에 앉아 있거나 허공에 손을 대고 있는다.
    if (life.checkLost() && !next.reaction && !next.staysPut) actor.settle(world);
    if (next.reaction && next.reaction.key !== previous?.reaction?.key) react(next.reaction, previous?.reaction?.action === next.reaction.action);
    else if (!next.reaction && previous?.reaction) {
      const { action, ms } = previous.reaction;
      // 서버가 거절해서 도중에 끊긴 돌보기에는 좋아하지 않는다.
      const isDone = time - reactedAt > ms / 1000 - 0.4;
      if (!actor.isGrabbed && actor.mode === "free") {
        actor.settle(world);
        actor.setLink(0);
        if (action !== "pat") actor.popItem();
        const after = isDone ? AFTER[action] : undefined;
        if (after === "yawn" || after === "wave") actor.begin(after);
        // 노래가 끝난 뒤에도 흥이 남아 잠깐 흔든다.
        else if (after === "dance") actor.begin(after, 1.9);
        else if (after) actor.care(after, undefined, { sound: events.onSound });
      } else if (actor.mode === "pinched") actor.dropAct();
    } else if (!next.reaction && next.spec && next.staysPut && !next.spec.collapsed && actor.mode === "free") {
      // 구석에 서 있으면 입혀 본 옷이 모서리 버튼에 가려서, 꾸미기 시작하면 다음 한가한 때를 기다리지 않고 가운데로 온다.
      const isNewLook = !!previous?.spec && lookKeyOf(previous.spec) !== lookKeyOf(next.spec);
      // 걸어오는 사이에 돌보기로 돌아갔으면 보여 주지 않는다.
      const show = () => void (isNewLook && input?.staysPut && actor.begin("show"));
      // 가구를 쓰러 가거나 쓰던 중이면 그만둔다. 그대로 두면 꾸미는 화면에서 책을 읽거나 의자로 걸어간다.
      if (!previous?.staysPut) actor.quitErrand();
      if (isNewLook || !previous?.staysPut) {
        if (isStill || !actor.walkToMiddle(world, show)) show();
      }
    }
    if (!previous) {
      // 첫 화면은 다음 프레임을 기다리지 않고 바로 그려서 빈 방이 번쩍이지 않게 한다.
      darkness.p = darknessGoal();
      draw();
    }
    wake();
  };

  /** 방 전체를 보거나 그 구도로 드나드는 동안 집 둘레를 덮는다 */
  const drawHouse = (dt: number) => {
    if (!houseCover || !input) return;
    const spotOf = ({ zoom, top }: IShot, p: number) => ({ zoom, x: css.width / 2 - (CENTER_X + p) * zoom, y: top });
    if (framing === "whole") wholeSpot = spotOf(nextShot, panGoal());
    const alpha = isAway() || !wholeSpot ? 0 : houseShown;
    // 산책에서 돌아올 때는 앞 장면이 동그랗게 걷히는 만큼만 덮는다. 반지름은 painter가 걷어 내는 것과 같다.
    const hole = iris && { x: (iris.x + view.originX) * shot.zoom, y: (iris.y + view.originY) * shot.zoom, radius: iris.t * iris.t * (3 - 2 * iris.t) * Math.hypot(css.width, css.height) };
    const now = { zoom: shot.zoom, x: view.originX * shot.zoom, y: shot.top };
    houseCover.show({ look: input.home, sky: input.weather, whole: wholeSpot ?? now, now, width: css.width, height: css.height, ratio: css.ratio, alpha, hole, dt });
  };

  /** 돌보기가 아니라 혼자서 가구를 쓰거나 책을 읽는 중인지 */
  const isOnErrand = () => !input?.reaction && !!actor.show && (actor.act === "perform" || actor.act === "sit");

  /** 화면에 보일 차림. 돌보는 음식은 안무가 쥐여 주니 손을 비우고, 몸에 일어난 일은 얼굴에 드러낸다 */
  const dressed = (spec: ICharacterSpec): ICharacterSpec => {
    const action = input?.reaction?.action;
    const isPlaying = actor.mode !== "free" || !!actor.face;
    let shown: ICharacterSpec = spec.collapsed && (isPlaying ? actor.mode !== "pinched" : false) ? { ...spec, collapsed: false } : spec;
    if (action === "feed" || action === "snack") shown = { ...shown, ...EMPTY_HANDS };
    // 물뿌리개나 책을 쥐는 동안에는 들고 있던 것을 내려놓는다.
    if (isOnErrand()) shown = { ...shown, ...EMPTY_HANDS };
    // 이불 속에서까지 물건을 들고 있지 않는다.
    if (action === "sleep") shown = { ...(worn && actor.act === "sleep" && !isInBed() ? { ...worn, collapsed: false } : shown), ...EMPTY_HANDS };
    const face = input?.reaction ? (actor.mode === "free" ? actor.show?.shown.face : undefined) : actor.face;
    return actor.wear(face ? { ...shown, ...FACES[face] } : shown, face);
  };

  const takeOver = ({ painter: next, onReady }: NonNullable<typeof coming>) => {
    coming = undefined;
    painter = next;
    house.setBaked(false);
    kiln.release();
    // 안 쓰는 canvas가 화면 크기만 한 메모리를 쥐고 있지 않게 줄인다. 새 그림이 서서히 덮는 동안은 앞의 그림을 남겨 둔다.
    setTimeout(() => painter === next && canvasPainter.resize(1, 1), COVER_MS);
    onReady();
  };

  const doorLamps = (): ILamp[] => {
    const { x, y } = door.glowAt;
    // 셰이더가 셀 수 있는 조명이 몇 개뿐이라 문이 화면에 들어왔을 때만 켠다.
    if (!door.isLampOn || x - DOOR_LAMP.r * 2 > view.width - view.originX) return [];
    return [{ x, y, r: DOOR_LAMP.r, color: [...DOOR_LAMP.color], strength: 0.3 + Math.min(darkness.p, 0.34) * 2.4 }];
  };

  let patFrom: -1 | 1 | undefined;
  /** 쓰다듬는 손을 정수리나 쓰고 있는 모자 위에 얹는다 */
  const handOf = (): IStageFrame["hand"] => {
    const { place, pose } = actor;
    // 소매가 오른쪽 버튼 줄에 가리는 자리에서는 반대쪽에서 쓰다듬는다. 도중에 카메라가 따라와도 손을 바꾸지 않는다.
    patFrom ??= place.x + SLEEVE_END * place.scale + view.originX > view.width - cover.side / shot.zoom ? -1 : 1;
    const { out, y, angle, alpha } = patHandAt(actor.actTime, actor.actLeft, patFrom);
    const at = toStage(place, 100 + out + pose.headX, Math.max(HAND_TOP, Math.min(CROWN - 3, crown + 3)) + y + pose.headY);
    return { ...at, angle: angle + place.angle, alpha, scale: place.scale * HAND_SCALE, from: patFrom };
  };

  const draw = () => {
    if (!input || view.width === 0) return;
    const spec = input.spec && { ...dressed(input.spec), name: "" };
    const isPatted = actor.act === "pat" && actor.mode === "free";
    if (!isPatted) patFrom = undefined;
    const next: IStageFrame = {
      view,
      scene,
      home: input.home,
      room,
      marks,
      actor,
      spec,
      mate,
      mateSpec: input.mate && { ...input.mate, ...EMPTY_HANDS, eyes: "smile", mouth: "open", name: "" },
      time,
      strolled,
      bed: bed.p,
      tucked: actor.act === "sleep" ? { isIn: isInBed(), blanket: blanketNow(), grip: isStill ? 0 : gripAlphaAt(actor.actTime) } : { isIn: false, blanket: 0, grip: 0 },
      hand: isPatted ? handOf() : undefined,
      darkness: darkness.p,
      snore: sleepLeftOf() > SLEEP.wake ? snore : 0,
      isGliding: !!glide,
      isStill,
      isRoaming: true,
      iris,
      placed: house.placedOnGpu(true).map(each => ({ ...each, ground: depthOf(each.ground) })),
      extras: door.extras,
      lamps: doorLamps(),
      interior,
    };
    isUnfinished = !painter.draw(next);
    // 앞 장면을 걷어 내는 중에 바꾸면 걷던 것이 툭 끊긴다.
    if (coming && !iris && coming.painter.draw(next)) takeOver(coming);
    if (spec) crown = Math.min(BARE_CROWN, painter.figureOf(spec).crown);
    // 이름표는 몸에서 가장 높은 곳 위에 둔다. 거꾸로 들려도 발에 가리지 않는다.
    const edges = [
      [100, crown],
      [100, 214],
      [78, 38],
      [122, 38],
    ].map(([x, y]) => toStage(actor.place, x!, y!));
    const high = edges.reduce((best, p) => (p.y < best.y ? p : best));
    const low = Math.max(...edges.map(p => p.y));
    const isLying = !!spec?.collapsed;
    // 쓰다듬는 손이 머리 위에 얹혀 있는 동안에는 말풍선이 손을 가리지 않게 올린다.
    const handRise = isPatted ? 30 * Math.min(1, actor.actTime / 0.16) * Math.min(1, Math.max(0, actor.actLeft) / 0.25) : 0;
    const middle = toStage(actor.place, 100, 110).x;
    events.onAnchor({
      x: (middle + (high.x - middle) * 0.5 + view.originX) * shot.zoom,
      top: ((isLying ? toStage(actor.place, 100, 150).y : high.y) + view.originY - 4 - handRise) * shot.zoom,
      bottom: (low + view.originY + 4) * shot.zoom,
      isUp: (actor.mode === "held" || actor.mode === "air") && actor.lift > 30,
      zoom: shot.zoom,
    });
  };

  let nextWait: "sit" | "look" = "sit";
  /** 기다리는 동안 할 일을 이어 준다. 들었다 놓거나 바닥을 눌러 부른 뒤에도 다시 앉는다. 음악을 틀면 평소처럼 춤춘다 */
  const waitOnFloor = () => {
    if (!input?.isWaiting || isStill || input.reaction || scene !== "room" || world.hasMusic) return;
    if (actor.mode !== "free" || actor.act || actor.isWalking || actor.isLively) return;
    if (nextWait === "look") actor.begin("look");
    else actor.sitAt({ x: actor.place.x, ground: actor.ground, lift: FLOOR_SEAT }, WAIT_SECONDS);
    nextWait = nextWait === "sit" ? "look" : "sit";
  };

  const sleepLeftOf = () => (actor.act === "sleep" && input?.reaction ? input.reaction.ms / 1000 - actor.actTime : 0);
  const darknessGoal = () => (sleepLeftOf() > SLEEP.wake - 0.1 && (isStill || actor.actTime > SLEEP.bed - 0.2) ? 1 : room.isNight ? 0.34 : 0);

  const advance = (dt: number) => {
    time += dt;
    const fromX = actor.place.x;
    world.hasMusic = house.hasMusic;
    const isSleeping = actor.act === "sleep";
    const sleepLeft = sleepLeftOf();
    // 하품하는 사이에 침대가 올라오고, 뛰어내리는 사이에 내려간다.
    springTo(bed, isSleeping && (isStill || actor.actTime > SLEEP.bed) && sleepLeft > SLEEP.hop - 0.1 ? 1 : 0, 2.6, 0.86, dt);
    springTo(darkness, darknessGoal(), 1.1, 1, dt);
    waitOnFloor();
    actor.update(dt, world);
    stepSleep(dt);
    if (scene === "park") {
      mate.update(dt, world);
      strolled += dt * STROLL_PACE;
      if (Math.floor(time / 0.7) !== Math.floor((time - dt) / 0.7)) marks.emit("flower", 60 + Math.random() * 240, 120 + Math.random() * 60, { vx: -50, vy: -8, size: 0.7 });
    }
    if (scene === "stage" && input?.reaction && actor.actLeft > 0.7 && Math.floor(time / 0.2) !== Math.floor((time - dt) / 0.2)) {
      // 노래는 화면 앞의 내가 불러서 음표가 아래에서 올라온다.
      const side = Math.random() < 0.5 ? 0.06 + Math.random() * 0.22 : 0.72 + Math.random() * 0.22;
      const from = { x: side * view.width - view.originX, y: view.height - view.originY };
      // 뜬 표시는 곧 느려져서, 듣는 캐릭터의 가슴 높이까지 갈 만큼 거리에 맞춰 세게 띄운다.
      const rise = Math.max(170, (from.y - toStage(actor.place, 100, 90).y) * 1.8);
      marks.emit("note", from.x, from.y, { vx: (actor.place.x - from.x) * 0.5, vy: -rise * (0.85 + Math.random() * 0.3), size: 0.9 + Math.random() * 0.6, life: 2.2 });
    }
    if (isSleeping && (isStill || actor.actTime > SLEEP.drift + 0.1) && sleepLeft > SLEEP.wake + 0.3) {
      snore += dt;
      if (Math.floor(snore / 0.62) !== Math.floor((snore - dt) / 0.62)) {
        const at = toStage(actor.place, 120, 22);
        marks.emit("sleep", at.x, at.y, { vx: 16, vy: -30, size: 0.9, life: 1 });
      }
    }
    house.update(dt, world);
    marks.update(dt);
    if (glide) {
      // 고르개를 처음 그리느라 멈춘 시간까지 세면 방이 시트보다 앞서 가서, 시트가 덮기 전에 그려 둔 바닥 끝이 보인다.
      glide.t = glide.t === undefined ? 0 : glide.t + Math.min(dt * 1000, GLIDE_STEP_MS) / FULL_VIEW_MS;
      const k = glideAt(glide.t);
      shot = mixShot(glide.from, nextShot, k);
      // 옮기는 사이에도 캐릭터가 걸으니 따라가던 빠르기를 이어 줘야 다 옮긴 순간에 멈칫하지 않는다.
      const p = glide.fromPan + (panGoal(actor.place.x + aheadOf(fromX, dt)) - glide.fromPan) * k;
      Object.assign(pan, { p, v: clamp((p - pan.p) / dt, -LEAD_PACE, LEAD_PACE) });
      const covered = framing === "whole" ? 1 : 0;
      houseShown = glide.fromCovered + (covered - glide.fromCovered) * Math.min(1, k * COVER_LEAD);
      if (glide.t >= 1) {
        glide = undefined;
        actor.keepInside(world, true);
      }
    } else if (stay !== undefined && !pointer?.isDragged) {
      const p = clampPan(pan.p + pan.v * dt);
      Object.assign(pan, { p, v: p === pan.p || Math.abs(pan.v) < 4 ? 0 : pan.v * Math.exp(-SLIDE_DRAG * dt) });
      stay -= dt;
      if (stay <= 0 && actor.isWalking && !isStill) stay = undefined;
    } else if (stay === undefined && !actor.isGrabbed && !isStill) springTo(pan, panGoal(actor.place.x + aheadOf(fromX, dt)), framing === "close" ? 0.5 : FOLLOW_HZ, 1, dt);
    frame();
    // 다음 장면을 다 굽기 전에 걷으면 배경이 빈 채로 보인다.
    if (iris?.t === 0 && isUnfinished && covered < HOLD_SECONDS) covered += dt;
    else if (iris) {
      iris.t += dt / 0.55;
      if (iris.t >= 1) iris = undefined;
    }
  };

  const isQuick = () =>
    !!coming || !!pointer?.isDragged || !!houseCover?.isBusy || isUnfinished || actor.mode !== "free" || (!!actor.act && !actor.isCalm) || actor.isWalking || actor.isLively || marks.isBusy || house.isBusy || !!iris || !!glide || Math.abs(pan.v) > 0.5 || scene !== "room" || bed.p > 0.01 || Math.abs(darkness.p - darknessGoal()) > 0.01;

  const tick = (now: number) => {
    if (!isRunning) return;
    const gap = now - lastAt;
    if (gap >= frameGapOf({ isQuick: isQuick(), isBehind, isBaking: isUnfinished || !!coming })) {
      lastAt = now;
      const dt = Math.min(0.1, gap / 1000);
      advance(dt);
      draw();
      drawHouse(isStill ? 0 : dt);
      // 움직임 줄이기를 켜면 만지거나 돌볼 때만 그리고, 멈추면 다음 변화까지 쉰다.
      if (isStill && !isQuick() && actor.isAtRest) {
        isRunning = false;
        return;
      }
    }
    frameId = requestAnimationFrame(tick);
  };

  let isPaused = false;
  const wake = () => {
    if (isRunning || isPaused) return;
    isRunning = true;
    lastAt = performance.now();
    frameId = requestAnimationFrame(tick);
  };

  /** 화면이 가려지면 그리기를 멈춘다 */
  const setPaused = (next: boolean) => {
    isPaused = next;
    if (next) {
      // 창을 닫고 돌아왔을 때 붓질을 하던 중간부터 이어지지 않고 이쪽을 보게 한다.
      if (!input?.reaction) actor.quitErrand();
      isRunning = false;
      cancelAnimationFrame(frameId);
    } else wake();
  };

  /** startX와 startY는 방의 자리, at은 화면 자리다. isDragged면 누른 것이 아니라 끄는 중이다 */
  let pointer: { id: number; startX: number; startY: number; at: { x: number; y: number }; last: { x: number; now: number }; onActor: boolean; isDragged: boolean } | undefined;
  /** 구경하는 동안 앞서 친 자리와 때 */
  let tapped: { x: number; y: number; now: number } | undefined;
  let secondId: number | undefined;
  const local = (x: number, y: number) => ({ x: x / shot.zoom - view.originX, y: y / shot.zoom - view.originY });
  const isTouring = () => framing === "whole" || framing === "close";
  const canSlide = () => (framing === "home" || framing === "close") && !glide && !isAway() && !input?.reaction;
  const canPlay = () => !!input?.spec && !isAway() && (!input.reaction || ACT_OF[input.reaction.action] === "pat" || ACT_OF[input.reaction.action] === "hug" || ACT_OF[input.reaction.action] === "love");

  return {
    set,
    resize,
    setPaused,
    /** 창이 방을 덮으면 혼자 하던 일을 그만두고 기다리면서 덜 그린다 */
    setBehind(next: boolean) {
      if (next && !isBehind && !input?.reaction) actor.quitErrand();
      isBehind = next;
    },
    /** 그리는 쪽을 바꾼다. 지금 그림을 계속 그리면서 새로 쓸 그림이 다 준비되면 갈아 끼우고 onReady를 부른다. 하던 동작은 그대로 이어진다 */
    replacePainter(next: IPainter, onReady: () => void) {
      coming = { painter: next, onReady };
      if (css.width > 0) next.resize(Math.round(css.width * css.ratio), Math.round(css.height * css.ratio));
      wake();
    },
    /** 바로 canvas 2D로 되돌린다 */
    restorePainter() {
      coming = undefined;
      if (painter === canvasPainter) return;
      painter = canvasPainter;
      iris = undefined;
      house.setBaked(true);
      painter.resize(Math.round(css.width * css.ratio), Math.round(css.height * css.ratio));
      draw();
      wake();
    },
    destroy() {
      isPaused = true;
      isRunning = false;
      cancelAnimationFrame(frameId);
      canvasPainter.destroy();
      houseCover?.destroy();
      house.release();
      kiln.release();
    },
    /** 좌표는 canvas 왼쪽 위에서 잰다. 돌려주는 값이 true면 손가락을 끝까지 따라간다 */
    pointerDown(id: number, cssX: number, cssY: number, now: number) {
      const { x, y } = local(cssX, cssY);
      wake();
      if (pointer) {
        if (pointer.onActor && secondId === undefined && actor.contains(x, y)) {
          secondId = id;
          actor.grabSecond(x, y);
          return true;
        }
        return false;
      }
      const onActor = canPlay() && actor.contains(x, y);
      pointer = { id, startX: x, startY: y, at: { x: cssX, y: cssY }, last: { x: cssX, now }, onActor, isDragged: false };
      if (onActor) {
        stay = undefined;
        if (!input?.reaction) actor.quitErrand();
        actor.grab(x, y, now);
      } else {
        // 미끄러지던 방은 손가락이 닿으면 멎는다.
        if (stay !== undefined) pan.v = 0;
        actor.lookAt(x, y);
      }
      return true;
    },
    pointerMove(id: number, cssX: number, cssY: number, now: number) {
      const { x, y } = local(cssX, cssY);
      if (id === secondId) return actor.dragSecond(x, y);
      if (id !== pointer?.id) return;
      if (!pointer.onActor) {
        const { at, last } = pointer;
        if (!pointer.isDragged && Math.hypot(cssX - at.x, cssY - at.y) > DRAG_SLOP) {
          pointer.isDragged = true;
          pan.v = 0;
          // 빠르게 튕기면 첫 이동 한 번에 거의 다 가서, 누르기로 치는 거리만 빼고 나머지는 바로 민다.
          last.x = at.x + clamp(cssX - at.x, -DRAG_SLOP, DRAG_SLOP);
        }
        if (pointer.isDragged && canSlide()) {
          const p = clampPan(pan.p - (cssX - last.x) / shot.zoom);
          const v = ((p - pan.p) * 1000) / Math.max(4, now - last.now);
          Object.assign(pan, { p, v: isStill ? 0 : pan.v + (v - pan.v) * 0.4 });
          Object.assign(last, { x: cssX, now });
          stay = LOOK_SECONDS;
        } else last.x = cssX;
        return actor.lookAt(x, y);
      }
      const result = actor.drag(x, y, now, world);
      if (result === "lifted") events.onSay(pick(LIFT_LINES));
      else if (result === "rubbed") {
        const at = toStage(actor.place, 82 + Math.random() * 36, 14);
        marks.emit("heart", at.x, at.y);
        events.onHaptic("soft");
        events.onRub();
      }
      else if (actor.mode === "pinched" && time - pulledAt > 5 && Math.hypot(x - pointer.startX, y - pointer.startY) > 20) {
        pulledAt = time;
        events.onSay(pick(PULL_LINES));
        events.onHaptic("soft");
      }
    },
    pointerUp(id: number, now: number, isCancelled = false) {
      if (id === secondId) {
        secondId = undefined;
        actor.releaseSecond();
        return;
      }
      if (id !== pointer?.id) return;
      const { startX, startY, at, last, onActor, isDragged } = pointer;
      pointer = undefined;
      secondId = undefined;
      if (onActor) {
        const result = actor.release(now, world);
        if (result === "tap" && !isCancelled) {
          actor.dent(startX, startY);
          events.onTap();
        } else if (result === "thrown") events.onSay(pick(THROW_LINES));
        return;
      }
      if (isDragged) {
        // 멈췄다가 뗀 손가락이면 미끄러지지 않는다.
        if (now - last.now > 80) pan.v = 0;
        if (isStill && stay !== undefined) fitWorld();
        return;
      }
      if (isCancelled) return;
      if (isTouring()) {
        const isTwice = !!tapped && now - tapped.now < TWICE_MS && Math.hypot(at.x - tapped.x, at.y - tapped.y) < TWICE_REACH;
        tapped = isTwice ? undefined : { ...at, now };
        if (isTwice) return events.onDoubleTap?.();
      }
      if (isAway() || input?.reaction) return;
      // 방 전체를 볼 때 지붕이나 마당을 누른 것이다.
      if (framing === "whole" && (startX < HOME_ROOM.left || startX > HOME_ROOM.right || startY < HOME_ROOM.ceiling || startY > HOME_ROOM.edge)) return;
      const found = house.hit(startX, startY);
      // 러그는 밟고 다니는 것이라 누르면 그리로 걸어가게 둔다.
      const isFloor = !found || (found.kind === "item" && found.item.place === "rug");
      if (!isFloor) {
        if (found.kind === "window") house.pokeWindow(world);
        else house.poke(found.item.id, world);
        actor.lookAt(startX, startY, 2);
      } else if (startY > 214 && input?.spec && !input.spec.collapsed && !input.staysPut && actor.mode === "free") {
        // 빈 바닥을 누르면 그리로 뛰어온다.
        stay = isStill ? stay : undefined;
        marks.emit("sparkle", startX, startY - 4, { vx: 0, vy: -14, size: 0.7 });
        actor.walkTo(
          { x: Math.min(world.right, Math.max(world.left, startX)), ground: Math.min(world.front, Math.max(world.back, startY)) },
          () => actor.begin(Math.random() < 0.5 ? "wave" : "hop"),
          true,
        );
      }
    },
  };
};

export type TPetStage = ReturnType<typeof createPetStage>;

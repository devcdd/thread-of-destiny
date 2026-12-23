import type { IWeather } from "@/features/map/api";
import type { TPetAction } from "./api";
import { createActor, springTo, STROLL_PACE, type ISpring, type IWorld, type TAct, type TActor, type TFace, type THolding } from "./actor";
import { BED_BACK, BED_FOOT, BED_FRONT, CHAIR, HALL, PARK, PARK_SKY, PARK_TILE, PAT_HAND } from "./components/stageArt";
import { FLOORS, type IHome } from "./home";
import { drawInks, inkOfNode, type IInk } from "./ink";
import type { ICharacterSpec } from "./parts.js";
import { drawFigure, figureOf, toStage } from "./rig";
import { createMarks } from "./stageMarks";
import { createRoom, FLOOR_END, type IBackdrop, type TSky } from "./stageRoom";
import { ART_HEIGHT, CENTER_X, glideAt, mixShot, panReachOf, ROOM_SPAN, type IShot } from "./stageView";
import { FULL_VIEW_MS } from "./useFullView";

/** 연인 키우기 방을 canvas에 그리고 손가락을 받는다. React는 무엇을 보여 줄지만 넘기고 움직임은 모두 여기서 계산한다 */

const HOME_GROUND = 296;
/** 의자에 앉았을 때 바닥에서 뜨는 높이 */
const CHAIR_SEAT = 25;
/** 바닥에 앉았을 때의 높이. 러그에 앉을 때처럼 엉덩이가 바닥에 닿게 내린다 */
const FLOOR_SEAT = -9;
/** 기다리면서 한 번에 앉아 있는 시간(초). 다 앉으면 일어나 두리번거리다 다시 앉는다 */
const WAIT_SECONDS = 14;

/** canvas에서 그림 원점이 놓이는 자리와 화소 배율. 화면 크기와 자리는 그림 좌표로 잰다 */
interface IView {
  width: number;
  height: number;
  ratio: number;
  originX: number;
  originY: number;
}

/** night는 재우기, love는 사랑해다. 둘 다 방에서 하고, 산책과 노래는 장소를 옮긴다 */
export type TScene = "room" | "night" | "park" | "stage" | "love";

/** 화면이 가만히 있을 때는 배터리를 아끼려고 초당 30번만 그린다 */
const IDLE_FRAME_MS = 31;
const FACES: Record<TFace, Partial<ICharacterSpec>> = {
  surprised: { eyes: "big", mouth: "open" },
  dizzy: { eyes: "swirl", mouth: "wavy" },
  ouch: { eyes: "squeeze", mouth: "frown" },
  pinched: { eyes: "squeeze", mouth: "wavy" },
  happy: { eyes: "smile", mouth: "open" },
  sleepy: { eyes: "sleepy", mouth: "yawn" },
  crying: { eyes: "sob", mouth: "yawn" },
};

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

export interface IStageInput {
  /** 아직 성별을 고르지 않아 캐릭터가 없으면 비운다 */
  spec?: ICharacterSpec;
  home: IHome;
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
  /** 이름표와 말풍선을 띄울 자리. canvas 왼쪽 위에서 잰 화면 좌표다 */
  onAnchor: (anchor: IStageAnchor) => void;
}

/** 모자를 안 쓴 머리의 맨 위. 이름표가 정수리에 붙지 않게 조금 띄운 값이다 */
const BARE_CROWN = 6;

/** 그릇째 들고 먹는 음식. 베어 문 자국을 내면 그릇이 깨져 보인다 */
const IN_BOWL = new Set(["ricebowl", "noodles", "pudding"]);

const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;

const LIFT_LINES = ["으아아, 높다!", "둥실둥실~", "어어, 발이 안 닿아!", "나 날고 있어?"];
const THROW_LINES = ["우와아아앙!", "나 날아간다~!", "꺄아아!"];
const PULL_LINES = ["아야야, 늘어나!", "볼은 안 돼애~", "쭈우욱…", "간지러워!"];

const lookKeyOf = ({ hair, back, hat, top, bottom, shoes, left, right, both, skin, glasses }: ICharacterSpec) => JSON.stringify([hair, back, hat, top, bottom, shoes, left, right, both, skin, glasses]);

const EMPTY_HANDS = { left: undefined, right: undefined, both: undefined };
const holdingOf = ({ left, right, both }: ICharacterSpec): THolding => (both ? "both" : left && right ? "each" : left ? "left" : right ? "right" : "none");

export const createPetStage = (canvas: HTMLCanvasElement, events: IStageEvents, isStill: boolean) => {
  const ctx = canvas.getContext("2d")!;
  const room = createRoom();
  const marks = createMarks();
  const actor = createActor({ x: CENTER_X, ground: HOME_GROUND });
  const mate = createActor({ x: CENTER_X + 56, ground: HOME_GROUND, phase: 2.2 });
  actor.setStill(isStill);
  mate.setStill(isStill);

  const art = {
    bedBack: inkOfNode(BED_BACK, { width: 3.4, wobble: 1.4 }),
    bedFront: inkOfNode(BED_FRONT, { width: 3.4, wobble: 1.4 }),
    bedFoot: inkOfNode(BED_FOOT, { width: 3.4, wobble: 1.4 }),
    chair: inkOfNode(CHAIR, { width: 4, wobble: 1.4 }),
    hand: inkOfNode(PAT_HAND, { width: 2.6, wobble: 0.6 }),
    hall: inkOfNode(HALL, { width: 3, wobble: 1.2 }),
    parkSky: inkOfNode(PARK_SKY, { width: 3, wobble: 1 }),
    hills: inkOfNode(PARK.hills, { width: 3, wobble: 0.6 }),
    trees: inkOfNode(PARK.trees, { width: 3, wobble: 0.8 }),
    path: inkOfNode(PARK.path, { width: 3, wobble: 0.8 }),
    front: inkOfNode(PARK.front, { width: 3, wobble: 0.8 }),
    near: inkOfNode(PARK.near, { width: 3, wobble: 0.8 }),
  };

  let view: IView = { width: 0, height: 0, ratio: 1, originX: 0, originY: 0 };
  /** canvas의 CSS 크기와 기기 화소 배율 */
  const css = { width: 0, height: 0, ratio: 1 };
  let backdrop: IBackdrop | undefined;
  /** 지금 보이는 구도와 옮겨 갈 구도. 크게 보기를 열고 닫을 때만 둘이 다르다 */
  let shot: IShot = { zoom: 1, top: 0 };
  let nextShot = shot;
  let glide: { from: IShot; fromPan: number; toPan: number; t: number } | undefined;
  let isFull = false;
  /** 지금 차림의 머리 맨 위(그림 좌표) */
  let crown = BARE_CROWN;
  /** 크게 보기에서 캐릭터를 따라 옆으로 민 거리 */
  const pan: ISpring = { p: 0, v: 0 };
  let input: IStageInput | undefined;
  let scene: TScene = "room";
  let time = 0;
  let strolled = 0;
  let before: { x: number; ground: number } | undefined;
  /** 침대가 아래에서 올라온 정도 */
  const bed: ISpring = { p: 0, v: 0 };
  const darkness: ISpring = { p: 0, v: 0 };
  /** 장면이 바뀔 때 앞 장면을 동그랗게 걷어 낸다 */
  let iris: { image: HTMLCanvasElement; t: number; x: number; y: number } | undefined;
  let frameId = 0;
  let lastAt = 0;
  let isRunning = false;
  let snore = 0;
  let pulledAt = -10;
  let reactedAt = 0;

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
    spots: [],
    hasMusic: false,
    random: Math.random,
  };

  const paintRoom = (isAnimated: boolean) => {
    if (!input || view.width === 0) return;
    // 재우면 창밖도 밤이 된다.
    const sky: TSky | null | undefined = scene === "night" ? { kind: input.weather?.kind ?? "clear", night: true } : input.weather;
    room.set(backdrop!, input.home, sky, isAnimated);
  };

  const frame = () => {
    const width = css.width / shot.zoom;
    view = { width, height: css.height / shot.zoom, ratio: css.ratio * shot.zoom, originX: width / 2 - CENTER_X - pan.p, originY: shot.top / shot.zoom };
  };

  const panGoal = (x = actor.place.x) => {
    if (!isFull || isStill || isAway()) return 0;
    const reach = panReachOf(css.width, nextShot.zoom);
    return Math.min(reach, Math.max(-reach, x - CENTER_X));
  };

  /** 크게 보기를 열고 닫을 때는 구도를 부드럽게 옮기고, 화면 크기만 바뀌면 바로 맞춘다 */
  const resize = (width: number, height: number, target: IShot, nextIsFull: boolean) => {
    if (width === 0 || height === 0) return;
    const ratio = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    const isSameCanvas = css.width === width && css.height === height && css.ratio === ratio;
    if (isSameCanvas && nextShot.zoom === target.zoom && nextShot.top === target.top && isFull === nextIsFull) return;
    const isToggled = isFull !== nextIsFull;
    Object.assign(css, { width, height, ratio });
    nextShot = target;
    isFull = nextIsFull;
    if (isToggled && input && !isStill) glide = { from: shot, fromPan: pan.p, toPan: panGoal(), t: 0 };
    else if (!glide) {
      shot = target;
      pan.p = panGoal();
    }
    const shots = glide ? [glide.from, target] : [target];
    const half = Math.max(ROOM_SPAN, ...shots.map(({ zoom }) => width / zoom)) / 2;
    backdrop = {
      ratio: ratio * Math.max(...shots.map(({ zoom }) => zoom)),
      box: {
        left: CENTER_X - half,
        right: CENTER_X + half,
        top: -Math.max(...shots.map(({ zoom, top }) => top / zoom)),
        bottom: isFull || glide ? FLOOR_END : ART_HEIGHT,
      },
    };
    if (!isSameCanvas) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      // 떠 둔 앞 장면은 옛 크기라서 새 크기에 맞추면 늘어나 보인다.
      iris = undefined;
    }
    const seen = width / target.zoom / 2;
    const reach = isStill ? 0 : panReachOf(width, target.zoom);
    // 평소에는 방 아래 양옆의 상태와 통계 버튼에 발이 가리지 않는 데까지만 걷는다. 크게 보면 버튼이 발보다 아래에 있어서 방 끝 가까이까지 간다.
    const walk = Math.min(isFull ? seen + reach - 74 : seen - 86, 300);
    const floorEnd = isFull ? (height - target.top) / target.zoom : ART_HEIGHT;
    Object.assign(world, { left: CENTER_X - walk, right: CENTER_X + walk, front: 312 + (floorEnd - ART_HEIGHT) * 0.55, top: 60 - target.top / target.zoom });
    actor.keepInside(world, !!glide);
    frame();
    if (input) {
      paintRoom(false);
      draw();
      wake();
    }
  };

  const takeSnapshot = () => {
    if (isStill || view.width === 0 || !input) return;
    const image = document.createElement("canvas");
    image.width = canvas.width;
    image.height = canvas.height;
    image.getContext("2d")!.drawImage(canvas, 0, 0);
    iris = { image, t: 0, x: actor.place.x, y: actor.place.y - 70 };
  };

  const isAway = () => scene === "park" || scene === "stage";

  const enter = (next: TScene) => {
    if (next === scene) return;
    const wasAway = isAway();
    const isSwap = next === "park" || next === "stage" || wasAway;
    if (isSwap) takeSnapshot();
    if (!wasAway && (next === "park" || next === "stage")) before = { x: Math.min(world.right, Math.max(world.left, actor.place.x)), ground: actor.ground };
    scene = next;
    // 장소가 바뀌면 캐릭터도 다른 자리에 서니, 앞 장면이 걷히기 전에 카메라를 그 자리로 옮겨 둔다.
    if (isSwap && !glide) {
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
    if (act === "stroll") {
      const hasMate = !!input?.mate;
      actor.moveTo(CENTER_X - (hasMate ? 56 : 0), HOME_GROUND);
      mate.settle(world);
      mate.moveTo(CENTER_X + 58, HOME_GROUND - 6);
      mate.begin("stroll", seconds + 1);
      strolled = 0;
    } else if (act === "listen") actor.moveTo(CENTER_X, HOME_GROUND, CHAIR_SEAT);
    actor.begin(act, seconds);
    if (act === "sleep") {
      snore = 0;
      actor.jumpTo({ x: CENTER_X, ground: 288, lift: 0 }, isStill ? 0 : 52, isStill ? 0.01 : 0.56);
    }
  };

  const set = (next: IStageInput) => {
    const previous = input;
    input = next;
    actor.setMind({ ...next.stats, staysPut: next.staysPut, isDown: !!next.spec?.collapsed && !next.reaction });
    actor.setHolding(next.spec ? holdingOf(next.spec) : "none");
    enter(next.reaction || !previous ? next.scene : "room");
    paintRoom(!!previous && !isStill);
    world.spots = room.spots(world);
    if (next.reaction && next.reaction.key !== previous?.reaction?.key) react(next.reaction, previous?.reaction?.action === next.reaction.action);
    else if (!next.reaction && previous?.reaction) {
      const { action, ms } = previous.reaction;
      // 서버가 거절해서 도중에 끊긴 돌보기에는 좋아하지 않는다.
      const isDone = time - reactedAt > ms / 1000 - 0.4;
      if (!actor.isGrabbed && actor.mode === "free") {
        actor.settle(world);
        if (action === "sleep") actor.popItem();
        if (isDone && action === "sleep") actor.begin("yawn");
        else if (isDone && (action === "walk" || action === "feed" || action === "snack")) actor.begin("cheer");
      } else if (actor.mode === "pinched") actor.dropAct();
    } else if (!next.reaction && previous?.spec && next.spec && next.staysPut && !next.spec.collapsed && actor.mode === "free" && lookKeyOf(previous.spec) !== lookKeyOf(next.spec)) actor.begin("show");
    if (!previous) {
      // 첫 화면은 다음 프레임을 기다리지 않고 바로 그려서 빈 방이 번쩍이지 않게 한다.
      darkness.p = darknessGoal();
      draw();
    }
    wake();
  };

  /** 화면에 보일 차림. 돌보는 음식은 두 손으로 들어 입에 대고, 몸에 일어난 일은 얼굴에 드러낸다 */
  const dressed = (spec: ICharacterSpec): ICharacterSpec => {
    const action = input?.reaction?.action;
    const isPlaying = actor.mode !== "free" || !!actor.face;
    let shown: ICharacterSpec = spec.collapsed && (isPlaying ? actor.mode !== "pinched" : false) ? { ...spec, collapsed: false } : spec;
    if ((action === "feed" || action === "snack") && spec.right) shown = { ...shown, ...EMPTY_HANDS, nibble: spec.right[0] };
    // 이불 속에서까지 물건을 들고 있지 않는다.
    if (action === "sleep") shown = { ...shown, ...EMPTY_HANDS };
    if (!input?.reaction && actor.face) shown = { ...shown, ...FACES[actor.face] };
    return shown;
  };

  const drawActor = (who: TActor, spec: ICharacterSpec) => {
    const { place, pose } = who;
    const height = Math.max(0, who.lift);
    const near = 1 / (1 + height / 110);
    if (scene !== "stage" && bed.p < 0.4) {
      ctx.fillStyle = `rgba(48, 38, 60, ${0.17 * near})`;
      ctx.beginPath();
      ctx.ellipse(place.x, who.ground + 1, 46 * place.scale * (0.62 + near * 0.38), 7 * place.scale * (0.6 + near * 0.4), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    pose.boil = isStill ? 0 : 0.28;
    if (spec.nibble && IN_BOWL.has(spec.nibble)) pose.bites = 0;
    const figure = figureOf({ ...spec, name: "" });
    if (who === actor) crown = Math.min(BARE_CROWN, figure.crown);
    drawFigure(ctx, figure, pose, place);
  };

  const drawTiled = (inks: IInk[], shift: number) => {
    const left = -view.originX;
    const offset = ((shift % PARK_TILE) + PARK_TILE) % PARK_TILE;
    const first = Math.floor((left + offset - 40) / PARK_TILE);
    const last = Math.floor((left + view.width + offset + 40) / PARK_TILE);
    for (let i = first; i <= last; i++) {
      ctx.save();
      ctx.translate(i * PARK_TILE - offset, 0);
      drawInks(ctx, inks);
      ctx.restore();
    }
  };

  const drawPark = (spec: ICharacterSpec | undefined) => {
    const skyFill = ctx.createLinearGradient(0, -view.originY, 0, 230);
    skyFill.addColorStop(0, "#bfe0f7");
    skyFill.addColorStop(1, "#eef7fb");
    ctx.fillStyle = skyFill;
    ctx.fillRect(-view.originX, -view.originY, view.width, view.height);
    for (const ink of art.parkSky) {
      ctx.save();
      if (ink.part === "rays") {
        ctx.translate(300, 58);
        ctx.rotate(time * 0.3);
        ctx.translate(-300, -58);
      } else if (ink.part) ctx.translate(-strolled * (ink.part === "cloud" ? 0.12 : 0.07), 0);
      drawInks(ctx, [ink]);
      ctx.restore();
    }
    drawTiled(art.hills, strolled * 0.25);
    drawTiled(art.trees, strolled * 0.6);
    drawTiled(art.path, strolled);
    if (input?.mate) drawActor(mate, { ...input.mate, ...EMPTY_HANDS, eyes: "smile", mouth: "open" });
    if (spec) drawActor(actor, spec);
    drawTiled(art.front, strolled * 1.25);
    if (view.height - view.originY > ART_HEIGHT + 10) drawTiled(art.near, strolled * 1.6);
  };

  const drawHall = (spec: ICharacterSpec | undefined) => {
    ctx.fillStyle = "#3d3352";
    ctx.fillRect(-view.originX, -view.originY, view.width, view.height);
    for (const ink of art.hall)
      drawInks(ctx, [ink], {
        warp:
          ink.part === "curtain"
            ? (x, y, out) => {
                out.x = x + Math.sin(time * 1.1 + y * 0.03 + x * 0.01) * 2.4 * Math.max(0, y / 240);
                out.y = y;
              }
            : undefined,
      });
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    for (const [i, from] of [70, 290].entries()) {
      const to = CENTER_X + Math.sin(time * 1.5 + i * 2.4) * 34;
      const beam = ctx.createLinearGradient(from, 0, to, 290);
      beam.addColorStop(0, i ? "rgba(255, 214, 236, 0.5)" : "rgba(255, 246, 200, 0.55)");
      beam.addColorStop(1, "rgba(255, 246, 200, 0.05)");
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(from - 10, -view.originY);
      ctx.lineTo(from + 10, -view.originY);
      ctx.lineTo(to + 74, 296);
      ctx.lineTo(to - 74, 296);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(255, 246, 200, 0.24)";
    ctx.beginPath();
    ctx.ellipse(CENTER_X, 298, 104, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.translate(CENTER_X, 300);
    drawInks(ctx, art.chair, { shade: "rgba(48, 38, 82, 0.14)" });
    ctx.restore();
    if (spec) drawActor(actor, spec);
  };

  const drawBed = (spec: ICharacterSpec) => {
    const sink = (1 - bed.p) * (view.height - view.originY - 100);
    ctx.save();
    ctx.translate(0, sink);
    drawInks(ctx, art.bedBack, { shade: "rgba(48, 38, 82, 0.14)" });
    ctx.restore();
    drawActor(actor, spec);
    const breath = Math.sin(time * 2.1);
    ctx.save();
    ctx.translate(CENTER_X, 336 + sink);
    ctx.scale(1, 1 + breath * 0.014);
    ctx.translate(-CENTER_X, -336);
    drawInks(ctx, art.bedFront, { shade: "rgba(48, 38, 82, 0.12)" });
    ctx.restore();
    ctx.save();
    ctx.translate(0, sink);
    drawInks(ctx, art.bedFoot, { shade: "rgba(48, 38, 82, 0.14)" });
    ctx.restore();
    if (snore > 0.7) {
      const nose = toStage(actor.place, 109, 103);
      const r = 4.5 + breath * 3;
      ctx.fillStyle = "rgba(214, 238, 252, 0.75)";
      ctx.strokeStyle = "#5b8fb8";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(nose.x + r * 0.8, nose.y + r * 0.35, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  };

  const drawRoom = (spec: ICharacterSpec | undefined) => {
    // 방이 커지는 중에 시트가 먼저 내려가면 바닥을 그려 둔 끝보다 아래가 보인다.
    if (glide) {
      ctx.fillStyle = FLOORS[input!.home.floor].color;
      ctx.fillRect(-view.originX, -view.originY, view.width, view.height);
    }
    room.drawBack(ctx, scene === "love");
    const isBedUp = bed.p > 0.02;
    // 손에 들렸거나 날아가는 동안은 가구와 천장 장식보다 앞에 있다.
    const isUp = !isBedUp && (actor.mode === "held" || actor.mode === "air");
    const isFront = isBedUp || actor.ground >= room.floorBase - 2;
    if (spec && !isFront && !isUp) drawActor(actor, spec);
    room.drawFloorItems(ctx);
    if (spec && isFront && !isUp) {
      if (isBedUp) drawBed(spec);
      else drawActor(actor, spec);
    }
    room.drawCeiling(ctx);
    if (spec && isUp) drawActor(actor, spec);
    if (darkness.p > 0.005) {
      // 얼굴은 보이게 캐릭터 둘레만 덜 어둡게 한다.
      const face = toStage(actor.place, 100, 90);
      const dusk = ctx.createRadialGradient(face.x, face.y, 30, face.x, face.y, 230);
      dusk.addColorStop(0, `rgba(30, 26, 74, ${darkness.p * 0.26})`);
      dusk.addColorStop(1, `rgba(30, 26, 74, ${darkness.p * 0.56})`);
      ctx.fillStyle = dusk;
      ctx.fillRect(-view.originX, -view.originY, view.width, view.height);
    }
    room.drawLights(ctx, darkness.p);
  };

  const drawHand = () => {
    if (actor.act !== "pat" || actor.mode !== "free") return;
    const t = actor.actTime;
    const alpha = Math.min(1, t / 0.12) * Math.min(1, Math.max(0, actor.actLeft - 0.2) / 0.25);
    if (alpha <= 0) return;
    const at = toStage(actor.place, 100 + Math.sin(t * 9.5) * 34, 22);
    ctx.save();
    ctx.translate(at.x, at.y + 2 - Math.abs(Math.cos(t * 9.5)) * 3);
    ctx.rotate(Math.sin(t * 9.5) * 0.22);
    drawInks(ctx, art.hand, { alpha });
    ctx.restore();
  };

  const draw = () => {
    if (!input || view.width === 0) return;
    const { ratio, originX, originY } = view;
    ctx.setTransform(ratio, 0, 0, ratio, originX * ratio, originY * ratio);
    ctx.globalAlpha = 1;
    const spec = input.spec && dressed(input.spec);
    if (scene === "park") drawPark(spec);
    else if (scene === "stage") drawHall(spec);
    else drawRoom(spec);
    drawHand();
    marks.draw(ctx);
    if (iris) {
      const t = iris.t * iris.t * (3 - 2 * iris.t);
      const hole = new Path2D();
      hole.rect(-originX, -originY, view.width, view.height);
      hole.arc(iris.x, iris.y, t * Math.hypot(view.width, view.height), 0, Math.PI * 2);
      ctx.save();
      ctx.clip(hole, "evenodd");
      ctx.drawImage(iris.image, -originX, -originY, view.width, view.height);
      ctx.restore();
    }
    // 이름표는 몸에서 가장 높은 곳 위에 둔다. 거꾸로 들려도 발에 가리지 않는다.
    const edges = [
      [100, crown],
      [100, 214],
      [34, 90],
      [166, 90],
    ].map(([x, y]) => toStage(actor.place, x!, y!));
    const high = edges.reduce((best, p) => (p.y < best.y ? p : best));
    const low = Math.max(...edges.map(p => p.y));
    const isLying = !!spec?.collapsed;
    const middle = toStage(actor.place, 100, 110).x;
    events.onAnchor({
      x: (middle + (high.x - middle) * 0.5 + originX) * shot.zoom,
      top: ((isLying ? toStage(actor.place, 100, 104).y : high.y) + originY - 4) * shot.zoom,
      bottom: (low + originY + 4) * shot.zoom,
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
    else actor.jumpTo({ x: actor.place.x, ground: actor.ground, lift: FLOOR_SEAT }, 12, 0.4, () => actor.begin("sit", WAIT_SECONDS));
    nextWait = nextWait === "sit" ? "look" : "sit";
  };
  const isSittingToWait = () => !!input?.isWaiting && actor.act === "sit";

  const sleepLeftOf = () => (actor.act === "sleep" && input?.reaction ? input.reaction.ms / 1000 - actor.actTime : 0);
  const darknessGoal = () => (sleepLeftOf() > 0.3 ? 1 : room.isNight ? 0.34 : 0);

  const advance = (dt: number) => {
    time += dt;
    world.hasMusic = room.hasMusic;
    const isSleeping = actor.act === "sleep";
    const sleepLeft = sleepLeftOf();
    springTo(bed, sleepLeft > 0.4 ? 1 : 0, 2.2, 0.82, dt);
    springTo(darkness, darknessGoal(), 1.1, 1, dt);
    waitOnFloor();
    actor.update(dt, world);
    if (scene === "park") {
      mate.update(dt, world);
      strolled += dt * STROLL_PACE;
      if (Math.floor(time / 0.7) !== Math.floor((time - dt) / 0.7)) marks.emit("flower", 60 + Math.random() * 240, 120 + Math.random() * 60, { vx: -50, vy: -8, size: 0.7 });
    }
    if (scene === "stage" && input?.reaction && Math.floor(time / 0.2) !== Math.floor((time - dt) / 0.2)) {
      // 노래는 화면 앞의 내가 불러서 음표가 아래에서 올라온다.
      const side = Math.random() < 0.5 ? 0.06 + Math.random() * 0.22 : 0.72 + Math.random() * 0.22;
      marks.emit("note", side * view.width - view.originX, view.height - view.originY, { vy: -170 - Math.random() * 60, size: 0.9 + Math.random() * 0.6, life: 2.2 });
    }
    if (isSleeping && bed.p > 0.8 && sleepLeft > 0.6) {
      snore += dt;
      if (Math.floor(snore / 0.62) !== Math.floor((snore - dt) / 0.62)) {
        const at = toStage(actor.place, 142, 48);
        marks.emit("sleep", at.x, at.y, { vx: 16, vy: -26, size: 0.9 });
      }
    }
    room.update(dt, world);
    marks.update(dt);
    if (glide) {
      glide.t += (dt * 1000) / FULL_VIEW_MS;
      const k = glideAt(glide.t);
      shot = mixShot(glide.from, nextShot, k);
      Object.assign(pan, { p: glide.fromPan + (glide.toPan - glide.fromPan) * k, v: 0 });
      if (glide.t >= 1) {
        glide = undefined;
        actor.keepInside(world, true);
      }
    } else if (!actor.isGrabbed) springTo(pan, panGoal(), 0.5, 1, dt);
    frame();
    if (iris) {
      iris.t += dt / 0.55;
      if (iris.t >= 1) iris = undefined;
    }
  };

  const isQuick = () =>
    actor.mode !== "free" || (!!actor.act && !isSittingToWait()) || actor.isWalking || actor.isLively || marks.isBusy || room.isBusy || !!iris || !!glide || Math.abs(pan.v) > 0.5 || scene !== "room" || bed.p > 0.01 || Math.abs(darkness.p - darknessGoal()) > 0.01;

  const tick = (now: number) => {
    if (!isRunning) return;
    const gap = now - lastAt;
    if (gap >= (isQuick() ? 6 : IDLE_FRAME_MS)) {
      lastAt = now;
      advance(Math.min(0.1, gap / 1000));
      draw();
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
      isRunning = false;
      cancelAnimationFrame(frameId);
    } else wake();
  };

  let pointer: { id: number; startX: number; startY: number; onActor: boolean } | undefined;
  let secondId: number | undefined;
  const local = (x: number, y: number) => ({ x: x / shot.zoom - view.originX, y: y / shot.zoom - view.originY });
  const canPlay = () => !!input?.spec && !isAway() && (!input.reaction || ACT_OF[input.reaction.action] === "pat" || ACT_OF[input.reaction.action] === "hug" || ACT_OF[input.reaction.action] === "love");

  return {
    set,
    resize,
    setPaused,
    destroy() {
      isPaused = true;
      isRunning = false;
      cancelAnimationFrame(frameId);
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
      pointer = { id, startX: x, startY: y, onActor };
      if (onActor) actor.grab(x, y, now);
      else actor.lookAt(x, y);
      return true;
    },
    pointerMove(id: number, cssX: number, cssY: number, now: number) {
      const { x, y } = local(cssX, cssY);
      if (id === secondId) return actor.dragSecond(x, y);
      if (id !== pointer?.id) return;
      if (!pointer.onActor) return actor.lookAt(x, y);
      const result = actor.drag(x, y, now, world);
      if (result === "lifted") events.onSay(pick(LIFT_LINES));
      else if (result === "rubbed") {
        const at = toStage(actor.place, 60 + Math.random() * 80, 20);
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
      const { startX, startY, onActor } = pointer;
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
      if (isCancelled || isAway() || input?.reaction) return;
      const spot = room.hit(startX, startY);
      if (spot) {
        room.poke(spot, world);
        actor.lookAt(startX, startY, 2);
      } else if (startY > 214 && input?.spec && !input.spec.collapsed && !input.staysPut && actor.mode === "free") {
        // 빈 바닥을 누르면 그리로 뛰어온다.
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

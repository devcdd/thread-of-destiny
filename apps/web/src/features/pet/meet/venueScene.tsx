import { type IWorld, type ISpot } from "@/features/pet/actor";
import type { IHome } from "@/features/pet/home";
import { createRoom, FLOOR_END, type TRoom, type TSky } from "@/features/pet/stageRoom";
import { createStillKiln } from "./stillKiln";
import { Ball, BigTree, Bush, Cloud, DoorMat, HomeDoor, LAMP_GLASS_Y } from "./venueArt";
import { houseLookOf } from "./venueLayout";
import { LAYOUTS } from "./venueLayouts";
import { drawPiece, flat, glow, isSeen, pieceOf, runsOf, seeded, stand, type IDrawable, type IGlow, type ILook, type ISceneView } from "./venuePieces";
import type { IToyPlay } from "./venueProps";
import { DEPTH, fitTo, HOME_DOOR, type ISpotAt, type IToy, type IVenue, type TOutdoorId } from "./venues";

/**
 * 만나기 장소 한 곳의 그림과 그 안에서 움직이는 것. 집은 방 그림(stageRoom)을 그대로 쓰고 문만 더한다.
 * 바깥 장소는 배치(venueLayouts)에 적힌 대로 그리고, 장소마다 다른 놀 것과 움직임은 배치가 고른 prop(venueProps)에 맡긴다.
 * 캐릭터는 모른다. 캐릭터와 앞뒤를 견줘 그릴 것은 깊이(ground)를 붙여 넘기고, 순서는 그리는 쪽(meetPainter)이 정한다
 */

export type { IDrawable, IGlow, ILook, ISceneView } from "./venuePieces";

export interface IBall extends ISpotAt {
  vx: number;
  vg: number;
  lift: number;
  vz: number;
  angle: number;
}

export interface IScene {
  venue: IVenue;
  isNight: boolean;
  weather: TSky["kind"];
  /** 집 안이면 그 방이다 */
  room?: TRoom;
  /** 화면에 꼭 보여야 하는 세로 범위. 이보다 길게 보이는 화면은 위쪽 하늘이나 천장을 더 보여 준다 */
  frame: { top: number; bottom: number };
  /** 화면 크기나 배율이 바뀌면 구워 둔 그림을 다시 만든다 */
  resize: (ratio: number) => void;
  /** 구워 둔 그림을 버린다. 다른 장소에 가 있는 동안 메모리를 잡고 있지 않게 한다 */
  release: () => void;
  update: (dt: number, world: IWorld) => void;
  drawBack: (ctx: CanvasRenderingContext2D, view: ISceneView) => void;
  drawables: (view: ISceneView) => IDrawable[];
  drawFront: (ctx: CanvasRenderingContext2D, view: ISceneView) => void;
  /** 불빛이 번진 자리를 밝힌다. 그림이 있는 데만 밝힐 때는 blend를 source-atop으로 넘긴다 */
  drawLights: (ctx: CanvasRenderingContext2D, darkness: number, blend?: GlobalCompositeOperation) => void;
  /** 바깥 장소에 켜진 불빛. 방의 조명은 room에서 읽는다 */
  glows: (darkness: number) => IGlow[];
  /** 공처럼 움직이는 것은 지금 자리를 준다 */
  toyAt: (toy: IToy) => ISpotAt;
  /** 지금 만질 수 있으면 버튼에 쓸 말을 준다. 주운 조개처럼 없어진 것은 undefined다 */
  verbOf: (toy: IToy) => string | undefined;
  /** 만진 결과를 정해서 적용하고, 상대 화면에 그대로 옮길 값을 돌려준다 */
  use: (toy: IToy, world: IWorld) => number;
  apply: (toyId: string, value: number, world: IWorld) => void;
  /** 뒤늦게 온 상대에게 넘겨줄 지금 상태 */
  states: () => Record<string, number>;
  ball?: IBall;
  kick: (from: ISpotAt, power: number) => void;
  /** 그네나 회전목마에 앉은 사람이 자리와 같이 움직이게, 자리에서 벗어난 거리를 준다 */
  seatShift: (seatId: string, slot: number, isTaken: boolean) => { dx: number; lift: number; dg?: number };
  /** 집 안의 가구를 누른다. 누른 것의 이름을 돌려준다 */
  poke: (x: number, y: number, world: IWorld) => string | undefined;
  pokeNamed: (name: string, world: IWorld) => void;
  spots: (world: IWorld) => ISpot[];
  hasMusic: boolean;
}

const SKIES = {
  day: ["#a9d6f5", "#eaf6fb"],
  cloudy: ["#c6d2dc", "#eef1f4"],
  night: ["#232a55", "#56598f"],
} as const;

/** 화면 폭과 하늘 높이를 1로 본 자리다. scatter는 자리를 정수로 맞춰서 별이 화면 양 끝에만 뜬다 */
const STARS = (() => {
  const random = seeded(3);
  return Array.from({ length: 46 }, () => ({ x: random(), y: random(), roll: random() }));
})();

const MOON = { r: 34, cut: 30, dx: 16, dy: -10 };

/** 초승달. 하늘색 원으로 가리면 하늘의 색이 높이마다 달라서 가린 자리가 비쳐 보인다. 두 원이 만나는 점을 잇는 호 둘로 그린다 */
const moonPath = (x: number, y: number) => {
  const { r, cut, dx, dy } = MOON;
  const apart = Math.hypot(dx, dy);
  const toward = Math.atan2(dy, dx);
  const outer = Math.acos((r * r + apart * apart - cut * cut) / (2 * r * apart));
  const inner = Math.acos((cut * cut + apart * apart - r * r) / (2 * cut * apart));
  const path = new Path2D();
  path.arc(x, y, r, toward + outer, toward - outer + Math.PI * 2);
  path.arc(x + dx, y + dy, cut, toward + Math.PI + inner, toward + Math.PI - inner, true);
  path.closePath();
  return path;
};

/** 멀리 있는 것은 화면이 움직인 거리의 이만큼만 따라온다 */
const FAR_DRAG = 0.55;
const CLOUD_DRAG = 0.75;

/** 그림을 구워 두는 화소 배율의 상한. 넓은 방과 큰 나무를 기기 배율대로 구우면 메모리를 너무 쓴다 */
const BAKE_RATIO = 2.6;

const WATERS = {
  sea: { day: ["#7cc4e6", "#c4ecf6"], night: ["#3d5a8c", "#6b8fb8"], swell: 1 },
  lake: { day: ["#8fd3e2", "#cdeff0"], night: ["#3a5f86", "#6f97b4"], swell: 0.3 },
} as const;

const createOutdoor = (venue: IVenue, look: ILook): IScene => {
  const layout = LAYOUTS[venue.id as TOutdoorId];
  const kiln = createStillKiln();
  const isNight = !!look.sky?.night;
  const far = layout.far(look);
  const flats = layout.flats(look);
  const stands = layout.stands(look);
  const fronts = layout.fronts();
  const water = layout.water && WATERS[layout.water];
  const clouds = [0.9, 1.3, 0.7, 1.1, 0.8].map((k, index) => ({ piece: flat(<Cloud k={k} />, 0, 0), x: 140 + index * 330, y: 150 + ((index * 67) % 150), speed: 5 + index * 1.7 }));

  let time = 0;
  const find = <T extends { id: string }>(list: readonly T[], id: string, what: string) => {
    const found = list.find(each => each.id === id);
    if (!found) throw new Error(`${venue.id}에 ${what} ${id}가 없어요`);
    return found;
  };
  const props = (layout.props ?? []).map(make =>
    make({
      venue,
      look,
      isNight,
      kiln,
      horizon: layout.horizon,
      now: () => time,
      toy: id => find(venue.toys, id, "놀 것"),
      seat: id => find(venue.seats, id, "앉는 자리"),
      piece: id => stands.find(piece => piece.id === id),
    }),
  );
  const plays = new Map<string, IToyPlay>(props.flatMap(prop => Object.entries(prop.toys ?? {})));

  const ballToy = venue.toys.find(toy => toy.kind === "ball");
  const ball: IBall | undefined = ballToy && { x: ballToy.x, ground: ballToy.ground, vx: 0, vg: 0, lift: 0, vz: 0, angle: 0 };
  const ballArt = ballToy && runsOf(layout.ball?.node ?? <Ball />).inks;
  const ballRadius = layout.ball?.radius ?? 16;

  const drawSky = (ctx: CanvasRenderingContext2D, view: ISceneView) => {
    const [top, bottom] = SKIES[isNight ? "night" : look.sky?.kind === "clear" || !look.sky ? "day" : "cloudy"];
    const fill = ctx.createLinearGradient(0, Math.min(view.top, layout.horizon - 620), 0, layout.horizon + 40);
    fill.addColorStop(0, top);
    fill.addColorStop(1, bottom);
    ctx.fillStyle = fill;
    ctx.fillRect(view.left, view.top, view.right - view.left, layout.horizon + 60 - view.top);
    const width = view.right - view.left;
    if (isNight) {
      for (const { x, y, roll } of STARS) {
        ctx.globalAlpha = 0.45 + 0.45 * Math.sin(time * (1 + roll * 2) + roll * 40);
        ctx.fillStyle = "#fff6c8";
        ctx.beginPath();
        ctx.arc(view.left + x * width, layout.horizon - 560 + y * 460, 1.6 + roll * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    const orbX = view.left + width * 0.78;
    const orbY = layout.horizon - 330;
    ctx.fillStyle = isNight ? "#fff3c4" : "#ffd36b";
    ctx.strokeStyle = "#2d2b28";
    ctx.lineWidth = 3;
    ctx.lineJoin = "round";
    const orb = isNight ? moonPath(orbX, orbY) : new Path2D();
    if (!isNight) orb.arc(orbX, orbY, 42, 0, Math.PI * 2);
    ctx.fill(orb);
    ctx.stroke(orb);
    for (const prop of props) prop.sky?.(ctx, view);
    const span = venue.span[1] - venue.span[0] + 600;
    ctx.save();
    ctx.translate(view.left * CLOUD_DRAG, 0);
    ctx.globalAlpha = isNight ? 0.3 : 1;
    for (const cloud of clouds) {
      const x = ((cloud.x + time * cloud.speed) % span) - 200;
      ctx.save();
      ctx.translate(x * (1 - CLOUD_DRAG) * 2.4, layout.horizon - 560 + cloud.y);
      for (const run of cloud.piece.runs) kiln.draw(ctx, run.inks);
      ctx.restore();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  };

  const drawWater = (ctx: CanvasRenderingContext2D, view: ISceneView, { day, night, swell }: (typeof WATERS)[keyof typeof WATERS]) => {
    const [top, bottom] = isNight ? night : day;
    const fill = ctx.createLinearGradient(0, layout.horizon, 0, 640);
    fill.addColorStop(0, top);
    fill.addColorStop(1, bottom);
    ctx.fillStyle = fill;
    ctx.fillRect(view.left, layout.horizon, view.right - view.left, 180);
    ctx.strokeStyle = "#2d2b28";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(view.left, layout.horizon);
    ctx.lineTo(view.right, layout.horizon);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.5 + swell * 0.3})`;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    for (let row = 0; row < 3; row++) {
      const y = layout.horizon + 30 + row * 30;
      const shift = Math.sin(time * 0.7 + row * 1.9) * 26 * swell;
      const first = Math.floor((view.left - shift) / 230) - 1;
      for (let i = first; i * 230 + shift < view.right + 230; i++) {
        const x = i * 230 + shift + row * 70;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 22, y - 8 * swell, x + 44, y);
        ctx.quadraticCurveTo(x + 66, y + 8 * swell, x + 88, y);
        ctx.stroke();
      }
    }
  };

  const swell = water?.swell ?? 0;
  const shoreAt = (x: number) => 598 + (Math.sin(x * 0.011 + time * 0.9 * swell) * 5 + Math.sin(x * 0.029 - time * 0.6 * swell) * 3) * (0.4 + swell * 0.6);

  const drawGround = (ctx: CanvasRenderingContext2D, view: ISceneView) => {
    const top = water ? 590 : layout.horizon + 36;
    const fill = ctx.createLinearGradient(0, top, 0, 1080);
    fill.addColorStop(0, layout.ground[0]);
    fill.addColorStop(1, layout.ground[1]);
    ctx.fillStyle = fill;
    if (!water) {
      ctx.fillRect(view.left, top, view.right - view.left, view.bottom - top + 2);
      return;
    }
    const edge = new Path2D();
    const from = Math.floor(view.left / 36) * 36 - 36;
    edge.moveTo(from, shoreAt(from));
    for (let x = from + 36; x < view.right + 72; x += 36) edge.lineTo(x, shoreAt(x));
    const land = new Path2D(edge);
    land.lineTo(view.right + 72, view.bottom + 2);
    land.lineTo(from, view.bottom + 2);
    land.closePath();
    ctx.fill(land);
    if (layout.water === "sea") {
      ctx.save();
      ctx.translate(0, 15);
      ctx.strokeStyle = "rgba(226, 198, 140, 0.5)";
      ctx.lineWidth = 26;
      ctx.stroke(edge);
      ctx.restore();
    }
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = layout.water === "sea" ? 9 : 5;
    ctx.stroke(edge);
    ctx.strokeStyle = "rgba(45, 43, 40, 0.55)";
    ctx.lineWidth = 1.8;
    ctx.save();
    ctx.translate(0, layout.water === "sea" ? -5 : -3);
    ctx.stroke(edge);
    ctx.restore();
  };

  const drawFar = (ctx: CanvasRenderingContext2D, view: ISceneView) => {
    ctx.save();
    ctx.translate(view.left * FAR_DRAG, 0);
    const seen = { ...view, left: view.left * (1 - FAR_DRAG), right: view.right - view.left * FAR_DRAG };
    // 언덕 그림 한 장이 화면보다 좁으면 옆으로 이어 붙인다.
    for (const piece of far) {
      const isTiled = piece.right - piece.left > 1200;
      for (let at = 0; at < (isTiled ? 2 : 1); at++) {
        const shifted = { ...piece, x: piece.x + at * 1660, left: piece.left + at * 1660, right: piece.right + at * 1660 };
        if (isSeen(shifted, seen)) drawPiece(ctx, kiln, shifted, time);
      }
    }
    ctx.restore();
  };

  const drawBall = (ctx: CanvasRenderingContext2D) => {
    if (!ball || !ballArt) return;
    const near = 1 / (1 + ball.lift / 90);
    ctx.fillStyle = `rgba(48, 38, 60, ${0.16 * near})`;
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.ground + 1, ballRadius * (0.7 + near * 0.3), 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(ball.x, ball.ground - ball.lift - ballRadius);
    ctx.rotate(ball.angle);
    ctx.translate(0, ballRadius);
    kiln.draw(ctx, ballArt);
    ctx.restore();
  };

  const glowsAt = (darkness: number) => {
    const glows: IGlow[] = [];
    if (darkness >= 0.05) {
      const strength = 0.2 + darkness * 0.9;
      for (const lamp of layout.lamps) glows.push({ x: lamp.x, y: lamp.ground + LAMP_GLASS_Y, r: 170, tint: "255, 226, 150", strength });
      for (const [x, y, r] of layout.windows) glows.push({ x, y, r, tint: "255, 214, 126", strength: strength * 0.8 });
    }
    for (const prop of props) if (prop.glows) glows.push(...prop.glows(darkness));
    return glows;
  };

  return {
    venue,
    isNight,
    weather: look.sky?.kind ?? "clear",
    frame: { top: 0, bottom: 1070 },
    resize: ratio => kiln.setRatio(Math.min(ratio, BAKE_RATIO)),
    release: () => kiln.release(),
    update(dt, world) {
      time += dt;
      for (const prop of props) prop.update?.(dt, world);
      if (!ball) return;
      const speed = Math.hypot(ball.vx, ball.vg * DEPTH);
      if (speed < 4 && ball.lift === 0) {
        ball.vx = ball.vg = 0;
        return;
      }
      const drag = Math.exp(-dt * (ball.lift > 0 ? 0.5 : 1.7));
      ball.vx *= drag;
      ball.vg *= drag;
      const next = { x: ball.x + ball.vx * dt, ground: ball.ground + ball.vg * dt };
      const fitted = fitTo(venue, next.x, next.ground);
      // 막힌 곳이나 바닥 끝에 닿으면 튕겨 나온다.
      if (Math.abs(fitted.x - next.x) > 0.01) ball.vx *= -0.6;
      if (Math.abs(fitted.ground - next.ground) > 0.01) ball.vg *= -0.6;
      ball.x = fitted.x;
      ball.ground = fitted.ground;
      ball.angle += (ball.vx * dt) / ballRadius;
      ball.vz -= 1500 * dt;
      ball.lift += ball.vz * dt;
      if (ball.lift <= 0) {
        ball.lift = 0;
        ball.vz = ball.vz < -120 ? -ball.vz * 0.5 : 0;
      }
    },
    drawBack(ctx, view) {
      drawSky(ctx, view);
      if (water) drawWater(ctx, view, water);
      drawFar(ctx, view);
      drawGround(ctx, view);
      for (const piece of flats) if (isSeen(piece, view)) drawPiece(ctx, kiln, piece, time);
      for (const prop of props) prop.back?.(ctx, view);
    },
    drawables(view) {
      const list: IDrawable[] = [];
      for (const piece of stands) if (isSeen(piece, view)) list.push({ ground: piece.ground, draw: ctx => drawPiece(ctx, kiln, piece, time) });
      for (const prop of props) if (prop.drawables) list.push(...prop.drawables(view));
      if (ball) list.push({ ground: ball.ground, draw: drawBall });
      return list;
    },
    drawFront(ctx, view) {
      for (const prop of props) prop.front?.(ctx, view);
      for (const piece of fronts) if (isSeen(piece, view)) drawPiece(ctx, kiln, piece, time);
    },
    drawLights(ctx, darkness, blend = "screen") {
      ctx.save();
      ctx.globalCompositeOperation = blend;
      for (const each of glowsAt(darkness)) glow(ctx, each.x, each.y, each.r, each.tint, each.strength);
      for (const prop of props) prop.lights?.(ctx, darkness);
      ctx.restore();
    },
    glows: glowsAt,
    toyAt: toy => (toy.kind === "ball" && ball ? ball : toy),
    verbOf(toy) {
      const play = plays.get(toy.id);
      return play?.verb ? play.verb() : toy.verb;
    },
    use(toy, world) {
      const play = plays.get(toy.id);
      const value = play?.roll?.(world) ?? 1;
      play?.apply(value, world);
      return value;
    },
    apply: (toyId, value, world) => plays.get(toyId)?.apply(value, world),
    states() {
      const states: Record<string, number> = {};
      for (const [id, play] of plays) if (play.state) states[id] = play.state();
      return states;
    },
    ball,
    kick(from, power) {
      if (!ball) return;
      const dx = ball.x - from.x;
      const dy = (ball.ground - from.ground) * DEPTH;
      const size = Math.max(1, Math.hypot(dx, dy));
      ball.vx = (dx / size) * power;
      ball.vg = ((dy / size) * power) / DEPTH;
      ball.vz = power * 0.9;
    },
    seatShift(seatId, slot, isTaken) {
      for (const prop of props) {
        const shift = prop.seatShift?.(seatId, slot, isTaken);
        if (shift) return shift;
      }
      return { dx: 0, lift: 0 };
    },
    poke: () => undefined,
    pokeNamed: () => {},
    spots: () => [],
    get hasMusic() {
      return props.some(prop => prop.hasMusic?.());
    },
  };
};

const WALL_CUT = "#fff6ec";
/** 벽과 바닥이 만나는 높이 */
const WALL_FOOT = 206;
const CEILING = -150;
/** 방바닥이 끝나는 높이. 그 아래는 집을 잘라 본 단면과 마당이다 */
const FLOOR_EDGE = 404;
const YARD = 452;

/** 집 안. 방 그림 둘레에 지붕과 벽 두께, 마당을 덧그려서 집을 잘라 본 단면처럼 보인다 */
const createHome = (venue: IVenue, home: IHome, sky: TSky | null | undefined): IScene => {
  const room = createRoom();
  const kiln = createStillKiln();
  const door = pieceOf(<HomeDoor />, HOME_DOOR.x, WALL_FOOT + 2, { isFlat: true });
  const mat = pieceOf(<DoorMat />, HOME_DOOR.x, WALL_FOOT + 6, { isFlat: true });
  const [left, right] = venue.span;
  const middle = (left + right) / 2;
  const roofColor = houseLookOf(home, false).roof;
  const roof = pieceOf(
    <>
      <path d={`M${middle + 150} -318 L${middle + 150} -420 L${middle + 206} -420 L${middle + 206} -262 Z`} fill="#e3b9a0" />
      <path d={`M${middle + 142} -420 h72 v-16 h-72 Z`} fill="#c98f76" />
      <path d={`M${left - 70} ${CEILING + 4} L${middle} ${CEILING - 372} L${right + 70} ${CEILING + 4} Z`} fill={roofColor} />
      <path d={`M${middle - 180} -252 c50 -12 100 -12 140 -2 M${middle + 50} -250 c50 -10 100 -8 150 4 M${middle - 70} -370 c40 -8 100 -8 140 0`} strokeWidth={2.6} strokeOpacity={0.35} />
      <circle cx={middle} cy="-262" r="30" fill="#cfe6f7" />
      <path d={`M${middle} -292 v60 M${middle - 30} -262 h60`} strokeWidth={2.6} />
    </>,
    0,
    0,
    { isFlat: true },
  );
  const yard = [
    stand(<Bush k={1.1} />, left - 86, YARD + 6),
    stand(<Bush leaf="#9ccf9a" k={1.2} />, right + 92, YARD + 6),
    stand(<BigTree />, left - 230, YARD + 2),
    stand(<BigTree leaf="#8cc68f" />, right + 240, YARD + 2),
  ];
  let hasMusic = false;
  let time = 0;

  const paintOutside = (ctx: CanvasRenderingContext2D, view: ISceneView) => {
    const x = view.left - 2;
    const width = view.right - view.left + 4;
    const [top, bottom] = SKIES[sky?.night ? "night" : sky?.kind === "clear" || !sky ? "day" : "cloudy"];
    const fill = ctx.createLinearGradient(0, Math.min(view.top, CEILING - 420), 0, YARD);
    fill.addColorStop(0, top);
    fill.addColorStop(1, bottom);
    ctx.fillStyle = fill;
    ctx.fillRect(x, view.top - 2, width, YARD - view.top + 2);
    ctx.fillStyle = "#b4dba2";
    ctx.fillRect(x, YARD, width, view.bottom - YARD + 2);
  };

  return {
    venue,
    get isNight() {
      return room.isNight;
    },
    weather: sky?.kind ?? "clear",
    room,
    frame: { top: CEILING - 240, bottom: 560 },
    resize(ratio) {
      const baked = Math.min(ratio, BAKE_RATIO);
      room.set({ ratio: baked, box: { left: left - 30, right: right + 30, top: CEILING - 70, bottom: FLOOR_END } }, home, sky, false);
      kiln.setRatio(baked);
    },
    release: () => kiln.release(),
    update(dt, world) {
      time += dt;
      room.update(dt, world);
      hasMusic = room.hasMusic;
    },
    drawBack(ctx) {
      room.drawBack(ctx, false);
      drawPiece(ctx, kiln, door, 0);
      drawPiece(ctx, kiln, mat, 0);
    },
    drawables: () => [{ ground: room.floorBase, draw: ctx => room.drawFloorItems(ctx) }],
    drawFront(ctx, view) {
      room.drawCeiling(ctx);
      // 방 그림은 벽 밖으로도 이어져 있어서, 집 밖은 하늘과 마당으로 덮는다.
      // 옆과 위아래를 따로 칠하면 맞닿은 자리에 가는 금이 보여서, 방만 도려내고 한 번에 칠한다.
      ctx.save();
      ctx.beginPath();
      ctx.rect(view.left - 2, view.top - 2, view.right - view.left + 4, view.bottom - view.top + 4);
      ctx.rect(left, CEILING, right - left, FLOOR_EDGE - CEILING);
      ctx.clip("evenodd");
      paintOutside(ctx, view);
      ctx.restore();
      for (const piece of yard) if (isSeen(piece, view)) drawPiece(ctx, kiln, piece, time);
      ctx.strokeStyle = "#2d2b28";
      ctx.lineWidth = 3;
      for (const [x, y, width, height, fill] of [
        [left - 16, FLOOR_EDGE + 18, right - left + 32, YARD - FLOOR_EDGE - 14, "#c5cad6"],
        [left - 16, FLOOR_EDGE, right - left + 32, 18, "#c9966b"],
        [left - 16, CEILING - 8, 16, FLOOR_EDGE - CEILING + 8, WALL_CUT],
        [right, CEILING - 8, 16, FLOOR_EDGE - CEILING + 8, WALL_CUT],
        [left - 16, CEILING - 16, right - left + 32, 16, WALL_CUT],
      ] as const) {
        ctx.fillStyle = fill;
        ctx.fillRect(x, y, width, height);
        ctx.strokeRect(x, y, width, height);
      }
      drawPiece(ctx, kiln, roof, 0);
    },
    drawLights: (ctx, darkness, blend) => room.drawLights(ctx, darkness, blend),
    glows: () => [],
    toyAt: toy => toy,
    verbOf: toy => toy.verb,
    use: () => 0,
    apply: () => {},
    states: () => ({}),
    kick: () => {},
    seatShift: () => ({ dx: 0, lift: 0 }),
    poke(x, y, world) {
      if (x < left || x > right || y < CEILING || y > FLOOR_EDGE) return undefined;
      const spot = room.hit(x, y);
      if (!spot) return undefined;
      room.poke(spot, world);
      return spot.kind === "item" ? spot.name : "window";
    },
    pokeNamed: (name, world) => room.poke(name === "window" ? { kind: "window" } : { kind: "item", name }, world),
    spots: world => room.spots(world),
    get hasMusic() {
      return hasMusic;
    },
  };
};

export const createScene = (venue: IVenue, look: ILook): IScene =>
  venue.id === "myHome" ? createHome(venue, look.mine, look.sky) : venue.id === "partnerHome" ? createHome(venue, look.partner, look.sky) : createOutdoor(venue, look);

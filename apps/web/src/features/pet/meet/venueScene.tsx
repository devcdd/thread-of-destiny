import { type IWorld, type ISpot } from "@/features/pet/actor";
import type { IHome } from "@/features/pet/home";
import type { IStageExtra, IStagePlaced } from "@/features/pet/painter";
import type { IRoom } from "@/features/pet/room/roomPlan";
import { createRoom, FLOOR_END, isLampTime, whenOf, type TRoom, type TSky, type TWhen } from "@/features/pet/stageRoom";
import { isGreen, shiftOf } from "@/features/pet/gpu/tint";
import { createGround, settledOf, type TSurface } from "./groundPainter";
import { daylightOf, paintCloud, paintHaze, paintLowSun, paintMoon, paintSky, paintSun, SKY_TOP } from "./skyPainter";
import { paintWater } from "./waterPainter";
import { createMotes } from "./airPainter";
import { createStillKiln, type TStillKiln } from "./stillKiln";
import { createOurHome } from "@/features/pet/room/roomScene";
import { CEILING, createHomeShell } from "./homeShell";
import { seeded } from "./random";
import { Ball, GroundLantern, LAMP_GLASS_Y, LANTERN_FLAME_Y } from "./venueArt";
import { FRONT_EDGE, houseLookOf } from "./venueLayout";
import { LAYOUTS } from "./venueLayouts";
import { BAKE_RATIO, drawCast, drawNear, drawPiece, glow, isSeen, runsOf, stand, type IDrawable, type IGlow, type ILook, type ISceneView } from "./venuePieces";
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
  when: TWhen;
  /** 화면에서 해나 달이 떠 있는 자리. 집에는 없다 */
  orbAt?: (view: ISceneView) => { x: number; y: number; water?: readonly [top: number, bottom: number] };
  weather: TSky["kind"];
  /** 바깥 장소의 바닥 */
  surface?: TSurface;
  /** 집 안이면 그 방이다 */
  room?: TRoom;
  /**
   * 방을 GPU로 그릴 때 쓸 것. 벽과 가구는 room에서 읽고, extras는 벽에 얹는 문이다. drawOutside는 방을 뺀 집 둘레만 그린다.
   * 우리 방은 창이 여럿이고 가구의 자리가 저마다 달라서 windows와 placed로 따로 넘긴다
   */
  inside?: {
    home: IHome;
    extras: IStageExtra[];
    drawOutside: (ctx: CanvasRenderingContext2D, view: ISceneView) => void;
    windows?: readonly number[];
    placed?: () => IStagePlaced[];
  };
  /** 화면에 꼭 보여야 하는 세로 범위. 이보다 길게 보이는 화면은 위쪽 하늘이나 천장을 더 보여 준다 */
  frame: { top: number; bottom: number };
  /** 장면의 그림을 굽는 곳. 우리 방은 꾸미기를 바꾸면 새로 만든다 */
  readonly kiln: TStillKiln;
  /** 화면 크기나 배율이 바뀌면 구워 둔 그림을 다시 만든다 */
  resize: (ratio: number) => void;
  /** 구워 둔 그림을 버린다. 다른 장소에 가 있는 동안 메모리를 잡고 있지 않게 한다 */
  release: () => void;
  update: (dt: number, world: IWorld) => void;
  drawBack: (ctx: CanvasRenderingContext2D, view: ISceneView) => void;
  drawables: (view: ISceneView) => IDrawable[];
  drawFront: (ctx: CanvasRenderingContext2D, view: ISceneView) => void;
  /** 불빛이 번진 자리를 밝힌다. 그림이 있는 데만 밝힐 때는 blend를 source-atop으로 넘긴다 */
  /** 맑은 날에도 눈이 조금씩 날린다 */
  hasFlurry?: boolean;
  /** 카메라 앞에 떠다니는 것. 어둠을 씌운 뒤에 그린다 */
  drawAir?: (ctx: CanvasRenderingContext2D, view: ISceneView) => void;
  drawLights: (ctx: CanvasRenderingContext2D, darkness: number, blend?: GlobalCompositeOperation) => void;
  /** 바깥 장소와 우리 방에 켜진 불빛. 두 사람의 집에 켠 조명은 room에서 읽는다 */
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
  /** 우리 방만 있다. 가구를 옮길 때마다 장면을 새로 만들지 않고 바뀐 것만 반영한다 */
  setRoom?: (room: IRoom) => void;
}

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

/** 불빛 둘레에 뿌옇게 번지는 정도. 주변을 밝히는 일은 nightPainter가 한다 */
const BLOOM = 0.6;
/** 물가를 따라 긋는 줄. 물가에서 떨어진 거리, 굵기, 색이다 */
const SEA_FOAM = [[-9, 20, "rgba(196, 244, 236, 0.5)"], [2, 9, "rgba(255, 255, 255, 0.55)"], [0, 5.5, "#ffffff"], [-15, 3.4, "rgba(255, 255, 255, 0.72)"], [-29, 2.4, "rgba(255, 255, 255, 0.42)"]] as const;
const LAKE_FOAM = [[-6, 12, "rgba(206, 246, 232, 0.4)"], [0, 3.4, "rgba(255, 255, 255, 0.8)"], [-10, 1.8, "rgba(255, 255, 255, 0.4)"]] as const;
/** 뱃전에 부딪는 잔물결. 자리와 폭과 높이를 배의 폭에 견준 값이다 */
const BOAT_RIPPLES = [[-0.26, 0.16, 0.008], [0.2, 0.2, 0.014], [-0.02, 0.1, 0.034]] as const;
/** 물가의 높이 */
const SHORE = 598;
/** 물결이 물가를 밀고 당기는 정도 */
const SWELLS = { sea: 1, lake: 0.3 } as const;

/** 화면 끝에서 이만큼 바깥까지 미리 굽는다 */
const AHEAD = 460;

/** 눈이 덮은 땅의 색 */
const SNOW_SOIL = ["#dfe8f6", "#c6d4ec"] as const;
/** 노을이 질 때 불빛이 보이는 만큼의 어둠 */
const GOLDEN_DIM = 0.12;
const RAINY_DIM = 0.7;

/** 바람과 구름, 물결을 멈춰 둘 때의 시각. 0이면 나뭇잎이 모두 같은 쪽으로 기운다 */
const STILL_AIR = 9;

const createOutdoor = (venue: IVenue, look: ILook, isStill: boolean): IScene => {
  const layout = LAYOUTS[venue.id as TOutdoorId];
  const settled = settledOf(look.sky?.kind);
  const kiln = createStillKiln({ isSnowy: settled === "snowy" });
  const isNight = !!look.sky?.night;
  const when = whenOf(look.sky);
  /** 구름이 하늘을 덮어 달과 별이 흐린 날 */
  const isOvercast = look.sky?.kind === "cloudy" || look.sky?.kind === "rain" || look.sky?.kind === "snow";
  const far = layout.far(look);
  const flats = layout.flats(look);
  const lanterns = layout.lanterns ?? [];
  const isLampOn = isLampTime(look.sky);
  const stands = [...layout.stands(look), ...lanterns.map(({ x, ground }) => stand(<GroundLantern isLit={isLampOn} />, x, ground, 20))];
  const fronts = layout.fronts();
  const hangs = layout.hangs?.() ?? [];
  const boats = layout.boats?.(look) ?? [];
  const still = [...stands, ...flats, ...fronts, ...hangs, ...boats.map(({ piece }) => piece)];
  const { water } = layout;
  const light = daylightOf(look.sky);
  const clouds = [0.95, 1.35, 0.7, 1.15, 0.82].map((k, index) => ({ k, x: 140 + index * 330, y: 150 + ((index * 67) % 150), speed: 5 + index * 1.7 }));
  const soil = [shiftOf(layout.ground[0], -0.01, 1.35, isGreen(layout.ground[0]) ? -6 : 0), shiftOf(layout.ground[1], isGreen(layout.ground[1]) ? -0.075 : -0.03, 1.45, isGreen(layout.ground[1]) ? 5 : -4)] as const;
  const landTop = water ? 586 : layout.horizon + 36;
  const land = createGround(layout.surface ?? "grass", soil, landTop, settled);

  const motes = isStill || isNight || isOvercast ? undefined : createMotes(when === "golden" ? "255, 226, 164" : "255, 253, 232");

  let time = 0;
  /** 바람, 구름, 별, 물결이 쓰는 시각. 움직임 줄이기를 켜면 흐르지 않는다 */
  let air = isStill ? STILL_AIR : 0;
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

  /** 해와 달이 떠 있는 자리 */
  const orbXOf = (view: ISceneView) => view.left + (view.right - view.left) * 0.78;

  const orbYOf = () => (when === "golden" ? layout.horizon - 74 : Math.max(layout.horizon - 330, SKY_TOP + 92));

  const drawSky = (ctx: CanvasRenderingContext2D, view: ISceneView) => {
    paintSky(ctx, view, layout.horizon, light);
    const width = view.right - view.left;
    if (isNight) {
      for (const { x, y, roll } of STARS) {
        ctx.globalAlpha = (0.45 + 0.45 * Math.sin(air * (1 + roll * 2) + roll * 40)) * (isOvercast ? 0.22 : 1);
        ctx.fillStyle = "#fff6c8";
        ctx.beginPath();
        ctx.arc(view.left + x * width, layout.horizon - 560 + y * 460, 1.6 + roll * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    const orbX = orbXOf(view);
    const orbY = orbYOf();
    if (isNight) {
      ctx.globalAlpha = isOvercast ? 0.3 : 1;
      paintMoon(ctx, orbX, orbY, moonPath(orbX, orbY));
      ctx.globalAlpha = 1;
    }
    else if (when === "golden") paintLowSun(ctx, orbX, orbY, air);
    else if (look.sky?.kind !== "rain") paintSun(ctx, orbX, orbY, air, light === "cloudy");
    for (const prop of props) prop.sky?.(ctx, view);
    const span = venue.span[1] - venue.span[0] + 600;
    ctx.save();
    ctx.translate(view.left * CLOUD_DRAG, 0);
    ctx.globalAlpha = isNight ? 0.6 : 0.96;
    for (const [index, cloud] of clouds.entries()) {
      const x = ((cloud.x + air * cloud.speed) % span) - 200;
      paintCloud(ctx, x * (1 - CLOUD_DRAG) * 2.4, Math.max(layout.horizon - 560, SKY_TOP - 146) + cloud.y, cloud.k * 0.86, index, light);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  };

  const swell = water ? SWELLS[water] : 0;
  const shoreAt = (x: number) => SHORE + (Math.sin(x * 0.011 + air * 0.9 * swell) * 5 + Math.sin(x * 0.029 - air * 0.6 * swell) * 3) * (0.4 + swell * 0.6);

  const drawGround = (ctx: CanvasRenderingContext2D, view: ISceneView) => {
    if (!water) {
      land.draw(ctx, view);
      paintHaze(ctx, view, landTop, light);
      return;
    }
    const edge = new Path2D();
    const from = Math.floor(view.left / 36) * 36 - 36;
    edge.moveTo(from, shoreAt(from));
    for (let x = from + 36; x < view.right + 72; x += 36) edge.lineTo(x, shoreAt(x));
    const shore = new Path2D(edge);
    shore.lineTo(view.right + 72, view.bottom + 2);
    shore.lineTo(from, view.bottom + 2);
    shore.closePath();
    ctx.save();
    ctx.clip(shore);
    land.draw(ctx, view);
    ctx.restore();
    ctx.lineJoin = "round";
    if (water === "sea") {
      // 파도가 다녀간 젖은 모래
      for (const [dy, wide, alpha] of [[20, 40, 0.16], [12, 24, 0.24]] as const) {
        ctx.save();
        ctx.translate(0, dy);
        ctx.strokeStyle = isNight ? `rgba(70, 70, 110, ${alpha})` : `rgba(176, 132, 74, ${alpha})`;
        ctx.lineWidth = wide;
        ctx.stroke(edge);
        ctx.restore();
      }
    }
    // 밀려온 물의 앞자락. 얇은 물, 거품, 거품이 남긴 줄 순서로 겹친다.
    for (const [dy, wide, color] of water === "sea" ? SEA_FOAM : LAKE_FOAM) {
      ctx.save();
      ctx.translate(0, dy);
      ctx.strokeStyle = color;
      ctx.lineWidth = wide;
      ctx.stroke(edge);
      ctx.restore();
    }
  };

  const drawFar = (ctx: CanvasRenderingContext2D, view: ISceneView) => {
    ctx.save();
    ctx.translate(view.left * FAR_DRAG, 0);
    const seen = { ...view, left: view.left * (1 - FAR_DRAG), right: view.right - view.left * FAR_DRAG };
    // 언덕 그림 한 장이 화면보다 좁으면 옆으로 이어 붙인다.
    for (const piece of far) {
      const isTiled = piece.right - piece.left > 1200;
      for (let at = isTiled ? -1 : 0; at < (isTiled ? 2 : 1); at++) {
        const shifted = { ...piece, x: piece.x + at * 1660, left: piece.left + at * 1660, right: piece.right + at * 1660 };
        if (isSeen(shifted, seen)) drawPiece(ctx, kiln, shifted, air);
      }
    }
    ctx.restore();
  };

  const drawBoats = (ctx: CanvasRenderingContext2D, view: ISceneView) => {
    for (const { piece, isFar } of boats) {
      const drag = isFar ? view.left * FAR_DRAG : 0;
      if (!isSeen(piece, { ...view, left: view.left - drag, right: view.right - drag })) continue;
      const { x, y } = piece;
      const reach = piece.right - piece.left;
      ctx.save();
      ctx.translate(drag, 0);
      // 물에 비친 모습은 눌려 보이고, 잔물결에 옆으로 흔들린다.
      ctx.save();
      ctx.globalAlpha = 0.3;
      ctx.translate(x, y - 1);
      ctx.transform(1, 0, Math.sin(air * 1.7 + x) * 0.06, -0.46, 0, 0);
      ctx.translate(-x, -y);
      drawPiece(ctx, kiln, piece, air);
      ctx.restore();
      ctx.save();
      ctx.translate(x, y + Math.sin(air * 1.2 + x) * reach * 0.008);
      ctx.rotate(Math.sin(air * 0.9 + x * 1.3) * 0.018);
      ctx.translate(-x, -y);
      drawPiece(ctx, kiln, piece, air);
      ctx.restore();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.62)";
      ctx.lineCap = "round";
      ctx.lineWidth = 1.2 + reach * 0.004;
      ctx.beginPath();
      for (const [at, wide, dy] of BOAT_RIPPLES) {
        const middle = x + (at + Math.sin(air * 0.8 + at * 9) * 0.02) * reach;
        ctx.moveTo(middle - wide * reach, y + dy * reach);
        ctx.quadraticCurveTo(middle, y + (dy + 0.012) * reach, middle + wide * reach, y + dy * reach);
      }
      ctx.stroke();
      ctx.restore();
    }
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
    const dim = when === "golden" ? Math.max(darkness, GOLDEN_DIM) : isLampOn ? Math.max(darkness, RAINY_DIM) : darkness;
    if (dim >= 0.05) {
      const strength = 0.2 + dim * 0.9;
      for (const lamp of layout.lamps) glows.push({ x: lamp.x, y: lamp.ground + LAMP_GLASS_Y, ground: lamp.ground, r: 170, tint: "255, 226, 150", strength });
      for (const [x, y, r] of layout.windows) glows.push({ x, y, r, tint: "255, 214, 126", strength: strength * 0.8 });
      for (const { x, ground } of lanterns) {
        const flicker = strength * (0.94 + Math.sin(air * 5.3 + x) * 0.04 + Math.sin(air * 8.9 + x * 2) * 0.03);
        glows.push({ x, y: ground + LANTERN_FLAME_Y, ground, r: 78, tint: "255, 176, 92", strength: flicker * 0.8 }, { x, y: ground + LANTERN_FLAME_Y, ground, r: 30, tint: "255, 214, 140", strength: flicker * 2 });
      }
    }
    for (const prop of props) if (prop.glows) glows.push(...prop.glows(dim));
    return glows;
  };

  return {
    venue,
    isNight,
    when,
    orbAt: view => ({ x: orbXOf(view), y: orbYOf(), water: water && [layout.horizon, SHORE] }),
    weather: look.sky?.kind ?? "clear",
    hasFlurry: layout.hasFlurry,
    surface: settled === "snowy" ? "snow" : (layout.surface ?? "grass"),
    frame: { top: 0, bottom: 1070 },
    kiln,
    resize: ratio => kiln.setRatio(Math.min(ratio, BAKE_RATIO)),
    release() {
      kiln.release();
      land.release();
    },
    update(dt, world) {
      time += dt;
      if (!isStill) air += dt;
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
      if (water) paintWater(ctx, view, { kind: water, light, horizon: layout.horizon, shore: 604, time: air, orbX: orbXOf(view) });
      if (water) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(view.left, layout.horizon + 2, view.right - view.left, SHORE - layout.horizon + 20);
        ctx.clip();
        ctx.globalAlpha = water === "lake" ? 0.34 : 0.24;
        ctx.translate(0, layout.horizon + 4);
        ctx.transform(1, 0, Math.sin(air * 1.3) * 0.03, -0.62, 0, 0);
        ctx.translate(0, -layout.horizon);
        drawFar(ctx, view);
        ctx.restore();
      }
      drawFar(ctx, view);
      drawBoats(ctx, view);
      drawGround(ctx, view);
      kiln.layGround(ctx, water ? SHORE + 6 : landTop, settled === "snowy" ? SNOW_SOIL : soil);
      for (const prop of props) prop.ground?.(ctx, view);
      for (const piece of flats) if (isSeen(piece, view)) drawPiece(ctx, kiln, piece, air);
      if (light !== "cloudy") for (const piece of stands) if (isSeen(piece, { ...view, right: view.right + 160 })) drawCast(ctx, kiln, piece);
      for (const prop of props) prop.back?.(ctx, view);
    },
    drawables(view) {
      const list: IDrawable[] = [];
      for (const piece of stands) if (isSeen(piece, view)) list.push({ ground: piece.ground, draw: ctx => drawPiece(ctx, kiln, piece, air) });
      for (const prop of props) if (prop.drawables) list.push(...prop.drawables(view));
      if (ball) list.push({ ground: ball.ground, draw: drawBall });
      return list;
    },
    drawFront(ctx, view) {
      for (const prop of props) prop.front?.(ctx, view);
      for (const piece of fronts) {
        if (piece.ground >= FRONT_EDGE) drawNear(ctx, kiln, piece, view, air);
        else if (isSeen(piece, view)) drawPiece(ctx, kiln, piece, air);
      }
      for (const piece of hangs) drawNear(ctx, kiln, piece, view, air, true);
      // 걸어가면 곧 보일 것. 화면 끝에서 납작한 그림이 입체로 바뀌는 것이 보이지 않게 한다.
      const ahead = { ...view, left: view.left - AHEAD, right: view.right + AHEAD };
      for (const piece of still) {
        if (!isSeen(piece, ahead)) continue;
        for (const run of piece.runs) if (!kiln.warm(run.inks, piece.isFlat, piece.catchesSnow)) return;
      }
    },
    drawAir(ctx, view) {
      if (!isStill) for (const prop of props) prop.air?.(ctx, view);
      motes?.draw(ctx, view, air);
    },
    drawLights(ctx, darkness, blend = "screen") {
      ctx.save();
      ctx.globalCompositeOperation = blend;
      for (const each of glowsAt(darkness)) glow(ctx, each.x, each.y, each.r, each.tint, each.strength * BLOOM);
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

/** 방바닥이 끝나는 높이 */
const FLOOR_EDGE = 404;

/** 집 안. 방 그림 둘레에 지붕과 벽 두께, 마당을 덧그려서 집을 잘라 본 단면처럼 보인다 */
const createHome = (venue: IVenue, home: IHome, sky: TSky | null | undefined, isStill: boolean): IScene => {
  const room = createRoom();
  const [left, right] = venue.span;
  const shell = createHomeShell({ span: venue.span, doorX: HOME_DOOR.x, floorEdge: FLOOR_EDGE, roof: houseLookOf(home, false).roof, sky });
  let hasMusic = false;

  return {
    venue,
    get isNight() {
      return room.isNight;
    },
    when: whenOf(sky),
    weather: sky?.kind ?? "clear",
    room,
    kiln: shell.kiln,
    inside: { home, extras: shell.extras, drawOutside: shell.drawOutside },
    frame: { top: CEILING - 240, bottom: 560 },
    resize(ratio) {
      const baked = Math.min(ratio, BAKE_RATIO);
      room.set({ ratio: baked, box: { left: left - 30, right: right + 30, top: CEILING - 70, bottom: FLOOR_END } }, home, sky, false);
      shell.resize(baked);
    },
    release: () => shell.release(),
    update(dt, world) {
      if (!isStill) shell.update(dt);
      room.update(dt, world);
      hasMusic = room.hasMusic;
    },
    drawBack(ctx) {
      room.drawBack(ctx, false);
      shell.drawDoor(ctx);
    },
    drawables: () => [{ ground: room.floorBase, draw: ctx => room.drawFloorItems(ctx) }],
    drawFront(ctx, view) {
      room.drawCeiling(ctx);
      shell.drawOutside(ctx, view);
    },
    drawLights(ctx, darkness, blend) {
      shell.drawLights(ctx, darkness, blend, () => room.drawLights(ctx, darkness, blend));
    },
    glows: shell.glows,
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

/** isStill이면 바람과 구름, 물결을 멈춰 두고 집 둘레에 비와 눈을 내리지 않는다 */
export const createScene = (venue: IVenue, look: ILook, isStill = false): IScene =>
  venue.id === "ourRoom" ? createOurHome(venue, look.ours, look.sky, isStill) : venue.id === "myHome" ? createHome(venue, look.mine, look.sky, isStill) : venue.id === "partnerHome" ? createHome(venue, look.partner, look.sky, isStill) : createOutdoor(venue, look, isStill);

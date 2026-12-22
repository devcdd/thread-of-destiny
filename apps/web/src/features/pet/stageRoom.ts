import { createElement } from "react";
import type { IWeather } from "@/features/map/api";
import { ZONE_FURNITURE_ART } from "./components/furnitureArt";
import { Floor, FURNITURE, GLASS, ROOM_LIFT, skyOf, Wall, WindowFrame, WindowGlass } from "./components/Scenery";
import { springTo, type ISpot, type ISpring, type IWorld } from "./actor";
import { CURTAINS, FLOORS, FURNITURE_ZONES, isSameHome, type IHome } from "./home";
import { boxOf, drawInks, inkOfNode, inkOfSvg, pathOf, type IBox, type IInk } from "./ink";

/** 창밖에 보일 하늘 */
export type TSky = Pick<IWeather, "kind" | "night">;

/** canvas에서 방 그림(360 x 330)의 원점이 놓이는 자리와 화소 배율 */
export interface IView {
  width: number;
  height: number;
  ratio: number;
  originX: number;
  originY: number;
}

interface ISprite {
  image: HTMLCanvasElement;
  left: number;
  top: number;
  width: number;
  height: number;
}

const ROOM_WIDTH = 3;
const FURNITURE_SHADE = "rgba(48, 38, 82, 0.12)";

/** 움직이지 않는 그림은 한 번만 그려 두고 옮겨 찍는다 */
const bake = (box: IBox, ratio: number, draw: (ctx: CanvasRenderingContext2D) => void): ISprite => {
  const left = Math.floor(box.left - 2);
  const top = Math.floor(box.top - 2);
  const width = Math.ceil(box.right + 2) - left;
  const height = Math.ceil(box.bottom + 2) - top;
  const image = document.createElement("canvas");
  image.width = Math.max(1, Math.round(width * ratio));
  image.height = Math.max(1, Math.round(height * ratio));
  const ctx = image.getContext("2d")!;
  ctx.setTransform(ratio, 0, 0, ratio, -left * ratio, -top * ratio);
  draw(ctx);
  return { image, left, top, width: image.width / ratio, height: image.height / ratio };
};

const stamp = (ctx: CanvasRenderingContext2D, sprite: ISprite) => ctx.drawImage(sprite.image, sprite.left, sprite.top, sprite.width, sprite.height);

type TLayer = "wall" | "low" | "rug" | "back" | "floor" | "ceiling";

interface IItem {
  name: string;
  layer: TLayer;
  sprite: ISprite;
  /** 그림에서 따로 움직이는 조각. 시곗바늘, 물고기, 고양이 꼬리다 */
  moving: IInk[];
  box: IBox;
  /** 걸려 있는 것은 위, 바닥에 놓인 것은 아래가 고정되어 흔들린다 */
  pivotX: number;
  pivotY: number;
  isHung: boolean;
  swing: ISpring;
  squash: ISpring;
  /** 새로 놓은 가구가 위에서 떨어지는 높이 */
  drop: ISpring;
  /** 불을 켜고 끄는 가구만 쓴다. 누른 적이 없으면 밤에 저절로 켜진다 */
  isLit?: boolean;
  playing: number;
}

const BASE_LAYERS: Record<string, TLayer> = { frame: "low", shelf: "low", rug: "rug", lamp: "back", plant: "back" };
const BASE_HUNG = new Set(["frame"]);
const ZONE_LAYERS = { wall: "wall", ceiling: "ceiling", corner: "ceiling", left: "floor", right: "floor" } as const;
/** 바닥 가구의 밑변. 캐릭터가 이보다 뒤에 서면 가구에 가린다 */
const FLOOR_BASE = 300;
const MOVING_PARTS = new Set(["hands", "fish", "tail", "steam"]);

const LIGHTS: Record<string, { x: number; y: number; r: number }[]> = {
  lamp: [{ x: 40, y: 128, r: 86 }],
  pendant: [{ x: 204, y: 42, r: 120 }],
  moon: [{ x: 56, y: 237, r: 78 }],
  lights: [31, 61, 91, 150, 180, 211, 269, 299, 329].map(x => ({ x, y: 33, r: 26 })),
  tree: [{ x: 42, y: 278, r: 22 }, { x: 60, y: 281, r: 22 }, { x: 76, y: 276, r: 22 }, { x: 48, y: 250, r: 22 }, { x: 66, y: 249, r: 22 }, { x: 56, y: 176, r: 34 }],
};

const buildItem = (name: string, ratio: number): IItem | undefined => {
  const zone = FURNITURE_ZONES[name];
  const node = zone ? ZONE_FURNITURE_ART[name] : FURNITURE[name];
  if (!node) return undefined;
  const lifted = zone ? node : createElement("g", { transform: `translate(0 ${-ROOM_LIFT})` }, node);
  const inks = inkOfNode(lifted, { width: ROOM_WIDTH, seed: 7, wobble: 1.4 });
  const still = inks.filter(ink => !MOVING_PARTS.has(ink.part));
  const box = boxOf(still);
  const layer = zone ? ZONE_LAYERS[zone] : (BASE_LAYERS[name] ?? "back");
  const isHung = zone ? zone === "wall" || zone === "ceiling" || zone === "corner" : BASE_HUNG.has(name);
  const isWide = name === "garland" || name === "lights";
  return {
    name,
    layer,
    sprite: bake(box, ratio, ctx => drawInks(ctx, still, { shade: FURNITURE_SHADE })),
    moving: inks.filter(ink => MOVING_PARTS.has(ink.part)),
    box,
    pivotX: isWide ? 180 : (box.left + box.right) / 2,
    pivotY: isHung ? Math.max(box.top, -60) : box.bottom,
    isHung,
    swing: { p: 0, v: 0 },
    squash: { p: 0, v: 0 },
    drop: { p: 0, v: 0 },
    playing: 0,
  };
};

// 한 번 내려가는 높이. 같은 무늬를 위아래로 두 벌 두고 이만큼 내리면 처음과 똑같아져서 끊김 없이 되풀이된다.
const FALL = 96;
const RAIN_DROPS: [number, number][] = [
  [40, 6], [58, 30], [72, 70], [92, 16], [110, 52], [124, 84], [48, 60], [100, 88], [66, 4], [118, 22], [84, 44], [36, 90],
];
const SNOW_FLAKES: [number, number, number][] = [
  [42, 10, 2.4], [62, 40, 1.8], [80, 72, 2.6], [98, 20, 2], [116, 54, 2.4], [52, 86, 2], [108, 90, 1.8], [72, 8, 2], [126, 30, 2.2], [88, 50, 1.6],
];

const LIGHT_PATCH = inkOfSvg('<path d="M58 214 L112 213 L140 262 L62 264 Z M66 238 h64 M92 214 L104 263" fill="none"/>', { wobble: 0 });
const GLASS_INK = inkOfSvg(`<path d="${GLASS}"/>`, { wobble: 0 })[0]!;
const WALL_HEART = inkOfSvg('<path d="M0 10 c-8-5-13-9-13-15 0-4 3-7 6-7 3 0 5 2 7 5 2-3 4-5 7-5 3 0 6 3 6 7 0 6-5 10-13 15Z" fill="#f7b2c4" stroke-width="2.4"/>', { wobble: 0.6 });
const WALL_HEARTS: readonly (readonly [number, number, number])[] = [
  [200, 50, 1],
  [240, 150, 0.8],
  [168, 120, 0.7],
  [330, 160, 0.9],
  [20, 190, 0.8],
  [150, 30, 0.6],
  [-30, 110, 0.8],
  [392, 96, 0.8],
];

export type TRoomSpot = { kind: "item"; name: string } | { kind: "window" };

export const createRoom = () => {
  let view: IView | undefined;
  let home: IHome | undefined;
  let weather: TSky | null | undefined;
  let isNight = false;
  let items: IItem[] = [];
  let wall: ISprite | undefined;
  let floor: ISprite | undefined;
  let frame: IInk[] = [];
  let sky: IInk[] = [];
  let falling: "rain" | "snow" | undefined;
  let curtainSway: ISpring = { p: 0, v: 0 };
  let time = 0;
  /** 벽지나 바닥을 바꾸면 앞 그림을 위에 겹쳐 흐려지게 한다 */
  let fading: { wall?: ISprite; floor?: ISprite; left: number } | undefined;

  const wholeBox = (v: IView): IBox => ({ left: -v.originX, top: -v.originY, right: v.width - v.originX, bottom: v.height - v.originY });

  const paintWalls = (v: IView, next: IHome) => {
    const box = wholeBox(v);
    const node = skyOf(isNight, weather?.kind);
    sky = inkOfNode(node.scenery, { width: ROOM_WIDTH, wobble: 0.8 });
    falling = node.falling;
    frame = inkOfNode(createElement(WindowFrame, { curtain: CURTAINS[next.curtain].color }), { width: ROOM_WIDTH, seed: 7, wobble: 1.4 });
    const back = [...inkOfNode(createElement(Wall, { home: next }), { width: ROOM_WIDTH, wobble: 0.6 }), ...inkOfNode(createElement(WindowGlass, { sky: node }), { width: ROOM_WIDTH, wobble: 0 })];
    const ground = inkOfNode(createElement(Floor, { y: 224 - ROOM_LIFT, ...FLOORS[next.floor] }), { width: ROOM_WIDTH, wobble: 0.8 });
    wall = bake(box, v.ratio, ctx => {
      drawInks(ctx, back);
      // 천장 쪽이 살짝 어두워야 방이 깊어 보인다.
      const depth = ctx.createLinearGradient(0, box.top, 0, 200);
      depth.addColorStop(0, "rgba(72, 52, 96, 0.12)");
      depth.addColorStop(0.5, "rgba(72, 52, 96, 0)");
      ctx.fillStyle = depth;
      ctx.fillRect(box.left, box.top, box.right - box.left, 210 - box.top);
    });
    floor = bake({ ...box, top: 196 }, v.ratio, ctx => {
      drawInks(ctx, ground);
      const depth = ctx.createLinearGradient(0, 206, 0, 330);
      depth.addColorStop(0, "rgba(72, 44, 40, 0.13)");
      depth.addColorStop(0.35, "rgba(72, 44, 40, 0)");
      ctx.fillStyle = depth;
      ctx.fillRect(box.left, 207, box.right - box.left, 124);
    });
  };

  const isLit = (item: IItem) => !!LIGHTS[item.name] && (item.isLit ?? isNight);

  const drawMoving = (ctx: CanvasRenderingContext2D, item: IItem, part: string) => {
    const inks = item.moving.filter(ink => ink.part === part);
    if (inks.length === 0) return;
    ctx.save();
    if (part === "hands") {
      // 벽시계는 지금 시각을 가리킨다.
      const now = new Date();
      const minute = (now.getMinutes() / 60) * Math.PI * 2;
      const hour = ((now.getHours() % 12) / 12) * Math.PI * 2 + minute / 12;
      ctx.translate(202, 90);
      ctx.strokeStyle = "#2d2b28";
      ctx.lineCap = "round";
      for (const [angle, length, width] of [
        [hour, 8, 3],
        [minute, 13, 2.2],
      ] as const) {
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.sin(angle) * length, -Math.cos(angle) * length);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }
    if (part === "fish") {
      const speed = item.playing > 0 ? 3.4 : 0.9;
      const swim = Math.sin(time * speed);
      const side = Math.cos(time * speed) >= 0 ? 1 : -1;
      ctx.translate(54 + swim * 9, 246 + Math.sin(time * speed * 2.3) * 2.4 - Math.min(1, item.playing) * 5);
      ctx.scale(side, 1);
      ctx.translate(-52, -246);
    } else if (part === "tail") {
      ctx.translate(322, 286);
      ctx.rotate(Math.sin(time * (item.playing > 0 ? 9 : 1.6)) * 0.16);
      ctx.translate(-322, -286);
    } else {
      ctx.globalAlpha = 0.6;
      ctx.translate(Math.sin(time * 2) * 1.6, -((time * 5) % 5));
    }
    drawInks(ctx, inks);
    ctx.restore();
  };

  const drawItem = (ctx: CanvasRenderingContext2D, item: IItem) => {
    ctx.save();
    ctx.translate(item.pivotX, item.pivotY - item.drop.p);
    ctx.rotate(item.swing.p);
    ctx.scale(1 - item.squash.p * 0.7, 1 + item.squash.p);
    ctx.translate(-item.pivotX, -item.pivotY);
    drawMoving(ctx, item, "tail");
    stamp(ctx, item.sprite);
    drawMoving(ctx, item, "hands");
    drawMoving(ctx, item, "fish");
    drawMoving(ctx, item, "steam");
    ctx.restore();
  };

  const drawShadow = (ctx: CanvasRenderingContext2D, item: IItem) => {
    const half = ((item.box.right - item.box.left) / 2) * 0.96;
    ctx.fillStyle = `rgba(48, 38, 60, ${0.13 / (1 + item.drop.p / 60)})`;
    ctx.beginPath();
    ctx.ellipse(item.pivotX + 2, item.box.bottom - 1, half, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  const drawLayer = (ctx: CanvasRenderingContext2D, layer: TLayer) => {
    for (const item of items) {
      if (item.layer !== layer) continue;
      if (layer === "back" || layer === "floor") drawShadow(ctx, item);
      drawItem(ctx, item);
    }
  };

  const drawSky = (ctx: CanvasRenderingContext2D) => {
    ctx.save();
    ctx.translate(81, 108);
    ctx.scale(0.96, 0.96);
    ctx.translate(-81, -108);
    ctx.clip(pathOf(GLASS_INK));
    for (const ink of sky) {
      ctx.save();
      if (ink.part === "rays") {
        ctx.translate(104, 90);
        ctx.rotate(time * 0.26);
        ctx.translate(-104, -90);
      } else if (ink.part === "cloud") ctx.translate(Math.sin(time * 0.45) * 6, 0);
      else if (ink.part === "cloud-slow") ctx.translate(-Math.sin(time * 0.31) * 7, 0);
      drawInks(ctx, [ink], { alpha: ink.part === "star" ? 0.65 + Math.sin(time * 2.4) * 0.35 : ink.part === "star-late" ? 0.65 + Math.sin(time * 2.4 + 2.4) * 0.35 : 1 });
      ctx.restore();
    }
    if (falling === "rain") {
      ctx.strokeStyle = isNight ? "#a9c8ef" : "#5b7fa6";
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.beginPath();
      const fall = (time * 175) % FALL;
      for (const [x, y] of RAIN_DROPS)
        for (const dy of [0, -FALL]) {
          ctx.moveTo(x, y + 60 + dy + fall);
          ctx.lineTo(x - 2, y + 67 + dy + fall);
        }
      ctx.stroke();
    } else if (falling === "snow") {
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = isNight ? "#9aa5c4" : "#8a96a8";
      ctx.lineWidth = 1;
      const fall = (time * 19) % FALL;
      for (const [x, y, r] of SNOW_FLAKES)
        for (const dy of [0, -FALL]) {
          ctx.beginPath();
          ctx.arc(x + Math.sin(time * 1.3 + y) * 3, y + 60 + dy + fall, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
    }
    ctx.restore();
  };

  return {
    get isNight() {
      return isNight;
    },
    get isBusy() {
      return (
        !!fading ||
        Math.abs(curtainSway.p) + Math.abs(curtainSway.v) > 0.02 ||
        items.some(item => item.playing > 0 || Math.abs(item.swing.v) + Math.abs(item.squash.v) + Math.abs(item.drop.p) + Math.abs(item.swing.p) + Math.abs(item.squash.p) > 0.01)
      );
    },
    get hasMusic() {
      return items.some(item => (item.name === "turntable" || item.name === "guitar") && item.playing > 0);
    },
    /** 방이나 날씨, 화면 크기가 바뀌면 다시 그려 둔다. 새로 놓은 가구는 위에서 떨어진다 */
    set(nextView: IView, nextHome: IHome, nextWeather: TSky | null | undefined, isAnimated: boolean) {
      const isSameView = !!view && view.width === nextView.width && view.height === nextView.height && view.ratio === nextView.ratio;
      const isSameWeather = weather?.kind === nextWeather?.kind && isNight === !!nextWeather?.night;
      const isSameRoom = !!home && isSameHome(home, nextHome);
      if (isSameView && isSameWeather && isSameRoom) return;
      const before = home;
      const hasNewWalls = !before || before.wall !== nextHome.wall || before.pattern !== nextHome.pattern || before.floor !== nextHome.floor || before.curtain !== nextHome.curtain;
      if (isAnimated && before && isSameView && hasNewWalls) {
        fading = { wall, floor, left: 1 };
        if (before.curtain !== nextHome.curtain) curtainSway.v += 5;
      }
      weather = nextWeather;
      isNight = !!nextWeather?.night;
      if (!isSameView || !isSameWeather || hasNewWalls) paintWalls(nextView, nextHome);
      const kept = new Map(items.map(item => [item.name, item]));
      items = nextHome.furniture.flatMap(name => {
        const old = kept.get(name);
        if (old && isSameView) return [old];
        const item = buildItem(name, nextView.ratio);
        if (!item) return [];
        if (old) Object.assign(item, { isLit: old.isLit, playing: old.playing });
        else if (isAnimated && before) {
          if (item.isHung) {
            item.swing.v = 3.4;
            item.squash.p = -0.5;
          } else item.drop.p = 90;
        }
        return [item];
      });
      view = nextView;
      home = nextHome;
    },
    update(dt: number, world: IWorld) {
      time += dt;
      if (fading) {
        fading.left -= dt / 0.32;
        if (fading.left <= 0) fading = undefined;
      }
      springTo(curtainSway, 0, 0.9, 0.16, dt);
      for (const item of items) {
        const wasPlaying = item.playing;
        item.playing = Math.max(0, item.playing - dt);
        if (item.drop.p > 0) {
          item.drop.v -= 1500 * dt;
          item.drop.p += item.drop.v * dt;
          if (item.drop.p <= 0) {
            item.squash.v = Math.max(-4.4, item.drop.v / 90);
            item.drop.p = 0;
            item.drop.v = 0;
            world.haptic("soft");
            for (const side of [-1, 1]) world.emit("dust", item.pivotX + side * 26, item.box.bottom - 2, { vx: side * 44 });
          }
        }
        if (wasPlaying > 0 && (item.name === "turntable" || item.name === "guitar")) {
          item.squash.p += (Math.abs(Math.sin(time * 6.6)) * 0.05 - 0.025 - item.squash.p) * Math.min(1, dt * 14);
          if (Math.floor(time / 0.42) !== Math.floor((time - dt) / 0.42)) world.emit("note", item.pivotX + (world.random() - 0.5) * 50, item.box.top + 14);
          continue;
        }
        if (wasPlaying > 0 && item.name === "fishbowl" && Math.floor(time / 0.24) !== Math.floor((time - dt) / 0.24)) world.emit("bubble", item.pivotX + (world.random() - 0.5) * 24, 226, { size: 0.5 });
        springTo(item.swing, 0, item.isHung ? 1.15 : 3, item.isHung ? 0.1 : 0.2, dt);
        springTo(item.squash, 0, 3.6, 0.2, dt);
      }
    },
    drawBack(ctx: CanvasRenderingContext2D, isLove: boolean) {
      if (!wall || !floor) return;
      stamp(ctx, wall);
      if (fading?.wall) {
        ctx.globalAlpha = Math.max(0, fading.left);
        stamp(ctx, fading.wall);
        ctx.globalAlpha = 1;
      }
      if (isLove)
        for (const [i, [x, y, k]] of WALL_HEARTS.entries()) {
          const beat = k * (1 + Math.max(0, Math.sin(time * 5.2 + i)) * 0.2);
          ctx.save();
          ctx.translate(x, y + Math.sin(time * 1.6 + i) * 4);
          ctx.scale(beat, beat);
          drawInks(ctx, WALL_HEART);
          ctx.restore();
        }
      drawSky(ctx);
      for (const ink of frame)
        drawInks(ctx, [ink], {
          warp:
            ink.part === "curtain"
              ? (x, y, out) => {
                  const hem = Math.max(0, (y - 58) / 98);
                  out.x = x + (Math.sin(time * 0.8 + y * 0.045) * 1.3 + curtainSway.p * 7) * hem;
                  out.y = y;
                }
              : undefined,
        });
      drawLayer(ctx, "wall");
      drawLayer(ctx, "low");
      stamp(ctx, floor);
      if (fading?.floor) {
        ctx.globalAlpha = Math.max(0, fading.left);
        stamp(ctx, fading.floor);
        ctx.globalAlpha = 1;
      }
      if (!isNight && !falling && weather?.kind !== "cloudy") {
        ctx.fillStyle = "rgba(255, 249, 214, 0.42)";
        ctx.fill(pathOf(LIGHT_PATCH[0]!));
      }
      drawLayer(ctx, "rug");
      drawLayer(ctx, "back");
    },
    /** 바닥 가구. 캐릭터와 앞뒤를 견줘 그리게 밑변을 같이 준다 */
    floorBase: FLOOR_BASE,
    drawFloorItems: (ctx: CanvasRenderingContext2D) => drawLayer(ctx, "floor"),
    drawCeiling: (ctx: CanvasRenderingContext2D) => drawLayer(ctx, "ceiling"),
    /** 켜 둔 조명의 번짐. 어두울수록 진하다 */
    drawLights(ctx: CanvasRenderingContext2D, darkness: number) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      for (const item of items) {
        if (!isLit(item)) continue;
        for (const [i, light] of LIGHTS[item.name]!.entries()) {
          const twinkle = item.name === "tree" || item.name === "lights" ? 0.72 + Math.sin(time * 3 + i * 1.9) * 0.28 : 0.94 + Math.sin(time * 1.7) * 0.06;
          const glow = ctx.createRadialGradient(light.x, light.y, 0, light.x, light.y, light.r);
          const strength = (0.26 + darkness * 0.42) * twinkle;
          glow.addColorStop(0, `rgba(255, 220, 140, ${strength})`);
          glow.addColorStop(0.45, `rgba(255, 206, 120, ${strength * 0.42})`);
          glow.addColorStop(1, "rgba(255, 200, 110, 0)");
          ctx.fillStyle = glow;
          ctx.fillRect(light.x - light.r, light.y - light.r, light.r * 2, light.r * 2);
        }
      }
      ctx.restore();
    },
    hit(x: number, y: number): TRoomSpot | undefined {
      const order: TLayer[] = ["floor", "ceiling", "back", "wall", "low"];
      for (const layer of order)
        for (const item of items)
          if (item.layer === layer && x > item.box.left - 6 && x < item.box.right + 6 && y > Math.max(item.box.top, -40) - 6 && y < item.box.bottom + 6) return { kind: "item", name: item.name };
      return x > 18 && x < 146 && y > 52 && y < 160 ? { kind: "window" } : undefined;
    },
    /** 누른 가구가 저마다 다르게 답한다 */
    poke(spot: TRoomSpot, world: IWorld) {
      if (spot.kind === "window") {
        curtainSway.v += 6;
        world.haptic("light");
        world.emit(isNight ? "sparkle" : falling === "rain" ? "sweat" : "leaf", 82, 120, { vx: 40, vy: isNight ? -40 : -60 });
        return;
      }
      const item = items.find(each => each.name === spot.name);
      if (!item) return;
      world.haptic("light");
      if (item.isHung) item.swing.v += (world.random() < 0.5 ? -1 : 1) * (item.name === "garland" || item.name === "lights" ? 0.5 : 2);
      else item.squash.v -= item.name === "beanbag" || item.name === "sofa" || item.name === "teddy" ? 3 : 1.9;
      const x = item.pivotX;
      const top = Math.max(0, item.box.top) + 8;
      if (LIGHTS[item.name]) {
        item.isLit = !isLit(item);
        if (item.isLit) world.emit("sparkle", x, top);
        return;
      }
      if (item.name === "turntable" || item.name === "guitar") item.playing = item.playing > 0 ? 0 : 9;
      else if (item.name === "fishbowl") item.playing = 2.4;
      else if (item.name === "cat") {
        item.playing = 1.6;
        world.emit("heart", x - 14, top, { size: 0.9 });
      } else if (item.name === "plant" || item.name === "hanging") for (let i = 0; i < 3; i++) world.emit("leaf", x + (i - 1) * 12, top + 14, { vx: (i - 1) * 46, vy: -50 });
      else if (item.name === "teddy" || item.name === "calendar" || item.name === "frame" || item.name === "photos" || item.name === "sofa" || item.name === "balloons") world.emit("heart", x, top, { size: 0.95 });
      else if (item.name === "clock") for (const side of [-1, 1]) world.emit("note", x + side * 24, top);
      else world.emit("sparkle", x, top);
    },
    /** 캐릭터가 밟거나 앉으면 가구도 눌린다 */
    press(name: string) {
      const item = items.find(each => each.name === name);
      if (item) item.squash.v -= 3.2;
    },
    spots(world: IWorld): ISpot[] {
      const has = (name: string) => items.some(item => item.name === name);
      const spots: ISpot[] = [];
      // 캐릭터가 혼자 구경하는 것이라 휴대폰을 울리지 않고, 사용자가 켜고 끈 조명도 바꾸지 않는다.
      const quiet = { ...world, haptic: () => {} };
      const visit = (name: string) => (LIGHTS[name] ? this.press(name) : this.poke({ kind: "item", name }, quiet));
      const left = items.find(item => item.layer === "floor" && FURNITURE_ZONES[item.name] === "left");
      const right = items.find(item => item.layer === "floor" && FURNITURE_ZONES[item.name] === "right");
      if (left) {
        if (left.name === "beanbag") spots.push({ x: 56, ground: 303, seat: 5, faces: 1, act: "sit", onArrive: () => this.press("beanbag") });
        else spots.push({ x: 126, ground: 298, faces: -1, act: "admire", onArrive: () => visit(left.name) });
      }
      if (right) {
        if (right.name === "sofa") spots.push({ x: 274, ground: 303, seat: 4, faces: -1, act: "sit", onArrive: () => this.press("sofa") });
        else spots.push({ x: 234, ground: 298, faces: 1, act: "admire", onArrive: () => visit(right.name) });
      }
      if (has("rug")) spots.push({ x: 180, ground: 290, seat: -9, faces: 1, act: "sit" });
      spots.push({ x: 108, ground: world.back + 3, faces: -1, act: "admire" });
      return spots;
    },
  };
};

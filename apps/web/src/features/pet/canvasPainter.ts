import type { TActor } from "./actor";
import { BED_BACK, BED_FOOT, BED_FRONT, CHAIR, HALL, PARK_SKY, PAT_HAND } from "./components/stageArt";
import { parkLight, skyColors } from "./gpu/light";
import { tintPicture } from "./gpu/tint";
import { FLOORS } from "./home";
import { drawInks, inkOfNode } from "./ink";
import { settledOf } from "./meet/groundPainter";
import { seeded } from "./meet/random";
import { drawWeather } from "./meet/weatherPainter";
import { castsShadow, type IPainter, type IStageFrame, type IStageInterior, type IView } from "./painter";
import { bakePark, PARK_AREAS, PARK_TILE, releaseSheets, type TParkLayer, type TParkSheets } from "./parkPainter";
import type { ICharacterSpec } from "./parts.js";
import { drawFigure, figureOf, toStage } from "./rig";
import { ART_HEIGHT, CENTER_X } from "./stageView";

const starAt = seeded(41);
const PARK_STARS = Array.from({ length: 46 }, () => ({ x: starAt(), y: starAt() ** 1.3, r: 0.8 + starAt() * 1.1 }));

/** 연인 키우기를 canvas 2D로 그린다. 손그림의 제어점을 매 프레임 옮겨서 선째로 새로 긋는다 */
export const createCanvasPainter = (canvas: HTMLCanvasElement): IPainter => {
  const ctx = canvas.getContext("2d")!;
  const art = {
    bedBack: inkOfNode(BED_BACK, { width: 3.4, wobble: 1.4 }),
    bedFront: inkOfNode(BED_FRONT, { width: 3.4, wobble: 1.4 }),
    bedFoot: inkOfNode(BED_FOOT, { width: 3.4, wobble: 1.4 }),
    chair: inkOfNode(CHAIR, { width: 4, wobble: 1.4 }),
    hand: inkOfNode(PAT_HAND, { width: 2.6, wobble: 0.6 }),
    hall: inkOfNode(HALL, { width: 3, wobble: 1.2 }),
    parkSky: inkOfNode(PARK_SKY, { width: 3, wobble: 1 }),  };

  let kept: HTMLCanvasElement | undefined;
  /** 지금 그리는 장면. 아래 함수들이 같이 읽는다 */
  let frame!: IStageFrame;
  let view!: IView;

  const drawActor = (who: TActor, spec: ICharacterSpec) => {
    const { place, pose } = who;
    const height = Math.max(0, who.lift);
    const near = 1 / (1 + height / 110);
    if (castsShadow(frame)) {
      ctx.fillStyle = `rgba(48, 38, 60, ${0.17 * near})`;
      ctx.beginPath();
      ctx.ellipse(place.x, who.ground + 1, 46 * place.scale * (0.62 + near * 0.38), 7 * place.scale * (0.6 + near * 0.4), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    pose.boil = frame.isStill ? 0 : 0.28;
    drawFigure(ctx, figureOf(spec), pose, place);
  };

  const tiles = new Map<string, HTMLCanvasElement>();
  const parkSheets: TParkSheets = new Map();
  /** 매 프레임 색을 곱하지 않게 날씨와 시각에 맞춘 색으로 구워 둔다 */
  const tileOf = (layer: TParkLayer) => {
    const { when, state } = frame.room;
    const key = `${layer} ${state.kind} ${when}`;
    const cached = tiles.get(key);
    if (cached) return cached;
    if ([...tiles.keys()].some(each => each.startsWith(`${layer} `))) {
      tiles.clear();
      releaseSheets(parkSheets);
    }
    const bake = bakePark(layer, view.ratio, parkSheets, settledOf(state.kind));
    let step = bake.next();
    while (!step.done) step = bake.next();
    const image = step.value;
    tintPicture(image, parkLight(state.kind, when).tint);
    tiles.set(key, image);
    return image;
  };

  const drawTiled = (layer: TParkLayer, shift: number, from = 0) => {
    const tile = tileOf(layer);
    const { top, bottom } = PARK_AREAS[layer];
    const left = -view.originX;
    const offset = ((shift % PARK_TILE) + PARK_TILE) % PARK_TILE;
    for (let i = Math.floor((left + offset) / PARK_TILE); i <= Math.floor((left + view.width + offset) / PARK_TILE); i++) ctx.drawImage(tile, i * PARK_TILE - offset, from + top, PARK_TILE, bottom - top);
  };

  const drawPark = () => {
    const { actor, spec, mate, mateSpec, strolled, time, room } = frame;
    const { isNight } = room;
    const { kind } = room.state;
    const isOvercast = kind !== "clear" && kind !== "partly";
    const { top, low } = skyColors(kind, room.when);
    const skyFill = ctx.createLinearGradient(0, -view.originY, 0, 230);
    skyFill.addColorStop(0, top);
    skyFill.addColorStop(1, low);
    ctx.fillStyle = skyFill;
    ctx.fillRect(-view.originX, -view.originY, view.width, view.height);
    if (isNight && !isOvercast) {
      ctx.fillStyle = "#fff3d0";
      for (const { x, y, r } of PARK_STARS) ctx.fillRect(x * view.width - view.originX, y * (200 + view.originY) - view.originY, r, r);
      ctx.beginPath();
      ctx.arc(300, 58, 19, -2.2, 1.1);
      ctx.arc(309, 52, 17, 1.3, -2.4, true);
      ctx.fill();
    }
    // 해와 흰 구름은 맑은 낮에만 어울린다.
    for (const ink of isNight || isOvercast ? [] : art.parkSky) {
      ctx.save();
      if (ink.part === "rays") {
        ctx.translate(300, 58);
        ctx.rotate(time * 0.3);
        ctx.translate(-300, -58);
      } else if (ink.part) ctx.translate(-strolled * (ink.part === "cloud" ? 0.12 : 0.07), 0);
      drawInks(ctx, [ink]);
      ctx.restore();
    }
    drawTiled("hills", strolled * 0.25);
    drawTiled("trees", strolled * 0.6);
    drawTiled("path", strolled);
    if (mateSpec) drawActor(mate, mateSpec);
    if (spec) drawActor(actor, spec);
    drawTiled("front", strolled * 1.25);
    if (view.height - view.originY > ART_HEIGHT + 10) drawTiled("near", strolled * 1.5);
    drawTiled("canopy", strolled * 1.4, -view.originY);
    releaseSheets(parkSheets);
    drawWeather(ctx, { left: -view.originX, right: view.width - view.originX, top: -view.originY, bottom: view.height - view.originY }, kind, time, isNight);
  };

  const drawHall = () => {
    const { actor, spec, time } = frame;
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
    const { actor, time, snore } = frame;
    const sink = (1 - frame.bed) * (view.height - view.originY - 100);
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

  const drawRoom = () => {
    const { actor, spec, room, home, scene, bed, darkness } = frame;
    // 방이 커지는 중에 시트가 먼저 내려가면 바닥을 그려 둔 끝보다 아래가 보인다.
    if (frame.isGliding) {
      ctx.fillStyle = FLOORS[home.floor].color;
      ctx.fillRect(-view.originX, -view.originY, view.width, view.height);
    }
    const inside: IStageInterior = frame.interior ?? {
      drawBack: room.drawBack,
      drawables: () => [{ ground: room.floorBase - 1.5, draw: room.drawFloorItems }],
      drawCeiling: room.drawCeiling,
      drawLights: room.drawLights,
    };
    inside.drawBack(ctx, scene === "love");
    const isBedUp = bed > 0.02;
    // 손에 들렸거나 날아가는 동안은 가구와 천장 장식보다 앞에 있다.
    const isUp = !isBedUp && (actor.mode === "held" || actor.mode === "air");
    const row = inside.drawables();
    if (spec && !isBedUp && !isUp) row.push({ ground: actor.ground + 0.5, draw: () => drawActor(actor, spec) });
    for (const { draw } of row.sort((a, b) => a.ground - b.ground)) draw(ctx);
    if (spec && isBedUp) drawBed(spec);
    inside.drawCeiling(ctx);
    if (spec && isUp) drawActor(actor, spec);
    if (darkness > 0.005) {
      // 얼굴은 보이게 캐릭터 둘레만 덜 어둡게 한다.
      const face = toStage(actor.place, 100, 90);
      const dusk = ctx.createRadialGradient(face.x, face.y, 30, face.x, face.y, 230);
      dusk.addColorStop(0, `rgba(30, 26, 74, ${darkness * 0.26})`);
      dusk.addColorStop(1, `rgba(30, 26, 74, ${darkness * 0.56})`);
      ctx.fillStyle = dusk;
      ctx.fillRect(-view.originX, -view.originY, view.width, view.height);
    }
    inside.drawLights(ctx, darkness);
  };

  const drawHand = () => {
    const { actor } = frame;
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

  return {
    figureOf,
    resize(width, height) {
      canvas.width = width;
      canvas.height = height;
      // 떠 둔 앞 장면은 옛 크기라서 새 크기에 맞추면 늘어나 보인다.
      kept = undefined;
    },
    keepScene() {
      kept = document.createElement("canvas");
      kept.width = canvas.width;
      kept.height = canvas.height;
      kept.getContext("2d")!.drawImage(canvas, 0, 0);
    },
    draw(next) {
      frame = next;
      view = next.view;
      const { ratio, originX, originY } = view;
      ctx.setTransform(ratio, 0, 0, ratio, originX * ratio, originY * ratio);
      ctx.globalAlpha = 1;
      if (next.scene === "park") drawPark();
      else if (next.scene === "stage") drawHall();
      else drawRoom();
      drawHand();
      next.marks.draw(ctx);
      const { iris } = next;
      if (iris && kept) {
        const t = iris.t * iris.t * (3 - 2 * iris.t);
        const hole = new Path2D();
        hole.rect(-originX, -originY, view.width, view.height);
        hole.arc(iris.x, iris.y, t * Math.hypot(view.width, view.height), 0, Math.PI * 2);
        ctx.save();
        ctx.clip(hole, "evenodd");
        ctx.drawImage(kept, -originX, -originY, view.width, view.height);
        ctx.restore();
      } else kept = undefined;
      return true;
    },
    destroy() {
      kept = undefined;
    },
  };
};

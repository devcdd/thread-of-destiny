import type { TActor } from "./actor";
import { PAT_HAND } from "./careFood";
import { BED_BACK, BED_FOOT, BED_FRONT, CHAIR, HALL, PARK_SKY } from "./components/stageArt";
import { emptyCanvas } from "./discard";
import { parkLight, skyColors } from "./gpu/light";
import { fadeInks } from "./gpu/propLook";
import { tintPicture } from "./gpu/tint";
import { curledInks } from "./heldProp";
import { FLOORS } from "./home";
import { drawInks, inkOfNode } from "./ink";
import { settledOf } from "./meet/groundPainter";
import { seeded } from "./meet/random";
import { drawWeather } from "./meet/weatherPainter";
import { BLANKET_GRIP, blanketDropOf, blanketTopOf, castsShadow, DEFAULT_SKIN, eachMark, GRIP_SCALE, type IPainter, type IStageFrame, type IView } from "./painter";
import { bakePark, PARK_AREAS, PARK_TILE, releaseSheets, type TParkLayer, type TParkSheets } from "./parkPainter";
import type { ICharacterSpec } from "./parts.js";
import { drawFigure, figureOf, toStage } from "./rig";
import { stampMark } from "./stageMarks";
import { ART_HEIGHT, CENTER_X } from "./stageView";

const starAt = seeded(41);
const PARK_STARS = Array.from({ length: 46 }, () => ({ x: starAt(), y: starAt() ** 1.3, r: 0.8 + starAt() * 1.1 }));

/** 연인 키우기를 canvas 2D로 그린다. 손그림의 제어점을 매 프레임 옮겨서 선째로 새로 긋는다 */
/** 산책길 하늘을 끊어 칠하는 층의 수. GPU로 그리는 하늘과 같다 */
const SKY_STEPS = 5;

export const createCanvasPainter = (canvas: HTMLCanvasElement): IPainter => {
  const ctx = canvas.getContext("2d")!;
  const art = {
    bedBack: inkOfNode(BED_BACK, { width: 3.4, wobble: 1.4 }),
    bedFront: inkOfNode(BED_FRONT, { width: 3.4, wobble: 1.4 }),
    bedFoot: inkOfNode(BED_FOOT, { width: 3.4, wobble: 1.4 }),
    chair: inkOfNode(CHAIR, { width: 3, wobble: 1.4 }),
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
      ctx.ellipse(place.x, who.ground + 1, 28 * place.scale * (0.62 + near * 0.38), 7 * place.scale * (0.6 + near * 0.4), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    pose.boil = frame.isStill ? 0 : 0.28;
    drawFigure(ctx, figureOf(spec), pose, place);
  };

  const tiles = new Map<string, HTMLCanvasElement>();
  const parkSheets: TParkSheets = new Map();
  const dropTiles = () => {
    emptyCanvas(...tiles.values());
    tiles.clear();
    releaseSheets(parkSheets);
  };
  const dropKept = () => {
    emptyCanvas(kept);
    kept = undefined;
  };
  /** 매 프레임 색을 곱하지 않게 날씨와 시각에 맞춘 색으로 구워 둔다 */
  const tileOf = (layer: TParkLayer) => {
    const { when, state } = frame.room;
    const key = `${layer} ${state.kind} ${when}`;
    const cached = tiles.get(key);
    if (cached) return cached;
    if ([...tiles.keys()].some(each => each.startsWith(`${layer} `))) {
      dropTiles();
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
    const high = -view.originY;
    for (let step = 0; step < SKY_STEPS; step++) {
      ctx.fillStyle = low;
      ctx.fillRect(-view.originX, high + ((230 - high) * step) / SKY_STEPS, view.width, view.height);
      ctx.globalAlpha = 1 - (step + 0.5) / SKY_STEPS;
      ctx.fillStyle = top;
      ctx.fillRect(-view.originX, high + ((230 - high) * step) / SKY_STEPS, view.width, view.height);
      ctx.globalAlpha = 1;
    }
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
      drawInks(ctx, fadeInks([ink]));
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
    for (const ink of fadeInks(art.hall))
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
      ctx.fillStyle = i ? "rgba(255, 214, 236, 0.16)" : "rgba(255, 246, 200, 0.18)";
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
    drawInks(ctx, fadeInks(art.chair), { shade: "rgba(48, 38, 82, 0.14)" });
    ctx.restore();
    if (spec) drawActor(actor, spec);
  };

  const drawBed = (spec: ICharacterSpec) => {
    const { actor, time, tucked = { isIn: true, blanket: 1, grip: 0 } } = frame;
    const sink = (1 - frame.bed) * (view.height - view.originY - 100);
    ctx.save();
    ctx.translate(0, sink);
    drawInks(ctx, fadeInks(art.bedBack), { shade: "rgba(48, 38, 82, 0.14)" });
    ctx.restore();
    if (tucked.isIn) drawActor(actor, spec);
    const breath = Math.sin(time * 2.1);
    ctx.save();
    ctx.translate(CENTER_X, 336 + sink + blanketDropOf(tucked.blanket));
    ctx.scale(1, 1 + breath * 0.014);
    ctx.translate(-CENTER_X, -336);
    drawInks(ctx, fadeInks(art.bedFront), { shade: "rgba(48, 38, 82, 0.12)" });
    ctx.restore();
    if (tucked.isIn && tucked.grip > 0.01)
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(CENTER_X + side * BLANKET_GRIP * actor.stature, blanketTopOf(tucked.blanket) + sink);
        ctx.scale(-side * GRIP_SCALE * actor.stature, GRIP_SCALE * actor.stature);
        drawInks(ctx, curledInks("wrap", spec.skin ?? DEFAULT_SKIN)!, { alpha: tucked.grip });
        ctx.restore();
      }
    ctx.save();
    ctx.translate(0, sink);
    drawInks(ctx, fadeInks(art.bedFoot), { shade: "rgba(48, 38, 82, 0.14)" });
    ctx.restore();
    // 침대로 뛰어오르기 전과 뛰어내린 뒤에는 침대 앞에 서 있다.
    if (!tucked.isIn) drawActor(actor, spec);
  };

  const drawRoom = () => {
    const { actor, spec, room, home, scene, bed, darkness } = frame;
    // 방이 커지는 중에 시트가 먼저 내려가면 바닥을 그려 둔 끝보다 아래가 보인다.
    if (frame.isGliding) {
      ctx.fillStyle = FLOORS[home.floor].color;
      ctx.fillRect(-view.originX, -view.originY, view.width, view.height);
    }
    const { interior } = frame;
    (interior ?? room).drawBack(ctx, scene === "love");
    const isBedUp = bed > 0.02;
    // 손에 들렸거나 날아가는 동안은 가구와 천장 장식보다 앞에 있다.
    const isUp = !isBedUp && (actor.mode === "held" || actor.mode === "air");
    const row = interior?.drawables() ?? [];
    if (spec && !isBedUp && !isUp) row.push({ ground: actor.ground + 0.5, draw: () => drawActor(actor, spec) });
    for (const { draw } of row.sort((a, b) => a.ground - b.ground)) draw(ctx);
    if (spec && isBedUp) drawBed(spec);
    interior?.drawCeiling(ctx);
    if (spec && isUp) drawActor(actor, spec);
    if (darkness > 0.005) {
      // 얼굴은 보이게 캐릭터 둘레만 덜 어둡게 한다.
      const face = toStage(actor.place, 100, 38);
      const dusk = ctx.createRadialGradient(face.x, face.y, 30, face.x, face.y, 230);
      dusk.addColorStop(0, `rgba(30, 26, 74, ${darkness * 0.26})`);
      dusk.addColorStop(1, `rgba(30, 26, 74, ${darkness * 0.56})`);
      ctx.fillStyle = dusk;
      ctx.fillRect(-view.originX, -view.originY, view.width, view.height);
    }
    interior?.drawLights(ctx, darkness);
  };

  const drawHand = () => {
    const { hand } = frame;
    if (!hand || hand.alpha <= 0) return;
    ctx.save();
    ctx.translate(hand.x, hand.y);
    ctx.rotate(hand.angle);
    ctx.scale(hand.scale * hand.from, hand.scale);
    drawInks(ctx, PAT_HAND.inks, { alpha: hand.alpha });
    ctx.restore();
  };

  return {
    figureOf,
    resize(width, height) {
      canvas.width = width;
      canvas.height = height;
      // 떠 둔 앞 장면은 옛 크기라서 새 크기에 맞추면 늘어나 보인다.
      dropKept();
    },
    keepScene() {
      dropKept();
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
      eachMark(next, mark => stampMark(ctx, mark));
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
      } else dropKept();
      return true;
    },
    destroy() {
      dropKept();
      dropTiles();
      emptyCanvas(canvas);
    },
  };
};

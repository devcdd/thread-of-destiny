import type { IStageExtra } from "@/features/pet/painter";
import { isLampTime, whenOf, type TSky } from "@/features/pet/stageRoom";
import { createGround, settledOf } from "./groundPainter";
import { daylightOf, paintCloud, paintSky } from "./skyPainter";
import { drawWeather, type TKind } from "./weatherPainter";
import { createStillKiln } from "./stillKiln";
import { BigTree, Bush, DoorLamp, DoorLampShade, DoorMat, HomeDoor } from "./venueArt";
import { posy, tufts, wildBlooms } from "./venueLayout";
import { drawNear, drawPiece, glow, grow, isSeen, pieceOf, type IGlow, type ISceneView } from "./venuePieces";

const WALL_CUT = "#fff6ec";
/** 벽과 바닥이 만나는 높이 */
const WALL_FOOT = 206;
export const CEILING = -150;
/** 집 뒤로 흘러가는 구름. x는 집 가운데에서, y는 천장에서 잰다 */
const CLOUDS = [
  { x: -560, y: -190, k: 0.9, speed: 5 },
  { x: -300, y: 60, k: 0.6, speed: 3.4 },
  { x: 250, y: -250, k: 0.72, speed: 4.2 },
  { x: 520, y: 10, k: 1, speed: 5.6 },
] as const;
const CLOUD_SPAN = 1500;
/** 처마가 방 안으로 내려온 깊이 */
const EAVES = 5;
/** 방바닥이 끝나는 높이에서 마당까지. 그 사이는 집을 잘라 본 단면이다 */
const FOOTING = 48;
/** 화면 맨 아래에 걸치는 꽃과 덤불의 밑동 높이. 마당에서 잰다 */
const NEAR_FOOT = 118;

interface IMood {
  /** 위에서 아래로 곱하는 색 */
  shade: readonly string[];
  light?: readonly string[];
  /** 다락 창 둘레로 번지는 빛의 세기 */
  lamp?: number;
}

/** 때와 날씨마다 집 둘레를 물들이는 빛. 하늘은 이미 제 색이라 옅게만 입힌다 */
const MOODS: Partial<Record<TKind | "night" | "golden", IMood>> = {
  night: { shade: ["#c6cbf6", "#a5b0ec", "#8da6da"] },
  golden: { shade: ["#fff0e2", "#ffe6cc", "#ffdcbc"], light: ["rgba(255, 150, 90, 0.35)", "rgba(255, 158, 84, 0.5)"], lamp: 0.4 },
  rain: { shade: ["#d3dbea", "#c0cbe0", "#b2c0d8"], lamp: 0.55 },
  snow: { shade: ["#e8edf8", "#dfe7f5"], lamp: 0.5 },
  cloudy: { shade: ["#eef1f7", "#e6ebf4"] },
};

/** 방 그림 둘레에 덧그리는 지붕과 벽 두께, 마당, 문. 집을 잘라 본 단면처럼 보이게 한다. 두 사람의 집과 우리 방이 같이 쓴다 */
export const createHomeShell = ({ span: [left, right], doorX, floorEdge, roof: roofColor, sky }: { span: readonly [left: number, right: number]; doorX: number; floorEdge: number; roof: string; sky: TSky | null | undefined }) => {
  const settled = settledOf(sky?.kind);
  const kiln = createStillKiln({ isSnowy: settled === "snowy" });
  const door = pieceOf(<HomeDoor />, doorX, WALL_FOOT + 2, { isFlat: true });
  const mat = pieceOf(<DoorMat />, doorX, WALL_FOOT + 6, { isFlat: true });
  const isLampOn = isLampTime(sky);
  const lampAt = { x: doorX + 67, y: WALL_FOOT - 92 };
  const lamp = pieceOf(<DoorLamp />, lampAt.x, lampAt.y, { isFlat: true });
  const shade = pieceOf(<DoorLampShade isLit={isLampOn} />, lampAt.x, lampAt.y, { isFlat: true });
  const glows = (darkness: number): IGlow[] => (isLampOn ? [{ x: lampAt.x, y: lampAt.y - 16, r: 330, tint: "255, 206, 136", strength: 0.26 + darkness * 2.4 }] : []);
  const cornice = pieceOf(
    <>
      <rect x={left + 1} y={CEILING + 11} width={right - left - 2} height="8" fill="#ecd9c2" />
      <rect x={left + 1} y={CEILING + 1} width={right - left - 2} height="11" fill="#fff6e8" />
    </>,
    0,
    0,
    { isFlat: true },
  );
  const middle = (left + right) / 2;
  const ground = floorEdge + FOOTING;
  const roof = pieceOf(
    <>
      <path d={`M${middle + 150} -318 L${middle + 150} -420 L${middle + 206} -420 L${middle + 206} -262 Z`} fill="#e3b9a0" />
      <path d={`M${middle + 142} -420 h72 v-16 h-72 Z`} fill="#c98f76" />
      <path d={`M${left - 70} ${CEILING + EAVES - 1} L${middle} ${CEILING - 372} L${right + 70} ${CEILING + EAVES - 1} Z`} fill={roofColor} data-mat="roof" />
      <circle cx={middle} cy="-262" r="35" fill="#fff6e8" />
      <circle cx={middle} cy="-262" r="26" fill={isLampTime(sky) ? "#ffe08a" : "#cfe6f7"} />
      <path d={`M${middle - 2.5} -286 h5 v21.500 h21.500 v5 h-21.500 v21.500 h-5 v-21.500 h-21.500 v-5 h21.500 Z`} fill="#fff6e8" stroke="none" />
      <path d={`M${middle - 40} -231 h80 v9 h-80 Z`} fill="#fff6e8" />
    </>,
    0,
    0,
    { isFlat: true, catchesSnow: true },
  );
  // 한 장으로 구우면 방만 한 빈자리까지 구워서 들어올 때 화면이 멈춘다.
  const cuts = [
    <rect x={left - 16} y={CEILING - 8} width="16" height={floorEdge - CEILING + 8} fill={WALL_CUT} />,
    <rect x={right} y={CEILING - 8} width="16" height={floorEdge - CEILING + 8} fill={WALL_CUT} />,
    <rect x={left - 16} y={CEILING - 16} width={right - left + 32} height="16" fill={WALL_CUT} />,
    <>
      <rect x={left - 16} y={floorEdge + 18} width={right - left + 32} height={FOOTING - 14} fill="#c5cad6" />
      <rect x={left - 16} y={floorEdge} width={right - left + 32} height="18" fill="#c9966b" />
    </>,
  ].map(node => pieceOf(node, 0, 0, { isFlat: true }));
  const lawn = createGround("grass", ["#b3dc92", "#93cb7c"], ground, settled);
  const garden = { left: left - 420, right: right + 420, top: ground + 22, bottom: ground + 190 };
  const yard = [
    grow(<Bush k={1.1} />, left - 86, ground + 6),
    grow(<Bush leaf="#9ccf9a" k={1.2} />, right + 92, ground + 6),
    grow(<BigTree />, left - 230, ground + 2),
    grow(<BigTree leaf="#8cc68f" />, right + 240, ground + 2),
    ...tufts(34, 23, garden, () => true),
    ...wildBlooms(16, 31, garden, () => true),
  ];
  const near = [
    ...posy(left - 60, ["#f6cf5f", "#ffffff"], ground + NEAR_FOOT, 0.62),
    grow(<Bush leaf="#9ccf9a" k={0.95} />, left + 210, ground + NEAR_FOOT),
    ...posy(middle - 40, ["#f7b2c4", "#ffffff", "#b9a4e6"], ground + NEAR_FOOT, 0.62),
    ...posy(right - 190, ["#f7b2c4", "#ffffff", "#f6cf5f"], ground + NEAR_FOOT, 0.62),
    grow(<Bush k={1} />, right + 10, ground + NEAR_FOOT),
  ];
  let time = 0;

  const clipOutside = (ctx: CanvasRenderingContext2D, view: ISceneView, over = 0, eaves = over) => {
    ctx.beginPath();
    ctx.rect(view.left - 2, view.top - 2, view.right - view.left + 4, view.bottom - view.top + 4);
    ctx.rect(left + over, CEILING + eaves, right - left - over * 2, floorEdge - CEILING - over - eaves);
    ctx.clip("evenodd");
  };

  const kind = sky?.kind ?? "clear";
  const mood = sky?.night ? MOODS.night : whenOf(sky) === "golden" ? MOODS.golden : MOODS[kind];

  /** 집 둘레의 빛. 방 안은 방을 그리는 쪽이 물들인다 */
  const paintMood = (ctx: CanvasRenderingContext2D, view: ISceneView) => {
    if (!mood) return;
    ctx.save();
    // 벽 단면의 테두리와 처마가 방 안으로 조금 넘어와 있다.
    clipOutside(ctx, view, 0.7, EAVES);
    const cover = (blend: GlobalCompositeOperation, colors: readonly string[]) => {
      const wash = ctx.createLinearGradient(0, CEILING - 300, 0, ground + 60);
      for (const [index, color] of colors.entries()) wash.addColorStop(index / (colors.length - 1), color);
      ctx.globalCompositeOperation = blend;
      ctx.fillStyle = wash;
      ctx.fillRect(view.left - 2, view.top - 2, view.right - view.left + 4, view.bottom - view.top + 4);
    };
    cover("multiply", mood.shade);
    if (mood.light) cover("soft-light", mood.light);
    if (isLampOn) {
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = mood.lamp ?? 1;
      const light = ctx.createRadialGradient(middle, -262, 0, middle, -262, 130);
      light.addColorStop(0, "rgba(255, 214, 120, 1)");
      light.addColorStop(0.22, "rgba(255, 196, 100, 0.72)");
      light.addColorStop(0.3, "rgba(255, 186, 92, 0.36)");
      light.addColorStop(1, "rgba(255, 176, 90, 0)");
      ctx.fillStyle = light;
      ctx.fillRect(middle - 130, -392, 260, 260);
    }
    ctx.restore();
  };

  const paintOutside = (ctx: CanvasRenderingContext2D, view: ISceneView) => {
    const x = view.left - 2;
    const width = view.right - view.left + 4;
    paintSky(ctx, { ...view, left: x, right: x + width, top: Math.min(view.top - 2, ground - 620) }, ground - 40, daylightOf(sky));
    ctx.save();
    ctx.globalAlpha = sky?.night ? 0.6 : 0.96;
    for (const [index, cloud] of CLOUDS.entries()) paintCloud(ctx, middle - CLOUD_SPAN / 2 + ((cloud.x + CLOUD_SPAN / 2 + time * cloud.speed) % CLOUD_SPAN), CEILING + cloud.y, cloud.k * 0.86, index, daylightOf(sky));
    ctx.restore();
    lawn.draw(ctx, view);
  };

  return {
    kiln,
    resize: (ratio: number) => kiln.setRatio(ratio),
    release() {
      kiln.release();
      lawn.release();
    },
    update(dt: number) {
      time += dt;
    },
    /** 방을 GPU로 그릴 때 벽에 얹을 문과 발판, 등, 천장 몰딩. 몰딩은 집마다 폭이 달라서 이름에 폭을 넣는다 */
    extras: ([["homeDoor", door], ["doorMat", mat], ["doorLamp", lamp], [`doorShade${isLampOn}`, shade], [`cornice${left},${right},${CEILING}`, cornice]] as const).map(
      ([key, piece]): IStageExtra => ({ key, inks: () => piece.runs.flatMap(run => run.inks), place: pen => pen.translate(piece.x, piece.y), glow: piece === shade && isLampOn ? 0.8 : undefined }),
    ),
    glows,
    /** 벽등과 lightRoom이 그리는 방의 불빛. 벽을 넘어 집 밖으로 새지 않는다 */
    drawLights(ctx: CanvasRenderingContext2D, darkness: number, blend: GlobalCompositeOperation = "screen", lightRoom?: () => void) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, CEILING + EAVES, right - left, floorEdge - CEILING - EAVES);
      ctx.clip();
      lightRoom?.();
      ctx.globalCompositeOperation = blend;
      for (const { x, y, r, tint, strength } of glows(darkness)) {
        glow(ctx, x, y, r * 0.7, tint, strength * 0.42);
        glow(ctx, x, y, 58, tint, 0.9);
      }
      ctx.restore();
    },
    drawDoor(ctx: CanvasRenderingContext2D) {
      drawPiece(ctx, kiln, cornice, 0);
      drawPiece(ctx, kiln, door, 0);
      drawPiece(ctx, kiln, mat, 0);
      drawPiece(ctx, kiln, lamp, 0);
      drawPiece(ctx, kiln, shade, 0);
    },
    drawOutside(ctx: CanvasRenderingContext2D, view: ISceneView) {
      // 방 그림은 벽 밖으로도 이어져 있어서, 집 밖은 하늘과 마당으로 덮는다.
      // 옆과 위아래를 따로 칠하면 맞닿은 자리에 가는 금이 보여서, 방만 도려내고 한 번에 칠한다.
      ctx.save();
      clipOutside(ctx, view);
      paintOutside(ctx, view);
      ctx.restore();
      for (const piece of yard) if (isSeen(piece, view)) drawPiece(ctx, kiln, piece, time);
      for (const cut of cuts) drawPiece(ctx, kiln, cut, 0);
      drawPiece(ctx, kiln, roof, 0);
      for (const piece of near) drawNear(ctx, kiln, piece, view, time);
      paintMood(ctx, view);
      if (time <= 0) return;
      ctx.save();
      clipOutside(ctx, view, 0.7);
      drawWeather(ctx, view, kind, time, !!sky?.night);
      ctx.restore();
    },
  };
};

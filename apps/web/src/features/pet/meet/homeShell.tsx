import type { TSky } from "@/features/pet/stageRoom";
import { createStillKiln } from "./stillKiln";
import { BigTree, Bush, DoorMat, HomeDoor } from "./venueArt";
import { drawPiece, isSeen, pieceOf, SKIES, stand, type ISceneView } from "./venuePieces";

const WALL_CUT = "#fff6ec";
/** 벽과 바닥이 만나는 높이 */
const WALL_FOOT = 206;
export const CEILING = -150;
/** 방바닥이 끝나는 높이에서 마당까지. 그 사이는 집을 잘라 본 단면이다 */
const FOOTING = 48;

/** 방 그림 둘레에 덧그리는 지붕과 벽 두께, 마당, 문. 집을 잘라 본 단면처럼 보이게 한다. 두 사람의 집과 우리 방이 같이 쓴다 */
export const createHomeShell = ({ span: [left, right], doorX, floorEdge, roof: roofColor, sky }: { span: readonly [left: number, right: number]; doorX: number; floorEdge: number; roof: string; sky: TSky | null | undefined }) => {
  const kiln = createStillKiln();
  const door = pieceOf(<HomeDoor />, doorX, WALL_FOOT + 2, { isFlat: true });
  const mat = pieceOf(<DoorMat />, doorX, WALL_FOOT + 6, { isFlat: true });
  const middle = (left + right) / 2;
  const ground = floorEdge + FOOTING;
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
    stand(<Bush k={1.1} />, left - 86, ground + 6),
    stand(<Bush leaf="#9ccf9a" k={1.2} />, right + 92, ground + 6),
    stand(<BigTree />, left - 230, ground + 2),
    stand(<BigTree leaf="#8cc68f" />, right + 240, ground + 2),
  ];
  let time = 0;

  const paintOutside = (ctx: CanvasRenderingContext2D, view: ISceneView) => {
    const x = view.left - 2;
    const width = view.right - view.left + 4;
    const [top, bottom] = SKIES[sky?.night ? "night" : sky?.kind === "clear" || !sky ? "day" : "cloudy"];
    const fill = ctx.createLinearGradient(0, Math.min(view.top, CEILING - 420), 0, ground);
    fill.addColorStop(0, top);
    fill.addColorStop(1, bottom);
    ctx.fillStyle = fill;
    ctx.fillRect(x, view.top - 2, width, ground - view.top + 2);
    ctx.fillStyle = "#b4dba2";
    ctx.fillRect(x, ground, width, view.bottom - ground + 2);
  };

  return {
    resize: (ratio: number) => kiln.setRatio(ratio),
    release: () => kiln.release(),
    update(dt: number) {
      time += dt;
    },
    drawDoor(ctx: CanvasRenderingContext2D) {
      drawPiece(ctx, kiln, door, 0);
      drawPiece(ctx, kiln, mat, 0);
    },
    drawOutside(ctx: CanvasRenderingContext2D, view: ISceneView) {
      // 방 그림은 벽 밖으로도 이어져 있어서, 집 밖은 하늘과 마당으로 덮는다.
      // 옆과 위아래를 따로 칠하면 맞닿은 자리에 가는 금이 보여서, 방만 도려내고 한 번에 칠한다.
      ctx.save();
      ctx.beginPath();
      ctx.rect(view.left - 2, view.top - 2, view.right - view.left + 4, view.bottom - view.top + 4);
      ctx.rect(left, CEILING, right - left, floorEdge - CEILING);
      ctx.clip("evenodd");
      paintOutside(ctx, view);
      ctx.restore();
      for (const piece of yard) if (isSeen(piece, view)) drawPiece(ctx, kiln, piece, time);
      ctx.strokeStyle = "#2d2b28";
      ctx.lineWidth = 3;
      for (const [x, y, width, height, fill] of [
        [left - 16, floorEdge + 18, right - left + 32, FOOTING - 14, "#c5cad6"],
        [left - 16, floorEdge, right - left + 32, 18, "#c9966b"],
        [left - 16, CEILING - 8, 16, floorEdge - CEILING + 8, WALL_CUT],
        [right, CEILING - 8, 16, floorEdge - CEILING + 8, WALL_CUT],
        [left - 16, CEILING - 16, right - left + 32, 16, WALL_CUT],
      ] as const) {
        ctx.fillStyle = fill;
        ctx.fillRect(x, y, width, height);
        ctx.strokeRect(x, y, width, height);
      }
      drawPiece(ctx, kiln, roof, 0);
    },
  };
};

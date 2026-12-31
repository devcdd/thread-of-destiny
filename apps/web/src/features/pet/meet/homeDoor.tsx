import type { IStageExtra } from "@/features/pet/painter";
import { isLampTime, type TSky } from "@/features/pet/stageRoom";
import type { TStillKiln } from "./stillKiln";
import { drawPiece, pieceOf } from "./venuePieces";

/** 벽과 바닥이 만나는 높이 */
export const WALL_FOOT = 206;

/** 집 안 오른쪽 벽의 문. 문턱 가운데가 (0, 0)이다 */
const HomeDoor = () => (
  <>
    <path d="M-44 0 L-44 -132 C-44 -160 44 -160 44 -132 L44 0 Z" fill="#b98a62" />
    <path d="M-35 0 L-35 -130 C-35 -150 35 -150 35 -130 L35 0 Z" fill="#dcae86" />
    <circle cx="0" cy="-104" r="15" fill="#cfe6f7" strokeWidth={2.6} />
    <path d="M0 -119 v30 M-15 -104 h30" strokeWidth={2} />
    <path d="M-26 -70 h52 v48 h-52 Z" strokeWidth={2.2} strokeOpacity={0.4} />
    <circle cx="24" cy="-62" r="4.6" fill="#f6cf5f" strokeWidth={2.2} />
  </>
);

/** 현관문 옆 벽에 달린 등. 갓만 따로 두어 켜졌을 때 갓이 제 색으로 빛난다 */
const DoorLamp = () => (
  <>
    <path d="M-7 -8 C-7 -13 7 -13 7 -8 V14 C7 19 -7 19 -7 14 Z" fill="#b98a62" strokeWidth={2.4} />
    <path d="M0 6 C2 20 -2 24 0 -2" fill="none" strokeWidth={3.4} />
    <circle cx="0" cy="12" r="3" fill="#f6cf5f" strokeWidth={1.8} />
  </>
);

const DoorLampShade = ({ isLit }: { isLit: boolean }) => (
  <>
    <path d="M-10 -32 C-10 -36 10 -36 10 -32 L18 -8 C14 -3 -14 -3 -18 -8 Z" fill={isLit ? "#ffe6a0" : "#fff3dc"} strokeWidth={2.6} />
    <path d="M-17 -10 C-12 -6 12 -6 17 -10" fill="none" stroke={isLit ? "#f2b45c" : "#e6c9a4"} strokeWidth={2.4} />
  </>
);

const DoorMat = () => (
  <>
    <path d="M-48 3 l-6 -1 M-50 9 l-6 -0.5 M-52 15 l-6 0 M-54 21 l-6 0.5 M48 3 l6 -1 M50 9 l6 -0.5 M52 15 l6 0 M54 21 l6 0.5" stroke="#f7b2c4" strokeWidth={2.4} />
    <path d="M-46 1 H46 C48 1 49 2 49.5 4 L54 21 C54.5 23.5 53 25 51 25 H-51 C-53 25 -54.5 23.5 -54 21 L-49.5 4 C-49 2 -48 1 -46 1 Z" fill="#f7b2c4" strokeWidth={2.2} />
    <path d="M-42 5.5 H42 L46 20.5 H-46 Z" stroke="#ffffff" strokeWidth={1.9} strokeOpacity={0.75} />
    <path d="M0 18.5 c-7 -3 -10 -5 -10 -7.5 c0 -2 2.5 -3 5 -3 c2.5 0 4 1 5 2.4 c1 -1.4 2.5 -2.4 5 -2.4 c2.5 0 5 1 5 3 c0 2.5 -3 4.5 -10 7.5 Z" fill="#ffffff" stroke="none" />
  </>
);

/** 방 벽에 난 문과 발판, 벽등. 만나기의 집들과 돌보기 화면의 방이 같은 문을 그린다. 어둑하면 벽등이 켜진다 */
export const createHomeDoor = (x: number, sky: TSky | null | undefined) => {
  const isLampOn = isLampTime(sky);
  const lampAt = { x: x + 67, y: WALL_FOOT - 92 };
  const door = pieceOf(<HomeDoor />, x, WALL_FOOT + 2, { isFlat: true });
  const mat = pieceOf(<DoorMat />, x, WALL_FOOT + 6, { isFlat: true });
  const lamp = pieceOf(<DoorLamp />, lampAt.x, lampAt.y, { isFlat: true });
  const shade = pieceOf(<DoorLampShade isLit={isLampOn} />, lampAt.x, lampAt.y, { isFlat: true });
  return {
    isLampOn,
    /** 벽등의 불빛이 번지는 가운데 */
    glowAt: { x: lampAt.x, y: lampAt.y - 16 },
    extras: ([["homeDoor", door], ["doorMat", mat], ["doorLamp", lamp], [`doorShade${isLampOn}`, shade]] as const).map(
      ([key, piece]): IStageExtra => ({ key, inks: () => piece.runs.flatMap(run => run.inks), place: pen => pen.translate(piece.x, piece.y), glow: piece === shade && isLampOn ? 0.8 : undefined }),
    ),
    draw(ctx: CanvasRenderingContext2D, kiln: TStillKiln) {
      for (const piece of [door, mat, lamp, shade]) drawPiece(ctx, kiln, piece, 0);
    },
  };
};

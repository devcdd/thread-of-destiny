import type { ReactNode } from "react";
import { CURTAINS, WALLS, type IHome } from "@/features/pet/home";
import { Bloom, Bush, Overhang, Tuft } from "./venueArt";
import { flat, grow, scatter, sprout, type ILook, type IPiece, type ISceneView } from "./venuePieces";
import type { TPropMaker } from "./venueProps";
import type { TSurface } from "./groundPainter";
import type { ISpotAt } from "./venues";

/** 만나기 바깥 장소 한 곳에 무엇을 어디에 그릴지 적는 틀과, 여러 장소가 같이 쓰는 배경 */

export interface ILayout {
  /** 하늘과 땅이 만나는 높이 */
  horizon: number;
  ground: readonly [far: string, near: string];
  /** 땅에 까는 결. 비우면 잔디다 */
  surface?: TSurface;
  /** 뒤쪽이 물인 곳. 바다는 파도가 치고 호수는 잔잔하다 */
  water?: "sea" | "lake";
  /** 멀리 있어서 화면보다 천천히 따라오는 것. 폭이 1200보다 넓은 그림은 옆으로 이어 붙인다 */
  far: (look: ILook) => IPiece[];
  flats: (look: ILook) => IPiece[];
  stands: (look: ILook) => IPiece[];
  fronts: () => IPiece[];
  /** 카메라 앞에서 화면 위 끝으로 드리운 나뭇가지 */
  hangs?: () => IPiece[];
  lamps: readonly ISpotAt[];
  /** 땅에 내려놓은 등불. 그림과 빛을 장면이 같이 놓는다 */
  lanterns?: readonly ISpotAt[];
  /** 밤에 불이 켜지는 창과 등. 가운데와 번지는 반지름이다 */
  windows: readonly (readonly [x: number, y: number, r: number])[];
  /** 굴러다니는 공의 그림과 반지름. 없으면 축구공이다 */
  ball?: { node: ReactNode; radius: number };
  /** 물에 떠서 흔들리는 배. isFar면 먼 풍경처럼 천천히 지나간다 */
  boats?: (look: ILook) => readonly { piece: IPiece; isFar?: boolean }[];
  /** 맑은 날에도 눈이 조금씩 날리는 곳 */
  hasFlurry?: boolean;
  props?: readonly TPropMaker[];
}

/** 화면 맨 아래에 걸치는 덤불과 바위의 밑동 높이. 화면 끝(1070)보다 낮아야 반듯하게 잘린 밑동이 보이지 않는다 */
export const FRONT_EDGE = 1088;

export const ROAD_EDGE = "#d9bf9d";
export const ROAD = "#ecd6bb";

/** 바닥에 난 길. 여러 갈래를 주면 테두리를 먼저 다 그려서 갈림목에 선이 남지 않는다 */
export const road = (paths: readonly string[], [edge, fill]: readonly [string, string] = [ROAD_EDGE, ROAD]) => (
  <g data-mat="road">
    {paths.map(d => (
      <path key={d} d={d} stroke={edge} strokeWidth={50} />
    ))}
    {paths.map(d => (
      <path key={d} d={d} stroke={fill} strokeWidth={43} />
    ))}
  </g>
);

/** 멀리 겹쳐 보이는 언덕 두 줄. 폭 1660으로 이어 붙는다 */
export const hills = (back: string, front: string) => (
  <g data-mat="hill">
    <path d="M-40 560 C120 440 300 430 480 500 C600 440 760 452 900 520 C1040 450 1200 440 1360 512 C1480 456 1600 462 1700 540 L1700 620 L-40 620 Z" fill={back} />
    <path d="M-40 580 C80 520 240 510 380 548 C520 500 700 506 840 556 C980 512 1180 508 1320 552 C1460 520 1600 524 1700 566 L1700 640 L-40 640 Z" fill={front} />
  </g>
);

export const HILLS = hills("#cfe9bf", "#b6dea6");

/** 언덕 발치에 줄지어 선 먼 나무 */
export const farBushes = (colors: readonly [string, string]) => (
  <>
    {[120, 330, 520, 760, 980, 1190, 1420, 1600].map((x, index) => (
      <g key={x} transform={`translate(${x} ${548 + (index % 3) * 4}) scale(${0.5 + (index % 2) * 0.12})`}>
        <Bush leaf={colors[index % 2]} />
      </g>
    ))}
  </>
);

export const FAR_TREES = farBushes(["#8cc68f", "#9ccf9a"]);

export const houseLookOf = (home: Pick<IHome, "wall" | "curtain">, isNight: boolean) => ({ wall: WALLS[home.wall].color, roof: CURTAINS[home.curtain].color === "#ffffff" ? "#e9e4f2" : CURTAINS[home.curtain].color, isLit: isNight });

const BLOOM_COLORS = ["#f7b2c4", "#fff6ec", "#b9a4e6", "#f6cf5f", "#e8695a"] as const;
export const bloomColorOf = (roll: number, colors: readonly string[] = BLOOM_COLORS) => colors[Math.floor(roll * colors.length)]!;

type TIsFree = (x: number, y: number) => boolean;

/** 들판에 한 송이씩 핀 꽃. 캐릭터와 앞뒤를 가려야 발밑의 꽃이 신발에 깔린 것처럼 보이지 않는다 */
export const wildBlooms = (count: number, seed: number, area: ISceneView, isFree: TIsFree, colors?: readonly string[]) =>
  scatter(count, seed, area, isFree).map(({ x, y, roll }) => sprout(<Bloom color={bloomColorOf(roll, colors)} k={0.6 + roll * 0.3} />, x, y));

export const tufts = (count: number, seed: number, area: ISceneView, isFree: TIsFree, color?: string) =>
  scatter(count, seed, area, isFree).map(({ x, y, roll }) => sprout(<Tuft k={0.9 + roll * 0.5} color={color} />, x, y));

/** 카메라 앞을 스치는 꽃 무리. 가까이 있어서 크게 그린다 */
export const posy = (x: number, colors: readonly string[], ground = FRONT_EDGE, k = 1): IPiece[] => [
  grow(<Tuft k={3.6 * k} />, x + 20 * k, ground),
  ...colors.map((color, index) => grow(<Bloom color={color} k={(index % 2 ? 2.1 : 2.8) * k} />, x + index * 52 * k, ground + 6 * k)),
  grow(<Tuft k={2.9 * k} />, x + colors.length * 52 * k, ground + 4 * k),
];

/** 화면 위로 드리운 나뭇가지들. 키가 큰 나무 아래에 서 있는 것처럼 보인다 */
export const branches = (leaves: readonly string[]) => () =>
  [60, 640, 1010, 1560, 2140].map((x, index) => grow(<Overhang leaf={leaves[index % leaves.length]!} k={1.1 + (index % 3) * 0.18} isFlipped={index % 2 === 1} />, x, 0));

export const MAPLE_LEAF = "M0 -12 L3 -6 L9 -8 L7 -2 L12 2 L6 4 L6 8 L1 6 L0 13 L-1 6 L-6 8 L-6 4 L-12 2 L-7 -2 L-9 -8 L-3 -6 Z";

/** 바닥에 떨어진 단풍잎 */
export const mapleLeaves = (count: number, seed: number, area: ISceneView, isFree: TIsFree, colors: readonly string[]) =>
  scatter(count, seed, area, isFree).map(({ x, y, roll }) =>
    flat(
      <g transform={`scale(${0.8 + roll * 0.5} ${0.44 + roll * 0.28}) rotate(${Math.round(roll * 3600) % 360})`} strokeWidth={1.8}>
        <path d={MAPLE_LEAF} fill={colors[Math.floor(roll * 997) % colors.length]!} />
      </g>,
      x,
      y,
    ),
  );

/** 바닥에 흩어진 작은 것. 조약돌과 꽃잎, 눈 무더기에 쓴다 */
export const specks = (count: number, seed: number, area: ISceneView, isFree: TIsFree, colors: readonly [string, string], size: readonly [number, number] = [3, 5]) =>
  scatter(count, seed, area, isFree).map(({ x, y, roll }) =>
    flat(<ellipse cx="0" cy="0" rx={size[0] + roll * size[1]} ry={size[0] * 0.66 + roll * size[1] * 0.4} fill={roll > 0.5 ? colors[0] : colors[1]} strokeWidth={1.6} strokeOpacity={0.5} />, x, y),
  );

import { isValidElement, type ReactNode } from "react";
import { springTo, type ISpot, type ISpring, type IWorld } from "@/features/pet/actor";
import { CURTAINS, WALLS, type IHome } from "@/features/pet/home";
import { boxOf, inkOfNode, type IInk } from "@/features/pet/ink";
import { createRoom, FLOOR_END, type TSky } from "@/features/pet/stageRoom";
import {
  Ball,
  Basket,
  BeachBall,
  Bench,
  BigTree,
  Bloom,
  Boat,
  Bush,
  Butterfly,
  Campfire,
  Castle,
  Cat,
  Cloud,
  Crab,
  DoorMat,
  Duck,
  Fence,
  Fountain,
  HomeDoor,
  House,
  Island,
  Lamp,
  LAMP_GLASS_Y,
  Log,
  Mailbox,
  Palm,
  Parasol,
  PicnicMat,
  Pond,
  Rock,
  Sailboat,
  Shell,
  Sign,
  Starfish,
  SWING_ROPE,
  SwingFrame,
  SwingSeat,
  Tuft,
} from "./venueArt";
import { createStillKiln, type TStillKiln } from "./stillKiln";
import { DEPTH, fitTo, HOME_DOOR, type ISpotAt, type IToy, type IVenue } from "./venues";

/**
 * 만나기 장소 한 곳의 그림과 그 안에서 움직이는 것(공, 그네, 모래성). 집은 방 그림(stageRoom)을 그대로 쓰고 문만 더한다.
 * 캐릭터는 모른다. 캐릭터와 앞뒤를 견줘 그릴 것은 깊이(ground)를 붙여 넘기고, 순서는 그리는 쪽(meetPainter)이 정한다
 */

export interface ISceneView {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface IDrawable {
  ground: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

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
  drawLights: (ctx: CanvasRenderingContext2D, darkness: number) => void;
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
  /** 그네에 앉은 사람이 그네와 같이 흔들리게, 자리에서 벗어난 거리를 준다 */
  seatShift: (seatId: string, slot: number, isTaken: boolean) => { dx: number; lift: number };
  /** 집 안의 가구를 누른다. 누른 것의 이름을 돌려준다 */
  poke: (x: number, y: number, world: IWorld) => string | undefined;
  pokeNamed: (name: string, world: IWorld) => void;
  spots: (world: IWorld) => ISpot[];
  hasMusic: boolean;
}

export interface ILook {
  mine: IHome;
  partner: IHome;
  sky: TSky | null | undefined;
}

const INK_WIDTH = 3.4;
const SHADE = "rgba(48, 38, 82, 0.12)";

interface IRun {
  part: string;
  inks: IInk[];
}

interface IPiece {
  id?: string;
  x: number;
  y: number;
  ground: number;
  runs: IRun[];
  left: number;
  right: number;
  /** 발밑 그림자의 반지름. 0이면 그리지 않는다 */
  shadow: number;
  isFlat: boolean;
  isHidden?: boolean;
  squash?: ISpring;
}

interface IArt {
  runs: IRun[];
  inks: IInk[];
}

/** 같은 그림은 한 번만 읽는다. 나무 여러 그루가 선을 같이 써서 구운 그림도 하나로 끝난다 */
const arts = new WeakMap<object, Map<string, IArt>>();

const runsOf = (node: ReactNode, seed: number): IArt => {
  if (!isValidElement(node) || typeof node.type !== "function") return readArt(node, seed);
  let kinds = arts.get(node.type);
  if (!kinds) arts.set(node.type, (kinds = new Map()));
  const key = `${seed}:${JSON.stringify(node.props)}`;
  let art = kinds.get(key);
  if (!art) kinds.set(key, (art = readArt(node, seed)));
  return art;
};

const readArt = (node: ReactNode, seed: number): IArt => {
  const inks = inkOfNode(node, { width: INK_WIDTH, wobble: 1.2, seed });
  const runs: IRun[] = [];
  for (const ink of inks) {
    const last = runs.at(-1);
    if (last && last.part === ink.part) last.inks.push(ink);
    else runs.push({ part: ink.part, inks: [ink] });
  }
  return { runs, inks };
};

const pieceOf = (node: ReactNode, x: number, ground: number, { y = ground, shadow = 0, id, isFlat = false }: { y?: number; shadow?: number; id?: string; isFlat?: boolean } = {}): IPiece => {
  const { runs, inks } = runsOf(node, 7);
  const box = boxOf(inks);
  return { id, x, y, ground, runs, left: x + box.left, right: x + box.right, shadow, isFlat };
};

const stand = (node: ReactNode, x: number, ground: number, shadow = 0, id?: string) => pieceOf(node, x, ground, { shadow, id });
const flat = (node: ReactNode, x: number, y: number, id?: string) => pieceOf(node, x, y, { id, isFlat: true });

/** 따로 움직이는 부분을 그릴 때 좌표를 옮긴다. t는 조각마다 엇갈리게 한 시간이다 */
const SWAYS: Record<string, (ctx: CanvasRenderingContext2D, t: number) => void> = {
  spray: (ctx, t) => {
    ctx.translate(0, -84);
    ctx.scale(1 + Math.sin(t * 7) * 0.05, 1 + Math.sin(t * 9.4) * 0.09);
    ctx.translate(0, 84);
  },
  wag: (ctx, t) => {
    ctx.translate(16, -6);
    ctx.rotate(Math.sin(t * 2.6) * 0.22);
    ctx.translate(-16, 6);
  },
  frond: (ctx, t) => {
    ctx.translate(50, -262);
    ctx.rotate(Math.sin(t * 1.1) * 0.035);
    ctx.translate(-50, 262);
  },
  flame: (ctx, t) => {
    ctx.translate(0, -10);
    ctx.scale(1 + Math.sin(t * 13) * 0.08, 1 + Math.sin(t * 9) * 0.14);
    ctx.translate(0, 10);
  },
  "flame-b": (ctx, t) => {
    ctx.translate(0, -12);
    ctx.scale(1 + Math.sin(t * 15 + 1) * 0.1, 1 + Math.sin(t * 11 + 2) * 0.18);
    ctx.translate(0, 12);
  },
  flap: (ctx, t) => ctx.scale(0.25 + Math.abs(Math.sin(t * 13)) * 0.75, 1),
  legs: (ctx, t) => ctx.translate(Math.sin(t * 16) * 1.6, 0),
};

const drawPiece = (ctx: CanvasRenderingContext2D, kiln: TStillKiln, piece: IPiece, time: number, hidden?: ReadonlySet<string>) => {
  if (piece.shadow > 0) {
    ctx.fillStyle = "rgba(48, 38, 60, 0.13)";
    ctx.beginPath();
    ctx.ellipse(piece.x, piece.ground + 1, piece.shadow, Math.max(4, piece.shadow * 0.17), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.save();
  ctx.translate(piece.x, piece.y);
  if (piece.squash) ctx.scale(1 - piece.squash.p * 0.6, 1 + piece.squash.p);
  for (const run of piece.runs) {
    if (hidden?.has(run.part)) continue;
    const sway = SWAYS[run.part];
    if (!sway) {
      kiln.draw(ctx, run.inks, piece.isFlat ? undefined : SHADE);
      continue;
    }
    ctx.save();
    sway(ctx, time + piece.x * 0.013);
    kiln.draw(ctx, run.inks);
    ctx.restore();
  }
  ctx.restore();
};

const isSeen = (piece: IPiece, view: ISceneView) => !piece.isHidden && piece.right > view.left - 8 && piece.left < view.right + 8;

/** 같은 씨앗이면 늘 같은 자리에 흩뿌려서, 두 사람의 화면에 풀과 꽃이 같은 자리에 난다 */
const seeded = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};

const scatter = (count: number, seed: number, area: ISceneView, isFree: (x: number, y: number) => boolean) => {
  const random = seeded(seed);
  const found: { x: number; y: number; roll: number }[] = [];
  for (let tries = 0; found.length < count && tries < count * 8; tries++) {
    const x = area.left + random() * (area.right - area.left);
    const y = area.top + random() * (area.bottom - area.top);
    const roll = random();
    if (isFree(x, y)) found.push({ x: Math.round(x), y: Math.round(y), roll });
  }
  return found;
};

const BLOOM_COLORS = ["#f7b2c4", "#fff6ec", "#b9a4e6", "#f6cf5f", "#e8695a"] as const;
const bloomColorOf = (roll: number) => BLOOM_COLORS[Math.floor(roll * BLOOM_COLORS.length)]!;

/** 들판에 한 송이씩 핀 꽃. 캐릭터와 앞뒤를 가려야 발밑의 꽃이 신발에 깔린 것처럼 보이지 않는다 */
const wildBlooms = (count: number, seed: number, area: ISceneView, isFree: (x: number, y: number) => boolean) =>
  scatter(count, seed, area, isFree).map(({ x, y, roll }) => flat(<Bloom color={bloomColorOf(roll)} k={0.6 + roll * 0.3} />, x, y));

/** 화면 맨 아래에 걸치는 덤불과 바위의 밑동 높이. 화면 끝(1070)보다 낮아야 반듯하게 잘린 밑동이 보이지 않는다 */
const FRONT_EDGE = 1088;

const ROAD_EDGE = "#d9bf9d";
const ROAD = "#ecd6bb";

interface ILayout {
  /** 하늘과 땅이 만나는 높이 */
  horizon: number;
  ground: readonly [far: string, near: string];
  isSea?: boolean;
  /** 멀리 있어서 화면보다 천천히 따라오는 것 */
  far: (look: ILook) => IPiece[];
  flats: (look: ILook) => IPiece[];
  stands: (look: ILook) => IPiece[];
  fronts: () => IPiece[];
  lamps: readonly ISpotAt[];
  /** 밤에 불이 켜지는 창. 가운데와 번지는 반지름이다 */
  windows: readonly (readonly [x: number, y: number, r: number])[];
}

const HILLS = (
  <>
    <path d="M-40 560 C120 440 300 430 480 500 C600 440 760 452 900 520 C1040 450 1200 440 1360 512 C1480 456 1600 462 1700 540 L1700 620 L-40 620 Z" fill="#cfe9bf" />
    <path d="M-40 580 C80 520 240 510 380 548 C520 500 700 506 840 556 C980 512 1180 508 1320 552 C1460 520 1600 524 1700 566 L1700 640 L-40 640 Z" fill="#b6dea6" />
  </>
);

const FAR_TREES = (
  <>
    {[120, 330, 520, 760, 980, 1190, 1420, 1600].map((x, index) => (
      <g key={x} transform={`translate(${x} ${548 + (index % 3) * 4}) scale(${0.5 + (index % 2) * 0.12})`}>
        <Bush leaf={index % 2 ? "#9ccf9a" : "#8cc68f"} />
      </g>
    ))}
  </>
);

const houseLookOf = (home: IHome, isNight: boolean) => ({ wall: WALLS[home.wall].color, roof: CURTAINS[home.curtain].color === "#ffffff" ? "#e9e4f2" : CURTAINS[home.curtain].color, isLit: isNight });

const VILLAGE_ROAD = (
  <>
    <path d="M-80 708 C400 698 720 716 1000 706 S1640 698 2080 708" stroke={ROAD_EDGE} strokeWidth={106} />
    <path d="M500 600 V700 M1500 600 V700" stroke={ROAD_EDGE} strokeWidth={74} />
    <ellipse cx="1000" cy="690" rx="212" ry="88" fill={ROAD_EDGE} stroke="none" />
    <path d="M-80 708 C400 698 720 716 1000 706 S1640 698 2080 708" stroke={ROAD} strokeWidth={98} />
    <path d="M500 598 V700 M1500 598 V700" stroke={ROAD} strokeWidth={66} />
    <ellipse cx="1000" cy="690" rx="206" ry="83" fill={ROAD} stroke="none" />
    <path d="M150 716 h34 M330 696 h26 M640 724 h30 M1310 692 h30 M1620 722 h28 M1820 700 h30" stroke={ROAD_EDGE} strokeWidth={4} />
  </>
);

const onVillageRoad = (x: number, y: number) =>
  (y > 646 && y < 770) || (Math.abs(x - 500) < 50 && y < 700) || (Math.abs(x - 1500) < 50 && y < 700) || ((x - 1000) / 230) ** 2 + ((y - 690) / 100) ** 2 < 1;

const VILLAGE: ILayout = {
  horizon: 520,
  ground: ["#c6e6b4", "#b4dba2"],
  far: () => [flat(HILLS, 0, 0), flat(FAR_TREES, 0, 0)],
  flats: () => [
    flat(VILLAGE_ROAD, 0, 0),
    ...scatter(46, 11, { left: 20, right: 1980, top: 596, bottom: 1040 }, (x, y) => !onVillageRoad(x, y)).map(({ x, y, roll }) => flat(<Tuft k={0.9 + roll * 0.5} />, x, y)),
  ],
  stands: ({ mine, partner, sky }) => [
    ...wildBlooms(22, 29, { left: 20, right: 1980, top: 600, bottom: 1030 }, (x, y) => !onVillageRoad(x, y)),
    stand(<House {...houseLookOf(mine, !!sky?.night)} />, 500, 580),
    stand(<House {...houseLookOf(partner, !!sky?.night)} />, 1500, 580),
    stand(<BigTree />, 150, 572, 56),
    stand(<BigTree leaf="#8cc68f" />, 860, 566, 56),
    stand(<BigTree />, 1140, 568, 56),
    stand(<BigTree leaf="#8cc68f" />, 1850, 572, 56),
    stand(<Bush k={0.9} />, 262, 578, 34),
    stand(<Bush leaf="#9ccf9a" />, 738, 576, 38),
    stand(<Bush />, 1262, 578, 38),
    stand(<Bush leaf="#9ccf9a" k={0.9} />, 1738, 576, 34),
    stand(<Fence />, 940, 574),
    stand(<Fence />, 1060, 574),
    stand(<Lamp isLit={!!sky?.night} />, 236, 600, 16),
    stand(<Lamp isLit={!!sky?.night} />, 1776, 600, 16),
    stand(<Mailbox />, 790, 596, 14),
    stand(<Bench />, 1212, 604, 66),
    stand(<Cat />, 1360, 640, 20, "cat"),
    pieceOf(<Fountain />, 1000, 668, { y: 692, id: "fountain" }),
    stand(<Sign icon="park" isLeft />, 112, 640, 10),
    stand(<Sign icon="beach" />, 1888, 640, 10),
  ],
  fronts: () => [
    stand(<Bush k={1.6} />, 110, FRONT_EDGE),
    stand(<Bush leaf="#9ccf9a" k={1.4} />, 760, FRONT_EDGE),
    stand(<Bush k={1.5} />, 1320, FRONT_EDGE),
    stand(<Bush leaf="#9ccf9a" k={1.6} />, 1910, FRONT_EDGE),
  ],
  lamps: [
    { x: 236, ground: 600 },
    { x: 1776, ground: 600 },
  ],
  windows: [
    [394, 463, 70],
    [606, 463, 70],
    [500, 318, 46],
    [1394, 463, 70],
    [1606, 463, 70],
    [1500, 318, 46],
  ],
};

const PARK_PATH = "M2280 708 C2080 704 1900 650 1700 636 C1560 628 1360 628 1220 640 C1080 654 980 720 860 760 C740 796 560 800 420 790 C280 782 140 760 -80 766";

const PARK_GROUND = (
  <>
    <path d={PARK_PATH} stroke={ROAD_EDGE} strokeWidth={50} />
    <path d={PARK_PATH} stroke={ROAD} strokeWidth={43} />
  </>
);

const onParkPath = (x: number, y: number) => {
  const at = x > 1700 ? 636 + ((x - 1700) / 580) * 72 : x > 1220 ? 634 : x > 860 ? 640 + ((1220 - x) / 360) * 120 : x > 420 ? 760 + ((860 - x) / 440) * 34 : 790 - ((420 - x) / 500) * 26;
  return Math.abs(y - at) < 44;
};
const inPond = (x: number, y: number) => ((x - 1450) / 250) ** 2 + ((y - 716) / 80) ** 2 < 1;
const onMat = (x: number, y: number) => Math.abs(x - 640) < 140 && Math.abs(y - 740) < 44;

/** 공원 꽃밭. 한 송이씩 캐릭터와 앞뒤를 가려서, 꽃 사이로 들어가면 꽃에 발이 묻힌다 */
const FLOWER_BED = scatter(26, 5, { left: 196, right: 444, top: 652, bottom: 748 }, (x, y) => ((x - 320) / 124) ** 2 + ((y - 700) / 48) ** 2 < 1);

const PARK: ILayout = {
  horizon: 520,
  ground: ["#c6e6b4", "#b4dba2"],
  far: () => [flat(HILLS, 0, 0), flat(FAR_TREES, 0, 0)],
  flats: () => [
    flat(PARK_GROUND, 0, 0),
    flat(<Pond />, 1450, 716),
    flat(<PicnicMat />, 640, 740),
    ...scatter(52, 17, { left: 20, right: 2180, top: 596, bottom: 1040 }, (x, y) => !onParkPath(x, y) && !inPond(x, y) && !onMat(x, y)).map(({ x, y, roll }) => flat(<Tuft k={0.9 + roll * 0.5} />, x, y)),
  ],
  stands: ({ sky }) => [
    ...wildBlooms(18, 41, { left: 480, right: 2180, top: 600, bottom: 1030 }, (x, y) => !onParkPath(x, y) && !inPond(x, y) && !onMat(x, y)),
    stand(<BigTree />, 106, 600, 60),
    stand(<BigTree leaf="#8cc68f" />, 1900, 598, 60),
    stand(<BigTree leaf="#a8d89a" />, 430, 572, 56),
    stand(<BigTree leaf="#8cc68f" />, 760, 568, 56),
    stand(<BigTree />, 1260, 566, 56),
    stand(<BigTree leaf="#a8d89a" />, 1660, 570, 56),
    stand(<BigTree />, 2100, 566, 56),
    stand(<Bush />, 580, 578, 38),
    stand(<Bush leaf="#9ccf9a" k={0.9} />, 1180, 578, 34),
    stand(<Bush />, 1770, 578, 38),
    stand(<Lamp isLit={!!sky?.night} />, 1340, 578, 16),
    stand(<Lamp isLit={!!sky?.night} />, 690, 578, 16),
    stand(<Bench />, 1450, 604, 66),
    stand(<Basket />, 742, 730, 22),
    stand(<Sign icon="village" />, 2106, 640, 10),
    ...FLOWER_BED.map(({ x, y, roll }) => stand(<Bloom color={bloomColorOf(roll)} k={0.85 + roll * 0.4} />, x, y)),
  ],
  fronts: () => [
    stand(<Bush k={1.5} />, 190, FRONT_EDGE),
    stand(<Bush leaf="#9ccf9a" k={1.6} />, 900, FRONT_EDGE),
    stand(<Bush k={1.4} />, 1520, FRONT_EDGE),
    stand(<Bush leaf="#9ccf9a" k={1.5} />, 2060, FRONT_EDGE),
  ],
  lamps: [
    { x: 1340, ground: 578 },
    { x: 690, ground: 578 },
  ],
  windows: [],
};

const BOARDWALK = (
  <>
    <path d="M-60 686 L210 692 L214 746 L-60 752 Z" fill="#c9966b" />
    <path d="M-10 688 v62 M40 689 v60 M90 690 v58 M140 691 v56 M190 692 v54" strokeWidth={2.4} strokeOpacity={0.5} />
  </>
);

const BEACH: ILayout = {
  horizon: 470,
  ground: ["#f8e8be", "#f3dca6"],
  isSea: true,
  far: ({ sky }) => [flat(<Island isLit={!!sky?.night} />, 1080, 472), flat(<Sailboat />, 420, 500)],
  flats: () => [
    flat(BOARDWALK, 0, 0),
    flat(<PicnicMat color="#8fd0ea" />, 480, 712),
    flat(<Starfish />, 1250, 786),
    flat(<Starfish />, 356, 668),
    flat(<Starfish />, 2010, 800),
    ...scatter(30, 23, { left: 20, right: 2180, top: 640, bottom: 1040 }, (x, y) => !(Math.abs(x - 480) < 140 && Math.abs(y - 712) < 44) && !(x < 230 && Math.abs(y - 718) < 44)).map(({ x, y, roll }) =>
      flat(<ellipse cx="0" cy="0" rx={3 + roll * 5} ry={2 + roll * 2} fill={roll > 0.5 ? "#e8cf9a" : "#ffffff"} strokeWidth={1.6} strokeOpacity={0.5} />, x, y),
    ),
  ],
  stands: () => [
    stand(<Parasol />, 480, 674, 12),
    stand(<Palm />, 1130, 664, 26),
    stand(<Palm />, 1296, 648, 26),
    stand(<Palm />, 210, 602, 26),
    stand(<Palm />, 2060, 604, 26),
    stand(<Log />, 1432, 742, 40),
    stand(<Log />, 1608, 742, 40),
    stand(<Boat />, 1890, 676, 110),
    stand(<Rock />, 760, 610, 36),
    stand(<Rock k={0.8} />, 1700, 612, 30),
    stand(<Sign icon="village" isLeft />, 236, 670, 10),
    stand(<Shell />, 300, 800, 0, "shellA"),
    stand(<Shell color="#fff6ec" />, 1060, 796, 0, "shellB"),
    stand(<Shell color="#b9a4e6" />, 1720, 806, 0, "shellC"),
  ],
  fronts: () => [stand(<Rock k={1.9} />, 170, FRONT_EDGE), stand(<Rock k={1.7} />, 2010, FRONT_EDGE), stand(<Shell />, 1180, 960), stand(<Starfish />, 620, 990)],
  lamps: [],
  windows: [],
};

const LAYOUTS = { village: VILLAGE, park: PARK, beach: BEACH } as const;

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

const CASTLE_STAGES = 4;
/** 주운 조개가 다시 생길 때까지 걸리는 시간(초) */
const SHELL_SECONDS = 45;

const glow = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, tint: string, strength: number) => {
  const light = ctx.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, `rgba(${tint}, ${strength})`);
  light.addColorStop(0.45, `rgba(${tint}, ${strength * 0.42})`);
  light.addColorStop(1, `rgba(${tint}, 0)`);
  ctx.fillStyle = light;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
};

/** 그림을 구워 두는 화소 배율의 상한. 넓은 방과 큰 나무를 기기 배율대로 구우면 메모리를 너무 쓴다 */
const BAKE_RATIO = 2.6;

const createOutdoor = (venue: IVenue, look: ILook): IScene => {
  const layout = LAYOUTS[venue.id as keyof typeof LAYOUTS];
  const kiln = createStillKiln();
  const isNight = !!look.sky?.night;
  const far = layout.far(look);
  const flats = layout.flats(look);
  const stands = layout.stands(look);
  const fronts = layout.fronts();
  const clouds = [0.9, 1.3, 0.7, 1.1, 0.8].map((k, index) => ({ piece: flat(<Cloud k={k} />, 0, 0), x: 140 + index * 330, y: 150 + ((index * 67) % 150), speed: 5 + index * 1.7 }));
  const cat = stands.find(piece => piece.id === "cat");
  if (cat) cat.squash = { p: 0, v: 0 };
  const toyOf = (id: string) => venue.toys.find(toy => toy.id === id);

  let time = 0;
  let castle = 0;
  let isFireLit = false;
  const picked = new Map<string, number>();
  const ripples: { x: number; y: number; age: number }[] = [];
  const castles = Array.from({ length: CASTLE_STAGES }, (_, stage) => stand(<Castle stage={stage} />, 900, 716, stage ? 40 : 20));
  const fire = venue.toys.some(toy => toy.kind === "fire") ? stand(<Campfire />, 1520, 738, 30) : undefined;
  const unlit = new Set(["flame", "flame-b"]);

  const ballToy = venue.toys.find(toy => toy.kind === "ball");
  const ball: IBall | undefined = ballToy && { x: ballToy.x, ground: ballToy.ground, vx: 0, vg: 0, lift: 0, vz: 0, angle: 0 };
  const ballArt = ballToy && runsOf(venue.id === "beach" ? <BeachBall /> : <Ball />, 7).inks;
  const ballRadius = venue.id === "beach" ? 20 : 16;

  const swing = venue.seats.find(seat => seat.kind === "swing");
  const swingFrame = swing && stand(<SwingFrame />, swing.x, 606, 0);
  const swingSeat = swing && runsOf(<SwingSeat />, 7).inks;
  const swings = [0, 1].map(() => ({ reach: { p: 0, v: 0 } as ISpring, isTaken: false }));
  const swingAngle = (slot: number) => Math.sin(time * 2.3 + slot * 1.4) * (swings[slot]?.reach.p ?? 0);

  const ducks =
    venue.id === "park"
      ? [0, 1].map(index => ({ inks: runsOf(<Duck body={index ? "#f6e3a0" : "#ffffff"} />, 7).inks, phase: index * 2.6 }))
      : [];
  const butterflies = venue.id === "park" ? ["#f7b2c4", "#f6cf5f", "#b9a4e6"].map((color, index) => ({ piece: flat(<Butterfly color={color} />, 0, 0), phase: index * 2.1 })) : [];
  const crab = venue.id === "beach" ? { piece: stand(<Crab />, 0, 0), from: 560, to: 1010 } : undefined;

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

  const drawSea = (ctx: CanvasRenderingContext2D, view: ISceneView) => {
    const fill = ctx.createLinearGradient(0, layout.horizon, 0, 640);
    fill.addColorStop(0, isNight ? "#3d5a8c" : "#7cc4e6");
    fill.addColorStop(1, isNight ? "#6b8fb8" : "#c4ecf6");
    ctx.fillStyle = fill;
    ctx.fillRect(view.left, layout.horizon, view.right - view.left, 180);
    ctx.strokeStyle = "#2d2b28";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(view.left, layout.horizon);
    ctx.lineTo(view.right, layout.horizon);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.8)";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    for (let row = 0; row < 3; row++) {
      const y = layout.horizon + 30 + row * 30;
      const shift = Math.sin(time * 0.7 + row * 1.9) * 26;
      const first = Math.floor((view.left - shift) / 230) - 1;
      for (let i = first; i * 230 + shift < view.right + 230; i++) {
        const x = i * 230 + shift + row * 70;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 22, y - 8, x + 44, y);
        ctx.quadraticCurveTo(x + 66, y + 8, x + 88, y);
        ctx.stroke();
      }
    }
  };

  const shoreAt = (x: number) => 598 + Math.sin(x * 0.011 + time * 0.9) * 5 + Math.sin(x * 0.029 - time * 0.6) * 3;

  const drawGround = (ctx: CanvasRenderingContext2D, view: ISceneView) => {
    const top = layout.isSea ? 590 : layout.horizon + 36;
    const fill = ctx.createLinearGradient(0, top, 0, 1080);
    fill.addColorStop(0, layout.ground[0]);
    fill.addColorStop(1, layout.ground[1]);
    ctx.fillStyle = fill;
    if (!layout.isSea) {
      ctx.fillRect(view.left, top, view.right - view.left, view.bottom - top + 2);
      return;
    }
    const edge = new Path2D();
    const from = Math.floor(view.left / 36) * 36 - 36;
    edge.moveTo(from, shoreAt(from));
    for (let x = from + 36; x < view.right + 72; x += 36) edge.lineTo(x, shoreAt(x));
    const sand = new Path2D(edge);
    sand.lineTo(view.right + 72, view.bottom + 2);
    sand.lineTo(from, view.bottom + 2);
    sand.closePath();
    ctx.fill(sand);
    ctx.save();
    ctx.translate(0, 15);
    ctx.strokeStyle = "rgba(226, 198, 140, 0.5)";
    ctx.lineWidth = 26;
    ctx.stroke(edge);
    ctx.restore();
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 9;
    ctx.stroke(edge);
    ctx.strokeStyle = "rgba(45, 43, 40, 0.55)";
    ctx.lineWidth = 1.8;
    ctx.save();
    ctx.translate(0, -5);
    ctx.stroke(edge);
    ctx.restore();
  };

  const drawFar = (ctx: CanvasRenderingContext2D, view: ISceneView) => {
    ctx.save();
    ctx.translate(view.left * FAR_DRAG, 0);
    const seen = { ...view, left: view.left * (1 - FAR_DRAG), right: view.right - view.left * FAR_DRAG };
    // 언덕 그림 한 장이 화면보다 좁으면 옆으로 이어 붙인다.
    for (const piece of far) {
      const width = piece.right - piece.left;
      const isTiled = !layout.isSea && width > 1200;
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

  const drawSwing = (ctx: CanvasRenderingContext2D) => {
    if (!swing || !swingFrame || !swingSeat) return;
    drawPiece(ctx, kiln, swingFrame, time);
    for (const [slot, offset] of swing.slots.entries()) {
      ctx.save();
      ctx.translate(swing.x + offset, 606 - 248);
      ctx.rotate(-swingAngle(slot));
      kiln.draw(ctx, swingSeat);
      ctx.restore();
    }
  };

  const duckAt = (phase: number) => ({ x: 1450 + Math.cos(time * 0.22 + phase) * 130, y: 714 + Math.sin(time * 0.44 + phase) * 26, faces: Math.sin(time * 0.22 + phase) < 0 ? 1 : -1 });

  const shiftBy = (id: string, value: number, world: IWorld) => {
    const toy = toyOf(id);
    if (!toy) return;
    const top = toy.ground - 60;
    switch (toy.kind) {
      case "castle":
        castle = ((Math.round(value) % CASTLE_STAGES) + CASTLE_STAGES) % CASTLE_STAGES;
        if (castle === 0) for (const side of [-1, 0, 1]) world.emit("dust", toy.x + side * 26, toy.ground - 20, { vx: side * 50 });
        else world.emit("sparkle", toy.x, toy.ground - 40 - castle * 14);
        break;
      case "fire":
        isFireLit = value > 0;
        world.emit(isFireLit ? "sparkle" : "dust", toy.x, top);
        break;
      case "shell":
        picked.set(id, SHELL_SECONDS);
        world.emit("sparkle", toy.x, toy.ground - 16);
        world.emit("star", toy.x, toy.ground - 24, { vy: -220 });
        break;
      case "pond":
        ripples.push({ x: toy.x + value, y: toy.ground + ((value * 7) % 30), age: 0 });
        world.emit("bubble", toy.x + value, toy.ground - 6, { size: 0.7 });
        world.emit("note", 1450 + Math.cos(time * 0.22) * 130, 690, { size: 0.8 });
        break;
      case "fountain":
        world.emit("star", toy.x + value, toy.ground - 150, { vy: 120, vx: 0, size: 0.7 });
        for (const side of [-1, 1]) world.emit("sparkle", toy.x + side * 34, toy.ground - 70);
        break;
      case "mailbox":
        world.emit("heart", toy.x, toy.ground - 124, { size: 1.1 });
        world.emit("sparkle", toy.x + 18, toy.ground - 100);
        break;
      case "cat":
        if (cat?.squash) cat.squash.v -= 2.6;
        world.emit("heart", toy.x - 8, toy.ground - 70);
        world.emit("note", toy.x + 16, toy.ground - 60, { size: 0.8 });
        break;
      case "flowers":
        for (let i = 0; i < 4; i++) world.emit("flower", toy.x + (i - 1.5) * 44, toy.ground - 30, { vx: (i - 1.5) * 30, vy: -70 });
        break;
      case "ball":
        break;
    }
  };

  return {
    venue,
    isNight,
    frame: { top: 0, bottom: 1070 },
    resize: ratio => kiln.setRatio(Math.min(ratio, BAKE_RATIO)),
    release: () => kiln.release(),
    update(dt, world) {
      time += dt;
      if (cat?.squash) springTo(cat.squash, 0, 3.4, 0.22, dt);
      for (const [id, left] of picked) {
        if (left - dt <= 0) picked.delete(id);
        else picked.set(id, left - dt);
      }
      for (const piece of stands) if (piece.id && toyOf(piece.id)?.kind === "shell") piece.isHidden = picked.has(piece.id);
      for (const ripple of ripples) ripple.age += dt;
      while (ripples[0] && ripples[0].age > 1.6) ripples.shift();
      for (const each of swings) springTo(each.reach, each.isTaken ? 0.17 : 0, 0.5, 1, dt);
      if (isFireLit && Math.floor(time / 0.5) !== Math.floor((time - dt) / 0.5)) world.emit("sparkle", 1520 + (world.random() - 0.5) * 30, 690, { vy: -90, size: 0.5 });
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
      if (layout.isSea) drawSea(ctx, view);
      drawFar(ctx, view);
      drawGround(ctx, view);
      for (const piece of flats) if (isSeen(piece, view)) drawPiece(ctx, kiln, piece, time);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
      ctx.lineWidth = 2.4;
      for (const ripple of ripples) {
        const t = ripple.age / 1.6;
        ctx.globalAlpha = 1 - t;
        ctx.beginPath();
        ctx.ellipse(ripple.x, ripple.y, 8 + t * 46, 3 + t * 13, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
    drawables(view) {
      const list: IDrawable[] = [];
      for (const piece of stands) if (isSeen(piece, view)) list.push({ ground: piece.ground, draw: ctx => drawPiece(ctx, kiln, piece, time) });
      if (venue.toys.some(toy => toy.kind === "castle")) list.push({ ground: 716, draw: ctx => drawPiece(ctx, kiln, castles[castle]!, time) });
      if (fire) list.push({ ground: fire.ground, draw: ctx => drawPiece(ctx, kiln, fire, time, isFireLit ? undefined : unlit) });
      if (ball) list.push({ ground: ball.ground, draw: drawBall });
      if (swing) list.push({ ground: 604, draw: drawSwing });
      for (const duck of ducks) {
        const at = duckAt(duck.phase);
        list.push({
          ground: at.y,
          draw: ctx => {
            ctx.save();
            ctx.translate(at.x, at.y + Math.sin(time * 3 + duck.phase) * 1.5);
            ctx.scale(at.faces, 1);
            kiln.draw(ctx, duck.inks);
            ctx.restore();
          },
        });
      }
      if (crab) {
        const lap = (time * 26) % ((crab.to - crab.from) * 2);
        const x = crab.from + (lap > crab.to - crab.from ? (crab.to - crab.from) * 2 - lap : lap);
        list.push({ ground: 622, draw: ctx => drawPiece(ctx, kiln, { ...crab.piece, x, y: 622, ground: 622 }, time) });
      }
      return list;
    },
    drawFront(ctx, view) {
      for (const [index, { piece, phase }] of butterflies.entries()) {
        const x = 320 + Math.sin(time * 0.5 + phase) * 150 + Math.sin(time * 1.3 + phase) * 30;
        const y = 600 + Math.cos(time * 0.7 + phase * 1.7) * 44 - index * 12;
        if (x > view.left - 30 && x < view.right + 30) drawPiece(ctx, kiln, { ...piece, x, y }, time + phase);
      }
      for (const piece of fronts) if (isSeen(piece, view)) drawPiece(ctx, kiln, piece, time);
    },
    drawLights(ctx, darkness) {
      if (darkness < 0.05 && !isFireLit) return;
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const strength = 0.2 + darkness * 0.9;
      if (darkness >= 0.05) {
        for (const lamp of layout.lamps) glow(ctx, lamp.x, lamp.ground + LAMP_GLASS_Y, 170, "255, 226, 150", strength);
        for (const [x, y, r] of layout.windows) glow(ctx, x, y, r, "255, 214, 126", strength * 0.8);
      }
      if (isFireLit) glow(ctx, 1520, 700, 190 + Math.sin(time * 9) * 10, "255, 170, 90", 0.3 + darkness * 0.6);
      ctx.restore();
    },
    toyAt: toy => (toy.kind === "ball" && ball ? ball : toy),
    verbOf(toy) {
      if (toy.kind === "shell") return picked.has(toy.id) ? undefined : toy.verb;
      if (toy.kind === "castle") return castle === CASTLE_STAGES - 1 ? "무너뜨리기" : toy.verb;
      if (toy.kind === "fire") return isFireLit ? "불 끄기" : toy.verb;
      return toy.verb;
    },
    use(toy, world) {
      const value =
        toy.kind === "castle" ? (castle + 1) % CASTLE_STAGES : toy.kind === "fire" ? (isFireLit ? 0 : 1) : toy.kind === "pond" ? Math.round((world.random() - 0.5) * 260) : toy.kind === "fountain" ? Math.round((world.random() - 0.5) * 80) : 1;
      shiftBy(toy.id, value, world);
      return value;
    },
    apply: shiftBy,
    states: () => ({ ...(venue.toys.some(toy => toy.kind === "castle") ? { castle } : {}), ...(fire ? { fire: isFireLit ? 1 : 0 } : {}) }),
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
      if (seatId !== swing?.id || !swings[slot]) return { dx: 0, lift: 0 };
      swings[slot].isTaken = isTaken;
      const angle = swingAngle(slot);
      return { dx: Math.sin(angle) * SWING_ROPE, lift: (1 - Math.cos(angle)) * SWING_ROPE };
    },
    poke: () => undefined,
    pokeNamed: () => {},
    spots: () => [],
    hasMusic: false,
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
    drawLights: (ctx, darkness) => room.drawLights(ctx, darkness),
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

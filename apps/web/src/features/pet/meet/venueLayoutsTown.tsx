import { isLampTime } from "@/features/pet/stageRoom";
import { BeachBall, BigTree, Bench, Boat, Bush, Castle, Fence, Fountain, Gate, House, Island, Lamp, Log, Mailbox, Palm, Parasol, PicnicMat, Rock, Sailboat, Shell, Sign } from "./venueArt";
import { Cat, Starfish } from "./venueArtCritters";
import { Fern } from "./venueArtHill";
import { BalloonCart, BunStall, Bunting, CandyCart, ClawMachine, Crates, FairSkyline, FlowerStall, LanternLine, PhotoBooth, Planter, StallTable, Striker, TicketBooth, TownRow } from "./venueArtTown";
import { FAR_TREES, FRONT_EDGE, HILLS, houseLookOf, posy, ROAD, ROAD_EDGE, specks, tufts, wildBlooms, type ILayout } from "./venueLayout";
import { flat, grow, pieceOf, scatter, stand } from "./venuePieces";
import { burst, campfire, crab, lanterns, pet, pickups, staged } from "./venueProps";
import { balloons, carousel, clawGame, fireworks, fountainJets, photoFlash, striker, wheel } from "./venuePropsTown";

/** 동네와 그 동쪽으로 이어지는 바닷가, 놀이공원, 시장의 그림 배치 */

const VILLAGE_ROAD = (
  <g data-mat="road">
    <path d="M-80 708 C400 698 720 716 1000 706 S1640 698 2080 708" stroke={ROAD_EDGE} strokeWidth={106} />
    <path d="M500 600 V700 M750 596 V700 M1000 600 V640 M1500 600 V700" stroke={ROAD_EDGE} strokeWidth={74} />
    <ellipse cx="1000" cy="690" rx="212" ry="88" fill={ROAD_EDGE} stroke="none" />
    <path d="M-80 708 C400 698 720 716 1000 706 S1640 698 2080 708" stroke={ROAD} strokeWidth={98} />
    <path d="M500 598 V700 M750 594 V700 M1000 598 V640 M1500 598 V700" stroke={ROAD} strokeWidth={66} />
    <ellipse cx="1000" cy="690" rx="206" ry="83" fill={ROAD} stroke="none" />
    <path d="M150 716 h34 M330 696 h26 M640 724 h30 M1310 692 h30 M1620 722 h28 M1820 700 h30" stroke={ROAD_EDGE} strokeWidth={4} />
  </g>
);

const onVillageRoad = (x: number, y: number) =>
  (y > 646 && y < 770) || ([500, 750, 1000, 1500].some(at => Math.abs(x - at) < 50) && y < 700) || ((x - 1000) / 230) ** 2 + ((y - 690) / 100) ** 2 < 1;

export const VILLAGE: ILayout = {
  horizon: 520,
  ground: ["#c6e6b4", "#b4dba2"],
  far: () => [flat(HILLS, 0, 0), flat(FAR_TREES, 0, 0)],
  flats: () => [flat(VILLAGE_ROAD, 0, 0), ...tufts(46, 11, { left: 20, right: 1980, top: 596, bottom: 1040 }, (x, y) => !onVillageRoad(x, y))],
  stands: ({ mine, partner, ours, sky }) => [
    ...wildBlooms(22, 29, { left: 20, right: 1980, top: 600, bottom: 1030 }, (x, y) => !onVillageRoad(x, y)),
    stand(<House {...houseLookOf(mine, isLampTime(sky))} />, 500, 580),
    stand(<House {...houseLookOf(ours.look, isLampTime(sky))} />, 1000, 580),
    stand(<House {...houseLookOf(partner, isLampTime(sky))} />, 1500, 580),
    grow(<BigTree />, 150, 572, 56),
    grow(<BigTree />, 1250, 562, 56),
    grow(<BigTree leaf="#8cc68f" />, 1850, 572, 56),
    grow(<Bush leaf="#9ccf9a" k={0.9} />, 1738, 576, 34),
    stand(<Fence />, 1250, 574),
    stand(<Gate isLit={isLampTime(sky)} />, 750, 580),
    stand(<Lamp isLit={isLampTime(sky)} />, 236, 600, 16),
    stand(<Lamp isLit={isLampTime(sky)} />, 1776, 600, 16),
    stand(<Mailbox />, 276, 596, 14),
    stand(<Bench />, 1250, 604, 66),
    stand(<Cat />, 1360, 640, 20, "cat"),
    pieceOf(<Fountain />, 1000, 668, { y: 692, id: "fountain" }),
    stand(<Sign icon="park" isLeft />, 112, 640, 10),
    stand(<Sign icon="beach" />, 1888, 640, 10),
  ],
  fronts: () => [
    grow(<Bush k={1.6} />, 110, FRONT_EDGE),
    ...posy(400, ["#f7b2c4", "#ffffff", "#e8695a"]),
    grow(<Bush leaf="#9ccf9a" k={1.4} />, 780, FRONT_EDGE),
    ...posy(1060, ["#f6cf5f", "#ffffff"]),
    grow(<Bush k={1.5} />, 1370, FRONT_EDGE),
    ...posy(1620, ["#ffffff", "#f7b2c4", "#f6cf5f"]),
    grow(<Bush leaf="#9ccf9a" k={1.6} />, 1930, FRONT_EDGE),
  ],
  lamps: [
    { x: 236, ground: 600 },
    { x: 1776, ground: 600 },
  ],
  windows: [
    [394, 463, 70],
    [606, 463, 70],
    [500, 318, 46],
    [894, 463, 70],
    [1106, 463, 70],
    [1000, 318, 46],
    [1394, 463, 70],
    [1606, 463, 70],
    [1500, 318, 46],
    [716, 496, 40],
    [784, 496, 40],
  ],
  props: [
    pet("cat"),
    fountainJets(1000, 668, 692),
    burst(
      "fountain",
      (toy, value, world) => {
        world.emit("star", toy.x + value, toy.ground - 150, { vy: 120, vx: 0, size: 0.7 });
        for (const side of [-1, 1]) world.emit("sparkle", toy.x + side * 34, toy.ground - 70);
      },
      world => Math.round((world.random() - 0.5) * 80),
    ),
    burst("mailbox", (toy, _, world) => {
      world.emit("heart", toy.x, toy.ground - 124, { size: 1.1 });
      world.emit("sparkle", toy.x + 18, toy.ground - 100);
    }),
  ],
};

const BOARDWALK = (
  <>
    <path d="M-60 686 L210 692 L214 746 L-60 752 Z" fill="#c9966b" />
    <path d="M-10 688 v62 M40 689 v60 M90 690 v58 M140 691 v56 M190 692 v54" strokeWidth={2.4} strokeOpacity={0.5} />
    <path d="M2260 692 L2014 698 L2010 752 L2260 758 Z" fill="#c9966b" />
    <path d="M2210 694 v62 M2160 695 v60 M2110 696 v58 M2060 697 v56" strokeWidth={2.4} strokeOpacity={0.5} />
  </>
);

const onBeachThing = (x: number, y: number) => (Math.abs(x - 480) < 140 && Math.abs(y - 712) < 44) || ((x < 230 || x > 1996) && Math.abs(y - 720) < 46);

export const BEACH: ILayout = {
  horizon: 470,
  ground: ["#f8e8be", "#f3dca6"],
  surface: "sand",
  water: "sea",
  far: ({ sky }) => [flat(<Island isLit={isLampTime(sky)} />, 1080, 472)],
  boats: () => [{ piece: flat(<Sailboat />, 420, 500), isFar: true }],
  flats: () => [
    flat(BOARDWALK, 0, 0),
    flat(<PicnicMat color="#8fd0ea" />, 480, 712),
    flat(<Starfish />, 1250, 786),
    flat(<Starfish />, 356, 668),
    flat(<Starfish />, 2010, 812),
    ...specks(30, 23, { left: 20, right: 2180, top: 640, bottom: 1040 }, (x, y) => !onBeachThing(x, y), ["#e8cf9a", "#ffffff"]),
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
    stand(<Sign icon="fair" />, 2092, 676, 10),
    stand(<Shell />, 300, 800, 0, "shellA"),
    stand(<Shell color="#fff6ec" />, 1060, 796, 0, "shellB"),
    stand(<Shell color="#b9a4e6" />, 1720, 806, 0, "shellC"),
  ],
  fronts: () => [
    stand(<Rock k={1.9} />, 170, FRONT_EDGE),
    grow(<Fern k={2.1} />, 560, FRONT_EDGE),
    stand(<Starfish />, 620, 990),
    stand(<Rock k={1.4} />, 980, FRONT_EDGE),
    stand(<Shell />, 1180, 960),
    grow(<Fern k={2.3} />, 1420, FRONT_EDGE),
    stand(<Rock k={1.5} />, 1720, FRONT_EDGE),
    stand(<Rock k={1.7} />, 2060, FRONT_EDGE),
  ],
  lanterns: [
    { x: 150, ground: 852 },
    { x: 390, ground: 866 },
    { x: 1050, ground: 850 },
    { x: 1880, ground: 856 },
  ],
  lamps: [],
  windows: [],
  ball: { node: <BeachBall />, radius: 20 },
  props: [
    staged(
      "castle",
      [0, 1, 2, 3].map(stage => <Castle key={stage} stage={stage} />),
      "무너뜨리기",
    ),
    campfire("fire"),
    pickups(["shellA", "shellB", "shellC"]),
    crab(560, 1010, 622),
  ],
};

/** 등 줄이 걸린 자리의 가운데. 동네로 가는 문 양옆으로 둘씩 건다 */
const MARKET_LINES = [390, 690, 1310, 1610] as const;

export const MARKET: ILayout = {
  horizon: 520,
  ground: ["#f3e6d3", "#e8d7be"],
  surface: "stone",
  far: ({ sky }) => [flat(<TownRow isLit={isLampTime(sky)} />, 0, 0)],
  flats: () => [],
  stands: ({ sky }) => [
    ...MARKET_LINES.map(x => stand(<LanternLine isLit={isLampTime(sky)} />, x, 586)),
    stand(<BunStall />, 380, 590, 96),
    stand(<FlowerStall />, 700, 590, 100),
    stand(<Gate isLit={isLampTime(sky)} />, 1000, 590),
    stand(<Planter />, 884, 596, 44),
    stand(<Planter leaf="#9ccf9a" />, 1116, 596, 44),
    stand(<PhotoBooth isLit={isLampTime(sky)} />, 1330, 602, 66),
    stand(<ClawMachine isLit={isLampTime(sky)} />, 1650, 606, 48),
    stand(<Crates />, 1846, 600, 50),
    stand(<Crates />, 176, 606, 50),
    stand(<StallTable />, 620, 736, 60),
    stand(<StallTable cloth="#8fb4e3" />, 1380, 744, 60),
    stand(<Sign icon="fair" isLeft />, 110, 640, 10),
    stand(<Sign icon="harbor" />, 1890, 640, 10),
  ],
  fronts: () => [
    stand(<Planter k={1.7} />, 150, FRONT_EDGE),
    ...posy(480, ["#e8695a", "#ffffff", "#f6cf5f"]),
    stand(<Planter k={1.5} leaf="#9ccf9a" />, 940, FRONT_EDGE),
    ...posy(1260, ["#f7b2c4", "#ffffff"]),
    stand(<Planter k={1.6} />, 1560, FRONT_EDGE),
    stand(<Planter k={1.7} leaf="#9ccf9a" />, 1900, FRONT_EDGE),
  ],
  lamps: [],
  windows: [
    [966, 506, 40],
    [1034, 506, 40],
    [1330, 437, 64],
    [1650, 492, 60],
  ],
  props: [
    lanterns(MARKET_LINES.flatMap(x => [-100, 0, 100].map(dx => [x + dx, 586 - 250 + Math.abs(dx) * 0.13, 74] as const))),
    burst("bun", (toy, _, world) => {
      for (const side of [-1, 0, 1]) world.emit("crumb", toy.x + side * 14, toy.ground - 96, { vx: side * 40 });
      world.emit("heart", toy.x + 40, toy.ground - 130);
    }),
    burst("bouquet", (toy, _, world) => {
      for (let i = 0; i < 5; i++) world.emit("flower", toy.x + (i - 2) * 30, toy.ground - 120, { vx: (i - 2) * 26, vy: -80 });
      world.emit("heart", toy.x, toy.ground - 170, { size: 1.1 });
    }),
    photoFlash("photo"),
    clawGame("claw", 606 - 158),
  ],
};

const CONFETTI = ["#f7b2c4", "#f6cf5f", "#8fb4e3", "#a8dcc8", "#b9a4e6"] as const;

export const FAIR: ILayout = {
  horizon: 520,
  ground: ["#f9ebdf", "#f2dece"],
  surface: "scallop",
  far: () => [flat(<FairSkyline />, 0, 0)],
  flats: () => [
    ...scatter(60, 71, { left: 20, right: 2180, top: 606, bottom: 1050 }).map(({ x, y, roll }) => flat(<circle cx="0" cy="0" r={2.4 + roll * 2.4} fill={CONFETTI[Math.floor(roll * CONFETTI.length)]} strokeWidth={1.4} strokeOpacity={0.4} />, x, y)),
  ],
  stands: ({ sky }) => [
    stand(<Bunting />, 270, 590),
    stand(<Bunting />, 1730, 590),
    stand(<Lamp isLit={isLampTime(sky)} />, 780, 596, 16),
    stand(<Lamp isLit={isLampTime(sky)} />, 1440, 596, 16),
    stand(<Striker />, 870, 606, 44),
    stand(<Bench />, 1330, 610, 66),
    stand(<CandyCart />, 1540, 612, 70),
    stand(<BalloonCart />, 1790, 640, 30),
    stand(<TicketBooth isLit={isLampTime(sky)} />, 1990, 596, 60),
    stand(<Sign icon="beach" isLeft />, 112, 640, 10),
    stand(<Sign icon="market" />, 2088, 640, 10),
  ],
  fronts: () => [
    stand(<Planter k={1.6} />, 200, FRONT_EDGE),
    ...posy(560, ["#f6cf5f", "#f7b2c4", "#ffffff"]),
    stand(<Planter k={1.5} leaf="#9ccf9a" />, 1000, FRONT_EDGE),
    ...posy(1340, ["#b9a4e6", "#ffffff"]),
    stand(<Planter k={1.7} />, 1660, FRONT_EDGE),
    stand(<Planter k={1.6} leaf="#9ccf9a" />, 2040, FRONT_EDGE),
  ],
  lamps: [
    { x: 780, ground: 596 },
    { x: 1440, ground: 596 },
  ],
  windows: [[1990, 516, 64]],
  props: [
    wheel(1140, 584),
    carousel("carousel"),
    striker("striker"),
    burst("snack", (toy, _, world) => {
      world.emit("sparkle", toy.x - 20, toy.ground - 150);
      world.emit("heart", toy.x + 26, toy.ground - 140);
      for (const side of [-1, 1]) world.emit("crumb", toy.x + side * 12, toy.ground - 110, { vx: side * 30, color: "#f7b2c4" });
    }),
    balloons("balloon"),
    fireworks(),
  ],
};

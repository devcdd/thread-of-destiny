import { isLampTime } from "@/features/pet/stageRoom";
import { Basket, Bench, BigTree, Bush, Island, Lamp, PicnicMat, PoolBank, Rock, Sailboat, Sign } from "./venueArt";
import { Pier, Reeds, RodStand, StoneLantern, Willow } from "./venueArtField";
import { Fern, MossLog, Pine, Tent } from "./venueArtHill";
import {
  Anchor,
  Barrel,
  Berries,
  Bollard,
  Bridge,
  BubbleKit,
  Buoy,
  Cairn,
  CAIRN_BASE,
  CAIRN_SPARES,
  CAIRN_STONES,
  CairnStone,
  CitySkyline,
  CliffVines,
  CliffWall,
  FishCrates,
  FishingBoat,
  FishStall,
  FlatRock,
  KiteStand,
  Lighthouse,
  LIGHTHOUSE_LAMP,
  NetPile,
  QUAY,
  RamenStand,
  RopeCoil,
  SquidLine,
} from "./venueArtShore";
import { butterflies, crab, ducks, pet } from "./critters/props";
import { StallTable } from "./venueArtTown";
import { FRONT_EDGE, hills, posy, road, specks, tufts, wildBlooms, type ILayout } from "./venueLayout";
import { flat, grow, pieceOf, stand } from "./venuePieces";
import { burst, fireflies, lanterns, pickups, staged } from "./venueProps";
import { fishing, glitter } from "./venuePropsField";
import { bathWater } from "./venuePropsHill";
import { beacon, bubbles, cascade, gulls, kite, tandem } from "./venuePropsShore";
import { fireworks } from "./venuePropsTown";

/** 물가에 있는 항구, 강변, 폭포의 그림 배치 */

const FIELD = { left: 20, right: 2180, top: 622, bottom: 1040 };

export const HARBOR: ILayout = {
  horizon: 470,
  ground: ["#dcbd94", "#c79c6e"],
  surface: "deck",
  water: "sea",
  far: ({ sky }) => [flat(<Island isLit={isLampTime(sky)} />, 1240, 472)],
  boats: ({ sky }) => [
    { piece: flat(<Sailboat />, 300, 498), isFar: true },
    { piece: flat(<Sailboat />, 1800, 506), isFar: true },
    { piece: pieceOf(<FishingBoat isLit={isLampTime(sky)} />, 520, 584) },
  ],
  flats: () => [flat(QUAY, 0, 0)],
  stands: ({ sky }) => [
    pieceOf(<Pier />, 1620, 541, { y: 606 }),
    stand(<Sign icon="market" isLeft />, 112, 640, 10),
    stand(<Bollard />, 240, 624, 11),
    stand(<FishCrates />, 330, 640, 33),
    stand(<Buoy />, 384, 646, 11),
    stand(<Buoy color="#f6cf5f" />, 405, 654, 11),
    stand(<NetPile />, 714, 634, 37),
    stand(<Anchor />, 786, 636, 24),
    stand(<Lamp isLit={isLampTime(sky)} />, 850, 630, 16),
    stand(<RopeCoil />, 560, 826, 24),
    stand(<Barrel />, 1160, 640, 22),
    stand(<Barrel />, 1416, 650, 22),
    stand(<RopeCoil />, 1690, 716, 24),
    stand(<Barrel />, 806, 906, 22),
    stand(<Barrel />, 852, 919, 22),
    stand(<FishCrates />, 1930, 900, 33),
    stand(<Buoy />, 1882, 912, 11),
    stand(<NetPile />, 1440, 936, 37),
    stand(<SquidLine />, 1020, 628),
    stand(<FishStall isLit={isLampTime(sky)} />, 1290, 632, 110),
    stand(<RodStand />, 1492, 622, 30, "fish"),
    stand(<Bench />, 1792, 646, 42),
    stand(<Lighthouse isLit={isLampTime(sky)} />, 1990, 626, 90),
    stand(<Sign icon="river" />, 2088, 640, 10),
  ],
  fronts: () => [
    stand(<Rock k={1.8} />, 180, FRONT_EDGE),
    stand(<Rock k={1.4} />, 640, FRONT_EDGE),
    stand(<Buoy />, 1040, 1010),
    stand(<Rock k={1.6} />, 1420, FRONT_EDGE),
    stand(<Rock k={1.7} />, 2010, FRONT_EDGE),
  ],
  lanterns: [
    { x: 190, ground: 852 },
    { x: 430, ground: 866 },
    { x: 1090, ground: 852 },
    { x: 1680, ground: 858 },
  ],
  lamps: [{ x: 850, ground: 630 }],
  windows: [
    [1290, 512, 80],
    [490, 510, 44],
    [1990, 462, 30],
  ],
  props: [
    gulls(),
    fishing("fish"),
    pet("gull", "gull"),
    beacon("light", LIGHTHOUSE_LAMP, "등대 불 끄기"),
    burst("stall", (toy, _, world) => {
      for (const side of [-1, 1]) world.emit("crumb", toy.x + side * 14, toy.ground - 64, { vx: side * 36, color: "#f4d9a8" });
      world.emit("heart", toy.x + 30, toy.ground - 96);
    }),
    crab(1160, 1660, 806),
  ],
};

const RIVER_ROAD = "M-80 704 C120 704 220 672 420 668 L1780 668 C1980 672 2080 704 2280 704";
const riverRoadAt = (x: number) => (x < 420 ? 704 - (Math.max(0, x - 100) / 320) * 36 : x > 1780 ? 668 + (Math.min(320, x - 1780) / 320) * 36 : 668);
const onRiverMat = (x: number, y: number) => Math.abs(x - 960) < 140 && Math.abs(y - 780) < 44;
const isRiverGrass = (x: number, y: number) => Math.abs(y - riverRoadAt(x)) > 40 && !onRiverMat(x, y);

export const RIVER: ILayout = {
  horizon: 470,
  ground: ["#cdeab6", "#badfa4"],
  water: "lake",
  far: ({ sky }) => [flat(<CitySkyline isLit={isLampTime(sky)} />, 0, 0), flat(<Bridge isLit={isLampTime(sky)} />, 0, 0)],
  flats: () => [
    flat(road([RIVER_ROAD], ["#b9c6d8", "#dde5ee"]), 0, 0),
    flat(<PicnicMat color="#f7b2c4" />, 960, 780),
    ...specks(40, 87, { left: 20, right: 2180, top: 606, bottom: 628 }, () => true, ["#c5cad6", "#e6e0d2"], [3, 4]),
    ...tufts(56, 89, FIELD, isRiverGrass),
  ],
  stands: ({ sky }) => [
    ...wildBlooms(20, 91, FIELD, isRiverGrass),
    stand(<Sign icon="harbor" isLeft />, 112, 640, 10),
    grow(<BigTree leaf="#a8d89a" />, 150, 622, 56),
    grow(<Reeds k={0.9} />, 250, 606),
    stand(<Tent isLit={isLampTime(sky)} />, 340, 690, 150),
    grow(<Reeds />, 500, 608),
    stand(<Lamp isLit={isLampTime(sky)} />, 600, 636, 16),
    stand(<KiteStand />, 640, 770, 14, "kite"),
    stand(<Willow />, 860, 630, 64),
    stand(<Basket />, 1032, 773, 14),
    stand(<BubbleKit />, 1240, 730, 13),
    grow(<Reeds k={1.1} />, 1400, 606),
    stand(<StallTable cloth="#f6cf5f" />, 1500, 742, 60),
    stand(<Lamp isLit={isLampTime(sky)} />, 1560, 636, 16),
    stand(<RamenStand isLit={isLampTime(sky)} />, 1740, 630, 110),
    stand(<Bench />, 1980, 646, 42),
    stand(<Sign icon="farm" />, 2088, 640, 10),
    grow(<Bush k={0.9} />, 2150, 620, 34),
  ],
  fronts: () => [
    grow(<Bush k={1.5} />, 180, FRONT_EDGE),
    ...posy(480, ["#ffffff", "#f7b2c4"]),
    grow(<Fern k={2.4} />, 840, FRONT_EDGE),
    grow(<Bush leaf="#9ccf9a" k={1.5} />, 1180, FRONT_EDGE),
    ...posy(1460, ["#f6cf5f", "#ffffff", "#f7b2c4"]),
    grow(<Fern k={2.3} />, 1800, FRONT_EDGE),
    grow(<Bush leaf="#9ccf9a" k={1.6} />, 2060, FRONT_EDGE),
  ],
  lanterns: [
    { x: 1780, ground: 852 },
    { x: 2030, ground: 866 },
    { x: 1000, ground: 854 },
  ],
  lamps: [
    { x: 600, ground: 636 },
    { x: 1560, ground: 636 },
  ],
  windows: [
    [1718, 538, 76],
    [340, 634, 96],
  ],
  props: [
    glitter(520, 590),
    ducks({ x: 1180, ground: 566 }, ["#ffffff", "#f6e3a0", "#ffffff"], [150, 10]),
    tandem("bike", 380),
    kite("kite", "연 내리기"),
    bubbles("bubbles"),
    burst("ramen", (toy, _, world) => {
      for (const side of [-1, 1]) world.emit("crumb", toy.x + side * 14, toy.ground - 64, { vx: side * 36, color: "#f6c56b" });
      world.emit("sweat", toy.x - 30, toy.ground - 100);
      world.emit("heart", toy.x + 30, toy.ground - 96);
    }),
    fireworks(),
    lanterns([[1740, 520, 110]]),
  ],
};

const POOL = { x: 1100, ground: 664 };
const POOL_RX = 330;
const POOL_RY = 58;
const fallsTrailAt = (x: number) => (x > 1560 ? 704 + ((2280 - x) / 720) * 78 : x > 640 ? 784 : 700 + ((x - 300) / 340) * 84);
const inFallsPool = (x: number, y: number) => ((x - POOL.x) / (POOL_RX + 30)) ** 2 + ((y - POOL.ground) / (POOL_RY + 18)) ** 2 < 1;
const isFallsGrass = (x: number, y: number) => !inFallsPool(x, y) && (x < 280 || Math.abs(y - fallsTrailAt(x)) > 44);

export const FALLS: ILayout = {
  horizon: 520,
  ground: ["#c4e2b0", "#b0d79c"],
  far: () => [flat(hills("#c4e2b6", "#a9d6a0"), 0, 0)],
  flats: () => [
    flat(CliffWall, 0, 0),
    flat(CliffVines, 0, 0),
    flat(road(["M2280 704 C2000 706 1800 770 1560 782 C1300 794 900 794 640 784 C480 776 380 730 300 700"], ["#c9b08c", "#dcc6a4"]), 0, 0),
    ...tufts(56, 93, FIELD, isFallsGrass, "#4f8a55"),
    ...specks(26, 95, FIELD, isFallsGrass, ["#c5cad6", "#e6e0d2"], [4, 4]),
  ],
  stands: ({ sky }) => [
    grow(<Pine k={0.62} />, 140, 350),
    grow(<Pine k={0.56} leaf="#6aae80" />, 430, 318),
    grow(<Pine k={0.6} />, 720, 292),
    grow(<Pine k={0.56} leaf="#6aae80" />, 1480, 296),
    grow(<Pine k={0.62} />, 1790, 318),
    grow(<Pine k={0.56} leaf="#6aae80" />, 2080, 342),
    ...wildBlooms(16, 97, FIELD, isFallsGrass, ["#fff6ec", "#b9a4e6", "#f6cf5f"]),
    grow(<Bush k={0.8} leaf="#7fbf8f" />, 300, 630, 30),
    grow(<Bush k={0.7} />, 1890, 630, 26),
    grow(<Bush k={0.8} leaf="#7fbf8f" />, 1380, 626, 30),
    grow(<Fern k={1.2} />, 130, 632),
    grow(<Fern />, 700, 630),
    grow(<Fern k={1.1} />, 1490, 628),
    grow(<Fern k={1.3} />, 2050, 634),
    stand(<Rock k={0.9} />, 744, 652, 30),
    stand(<Rock k={0.7} />, 1458, 654, 24),
    stand(<MossLog />, 560, 672, 90),
    stand(<StoneLantern isLit={isLampTime(sky)} />, 1560, 644, 22),
    stand(<FlatRock />, 1700, 706, 70),
    stand(<Rock k={0.6} />, 880, 726, 20),
    stand(<Rock k={0.5} />, 1330, 728, 18),
    stand(<Berries />, 250, 690, 8, "berryA"),
    stand(<Berries />, 1960, 664, 8, "berryB"),
    stand(<Sign icon="lake" />, 2088, 640, 10),
  ],
  fronts: () => [
    grow(<Fern k={2.6} />, 160, FRONT_EDGE),
    stand(<Rock k={1.6} />, 560, FRONT_EDGE),
    grow(<Fern k={2.4} />, 880, FRONT_EDGE),
    stand(<Rock k={1.8} />, 1240, FRONT_EDGE),
    grow(<Fern k={2.5} />, 1580, FRONT_EDGE),
    grow(<Fern k={2.4} />, 2040, FRONT_EDGE),
  ],
  lanterns: [
    { x: 1790, ground: 852 },
    { x: 2020, ground: 866 },
    { x: 1330, ground: 854 },
    { x: 520, ground: 850 },
  ],
  lamps: [],
  windows: [[1560, 571, 54]],
  props: [
    bathWater({ x: POOL.x, y: POOL.ground, rx: POOL_RX, ry: POOL_RY, shallow: "#b6f0e4", deep: "#4fb6d2" }, { bank: <PoolBank rx={POOL_RX} ry={POOL_RY} count={50} soil="#a99a78" /> }),
    cascade(1004, 1196, 284, 640),
    staged(
      "cairn",
      [0, 1, 2, 3].map(stage => <Cairn key={stage} stage={stage} />),
      "다시 쌓기",
      [26, 28],
      {
        spares: CAIRN_SPARES.map(({ x, front }, index) => ({
          node: (
            <g transform={`translate(0 ${-CAIRN_STONES[index + CAIRN_BASE]!.ry})`}>
              <CairnStone index={index + CAIRN_BASE} />
            </g>
          ),
          x,
          front,
        })),
      },
    ),
    pet("frog", "frog"),
    pickups(["berryA", "berryB"]),
    butterflies({ x: 1760, y: 650 }, ["#fff6ec", "#f6cf5f"]),
    fireflies({ left: 100, right: 2100, top: 560, bottom: 820 }, 18),
  ],
};

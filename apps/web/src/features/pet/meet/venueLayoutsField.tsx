import { isLampTime } from "@/features/pet/stageRoom";
import { Basket, Bench, BigTree, Bloom, Boat, Bush, Lamp, PicnicMat, POND, PoolBank, Rock, Sign, TrailGate } from "./venueArt";
import {
  Barn,
  CherryTree,
  Crop,
  FARM_FIELDS,
  HayBales,
  HayStack,
  LAKE_SHORE,
  LakeIsle,
  LilyPad,
  PebblePile,
  PetalBasket,
  Pier,
  RailFence,
  Reeds,
  RodStand,
  Scarecrow,
  SilkLanterns,
  StoneLantern,
  Sunflower,
  WateringCan,
  Willow,
  WINDMILL_HUB,
  WindmillTower,
  WISH_SPOTS,
  WishTree,
} from "./venueArtField";
import { Chick, Sheep } from "./venueArtCritters";
import { Fern } from "./venueArtHill";
import { bloomColorOf, branches, farBushes, FAR_TREES, FRONT_EDGE, hills, HILLS, posy, road, ROAD, ROAD_EDGE, specks, tufts, wildBlooms, type ILayout } from "./venueLayout";
import { flat, grow, pieceOf, scatter, stand } from "./venuePieces";
import { burst, butterflies, ducks, falling, fireflies, lanterns, pacer, pet, PETAL, pond, staged, swing } from "./venueProps";
import { appleTree, fishing, glitter, shaker, skipping, swanBoat, windmill, wishes } from "./venuePropsField";

/** 동네 서쪽으로 이어지는 공원, 벚꽃길, 목장과 호숫가의 그림 배치 */

const PARK_PATH = "M2280 708 C2080 704 1900 650 1700 636 C1560 628 1360 628 1220 640 C1080 654 980 720 860 760 C740 796 560 800 420 790 C280 782 140 760 -80 766";

const PARK_GROUND = (
  <g data-mat="road">
    <path d={PARK_PATH} stroke={ROAD_EDGE} strokeWidth={50} />
    <path d="M1590 600 V634" stroke={ROAD_EDGE} strokeWidth={50} />
    <path d={PARK_PATH} stroke={ROAD} strokeWidth={43} />
    <path d="M1590 598 V634" stroke={ROAD} strokeWidth={43} />
  </g>
);

const onParkPath = (x: number, y: number) => {
  const at = x > 1700 ? 636 + ((x - 1700) / 580) * 72 : x > 1220 ? 634 : x > 860 ? 640 + ((1220 - x) / 360) * 120 : x > 420 ? 760 + ((860 - x) / 440) * 34 : 790 - ((420 - x) / 500) * 26;
  return Math.abs(y - at) < 44 || (Math.abs(x - 1590) < 36 && y < 640);
};
const inPond = (x: number, y: number) => ((x - 1450) / 250) ** 2 + ((y - 716) / 80) ** 2 < 1;
const POND_LILIES = [[1340, 734, true], [1380, 746, false], [1572, 700, false], [1312, 712, false]] as const;
const onMat = (x: number, y: number) => Math.abs(x - 640) < 140 && Math.abs(y - 740) < 44;
const isParkGrass = (x: number, y: number) => !onParkPath(x, y) && !inPond(x, y) && !onMat(x, y);

/** 공원 꽃밭. 한 송이씩 캐릭터와 앞뒤를 가려서, 꽃 사이로 들어가면 꽃에 발이 묻힌다 */
const FLOWER_BED = scatter(26, 5, { left: 196, right: 444, top: 652, bottom: 748 }, (x, y) => ((x - 320) / 124) ** 2 + ((y - 700) / 48) ** 2 < 1);

export const PARK: ILayout = {
  horizon: 520,
  ground: ["#c6e6b4", "#b4dba2"],
  far: () => [flat(HILLS, 0, 0), flat(FAR_TREES, 0, 0)],
  flats: () => [flat(PARK_GROUND, 0, 0), flat(<PoolBank {...POND} />, 1450, 716), ...POND_LILIES.map(([x, y, hasBloom]) => flat(<LilyPad hasBloom={hasBloom} />, x, y)), flat(<PicnicMat />, 640, 740), ...tufts(52, 17, { left: 20, right: 2180, top: 596, bottom: 1040 }, isParkGrass)],
  stands: ({ sky }) => [
    ...wildBlooms(18, 41, { left: 480, right: 2180, top: 600, bottom: 1030 }, isParkGrass),
    grow(<BigTree />, 106, 600, 60),
    grow(<BigTree leaf="#8cc68f" />, 1900, 598, 60),
    grow(<BigTree leaf="#a8d89a" />, 430, 572, 56),
    grow(<BigTree leaf="#8cc68f" />, 760, 568, 56),
    grow(<BigTree />, 1260, 566, 56),
    grow(<BigTree leaf="#a8d89a" />, 1730, 570, 56),
    grow(<BigTree />, 2100, 566, 56),
    grow(<Bush />, 580, 578, 38),
    grow(<Bush leaf="#9ccf9a" k={0.9} />, 1180, 578, 34),
    grow(<Bush />, 1840, 578, 38),
    stand(<Lamp isLit={isLampTime(sky)} />, 1340, 578, 16),
    stand(<Lamp isLit={isLampTime(sky)} />, 690, 578, 16),
    stand(<Bench />, 1450, 604, 66),
    stand(<TrailGate icon="forest" />, 1590, 584),
    grow(<Reeds k={0.62} />, 1262, 686),
    grow(<Reeds k={0.52} />, 1288, 676),
    grow(<Reeds k={0.58} />, 1640, 688),
    stand(<Basket />, 742, 730, 22),
    stand(<Sign icon="village" />, 2106, 640, 10),
    stand(<Sign icon="blossom" isLeft />, 136, 710, 10),
    ...FLOWER_BED.map(({ x, y, roll }) => stand(<Bloom color={bloomColorOf(roll)} k={0.85 + roll * 0.4} />, x, y)),
  ],
  hangs: branches(["#a9dc8f", "#8cc68f"]),
  fronts: () => [
    grow(<Bush k={1.5} />, 190, FRONT_EDGE),
    ...posy(470, ["#f7b2c4", "#ffffff", "#f7b2c4"]),
    grow(<Bush leaf="#9ccf9a" k={1.6} />, 900, FRONT_EDGE),
    ...posy(1180, ["#f6cf5f", "#ffffff"]),
    grow(<Bush k={1.4} />, 1520, FRONT_EDGE),
    ...posy(1760, ["#b9a4e6", "#f7b2c4", "#ffffff"]),
    grow(<Bush leaf="#9ccf9a" k={1.5} />, 2080, FRONT_EDGE),
  ],
  lanterns: [
    { x: 1762, ground: 846 },
    { x: 2010, ground: 862 },
    { x: 1160, ground: 850 },
    { x: 520, ground: 858 },
  ],
  lamps: [
    { x: 1340, ground: 578 },
    { x: 690, ground: 578 },
  ],
  windows: [],
  props: [
    pond("pond"),
    ducks({ x: 1450, ground: 716 }, ["#ffffff", "#f6e3a0"]),
    swing("swing"),
    butterflies({ x: 320, y: 600 }, ["#f7b2c4", "#f6cf5f", "#b9a4e6"]),
    burst("flowers", (toy, _, world) => {
      for (let i = 0; i < 4; i++) world.emit("flower", toy.x + (i - 1.5) * 44, toy.ground - 30, { vx: (i - 1.5) * 30, vy: -70 });
    }),
  ],
};

const FIELD = { left: 20, right: 2180, top: 600, bottom: 1040 };
const PETALS = ["#f9c6d4", "#fde0e8", "#f7b2c4"] as const;

const onBlossomPath = (x: number, y: number) => {
  const at = x < 660 ? 698 : x < 1400 ? 700 + Math.sin(((x - 660) / 740) * Math.PI) * 28 : 716 - ((x - 1400) / 800) * 12;
  return Math.abs(y - at) < 42;
};
const onBlossomMat = (x: number, y: number) => Math.abs(x - 1830) < 140 && Math.abs(y - 772) < 44;
const isBlossomGrass = (x: number, y: number) => !onBlossomPath(x, y) && !onBlossomMat(x, y);

/** 청사초롱 줄이 걸린 자리의 가운데 */
const BLOSSOM_LINES = [300, 700, 1340, 1930] as const;

export const BLOSSOM: ILayout = {
  horizon: 520,
  ground: ["#d3ecc0", "#c0e2ac"],
  far: () => [flat(hills("#f8d9e0", "#cdeab8"), 0, 0), flat(farBushes(["#f9c6d4", "#fde0e8"]), 0, 0)],
  flats: () => [
    flat(road(["M-80 704 C200 700 420 684 660 700 C900 716 1100 740 1400 720 C1700 700 1960 700 2280 704"]), 0, 0),
    flat(<PicnicMat color="#d9cdf5" />, 1830, 772),
    ...tufts(40, 19, FIELD, isBlossomGrass),
    ...specks(110, 29, FIELD, (x, y) => !onBlossomMat(x, y), [PETALS[0], PETALS[1]], [3, 4]),
  ],
  stands: ({ sky }) => [
    ...wildBlooms(16, 43, FIELD, isBlossomGrass, ["#f7b2c4", "#fff6ec", "#f6cf5f"]),
    grow(<CherryTree k={1.05} />, 150, 596, 64),
    grow(<CherryTree bloom="#fbd5df" />, 520, 572, 60),
    grow(<CherryTree />, 860, 570, 60),
    grow(<CherryTree bloom="#fbd5df" />, 1340, 572, 60),
    grow(<CherryTree k={1.05} />, 1560, 610, 64, "tree"),
    grow(<CherryTree bloom="#fbd5df" />, 1830, 570, 60),
    grow(<CherryTree />, 2080, 594, 60),
    ...BLOSSOM_LINES.map(x => stand(<SilkLanterns isLit={isLampTime(sky)} />, x, 582)),
    stand(<WishTree />, 1120, 640, 44),
    stand(<Bench />, 420, 604, 66),
    stand(<StoneLantern isLit={isLampTime(sky)} />, 940, 606, 22),
    stand(<StoneLantern isLit={isLampTime(sky)} />, 1710, 610, 22),
    stand(<PetalBasket />, 700, 776, 30),
    stand(<Basket />, 1950, 760, 22),
    stand(<Sign icon="farm" isLeft />, 112, 640, 10),
    stand(<Sign icon="park" />, 2088, 640, 10),
  ],
  hangs: branches(["#f9c6d4", "#f6b8c8"]),
  fronts: () => [
    grow(<Bush leaf="#f6b8c8" k={1.5} />, 210, FRONT_EDGE),
    ...posy(520, ["#f7b2c4", "#ffffff"]),
    grow(<Bush leaf="#9ccf9a" k={1.5} />, 860, FRONT_EDGE),
    ...posy(1150, ["#ffffff", "#f7b2c4", "#f7b2c4"]),
    grow(<Bush leaf="#f9c6d4" k={1.6} />, 1480, FRONT_EDGE),
    ...posy(1760, ["#f7b2c4", "#ffffff"]),
    grow(<Bush k={1.5} />, 2060, FRONT_EDGE),
  ],
  lanterns: [
    { x: 1810, ground: 852 },
    { x: 1180, ground: 858 },
    { x: 420, ground: 850 },
  ],
  lamps: [],
  windows: [
    [940, 533, 54],
    [1710, 537, 54],
  ],
  props: [
    falling({ shape: PETAL, count: 44, colors: PETALS, size: [4, 7], fall: 46, drift: 36, wind: 14 }),
    lanterns(
      BLOSSOM_LINES.flatMap(x => [-90, -30, 30, 90].map(dx => [x + dx, 366, 62] as const)),
      "255, 196, 176",
    ),
    wishes("wish", WISH_SPOTS, ["#fff6ec", "#f6cf5f", "#f7b2c4", "#a8dcc8", "#b9a4e6"]),
    shaker("tree", PETALS),
    burst("petals", (toy, _, world) => {
      for (let i = 0; i < 9; i++) world.emit("flower", toy.x + (i - 4) * 14, toy.ground - 50, { vx: (i - 4) * 34, vy: -180 - (i % 3) * 40 });
      world.emit("heart", toy.x, toy.ground - 120);
    }),
    butterflies({ x: 1300, y: 650 }, ["#fff6ec", "#f6cf5f"]),
  ],
};

const onFarmPath = (x: number, y: number) => {
  if (x < 300) return false;
  const at = x > 1800 ? 660 + ((x - 1800) / 480) * 44 : x > 1300 ? 636 + ((x - 1300) / 500) * 24 : 636;
  return Math.abs(y - at) < 42;
};
const inSunflowers = (x: number, y: number) => ((x - 330) / 136) ** 2 + ((y - 716) / 58) ** 2 < 1;
const inCrop = (x: number, y: number) => Math.abs(x - 1560) < 80 && Math.abs(y - 778) < 26;
const isFarmGrass = (x: number, y: number) => !onFarmPath(x, y) && !inSunflowers(x, y) && !inCrop(x, y);

const SUNFLOWERS = scatter(20, 9, { left: 206, right: 454, top: 668, bottom: 764 }, (x, y) => ((x - 330) / 124) ** 2 + ((y - 716) / 48) ** 2 < 1);

export const FARM: ILayout = {
  horizon: 520,
  ground: ["#cfeab2", "#bde0a0"],
  far: () => [flat(hills("#dcebb0", "#b6dea6"), 0, 0), flat(FARM_FIELDS, 0, 0), flat(FAR_TREES, 0, 0)],
  flats: () => [flat(road(["M2280 704 C2100 704 1960 690 1800 660 C1680 640 1500 636 1300 636 C1000 636 700 640 480 636 C400 634 340 622 320 598"]), 0, 0), ...tufts(56, 13, FIELD, isFarmGrass)],
  stands: ({ sky }) => [
    ...wildBlooms(16, 47, FIELD, isFarmGrass, ["#fff6ec", "#f6cf5f", "#f7b2c4"]),
    grow(<BigTree leaf="#8cc68f" />, 70, 604, 60),
    stand(<Barn isLit={isLampTime(sky)} />, 320, 592, 150),
    stand(<Bench />, 700, 604, 66),
    stand(<HayStack />, 520, 610, 60),
    stand(<HayBales />, 900, 680, 84),
    ...[1010, 1230, 1450, 1790].map(x => stand(<RailFence />, x, 588)),
    stand(<WindmillTower isLit={isLampTime(sky)} />, 1640, 594, 58),
    grow(<BigTree />, 2110, 570, 56),
    grow(<Bush />, 2010, 580, 38),
    stand(<Scarecrow />, 150, 706, 16),
    ...SUNFLOWERS.map(({ x, y, roll }) => grow(<Sunflower k={0.8 + roll * 0.35} />, x, y)),
    stand(<Sheep />, 1200, 700, 36, "sheepA"),
    stand(<Sheep isFlipped />, 1340, 744, 36, "sheepB"),
    stand(<WateringCan />, 1664, 790, 18),
    stand(<Sign icon="blossom" />, 2088, 640, 10),
    stand(<Sign icon="river" isLeft />, 112, 640, 10),
  ],
  fronts: () => [
    grow(<Bush k={1.5} />, 200, FRONT_EDGE),
    grow(<Sunflower k={1.9} />, 560, FRONT_EDGE),
    grow(<Sunflower k={1.6} />, 640, FRONT_EDGE),
    grow(<Bush leaf="#9ccf9a" k={1.6} />, 1000, FRONT_EDGE),
    ...posy(1290, ["#f6cf5f", "#e8695a", "#ffffff"]),
    grow(<Sunflower k={1.8} />, 1600, FRONT_EDGE),
    grow(<Bush k={1.4} />, 1960, FRONT_EDGE),
  ],
  lanterns: [
    { x: 1840, ground: 850 },
    { x: 2080, ground: 866 },
    { x: 1240, ground: 854 },
    { x: 560, ground: 850 },
  ],
  lamps: [],
  windows: [
    [320, 400, 70],
    [1640, 457, 46],
  ],
  props: [
    windmill("windmill", WINDMILL_HUB),
    appleTree("apple"),
    pet("sheepA"),
    pet("sheepB"),
    staged(
      "sprout",
      [0, 1, 2, 3].map(stage => <Crop key={stage} stage={stage} />),
      "수확하기",
      [0, 0],
    ),
    pacer(<Chick />, 980, 1140, 800, 22, true),
    pacer(<Chick />, 560, 700, 812, 18, true),
    pacer(<Chick />, 1030, 1110, 818, 15, true),
    butterflies({ x: 330, y: 610 }, ["#fff6ec", "#f7b2c4"]),
    burst("sunflowers", (toy, _, world) => {
      for (let i = 0; i < 4; i++) world.emit("sparkle", toy.x + (i - 1.5) * 50, toy.ground - 110, { vy: -40 });
      world.emit("heart", toy.x, toy.ground - 150);
    }),
  ],
};

const onLakePath = (x: number, y: number) => {
  if (x < 1070) return false;
  if (x < 1190) return y < 700;
  const at = x > 1700 ? 700 + ((x - 1700) / 580) * 24 : 690 + ((x - 1190) / 510) * 8;
  return Math.abs(y - at) < 42;
};
const onLakeMat = (x: number, y: number) => Math.abs(x - 300) < 140 && Math.abs(y - 750) < 44;
const isLakeGrass = (x: number, y: number) => !onLakePath(x, y) && !onLakeMat(x, y);
const LAKE_FIELD = { left: 20, right: 2180, top: 626, bottom: 1040 };

const LILIES = [
  [380, 570, true],
  [432, 582, false],
  [1290, 566, true],
  [1344, 578, false],
  [1790, 572, false],
  [1846, 582, true],
] as const;

export const LAKE: ILayout = {
  horizon: 470,
  ground: ["#cdeab6", "#badfa4"],
  water: "lake",
  far: ({ sky }) => [flat(LAKE_SHORE, 0, 0), flat(<LakeIsle isLit={isLampTime(sky)} />, 520, 476)],
  flats: () => [
    flat(road(["M2280 724 C2060 722 1900 716 1700 700 C1500 686 1300 692 1190 672 C1130 660 1104 640 1100 614"]), 0, 0),
    flat(<PicnicMat color="#f6e3a0" />, 300, 750),
    ...LILIES.map(([x, y, hasBloom]) => flat(<LilyPad hasBloom={hasBloom} />, x, y)),
    ...specks(46, 31, { left: 20, right: 2180, top: 606, bottom: 632 }, (x, y) => !onLakePath(x, y), ["#c5cad6", "#e6e0d2"], [3, 4]),
    ...tufts(50, 21, LAKE_FIELD, isLakeGrass),
  ],
  stands: ({ sky }) => [
    pieceOf(<Pier />, 1100, 541, { y: 610 }),
    ...wildBlooms(18, 49, LAKE_FIELD, isLakeGrass),
    grow(<Bush k={1.1} />, 60, 624, 44),
    stand(<Boat />, 240, 646, 110),
    grow(<Reeds k={0.9} />, 400, 606),
    grow(<Reeds />, 860, 608),
    grow(<Reeds k={1.1} />, 1236, 606),
    grow(<Reeds k={0.9} />, 1560, 606),
    grow(<Reeds />, 1780, 608),
    stand(<Rock k={0.7} />, 480, 612, 24),
    stand(<Rock k={0.6} />, 1500, 612, 20),
    stand(<RodStand />, 980, 620, 30),
    stand(<Lamp isLit={isLampTime(sky)} />, 1300, 636, 16),
    stand(<Bench />, 1420, 644, 66),
    stand(<PebblePile />, 1660, 650, 26),
    stand(<Willow />, 1920, 640, 64),
    grow(<Bush leaf="#9ccf9a" />, 2130, 622, 40),
    stand(<Basket />, 412, 742, 22),
    stand(<Sign icon="camp" />, 2088, 664, 10),
    stand(<Sign icon="falls" isLeft />, 112, 664, 10),
  ],
  fronts: () => [
    grow(<Bush k={1.5} />, 180, FRONT_EDGE),
    grow(<Fern k={2.5} />, 520, FRONT_EDGE),
    ...posy(820, ["#ffffff", "#b9a4e6"]),
    grow(<Fern k={2.3} />, 1130, FRONT_EDGE),
    grow(<Bush leaf="#9ccf9a" k={1.6} />, 1430, FRONT_EDGE),
    ...posy(1700, ["#b9a4e6", "#ffffff", "#f7b2c4"]),
    grow(<Fern k={2.4} />, 2050, FRONT_EDGE),
  ],
  lanterns: [
    { x: 1830, ground: 850 },
    { x: 2060, ground: 866 },
    { x: 1480, ground: 848 },
    { x: 840, ground: 858 },
    { x: 380, ground: 850 },
  ],
  lamps: [{ x: 1300, ground: 636 }],
  windows: [],
  props: [
    glitter(496, 586),
    swanBoat("swan"),
    fishing("fish"),
    skipping("skip", 598),
    ducks({ x: 1560, ground: 554 }, ["#ffffff", "#f6e3a0"], [130, 12]),
    fireflies({ left: 200, right: 2000, top: 540, bottom: 640 }, 12),
  ],
};

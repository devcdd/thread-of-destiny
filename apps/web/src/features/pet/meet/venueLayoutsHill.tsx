import { isLampTime } from "@/features/pet/stageRoom";
import { Bench, BigTree, Bush, Lamp, PicnicMat, Rock, Sign, TrailGate } from "./venueArt";
import { StoneLantern } from "./venueArtField";
import {
  Acorn,
  BambooFence,
  Bathhouse,
  BellArch,
  Birdhouse,
  Bucket,
  Cabin,
  CampChair,
  Camper,
  Cooler,
  EggBasket,
  Fern,
  Firewood,
  FootBath,
  Footprints,
  GiantMushroom,
  Guitar,
  IcePond,
  Igloo,
  LanternPole,
  LOCK_SPOTS,
  LockFence,
  MossLog,
  Mushrooms,
  PANORAMA,
  Pavilion,
  Pillow,
  Pine,
  pineWall,
  POOL_RX,
  POOL_RY,
  PoolBack,
  PoolFront,
  Railing,
  Scope,
  Sled,
  SNOW_HILLS,
  SNOW_PEAKS,
  SnowAngel,
  Snowball,
  SnowDrift,
  Snowman,
  Stump,
  Tent,
  TowelRack,
  ValleyTown,
} from "./venueArtHill";
import { Capybara, Penguin, Rabbit } from "./venueArtCritters";
import { LanternLine } from "./venueArtTown";
import { branches, farBushes, FRONT_EDGE, hills, MAPLE_LEAF, mapleLeaves, posy, road, ROAD, ROAD_EDGE, specks, tufts, wildBlooms, type ILayout } from "./venueLayout";
import { flat, grow, pieceOf, scatter, stand } from "./venuePieces";
import { burst, butterflies, campfire, falling, fireflies, lanterns, pet, pickups, staged } from "./venueProps";
import { aurora, bathWater, bell, bouncer, hammock, hangingLantern, locks, puffs, stamp, stargazer, strummer, sunbeams } from "./venuePropsHill";

/** 공원 뒤 산으로 이어지는 숲속, 캠핑장, 전망대, 눈밭과 온천의 그림 배치 */

const FIELD = { left: 20, right: 2180, top: 600, bottom: 1040 };
const NARROW = { left: 20, right: 1980, top: 600, bottom: 1040 };

const forestTrailAt = (x: number) => (x < 100 ? 706 : x < 420 ? 706 + ((x - 100) / 320) * 76 : x < 1100 ? 784 : x < 1700 ? 780 - ((x - 1100) / 600) * 60 : 720 - ((x - 1700) / 580) * 16);
const onForestTrail = (x: number, y: number) => Math.abs(y - forestTrailAt(x)) < 42 || (Math.abs(x - 1100) < 36 && y < 780);
const isForestMoss = (x: number, y: number) => !onForestTrail(x, y);

export const FOREST: ILayout = {
  horizon: 520,
  ground: ["#bfe0a8", "#abd396"],
  far: () => [flat(hills("#c4e2b6", "#a9d6a0"), 0, 0), flat(pineWall("#a6cfc0", "#6aae80", "#7fbf8f"), 0, 0)],
  flats: () => [
    flat(road(["M-80 704 C100 706 220 770 420 780 C700 792 900 790 1100 780 C1300 770 1500 740 1700 720 C1900 706 2060 704 2280 704", "M1100 600 C1096 660 1104 720 1100 780"], ["#c9b08c", "#dcc6a4"]), 0, 0),
    ...tufts(60, 27, FIELD, isForestMoss, "#4f8a55"),
    ...specks(30, 33, FIELD, isForestMoss, ["#e8a96a", "#d98a5a"], [3, 3]),
  ],
  stands: () => [
    ...wildBlooms(12, 51, FIELD, isForestMoss, ["#fff6ec", "#b9a4e6", "#f6cf5f"]),
    ...scatter(12, 57, { left: 40, right: 2160, top: 606, bottom: 700 }, (x, y) => isForestMoss(x, y) && Math.abs(x - 1100) > 120).map(({ x, y, roll }) => grow(<Fern k={0.9 + roll * 0.5} />, x, y)),
    grow(<Pine k={1.1} />, 120, 584, 50),
    grow(<Pine leaf="#6aae80" />, 330, 570, 46),
    grow(<Pine k={1.15} leaf="#8cc68f" />, 560, 576, 50),
    grow(<BigTree leaf="#8cc68f" />, 740, 572, 56),
    pieceOf(<Birdhouse />, 756, 573, { y: 446 }),
    grow(<Pine leaf="#6aae80" />, 940, 568, 46),
    stand(<TrailGate icon="park" />, 1100, 586),
    grow(<Pine k={1.05} />, 1270, 570, 46),
    grow(<BigTree />, 1470, 572, 56),
    grow(<Pine leaf="#6aae80" k={1.1} />, 1640, 574, 50),
    grow(<BigTree leaf="#a8d89a" />, 1770, 636, 56),
    grow(<BigTree leaf="#8cc68f" />, 1990, 636, 56),
    grow(<Pine />, 2140, 580, 46),
    stand(<GiantMushroom />, 540, 690, 44, "mushroom"),
    stand(<Mushrooms />, 452, 702, 20),
    stand(<Mushrooms tint={1} />, 640, 676, 20),
    stand(<Mushrooms tint={2} />, 230, 650, 20),
    stand(<Mushrooms tint={1} />, 1560, 644, 20),
    stand(<Stump />, 880, 716, 34),
    stand(<Stump />, 1010, 742, 34),
    stand(<MossLog />, 1420, 654, 90),
    stand(<Rabbit />, 1220, 706, 24, "rabbit"),
    stand(<Acorn />, 320, 792, 8, "acornA"),
    stand(<Acorn />, 1600, 800, 8, "acornB"),
    stand(<Acorn />, 2000, 776, 8, "acornC"),
    stand(<Sign icon="camp" isLeft />, 112, 640, 10),
    stand(<Sign icon="lookout" />, 2088, 640, 10),
  ],
  hangs: branches(["#7fbf8f", "#8cc68f"]),
  fronts: () => [
    grow(<Fern k={2.6} />, 150, FRONT_EDGE),
    grow(<Bush leaf="#7fbf8f" k={1.5} />, 520, FRONT_EDGE),
    grow(<Fern k={2.3} />, 860, FRONT_EDGE),
    ...posy(1080, ["#ffffff", "#b9a4e6"]),
    grow(<Fern k={2.5} />, 1420, FRONT_EDGE),
    grow(<Bush leaf="#7fbf8f" k={1.6} />, 1760, FRONT_EDGE),
    grow(<Fern k={2.5} />, 2080, FRONT_EDGE),
  ],
  lanterns: [
    { x: 980, ground: 852 },
    { x: 1230, ground: 866 },
    { x: 1720, ground: 850 },
    { x: 420, ground: 856 },
  ],
  lamps: [],
  windows: [],
  props: [
    sunbeams([520, 1260, 1900]),
    bouncer("mushroom"),
    pet("rabbit"),
    pickups(["acornA", "acornB", "acornC"]),
    hammock("hammock", 96),
    butterflies({ x: 1300, y: 640 }, ["#fff6ec", "#b9a4e6"]),
    fireflies({ left: 100, right: 2100, top: 520, bottom: 820 }, 26),
    lanterns([[540, 610, 96]], "190, 255, 214"),
  ],
};

const onCampDirt = (x: number, y: number) => ((x - 1150) / 250) ** 2 + ((y - 748) / 84) ** 2 < 1;
const onCampTrail = (x: number, y: number) => (x < 960 ? Math.abs(y - (704 + (Math.max(0, x - 400) / 560) * 26)) < 42 : x > 1340 ? Math.abs(y - (730 - (Math.min(x, 1900) - 1340) / 560) * 26) < 42 : false);
const onCampMat = (x: number, y: number) => Math.abs(x - 1560) < 140 && Math.abs(y - 784) < 44;
const isCampGrass = (x: number, y: number) => !onCampDirt(x, y) && !onCampTrail(x, y) && !onCampMat(x, y);

const CAMP_TRAILS = ["M-80 704 C200 704 500 700 940 730", "M1360 730 C1700 700 2000 704 2280 704"];
/** 오솔길과 모닥불 둘레의 빈터. 한 묶음이라 맞닿는 자리에 테두리가 생기지 않는다 */
const CAMP_GROUND = (
  <g data-mat="road">
    {CAMP_TRAILS.map(d => (
      <path key={d} d={d} stroke={ROAD_EDGE} strokeWidth={50} />
    ))}
    <ellipse cx="1150" cy="748" rx="240" ry="77" fill={ROAD_EDGE} stroke="none" />
    {CAMP_TRAILS.map(d => (
      <path key={d} d={d} stroke={ROAD} strokeWidth={43} />
    ))}
    <ellipse cx="1150" cy="748" rx="234" ry="72" fill={ROAD} stroke="none" />
  </g>
);

/** 줄 전구가 걸린 자리의 가운데 */
const CAMP_LINES = [930, 1620] as const;

export const CAMP: ILayout = {
  horizon: 520,
  ground: ["#c8e4ae", "#b6d89c"],
  far: () => [flat(hills("#c4e2b6", "#a9d6a0"), 0, 0), flat(pineWall("#a6cfc0", "#6aae80", "#7fbf8f"), 0, 0)],
  flats: () => [
    flat(CAMP_GROUND, 0, 0),
    flat(<PicnicMat color="#a9b8e6" />, 1560, 784),
    flat(<Pillow />, 1512, 770),
    flat(<Pillow color="#f7b2c4" />, 1608, 770),
    ...tufts(56, 37, FIELD, isCampGrass),
    ...specks(20, 39, { left: 930, right: 1370, top: 700, bottom: 800 }, onCampDirt, ["#d9c3a3", "#f3e6d0"], [3, 3]),
  ],
  stands: ({ sky }) => [
    ...wildBlooms(14, 59, FIELD, isCampGrass),
    grow(<Pine k={1.1} />, 110, 582, 50),
    grow(<BigTree leaf="#8cc68f" />, 320, 572, 56),
    grow(<Pine leaf="#6aae80" />, 880, 566, 46),
    grow(<Pine k={1.1} leaf="#8cc68f" />, 1160, 572, 50),
    grow(<Pine leaf="#6aae80" />, 1420, 568, 46),
    grow(<BigTree />, 2100, 576, 56),
    ...CAMP_LINES.map(x => stand(<LanternLine isLit={isLampTime(sky)} />, x, 588)),
    stand(<Tent isLit={isLampTime(sky)} />, 640, 596, 150),
    stand(<Camper isLit={isLampTime(sky)} />, 1820, 604, 170),
    stand(<LanternPole />, 900, 640, 10),
    stand(<Firewood />, 1330, 644, 40),
    stand(<Cooler />, 1440, 652, 30),
    stand(<CampChair />, 1030, 722, 26),
    stand(<CampChair color="#e8695a" />, 1270, 722, 26),
    stand(<MossLog />, 1150, 788, 90),
    stand(<Guitar />, 1362, 700, 18),
    stand(<Sign icon="lake" isLeft />, 112, 640, 10),
    stand(<Sign icon="forest" />, 2088, 640, 10),
  ],
  hangs: branches(["#8cc68f", "#7fbf8f"]),
  fronts: () => [
    grow(<Bush leaf="#7fbf8f" k={1.5} />, 180, FRONT_EDGE),
    grow(<Fern k={2.4} />, 520, FRONT_EDGE),
    ...posy(800, ["#f6cf5f", "#ffffff"]),
    grow(<Fern k={2.5} />, 1130, FRONT_EDGE),
    grow(<Bush k={1.5} />, 1480, FRONT_EDGE),
    grow(<Fern k={2.3} />, 1780, FRONT_EDGE),
    grow(<Bush leaf="#7fbf8f" k={1.5} />, 2060, FRONT_EDGE),
  ],
  lamps: [],
  windows: [
    [640, 540, 96],
    [1733, 492, 56],
    [1909, 496, 56],
  ],
  props: [
    lanterns(CAMP_LINES.flatMap(x => [-100, 0, 100].map(dx => [x + dx, 588 - 250 + Math.abs(dx) * 0.13, 70] as const))),
    campfire("fire"),
    strummer("guitar", "그만 치기"),
    hangingLantern("lantern", "랜턴 끄기", [26, -132]),
    fireflies({ left: 100, right: 2100, top: 560, bottom: 700 }, 10),
  ],
};

const onDeck = (x: number, y: number) => (x > 400 && x < 1600 ? Math.abs(y - 648) < 44 : x <= 400 ? Math.abs(y - (704 - (Math.max(0, x - 100) / 300) * 56)) < 44 : Math.abs(y - (648 + (Math.min(300, x - 1600) / 300) * 56)) < 44);
const isLookoutGrass = (x: number, y: number) => !onDeck(x, y);

export const LOOKOUT: ILayout = {
  horizon: 520,
  ground: ["#cfe9b8", "#bcdfa6"],
  far: ({ sky }) => [flat(PANORAMA, 0, 0), flat(<ValleyTown isLit={isLampTime(sky)} />, 700, 510)],
  flats: () => [flat(road(["M-80 704 C100 700 200 652 400 648 L1600 648 C1800 652 1900 700 2080 704"], ["#d6ccbd", "#ebe3d6"]), 0, 0), ...tufts(48, 41, NARROW, isLookoutGrass)],
  stands: ({ sky }) => [
    ...wildBlooms(22, 61, NARROW, isLookoutGrass),
    ...[20, 620, 860, 1100, 1340, 1580, 1820].map(x => stand(<Railing />, x, 590)),
    stand(<Pavilion />, 330, 606, 140),
    stand(<Lamp isLit={isLampTime(sky)} />, 560, 602, 16),
    stand(<Lamp isLit={isLampTime(sky)} />, 1560, 602, 16),
    stand(<Bench />, 760, 640, 66),
    stand(<Bench />, 1700, 640, 66),
    stand(<Scope />, 1000, 606, 24),
    stand(<LockFence />, 1210, 598),
    stand(<BellArch />, 1420, 612, 70),
    grow(<Bush k={0.9} />, 1880, 600, 34),
    stand(<Sign icon="forest" isLeft />, 108, 640, 10),
    stand(<Sign icon="snow" />, 1892, 640, 10),
  ],
  fronts: () => [
    grow(<Bush k={1.5} />, 160, FRONT_EDGE),
    ...posy(460, ["#f7b2c4", "#ffffff", "#f6cf5f"]),
    grow(<Bush leaf="#9ccf9a" k={1.6} />, 880, FRONT_EDGE),
    ...posy(1180, ["#ffffff", "#b9a4e6"]),
    grow(<Bush k={1.5} />, 1500, FRONT_EDGE),
    ...posy(1760, ["#f6cf5f", "#f7b2c4", "#ffffff"]),
    grow(<Bush leaf="#9ccf9a" k={1.5} />, 2080, FRONT_EDGE),
  ],
  lanterns: [
    { x: 880, ground: 850 },
    { x: 1130, ground: 866 },
    { x: 1700, ground: 852 },
    { x: 300, ground: 856 },
  ],
  lamps: [
    { x: 560, ground: 602 },
    { x: 1560, ground: 602 },
  ],
  windows: [],
  props: [
    stargazer("scope"),
    locks("lock", LOCK_SPOTS, ["#e8695a", "#f6cf5f", "#8fb4e3", "#f7b2c4", "#a8dcc8"]),
    bell("bell", 150),
    butterflies({ x: 520, y: 700 }, ["#f7b2c4", "#f6cf5f"]),
  ],
};

const SNOW_TRAIL = ["#d3e0f0", "#e8eff9"] as const;
const onIce = (x: number, y: number) => ((x - 1820) / 140) ** 2 + ((y - 742) / 44) ** 2 < 1;
const onSnowTrail = (x: number, y: number) => Math.abs(y - (704 + Math.sin((x / 2200) * Math.PI * 2) * 20)) < 40;
const isFreshSnow = (x: number, y: number) => !onIce(x, y) && !onSnowTrail(x, y);

export const SNOW: ILayout = {
  horizon: 520,
  ground: ["#f6f9fd", "#e4edf8"],
  hasFlurry: true,
  surface: "snow",
  far: () => [flat(SNOW_PEAKS, 0, 0), flat(SNOW_HILLS, 0, 0), flat(pineWall("#b2d0d2", "#7fb09f", "#92c2ab", true), 0, 0)],
  flats: () => [
    flat(road(["M-80 704 C300 730 800 740 1100 704 C1400 668 1900 680 2280 704"], SNOW_TRAIL), 0, 0),
    flat(<IcePond />, 1820, 742),
    flat(<Footprints />, 240, 846),
    flat(<Footprints />, 760, 800),
    flat(<Footprints />, 1250, 880),
    flat(<Footprints />, 1700, 860),
    flat(<Footprints />, 500, 650),
    ...specks(60, 43, FIELD, isFreshSnow, ["#dbe6f4", "#ffffff"], [4, 6]),
  ],
  stands: ({ sky }) => [
    grow(<Pine hasSnow k={1.1} leaf="#8fc0a8" />, 110, 584, 50),
    grow(<Pine hasSnow leaf="#a2ceb6" />, 640, 572, 46),
    grow(<Pine hasSnow k={1.1} leaf="#8fc0a8" />, 860, 576, 50),
    grow(<Pine hasSnow leaf="#a2ceb6" />, 1060, 568, 46),
    grow(<Pine hasSnow leaf="#8fc0a8" />, 1330, 570, 46),
    grow(<Pine hasSnow k={1.1} leaf="#a2ceb6" />, 1900, 576, 50),
    grow(<Pine hasSnow leaf="#8fc0a8" />, 2120, 582, 46),
    stand(<Igloo isLit={isLampTime(sky)} />, 380, 598, 124),
    stand(<Cabin isLit={isLampTime(sky)} />, 1610, 604, 160),
    stand(<Lamp isLit={isLampTime(sky)} />, 1180, 602, 16),
    stand(<SnowDrift />, 700, 612, 0),
    stand(<SnowDrift k={0.8} />, 1420, 616, 0),
    stand(<SnowDrift k={0.9} />, 2020, 640, 0),
    stand(<Sled />, 1320, 692, 70),
    stand(<Penguin />, 1820, 716, 24, "penguin"),
    stand(<Sign icon="lookout" isLeft />, 112, 640, 10),
    stand(<Sign icon="spa" />, 2088, 640, 10),
  ],
  fronts: () => [
    stand(<SnowDrift k={2} />, 200, FRONT_EDGE),
    stand(<SnowDrift k={1.6} />, 620, FRONT_EDGE),
    stand(<SnowDrift k={1.8} />, 1080, FRONT_EDGE),
    stand(<SnowDrift k={1.7} />, 1540, FRONT_EDGE),
    stand(<SnowDrift k={2.1} />, 1980, FRONT_EDGE),
  ],
  lanterns: [
    { x: 210, ground: 850 },
    { x: 470, ground: 864 },
    { x: 1050, ground: 852 },
    { x: 1560, ground: 858 },
  ],
  lamps: [{ x: 1180, ground: 602 }],
  windows: [
    [380, 556, 110],
    [1640, 510, 140],
    [1610, 432, 90],
    [1523, 540, 70],
  ],
  ball: { node: <Snowball />, radius: 18 },
  props: [
    aurora(),
    staged(
      "snowman",
      [0, 1, 2, 3].map(stage => <Snowman key={stage} stage={stage} />),
      "다시 만들기",
      [34, 36],
    ),
    stamp("angel", <SnowAngel />, "눈 덮기"),
    pet("penguin"),
    puffs([[1697, 336]], { rise: 110, size: 15, strength: 0.5 }),
  ],
};

const inPool = (x: number, y: number) => ((x - 1180) / (POOL_RX + 44)) ** 2 + ((y - 716) / (POOL_RY + 26)) ** 2 < 1;
const MAPLE_LEAVES = ["#f0a070", "#e8795a", "#f6c56b"] as const;

export const SPA: ILayout = {
  horizon: 520,
  ground: ["#b4c98c", "#8fae6c"],
  surface: "flagstone",
  far: () => [flat(hills("#f6dfb8", "#eccfa4"), 0, 0), flat(farBushes(["#f0a070", "#f6c56b"]), 0, 0)],
  flats: () => [
    ...mapleLeaves(54, 69, NARROW, (x, y) => !inPool(x, y), MAPLE_LEAVES),
    flat(<PoolBack />, 1180, 716),
  ],
  stands: ({ sky }) => [
    grow(<BigTree leaf="#f0a070" />, 60, 592, 56),
    grow(<BigTree leaf="#f6c56b" />, 760, 566, 56),
    grow(<BigTree leaf="#e8795a" />, 1160, 562, 56),
    grow(<BigTree leaf="#f0a070" />, 1540, 566, 56),
    grow(<BigTree leaf="#f6c56b" />, 1900, 570, 56),
    ...[680, 880, 1080, 1280, 1480, 1680, 1880].map(x => stand(<BambooFence />, x, 588)),
    stand(<Bathhouse isLit={isLampTime(sky)} />, 370, 594, 170),
    stand(<StoneLantern isLit={isLampTime(sky)} />, 910, 640, 22),
    stand(<StoneLantern isLit={isLampTime(sky)} />, 1460, 636, 22),
    stand(<EggBasket />, 640, 640, 26),
    stand(<FootBath />, 1660, 628, 96),
    stand(<TowelRack />, 1850, 624, 44),
    stand(<Capybara />, 1178, 690, 0, "capybara"),
    pieceOf(<PoolFront />, 1180, 776, { y: 716 }),
    stand(<Bucket />, 850, 770, 28),
    stand(<Rock k={0.7} />, 1500, 790, 24),
    stand(<Sign icon="snow" isLeft />, 108, 640, 10),
  ],
  hangs: branches(["#f0a070", "#f6c56b"]),
  fronts: () => [
    grow(<Bush leaf="#f0a070" k={1.5} />, 170, FRONT_EDGE),
    stand(<Rock k={1.6} />, 580, FRONT_EDGE),
    grow(<Bush leaf="#f6c56b" k={1.4} />, 900, FRONT_EDGE),
    stand(<Rock k={1.7} />, 1260, FRONT_EDGE),
    grow(<Bush leaf="#f0a070" k={1.5} />, 1560, FRONT_EDGE),
    grow(<Bush leaf="#f6c56b" k={1.5} />, 1880, FRONT_EDGE),
  ],
  lanterns: [
    { x: 190, ground: 850 },
    { x: 430, ground: 864 },
    { x: 1160, ground: 852 },
    { x: 1720, ground: 858 },
  ],
  lamps: [],
  windows: [
    [264, 503, 56],
    [476, 503, 56],
    [370, 536, 76],
    [910, 567, 54],
    [1460, 563, 54],
  ],
  props: [
    bathWater({ x: 1180, y: 716, rx: POOL_RX, ry: POOL_RY, shallow: "#c8f3e6", deep: "#6cc9c8" }, { isUnder: true }),
    pet("capybara"),
    burst("bucket", (toy, _, world) => {
      for (let i = 0; i < 5; i++) world.emit("bubble", toy.x + (i - 2) * 16, toy.ground - 70, { vx: (i - 2) * 30, vy: -120 - (i % 2) * 40, size: 0.8 });
      world.emit("sweat", toy.x + 30, toy.ground - 90);
    }),
    burst("egg", (toy, _, world) => {
      for (const side of [-1, 1]) world.emit("crumb", toy.x + side * 12, toy.ground - 60, { vx: side * 36, color: "#fff6ec" });
      world.emit("heart", toy.x + 26, toy.ground - 90);
    }),
    falling({ shape: MAPLE_LEAF, count: 22, colors: MAPLE_LEAVES, size: [5, 8], fall: 40, drift: 40, wind: 10 }),
    puffs(
      [
        [1040, 696],
        [1180, 684],
        [1320, 698],
        [1250, 730],
        [1090, 736],
        [1660, 624],
        [474, 330],
      ],
      { rise: 100, size: 18, strength: 0.3 },
    ),
  ],
};

import type { TOutdoorId } from "./venueIds";
import type { IPortal, IVenue } from "./venues";

/**
 * 바깥 장소마다 걸을 수 있는 바닥과 길목, 앉는 자리, 놀 것. 좌표는 그 장소의 그림(venueLayouts)과 같다.
 * 동네를 가운데 두고 서쪽으로 공원, 벚꽃길, 목장이, 동쪽으로 바닷가와 놀이공원이 이어진다. 동네 뒤 문은 시장으로, 공원 뒤 샛길은 숲속으로 나고,
 * 숲속에서 왼쪽으로 캠핑장과 호숫가, 오른쪽으로 전망대와 눈밭, 온천이 이어진다. 호숫가 왼쪽은 폭포고,
 * 시장 오른쪽으로 항구와 강변을 지나면 목장 왼쪽으로 나와서 한 바퀴를 돈다
 */

const SCALE = [0.5, 0.63] as const;
const PACE = 210;
/** 탕에 서면 허벅지까지 잠긴다 */
const POOL_DEPTH = 45;

/** 장소 왼쪽 끝이나 오른쪽 끝의 길목. 이름표는 길목 안쪽에 선 표지판 위에 띄운다 */
const lane = (id: string, x: number, to: TOutdoorId, at: string, verb: string): IPortal => ({ id, x, ground: 704, to, at, verb, label: { x: x < 1000 ? x + 38 : x - 38, y: 476 } });

const VILLAGE: IVenue = {
  id: "village",
  isHome: false,
  floor: { left: 50, right: 1950, back: 582, front: 826 },
  span: [0, 2000],
  scale: SCALE,
  pace: PACE,
  blocks: [
    { x: 236, ground: 600, rx: 16, ry: 9 },
    { x: 1000, ground: 668, rx: 92, ry: 30 },
    { x: 1776, ground: 600, rx: 16, ry: 9 },
    { x: 276, ground: 596, rx: 15, ry: 8 },
    { x: 1250, ground: 604, rx: 46, ry: 9 },
  ],
  portals: [
    { id: "toPark", x: 74, ground: 704, to: "park", at: "toVillage", verb: "공원 가기", label: { x: 112, y: 476 } },
    { id: "myDoor", x: 500, ground: 586, to: "myHome", at: "door", verb: "내 집 들어가기" },
    { id: "toMarket", x: 750, ground: 586, to: "market", at: "toVillage", verb: "시장 가기" },
    { id: "ourDoor", x: 1000, ground: 586, to: "ourRoom", at: "door", verb: "우리 방 들어가기" },
    { id: "partnerDoor", x: 1500, ground: 586, to: "partnerHome", at: "door", verb: "놀러 가기" },
    { id: "toBeach", x: 1926, ground: 704, to: "beach", at: "toVillage", verb: "바닷가 가기", label: { x: 1888, y: 476 } },
  ],
  seats: [{ id: "bench", kind: "bench", x: 1250, ground: 606, lift: 2, slots: [-24, 24] }],
  toys: [
    { id: "fountain", kind: "touch", x: 1000, ground: 668, verb: "동전 던지기", reach: 150, box: [90, 150, 36] },
    { id: "mailbox", kind: "write", x: 276, ground: 598, verb: "편지 넣기", reach: 120, box: [24, 100, 10] },
    { id: "cat", kind: "pet", x: 1360, ground: 640, verb: "쓰다듬기", reach: 52, box: [30, 52, 12], touch: { head: [-1, 34], back: [8, 18] } },
  ],
  spawn: { x: 1000, ground: 760 },
};

const PARK: IVenue = {
  id: "park",
  isHome: false,
  floor: { left: 60, right: 2150, back: 584, front: 828 },
  span: [0, 2200],
  scale: SCALE,
  pace: PACE,
  blocks: [
    { x: 1450, ground: 716, rx: 244, ry: 74 },
    { x: 1450, ground: 604, rx: 46, ry: 9 },
    { x: 1020, ground: 606, rx: 108, ry: 9 },
    { x: 1900, ground: 598, rx: 34, ry: 12 },
    { x: 106, ground: 600, rx: 40, ry: 14 },
  ],
  portals: [
    { id: "toVillage", x: 2126, ground: 704, to: "village", at: "toPark", verb: "동네로 가기", label: { x: 2106, y: 476 } },
    { id: "toBlossom", x: 84, ground: 770, to: "blossom", at: "toPark", verb: "벚꽃길 가기", label: { x: 136, y: 546 } },
    { id: "toForest", x: 1590, ground: 590, to: "forest", at: "toPark", verb: "숲속 가기" },
  ],
  seats: [
    { id: "bench", kind: "bench", x: 1450, ground: 606, lift: 2, slots: [-24, 24] },
    { id: "swing", kind: "swing", x: 1020, ground: 612, lift: 5, slots: [-40, 40] },
    { id: "mat", kind: "floor", x: 640, ground: 740, lift: -8, slots: [-36, 36] },
  ],
  toys: [
    { id: "pond", kind: "touch", x: 1450, ground: 716, verb: "돌 던지기", reach: 300, box: [200, 46, 48] },
    { id: "flowers", kind: "look", x: 320, ground: 700, verb: "꽃 구경하기", reach: 150 },
    { id: "ball", kind: "ball", x: 840, ground: 690, verb: "공 차기", reach: 60, box: [28, 46, 14] },
  ],
  spawn: { x: 1880, ground: 740 },
};

const BEACH: IVenue = {
  id: "beach",
  isHome: false,
  floor: { left: 60, right: 2150, back: 606, front: 830 },
  span: [0, 2200],
  scale: SCALE,
  pace: PACE,
  blocks: [
    { x: 480, ground: 674, rx: 12, ry: 6 },
    { x: 1130, ground: 664, rx: 20, ry: 10 },
    { x: 1296, ground: 648, rx: 20, ry: 10 },
    { x: 1520, ground: 738, rx: 25, ry: 11 },
    { x: 900, ground: 716, rx: 30, ry: 11 },
    { x: 1890, ground: 676, rx: 116, ry: 16 },
  ],
  portals: [
    { id: "toVillage", x: 80, ground: 716, to: "village", at: "toBeach", verb: "동네로 가기", label: { x: 236, y: 506 } },
    { id: "toFair", x: 2130, ground: 722, to: "fair", at: "toBeach", verb: "놀이공원 가기", label: { x: 2092, y: 512 } },
  ],
  seats: [
    { id: "mat", kind: "floor", x: 480, ground: 712, lift: -8, slots: [-36, 36] },
    { id: "logLeft", kind: "bench", x: 1432, ground: 744, lift: 4, slots: [0] },
    { id: "logRight", kind: "bench", x: 1608, ground: 744, lift: 4, slots: [0] },
    { id: "boat", kind: "bench", x: 1890, ground: 678, lift: 30, slots: [-40, 40] },
  ],
  toys: [
    { id: "castle", kind: "build", x: 900, ground: 716, verb: "모래성 쌓기", reach: 90, box: [36, 64, 12] },
    { id: "fire", kind: "touch", x: 1520, ground: 738, verb: "모닥불 피우기", reach: 90, box: [30, 52, 14] },
    { id: "shellA", kind: "pick", x: 300, ground: 800, verb: "조개 줍기", reach: 56, box: [26, 30, 16] },
    { id: "shellB", kind: "pick", x: 1060, ground: 796, verb: "조개 줍기", reach: 56, box: [26, 30, 16] },
    { id: "shellC", kind: "pick", x: 1720, ground: 806, verb: "조개 줍기", reach: 56, box: [26, 30, 16] },
    { id: "ball", kind: "ball", x: 700, ground: 770, verb: "공 차기", reach: 60, box: [28, 46, 14] },
  ],
  spawn: { x: 260, ground: 740 },
};

const MARKET: IVenue = {
  id: "market",
  isHome: false,
  floor: { left: 50, right: 1950, back: 594, front: 826 },
  span: [0, 2000],
  scale: SCALE,
  pace: PACE,
  blocks: [
    { x: 620, ground: 736, rx: 28, ry: 10 },
    { x: 1380, ground: 744, rx: 28, ry: 10 },
    { x: 1330, ground: 604, rx: 62, ry: 8 },
    { x: 1650, ground: 608, rx: 36, ry: 9 },
  ],
  portals: [
    lane("toFair", 72, "fair", "toMarket", "놀이공원 가기"),
    { id: "toVillage", x: 1000, ground: 598, to: "village", at: "toMarket", verb: "동네로 가기" },
    lane("toHarbor", 1928, "harbor", "toMarket", "항구 가기"),
  ],
  seats: [
    { id: "tableA", kind: "bench", x: 620, ground: 738, lift: 2, slots: [-56, 56] },
    { id: "tableB", kind: "bench", x: 1380, ground: 746, lift: 2, slots: [-56, 56] },
  ],
  toys: [
    { id: "bun", kind: "eat", food: "fishbread", x: 380, ground: 600, verb: "붕어빵 사 먹기", reach: 90, box: [80, 170, 10] },
    { id: "bouquet", kind: "look", x: 700, ground: 600, verb: "꽃 고르기", reach: 90, box: [70, 170, 10] },
    { id: "photo", kind: "play", x: 1330, ground: 606, verb: "사진 찍기", reach: 90, box: [60, 190, 10] },
    { id: "claw", kind: "play", x: 1650, ground: 610, verb: "인형 뽑기", reach: 84, box: [38, 140, 10] },
  ],
  spawn: { x: 1000, ground: 750 },
};

const FAIR: IVenue = {
  id: "fair",
  isHome: false,
  floor: { left: 60, right: 2150, back: 592, front: 828 },
  span: [0, 2200],
  scale: SCALE,
  pace: PACE,
  blocks: [
    { x: 560, ground: 690, rx: 150, ry: 40 },
    { x: 870, ground: 606, rx: 30, ry: 9 },
    { x: 1330, ground: 610, rx: 46, ry: 9 },
    { x: 1540, ground: 612, rx: 46, ry: 9 },
    { x: 1790, ground: 640, rx: 30, ry: 9 },
  ],
  portals: [lane("toBeach", 74, "beach", "toFair", "바닷가 가기"), lane("toMarket", 2126, "market", "toFair", "시장 가기")],
  seats: [
    { id: "carousel", kind: "ride", x: 560, ground: 706, lift: 33, slots: [-68, 68] },
    { id: "bench", kind: "bench", x: 1330, ground: 612, lift: 2, slots: [-24, 24] },
  ],
  toys: [
    { id: "striker", kind: "play", x: 870, ground: 608, verb: "힘자랑 하기", reach: 104, box: [36, 270, 10] },
    { id: "snack", kind: "eat", food: "cottoncandy", x: 1540, ground: 614, verb: "솜사탕 먹기", reach: 90, box: [52, 130, 10] },
    { id: "balloon", kind: "touch", x: 1790, ground: 642, verb: "풍선 날리기", reach: 80, box: [40, 200, 10] },
  ],
  spawn: { x: 300, ground: 770 },
};

const BLOSSOM: IVenue = {
  id: "blossom",
  isHome: false,
  floor: { left: 60, right: 2150, back: 586, front: 828 },
  span: [0, 2200],
  scale: SCALE,
  pace: PACE,
  blocks: [
    { x: 420, ground: 604, rx: 46, ry: 9 },
    // 소원 나무는 꽃이 낮게 드리워서 뒤에 서면 얼굴까지 가린다. 가운데를 바닥의 맨 뒤보다 뒤에 둬야 옆에서 걸어오다가 걸리지 않고 앞으로 돌아간다.
    { x: 1120, ground: 578, rx: 128, ry: 74 },
    { x: 1560, ground: 612, rx: 30, ry: 10 },
  ],
  portals: [lane("toFarm", 74, "farm", "toBlossom", "목장 가기"), lane("toPark", 2126, "park", "toBlossom", "공원 가기")],
  seats: [
    { id: "bench", kind: "bench", x: 420, ground: 606, lift: 2, slots: [-24, 24] },
    { id: "mat", kind: "floor", x: 1830, ground: 772, lift: -8, slots: [-36, 36] },
  ],
  toys: [
    { id: "wish", kind: "write", x: 1120, ground: 642, verb: "소원 쪽지 달기", reach: 150, box: [70, 230, 14] },
    { id: "tree", kind: "touch", x: 1560, ground: 614, verb: "나무 흔들기", reach: 100, box: [60, 240, 12] },
    { id: "petals", kind: "play", x: 700, ground: 776, verb: "꽃잎 뿌리기", reach: 80, box: [34, 40, 14] },
  ],
  spawn: { x: 1940, ground: 760 },
};

const FARM: IVenue = {
  id: "farm",
  isHome: false,
  floor: { left: 60, right: 2150, back: 590, front: 828 },
  span: [0, 2200],
  scale: SCALE,
  pace: PACE,
  blocks: [
    { x: 900, ground: 678, rx: 52, ry: 10 },
    { x: 1200, ground: 700, rx: 24, ry: 9 },
    { x: 1340, ground: 744, rx: 24, ry: 9 },
    { x: 1900, ground: 612, rx: 30, ry: 10 },
    { x: 700, ground: 606, rx: 46, ry: 9 },
    { x: 520, ground: 610, rx: 54, ry: 8 },
  ],
  portals: [lane("toRiver", 74, "river", "toFarm", "강변 가기"), lane("toBlossom", 2126, "blossom", "toFarm", "벚꽃길 가기")],
  seats: [
    { id: "hay", kind: "bench", x: 900, ground: 680, lift: 3, slots: [-25, 25] },
    { id: "bench", kind: "bench", x: 700, ground: 608, lift: 2, slots: [-24, 24] },
  ],
  toys: [
    { id: "sheepA", kind: "pet", x: 1200, ground: 700, verb: "쓰다듬기", reach: 76, box: [42, 68, 12], touch: { head: [22, 55], back: [-10, 40] } },
    { id: "sheepB", kind: "pet", x: 1340, ground: 744, verb: "쓰다듬기", reach: 76, box: [42, 68, 12], touch: { head: [-22, 55], back: [10, 40] } },
    { id: "windmill", kind: "touch", x: 1640, ground: 596, verb: "풍차 돌리기", reach: 100, box: [50, 300, 10] },
    { id: "apple", kind: "pick", x: 1900, ground: 614, verb: "사과 따기", reach: 100, box: [70, 250, 12] },
    { id: "sunflowers", kind: "look", x: 330, ground: 716, verb: "해바라기 구경하기", reach: 150 },
    { id: "sprout", kind: "garden", x: 1560, ground: 780, verb: "물 주기", reach: 150, box: [66, 90, 20] },
  ],
  spawn: { x: 1960, ground: 760 },
};

const FOREST: IVenue = {
  id: "forest",
  isHome: false,
  floor: { left: 60, right: 2150, back: 588, front: 828 },
  span: [0, 2200],
  scale: SCALE,
  pace: PACE,
  blocks: [
    { x: 540, ground: 690, rx: 40, ry: 12 },
    { x: 880, ground: 716, rx: 26, ry: 9 },
    { x: 1010, ground: 742, rx: 26, ry: 9 },
    { x: 1220, ground: 706, rx: 20, ry: 8 },
    { x: 1420, ground: 654, rx: 80, ry: 11 },
    { x: 1770, ground: 636, rx: 18, ry: 8 },
    { x: 1990, ground: 636, rx: 18, ry: 8 },
  ],
  portals: [
    lane("toCamp", 74, "camp", "toForest", "캠핑장 가기"),
    { id: "toPark", x: 1100, ground: 592, to: "park", at: "toForest", verb: "공원으로 내려가기" },
    lane("toLookout", 2126, "lookout", "toForest", "전망대 오르기"),
  ],
  seats: [
    { id: "stumpA", kind: "bench", x: 880, ground: 718, lift: 2, slots: [0] },
    { id: "stumpB", kind: "bench", x: 1010, ground: 744, lift: 2, slots: [0] },
    { id: "log", kind: "bench", x: 1420, ground: 656, lift: 8, slots: [-36, 36] },
    { id: "hammock", kind: "bench", x: 1880, ground: 640, lift: 10, slots: [-22, 22] },
  ],
  toys: [
    { id: "mushroom", kind: "play", x: 540, ground: 692, verb: "버섯 통통 치기", reach: 84, box: [60, 80, 14] },
    { id: "rabbit", kind: "pet", x: 1220, ground: 706, verb: "쓰다듬기", reach: 50, box: [30, 48, 12], touch: { head: [6, 22], back: [-3, 16] } },
    { id: "acornA", kind: "pick", x: 320, ground: 792, verb: "도토리 줍기", reach: 56, box: [22, 26, 14] },
    { id: "acornB", kind: "pick", x: 1600, ground: 800, verb: "도토리 줍기", reach: 56, box: [22, 26, 14] },
    { id: "acornC", kind: "pick", x: 2000, ground: 776, verb: "도토리 줍기", reach: 56, box: [22, 26, 14] },
  ],
  spawn: { x: 1100, ground: 770 },
};

const CAMP: IVenue = {
  id: "camp",
  isHome: false,
  floor: { left: 60, right: 2150, back: 590, front: 828 },
  span: [0, 2200],
  scale: SCALE,
  pace: PACE,
  blocks: [
    { x: 1150, ground: 716, rx: 25, ry: 11 },
    { x: 1050, ground: 722, rx: 20, ry: 7 },
    { x: 1250, ground: 722, rx: 20, ry: 7 },
    { x: 1150, ground: 788, rx: 46, ry: 8 },
    { x: 900, ground: 640, rx: 12, ry: 6 },
    { x: 1312, ground: 700, rx: 11, ry: 6 },
    { x: 1330, ground: 644, rx: 26, ry: 7 },
    { x: 1400, ground: 652, rx: 17, ry: 6 },
  ],
  portals: [lane("toLake", 74, "lake", "toCamp", "호숫가 가기"), lane("toForest", 2126, "forest", "toCamp", "숲속 가기")],
  seats: [
    { id: "tent", kind: "floor", x: 640, ground: 606, lift: -6, slots: [-30, 30] },
    { id: "chairA", kind: "bench", x: 1050, ground: 724, lift: 1, slots: [0] },
    { id: "chairB", kind: "bench", x: 1250, ground: 724, lift: 1, slots: [0] },
    { id: "log", kind: "bench", x: 1150, ground: 790, lift: 4, slots: [-34, 34] },
    { id: "mat", kind: "floor", x: 1560, ground: 784, lift: -8, slots: [-36, 36] },
  ],
  toys: [
    { id: "fire", kind: "touch", x: 1150, ground: 716, verb: "모닥불 피우기", reach: 90, box: [30, 52, 14] },
    { id: "guitar", kind: "touch", x: 1312, ground: 700, verb: "기타 치기", reach: 70, box: [22, 76, 10] },
    { id: "lantern", kind: "touch", x: 900, ground: 640, verb: "랜턴 켜기", reach: 76, box: [26, 128, 10] },
  ],
  spawn: { x: 1880, ground: 760 },
};

const LAKE: IVenue = {
  id: "lake",
  isHome: false,
  floor: { left: 60, right: 2150, back: 612, front: 830 },
  span: [0, 2200],
  scale: SCALE,
  pace: PACE,
  blocks: [
    { x: 1420, ground: 644, rx: 46, ry: 9 },
    { x: 1660, ground: 650, rx: 26, ry: 9 },
    { x: 1920, ground: 640, rx: 30, ry: 10 },
  ],
  portals: [
    { id: "toFalls", x: 74, ground: 724, to: "falls", at: "toLake", verb: "폭포 가기", label: { x: 112, y: 500 } },
    { id: "toCamp", x: 2126, ground: 724, to: "camp", at: "toLake", verb: "캠핑장 가기", label: { x: 2088, y: 500 } },
  ],
  seats: [
    { id: "swan", kind: "float", x: 620, ground: 600, lift: 8, slots: [-24, 24] },
    { id: "pier", kind: "floor", x: 1100, ground: 548, lift: -8, slots: [-30, 30] },
    { id: "bench", kind: "bench", x: 1420, ground: 646, lift: 2, slots: [-24, 24] },
    { id: "mat", kind: "floor", x: 300, ground: 750, lift: -8, slots: [-36, 36] },
  ],
  toys: [
    { id: "fish", kind: "play", x: 892, ground: 620, verb: "낚시하기", reach: 170, box: [122, 100, 12] },
    { id: "skip", kind: "touch", x: 1660, ground: 652, verb: "물수제비 뜨기", reach: 80, box: [36, 40, 14] },
  ],
  spawn: { x: 1940, ground: 760 },
};

const LOOKOUT: IVenue = {
  id: "lookout",
  isHome: false,
  floor: { left: 50, right: 1950, back: 596, front: 826 },
  span: [0, 2000],
  scale: SCALE,
  pace: PACE,
  blocks: [
    { x: 330, ground: 606, rx: 130, ry: 10 },
    { x: 760, ground: 640, rx: 46, ry: 9 },
    { x: 1000, ground: 606, rx: 16, ry: 7 },
    { x: 1420, ground: 612, rx: 56, ry: 8 },
    { x: 1700, ground: 640, rx: 46, ry: 9 },
  ],
  portals: [lane("toForest", 70, "forest", "toLookout", "숲속으로 내려가기"), lane("toSnow", 1930, "snow", "toLookout", "눈밭 가기")],
  seats: [
    { id: "pavilion", kind: "floor", x: 330, ground: 622, lift: 12, slots: [-36, 36] },
    { id: "benchA", kind: "bench", x: 760, ground: 642, lift: 2, slots: [-24, 24] },
    { id: "benchB", kind: "bench", x: 1700, ground: 642, lift: 2, slots: [-24, 24] },
  ],
  toys: [
    { id: "scope", kind: "look", x: 1000, ground: 608, verb: "망원경 보기", reach: 76, box: [26, 110, 10] },
    { id: "lock", kind: "write", x: 1210, ground: 600, verb: "자물쇠 걸기", reach: 150, box: [60, 80, 10] },
    { id: "bell", kind: "touch", x: 1420, ground: 614, verb: "사랑의 종 치기", reach: 90, box: [60, 190, 10] },
  ],
  spawn: { x: 1000, ground: 770 },
};

const SNOW: IVenue = {
  id: "snow",
  isHome: false,
  floor: { left: 60, right: 2150, back: 590, front: 828 },
  span: [0, 2200],
  scale: SCALE,
  pace: PACE,
  blocks: [
    { x: 380, ground: 598, rx: 120, ry: 9 },
    { x: 920, ground: 700, rx: 34, ry: 12 },
    { x: 1320, ground: 692, rx: 60, ry: 10 },
    { x: 1640, ground: 604, rx: 72, ry: 9 },
    { x: 1820, ground: 716, rx: 20, ry: 8 },
  ],
  portals: [lane("toLookout", 74, "lookout", "toSnow", "전망대 가기"), lane("toSpa", 2126, "spa", "toSnow", "온천 가기")],
  seats: [
    { id: "igloo", kind: "floor", x: 380, ground: 612, lift: -4, slots: [-22, 22] },
    { id: "sled", kind: "bench", x: 1320, ground: 694, lift: 2, slots: [-24, 24] },
    { id: "porch", kind: "bench", x: 1640, ground: 606, lift: 10, slots: [-30, 30] },
  ],
  toys: [
    { id: "snowman", kind: "build", x: 920, ground: 700, verb: "눈사람 만들기", reach: 90, box: [48, 110, 14] },
    { id: "ball", kind: "ball", x: 1150, ground: 770, verb: "눈덩이 굴리기", reach: 60, box: [30, 50, 14] },
    { id: "angel", kind: "play", x: 560, ground: 790, verb: "눈 천사 만들기", reach: 70, box: [50, 24, 24] },
    { id: "penguin", kind: "pet", x: 1820, ground: 716, verb: "쓰다듬기", reach: 54, box: [30, 64, 12], touch: { head: [0, 51], back: [0, 31] } },
  ],
  spawn: { x: 300, ground: 760 },
};

const SPA: IVenue = {
  id: "spa",
  isHome: false,
  floor: { left: 50, right: 1950, back: 592, front: 826 },
  span: [0, 2000],
  scale: SCALE,
  pace: PACE,
  blocks: [
    { x: 1178, ground: 690, rx: 40, ry: 8 },
    { x: 1660, ground: 628, rx: 90, ry: 10 },
    { x: 850, ground: 770, rx: 17, ry: 7 },
    { x: 640, ground: 640, rx: 20, ry: 7 },
    { x: 910, ground: 640, rx: 20, ry: 7 },
    { x: 1460, ground: 636, rx: 20, ry: 7 },
    { x: 1850, ground: 624, rx: 40, ry: 7 },
  ],
  pools: [{ x: 1180, ground: 716, rx: 212, ry: 48, depth: POOL_DEPTH }],
  portals: [lane("toSnow", 70, "snow", "toSpa", "눈밭 가기")],
  seats: [{ id: "foot", kind: "bench", x: 1660, ground: 630, lift: 2, slots: [-34, 34] }],
  toys: [
    { id: "capybara", kind: "pet", x: 1178, ground: 690, verb: "쓰다듬기", reach: 64, box: [42, 50, 14], touch: { head: [8, 25], back: [-11, 15] } },
    { id: "bucket", kind: "play", x: 850, ground: 770, verb: "물 끼얹기", reach: 70, box: [26, 44, 12] },
    { id: "egg", kind: "eat", food: "egg", x: 640, ground: 642, verb: "온천 달걀 먹기", reach: 70, box: [30, 50, 10] },
  ],
  spawn: { x: 300, ground: 760 },
};

const HARBOR: IVenue = {
  id: "harbor",
  isHome: false,
  floor: { left: 60, right: 2150, back: 612, front: 830 },
  span: [0, 2200],
  scale: SCALE,
  pace: PACE,
  blocks: [
    { x: 330, ground: 640, rx: 36, ry: 8 },
    { x: 640, ground: 694, rx: 20, ry: 8 },
    { x: 748, ground: 634, rx: 70, ry: 9 },
    { x: 850, ground: 630, rx: 14, ry: 7 },
    { x: 910, ground: 628, rx: 10, ry: 6 },
    { x: 1130, ground: 628, rx: 10, ry: 6 },
    { x: 1290, ground: 632, rx: 108, ry: 10 },
    { x: 520, ground: 646, rx: 46, ry: 9 },
    { x: 1990, ground: 626, rx: 82, ry: 12 },
  ],
  portals: [lane("toMarket", 74, "market", "toHarbor", "시장 가기"), lane("toRiver", 2126, "river", "toHarbor", "강변 가기")],
  seats: [
    { id: "pier", kind: "floor", x: 1790, ground: 548, lift: -8, slots: [-30, 30] },
    { id: "bench", kind: "bench", x: 520, ground: 648, lift: 2, slots: [-24, 24] },
  ],
  toys: [
    { id: "stall", kind: "eat", food: "fishcake", x: 1290, ground: 636, verb: "어묵 먹기", reach: 110, box: [90, 150, 10] },
    { id: "fish", kind: "play", x: 1550, ground: 622, verb: "낚시하기", reach: 170, box: [122, 100, 12] },
    { id: "gull", kind: "pet", x: 640, ground: 694, verb: "쓰다듬기", reach: 54, box: [32, 50, 12], touch: { head: [6, 33], back: [-5, 19] } },
    { id: "light", kind: "touch", x: 1990, ground: 628, verb: "등대 불 켜기", reach: 130, box: [44, 330, 12] },
  ],
  spawn: { x: 300, ground: 760 },
};

const RIVER: IVenue = {
  id: "river",
  isHome: false,
  floor: { left: 60, right: 2150, back: 612, front: 830 },
  span: [0, 2200],
  scale: SCALE,
  pace: PACE,
  blocks: [
    { x: 340, ground: 690, rx: 112, ry: 10 },
    { x: 600, ground: 636, rx: 14, ry: 7 },
    { x: 1240, ground: 730, rx: 13, ry: 6 },
    { x: 1500, ground: 742, rx: 28, ry: 10 },
    { x: 1560, ground: 636, rx: 14, ry: 7 },
    { x: 1740, ground: 630, rx: 100, ry: 10 },
    { x: 1980, ground: 646, rx: 46, ry: 9 },
  ],
  portals: [lane("toHarbor", 74, "harbor", "toRiver", "항구 가기"), lane("toFarm", 2126, "farm", "toRiver", "목장 가기")],
  seats: [
    { id: "bike", kind: "ride", x: 1100, ground: 668, lift: 30, slots: [-24, 24] },
    { id: "tent", kind: "floor", x: 340, ground: 702, lift: -6, slots: [-30, 30] },
    { id: "mat", kind: "floor", x: 960, ground: 780, lift: -8, slots: [-36, 36] },
    { id: "table", kind: "bench", x: 1500, ground: 744, lift: 2, slots: [-56, 56] },
    { id: "bench", kind: "bench", x: 1980, ground: 648, lift: 2, slots: [-24, 24] },
  ],
  toys: [
    { id: "kite", kind: "touch", x: 640, ground: 770, verb: "연 날리기", reach: 80, box: [34, 76, 12] },
    { id: "bubbles", kind: "play", x: 1240, ground: 730, verb: "비눗방울 불기", reach: 70, box: [26, 60, 12] },
    { id: "ramen", kind: "eat", food: "noodles", x: 1740, ground: 634, verb: "라면 먹기", reach: 110, box: [90, 190, 10] },
  ],
  spawn: { x: 1900, ground: 760 },
};

const FALLS: IVenue = {
  id: "falls",
  isHome: false,
  floor: { left: 60, right: 2150, back: 616, front: 830 },
  span: [0, 2200],
  scale: SCALE,
  pace: PACE,
  blocks: [
    { x: 560, ground: 672, rx: 76, ry: 10 },
    { x: 420, ground: 760, rx: 22, ry: 8 },
    { x: 1560, ground: 644, rx: 18, ry: 8 },
    { x: 1700, ground: 706, rx: 64, ry: 12 },
    { x: 1820, ground: 786, rx: 28, ry: 10 },
  ],
  pools: [{ x: 1100, ground: 664, rx: 318, ry: 52, depth: POOL_DEPTH }],
  portals: [lane("toLake", 2126, "lake", "toFalls", "호숫가 가기")],
  seats: [
    { id: "log", kind: "bench", x: 560, ground: 674, lift: 8, slots: [-36, 36] },
    { id: "rock", kind: "bench", x: 1700, ground: 708, lift: 2, slots: [-26, 26] },
  ],
  toys: [
    { id: "cairn", kind: "build", x: 1820, ground: 786, verb: "돌탑 쌓기", reach: 80, box: [34, 80, 12] },
    { id: "frog", kind: "pet", x: 420, ground: 760, verb: "쓰다듬기", reach: 48, box: [30, 46, 12], touch: { head: [0, 19], back: [-5, 18] } },
    { id: "berryA", kind: "pick", x: 250, ground: 690, verb: "산딸기 따기", reach: 56, box: [26, 40, 14] },
    { id: "berryB", kind: "pick", x: 1960, ground: 664, verb: "산딸기 따기", reach: 56, box: [26, 40, 14] },
  ],
  spawn: { x: 1900, ground: 760 },
};

export const OUTDOORS: Record<TOutdoorId, IVenue> = {
  village: VILLAGE,
  park: PARK,
  beach: BEACH,
  market: MARKET,
  fair: FAIR,
  blossom: BLOSSOM,
  farm: FARM,
  forest: FOREST,
  camp: CAMP,
  lake: LAKE,
  lookout: LOOKOUT,
  snow: SNOW,
  spa: SPA,
  harbor: HARBOR,
  river: RIVER,
  falls: FALLS,
};

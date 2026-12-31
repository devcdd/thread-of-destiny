/**
 * 연인 키우기 방 꾸미기. 벽지 색, 무늬, 바닥, 커튼, 가구 모두 상점 상품이고 기본값만 무료다.
 * 표의 키는 상점 상품 id의 파츠(wall:pink, floor:mint, home:plant)와 같다. 서버 server/internal/pet/wardrobe.go와 맞춘다
 */

export const WALLS = {
  cream: { label: "크림", color: "#fdf3e6" },
  pink: { label: "분홍", color: "#fde4ea" },
  mint: { label: "민트", color: "#e3f4ec" },
  sky: { label: "하늘", color: "#e4eefb" },
  lavender: { label: "라벤더", color: "#ece6f8" },
  butter: { label: "버터", color: "#fff4cc" },
} as const;

export const PATTERNS = { none: "무늬 없음", dots: "물방울", stripes: "줄무늬", hearts: "하트", check: "체크" } as const;

export type TFloorMaterial = "plank" | "tile" | "sheet" | "carpet";

export const FLOORS = {
  wood: { label: "나무", color: "#ecd6bb", line: "#d9b893", material: "plank" },
  pink: { label: "분홍 타일", color: "#f3c9d3", line: "#e6a9b8", material: "tile" },
  mint: { label: "민트 장판", color: "#cfe8d8", line: "#a9d0b8", material: "sheet" },
  gray: { label: "회색 카펫", color: "#dcdbe0", line: "#c3c1ca", material: "carpet" },
  lavender: { label: "보라 카펫", color: "#ddd3f0", line: "#c4b6e3", material: "carpet" },
} as const satisfies Record<string, { label: string; color: string; line: string; material: TFloorMaterial }>;

export const CURTAINS = {
  pink: { label: "분홍 커튼", color: "#f7b2c4" },
  sky: { label: "하늘 커튼", color: "#8fb4e3" },
  mint: { label: "민트 커튼", color: "#9ccf9a" },
  butter: { label: "노랑 커튼", color: "#f6cf5f" },
  lavender: { label: "보라 커튼", color: "#b9a4e6" },
  coral: { label: "빨강 커튼", color: "#e8695a" },
  white: { label: "하얀 커튼", color: "#ffffff" },
} as const;

export const FURNITURE_LABELS: Record<string, string> = {
  frame: "하트 액자",
  plant: "화분",
  rug: "동그란 러그",
  lamp: "스탠드",
  shelf: "책장",
  clock: "벽시계",
  mirror: "동그란 거울",
  calendar: "기념일 달력",
  photos: "폴라로이드 줄",
  garland: "가랜드",
  lights: "알전구",
  pendant: "펜던트 조명",
  hanging: "행잉 플랜트",
  beanbag: "빈백",
  turntable: "턴테이블",
  fishbowl: "어항",
  easel: "이젤",
  tree: "크리스마스 트리",
  moon: "달 무드등",
  sofa: "2인 소파",
  tea: "티 테이블",
  teddy: "곰인형",
  cat: "고양이 방석",
  guitar: "기타",
  balloons: "풍선 다발",
  mushroom: "버섯 조명",
  lava: "라바 램프",
  snowglobe: "스노우볼",
  musicbox: "회전목마 오르골",
  candles: "캔들 세 개",
  tulips: "튤립 화병",
  berryvase: "딸기 화병",
  luckycat: "복고양이",
  cassette: "빨간 카세트",
  cacti: "꼬마 선인장",
  glassdome: "유리 돔 장미",
  gumball: "검볼 머신",
  goose: "거위 무드등",
  balloondog: "풍선 강아지",
  books: "책 더미",
  lpbox: "LP 상자",
  heater: "미니 난로",
  snowman: "눈사람",
  chess: "체스 테이블",
  sunmirror: "태양 거울",
  quilt: "하트 퀼트",
  map: "여행 지도",
  moons: "달 장식",
  board: "스케이트보드",
  plates: "장식 접시",
  cutout: "아치 포스터",
  lpframe: "LP 액자",
  neon: "네온 하트",
  wavymirror: "물결 거울",
  fruitart: "과일 그림",
  cuckoo: "뻐꾸기시계",
  dart: "다트판",
  disco: "미러볼",
  paperlamp: "한지 등",
  chandelier: "샹들리에",
  mobile: "모빌",
  starfall: "별 모빌",
  petallamp: "꽃잎 조명",
  dreamcatcher: "드림캐처",
  windchime: "물고기 풍경",
  birdcage: "새장",
  cranes: "종이학 줄",
  bouquet: "말린 꽃다발",
  washi: "한지 스탠드",
  kokeshi: "인형 스탠드",
  tuliplamp: "튤립 스탠드",
  coatrack: "옷걸이",
  arcade: "오락기",
  fridge: "레트로 냉장고",
  longmirror: "전신 거울",
  cabinet: "유리 진열장",
  longclock: "괘종시계",
  vending: "음료 자판기",
  monstera: "몬스테라",
  pampas: "크롬 화병",
  olive: "올리브 나무",
  bigcactus: "큰 선인장",
  giantflower: "대형 꽃 조각",
  heartrug: "하트 러그",
  checkrug: "체커보드 러그",
  cloudrug: "구름 러그",
  flowerrug: "꽃 러그",
  bearrug: "곰돌이 러그",
  bigbear: "대형 곰 피규어",
  retrotv: "레트로 TV",
  telescope: "망원경",
  vanity: "전구 화장대",
  armchair: "체크 안락의자",
  popcorn: "팝콘 기계",
  dachshund: "닥스훈트",
  fireplace: "벽난로",
  piano: "피아노",
  tent: "티피 텐트",
  cafecart: "홈카페 수레",
  drums: "드럼",
};

/** 자리마다 하나씩만 놓던 때의 자리. 좌표를 모르는 예전 화면에 보낼 것을 추리고 처음 놓을 자리를 정하는 데 쓴다. 뒤에 있는 것부터 그리는 순서다 */
export const ZONE_ORDER = ["wall", "art", "sill", "rug", "stand", "shelf", "green", "under", "left", "right", "ceiling", "corner"] as const;

export type TFurnitureZone = (typeof ZONE_ORDER)[number];

const ZONE_PARTS: Record<TFurnitureZone, string[]> = {
  sill: ["mushroom", "lava", "snowglobe", "musicbox", "candles", "tulips", "berryvase", "luckycat", "cassette", "cacti", "glassdome"],
  under: ["gumball", "goose", "balloondog", "books", "lpbox", "heater", "snowman", "chess"],
  wall: ["clock", "mirror", "calendar", "photos", "sunmirror", "quilt", "map", "moons", "board", "plates"],
  art: ["frame", "cutout", "lpframe", "neon", "wavymirror", "fruitart", "cuckoo", "dart"],
  ceiling: ["garland", "lights", "pendant", "disco", "paperlamp", "chandelier", "mobile", "starfall", "petallamp"],
  corner: ["hanging", "dreamcatcher", "windchime", "birdcage", "cranes", "bouquet"],
  stand: ["lamp", "washi", "kokeshi", "tuliplamp", "coatrack"],
  shelf: ["shelf", "arcade", "fridge", "longmirror", "cabinet", "longclock", "vending"],
  green: ["plant", "monstera", "pampas", "olive", "bigcactus", "giantflower"],
  rug: ["rug", "heartrug", "checkrug", "cloudrug", "flowerrug", "bearrug"],
  left: ["beanbag", "turntable", "fishbowl", "easel", "tree", "moon", "bigbear", "retrotv", "telescope", "vanity", "armchair", "popcorn"],
  right: ["sofa", "tea", "teddy", "cat", "guitar", "balloons", "dachshund", "fireplace", "piano", "tent", "cafecart", "drums"],
};

export const FURNITURE_ZONES: Record<string, TFurnitureZone> = Object.fromEntries(ZONE_ORDER.flatMap(zone => ZONE_PARTS[zone].map(name => [name, zone])));

/** 상점에서 가구와 오브제를 묶는 종류. 놓는 데는 자유라서 자리가 아니라 어떤 물건인지로 나눈다 */
export const KIND_LABELS = {
  living: "거실 가구",
  tall: "키 큰 가구",
  green: "화분",
  stand: "스탠드",
  rug: "러그",
  small: "소품",
  ground: "바닥 장식",
  wall: "벽 장식",
  ceiling: "천장 장식",
} as const;

export type TFurnitureKind = keyof typeof KIND_LABELS;

const ZONE_KINDS: Record<TFurnitureZone, TFurnitureKind> = {
  left: "living",
  right: "living",
  shelf: "tall",
  green: "green",
  stand: "stand",
  rug: "rug",
  sill: "small",
  under: "ground",
  wall: "wall",
  art: "wall",
  ceiling: "ceiling",
  corner: "ceiling",
};

/** 가구가 아니면 undefined다 */
export const kindOf = (name: string): TFurnitureKind | undefined => ZONE_KINDS[FURNITURE_ZONES[name]!];

/** 가구 분류와 오브제 분류에 넣는 종류. 두 분류가 모든 종류를 나눠 갖는다 */
export const FURNITURE_TAB_KINDS: TFurnitureKind[] = ["living", "tall", "green", "stand", "rug"];
export const OBJET_TAB_KINDS: TFurnitureKind[] = ["small", "ground", "wall", "ceiling"];

/** 뒤에 있는 것부터 그리도록 줄 세운다 */
export const inDrawOrder = (furniture: string[]) => [...furniture].sort((a, b) => ZONE_ORDER.indexOf(FURNITURE_ZONES[a]!) - ZONE_ORDER.indexOf(FURNITURE_ZONES[b]!));

export type TWall = keyof typeof WALLS;
export type TPattern = keyof typeof PATTERNS;
export type TFloor = keyof typeof FLOORS;
export type TCurtain = keyof typeof CURTAINS;

export interface IHome {
  wall: TWall;
  pattern: TPattern;
  floor: TFloor;
  curtain: TCurtain;
  furniture: string[];
}

export const DEFAULT_HOME: IHome = { wall: "cream", pattern: "none", floor: "wood", curtain: "pink", furniture: [] };

const isKey = <T extends object>(table: T, v: unknown): v is keyof T => typeof v === "string" && Object.hasOwn(table, v);

// 처음에는 커튼을 색 코드로 저장했다. 표에 같은 색이 있으면 그 커튼으로 읽는다.
const curtainOf = (v: unknown): TCurtain => {
  if (isKey(CURTAINS, v)) return v;
  const legacy = Object.entries(CURTAINS).find(([, { color }]) => typeof v === "string" && color === v.toLowerCase());
  return (legacy?.[0] as TCurtain | undefined) ?? DEFAULT_HOME.curtain;
};

/** 서버 값을 거른다. 배경 SVG에 색을 그대로 넣어서 표에 없는 값은 기본값으로 바꾼다 */
export const sanitizeHome = (raw: unknown): IHome => {
  if (typeof raw !== "object" || raw === null) return DEFAULT_HOME;
  const r = raw as Record<string, unknown>;
  return {
    wall: isKey(WALLS, r.wall) ? r.wall : DEFAULT_HOME.wall,
    pattern: isKey(PATTERNS, r.pattern) ? r.pattern : DEFAULT_HOME.pattern,
    floor: isKey(FLOORS, r.floor) ? r.floor : DEFAULT_HOME.floor,
    curtain: curtainOf(r.curtain),
    furniture: Array.isArray(r.furniture)
      ? r.furniture.filter((name): name is string => isKey(FURNITURE_LABELS, name)).reduce(withName, [] as string[])
      : [],
  };
};

const zoneOf = (name: string) => FURNITURE_ZONES[name];

/** 가구 하나를 더한다. 같은 자리에 놓인 가구가 있으면 그것을 빼고 놓는다 */
const withName = (furniture: string[], name: string) => {
  if (furniture.includes(name)) return furniture;
  const zone = zoneOf(name);
  return [...furniture.filter(other => !zone || zoneOf(other) !== zone), name];
};

export const withFurniture = (home: IHome, name: string): IHome =>
  home.furniture.includes(name) ? home : { ...home, furniture: withName(home.furniture, name) };

/** 방 상품 칸. home은 가구다 */
export type THomeSlot = "wall" | "pattern" | "floor" | "curtain" | "home";

export const HOME_SLOTS: THomeSlot[] = ["wall", "pattern", "floor", "curtain", "home"];

export const HOME_LABELS: Record<THomeSlot, Record<string, string>> = {
  wall: Object.fromEntries(Object.entries(WALLS).map(([key, { label }]) => [key, `${label} 벽지`])),
  pattern: PATTERNS,
  floor: Object.fromEntries(Object.entries(FLOORS).map(([key, { label }]) => [key, label])),
  curtain: Object.fromEntries(Object.entries(CURTAINS).map(([key, { label }]) => [key, label])),
  home: FURNITURE_LABELS,
};

/** 방에 상품 하나를 적용한다. 가구는 더하고, 나머지 칸은 바꾼다. 표에 없는 값은 그대로 둔다 */
export const applyHomeItem = (home: IHome, slot: THomeSlot, part: string): IHome => {
  switch (slot) {
    case "wall":
      return isKey(WALLS, part) ? { ...home, wall: part } : home;
    case "pattern":
      return isKey(PATTERNS, part) ? { ...home, pattern: part } : home;
    case "floor":
      return isKey(FLOORS, part) ? { ...home, floor: part } : home;
    case "curtain":
      return isKey(CURTAINS, part) ? { ...home, curtain: part } : home;
    case "home":
      return isKey(FURNITURE_LABELS, part) ? withFurniture(home, part) : home;
  }
};

/** 방이 쓰고 있는 상품 id. 서버가 저장할 때 옷장에 있는지 같은 방식으로 본다 */
export const homeItemsOf = (home: IHome) => [
  `wall:${home.wall}`,
  `pattern:${home.pattern}`,
  `floor:${home.floor}`,
  `curtain:${home.curtain}`,
  ...home.furniture.map(name => `home:${name}`),
];

/** 두 방이 같은지. 가구는 놓은 순서를 보지 않는다 */
export const isSameHome = (a: IHome, b: IHome) =>
  a.wall === b.wall &&
  a.pattern === b.pattern &&
  a.floor === b.floor &&
  a.curtain === b.curtain &&
  a.furniture.length === b.furniture.length &&
  a.furniture.every(name => b.furniture.includes(name));

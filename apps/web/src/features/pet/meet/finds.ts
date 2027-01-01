import type { TOutdoorId } from "./venueIds";

/**
 * 줍도감에 모으는 것. 무엇이 나올지는 서버(server/internal/pet/meet_find.go)가 뽑고, 여기에는 이름과 나오는 곳만 둔다.
 * 장소와 놀 것, 등급이 서버의 표와 차례까지 같아야 한다
 */

export type TFindTier = "common" | "uncommon" | "rare";

/** reward는 둘 가운데 누구든 처음 찾았을 때 받는 실타래다 */
export const FIND_TIERS: Record<TFindTier, { label: string; reward: number }> = {
  common: { label: "흔함", reward: 10 },
  uncommon: { label: "가끔", reward: 30 },
  rare: { label: "드묾", reward: 100 },
};

/** 한 종류를 다 모았을 때 더 받는 실타래 */
export const FIND_SET_REWARD = 150;

interface IFindKindShape {
  venue: TOutdoorId;
  label: string;
  /** 못 찾은 칸을 눌렀을 때 알려 주는 방법 */
  hint: string;
  toys: readonly string[];
  /** 놀 것을 쓴 뒤 찾은 것이 보일 때까지의 시간(ms). 안무가 있는 놀 것은 안무의 hit부터 센다 */
  revealMs: number;
  /** 놀 것의 값이 이것일 때만 찾은 것으로 본다. 인형 뽑기는 놓치면 0이고, 켜고 끄는 랜턴과 만들고 덮는 눈 천사는 되돌리면 0이다 */
  onlyAt?: number;
  /** 줍는 것이 아니라 보는 것이면 문구가 "찾았어요" 대신 "봤어요"다(findWordsOf) */
  isSight?: boolean;
  items: readonly { id: string; name: string; tier: TFindTier }[];
}

export const FIND_KINDS = [
  {
    venue: "park",
    label: "공원 꽃",
    hint: "공원에서 꽃을 구경하면 나와요",
    toys: ["flowers"],
    // 안무(routines/blooms.tsx)에서 향을 맡은 때부터 세어, 눈을 뜨고 꽃을 놓아줄 때 보여 준다.
    revealMs: 1500,
    items: [
      { id: "daisy", name: "데이지", tier: "common" },
      { id: "dandelion", name: "민들레", tier: "common" },
      { id: "tulip", name: "튤립", tier: "uncommon" },
      { id: "lilyOfValley", name: "은방울꽃", tier: "uncommon" },
      { id: "blueRose", name: "파란 장미", tier: "rare" },
    ],
  },
  {
    venue: "beach",
    label: "바닷가 조개",
    hint: "바닷가에서 조개를 주우면 나와요",
    toys: ["shellA", "shellB", "shellC"],
    revealMs: 700,
    items: [
      { id: "whiteShell", name: "하얀 조개", tier: "common" },
      { id: "pinkShell", name: "분홍 조개", tier: "common" },
      { id: "conch", name: "소라", tier: "uncommon" },
      { id: "starfish", name: "불가사리", tier: "uncommon" },
      { id: "pearlShell", name: "진주 조개", tier: "rare" },
    ],
  },
  {
    venue: "market",
    label: "시장 인형",
    hint: "시장에서 인형을 뽑으면 나와요",
    toys: ["claw"],
    // 안무(routines/gets.tsx)에서 단추를 누른 때부터 세어, 꺼낸 캡슐을 번쩍 들 때 보여 준다.
    revealMs: 2550,
    onlyAt: 1,
    items: [
      { id: "bearDoll", name: "곰 인형", tier: "common" },
      { id: "rabbitDoll", name: "토끼 인형", tier: "common" },
      { id: "duckDoll", name: "오리 인형", tier: "uncommon" },
      { id: "crownBearDoll", name: "왕관 곰 인형", tier: "rare" },
    ],
  },
  {
    venue: "fair",
    label: "놀이공원 경품",
    hint: "놀이공원에서 힘자랑을 하면 받아요",
    toys: ["striker"],
    // 추가 꼭대기까지 오른 때(venuePropsTown.tsx의 STRIKE_RISE) 바로 뒤다.
    revealMs: 750,
    items: [
      { id: "lollipop", name: "막대사탕", tier: "common" },
      { id: "pinwheel", name: "바람개비", tier: "common" },
      { id: "toyHammer", name: "뿅망치", tier: "uncommon" },
      { id: "trophy", name: "우승 트로피", tier: "rare" },
    ],
  },
  {
    venue: "blossom",
    label: "벚꽃길 봄소식",
    hint: "벚꽃길에서 나무를 흔들면 떨어져요",
    toys: ["tree"],
    revealMs: 750,
    items: [
      { id: "cherryBlossom", name: "벚꽃", tier: "common" },
      { id: "cherry", name: "버찌", tier: "common" },
      { id: "caterpillar", name: "꼬마 애벌레", tier: "uncommon" },
      { id: "bluebirdFeather", name: "파랑새 깃털", tier: "rare" },
    ],
  },
  {
    venue: "farm",
    label: "목장 사과",
    hint: "목장에서 사과를 따면 나와요",
    toys: ["apple"],
    revealMs: 700,
    items: [
      { id: "redApple", name: "빨간 사과", tier: "common" },
      { id: "greenApple", name: "풋사과", tier: "uncommon" },
      { id: "goldenApple", name: "황금 사과", tier: "rare" },
    ],
  },
  {
    venue: "forest",
    label: "숲속 보물",
    hint: "숲속에서 도토리를 주우면 나와요",
    toys: ["acornA", "acornB", "acornC"],
    revealMs: 700,
    items: [
      { id: "acorn", name: "도토리", tier: "common" },
      { id: "pinecone", name: "솔방울", tier: "common" },
      { id: "chestnut", name: "밤", tier: "uncommon" },
      { id: "clover", name: "네잎클로버", tier: "rare" },
    ],
  },
  {
    venue: "camp",
    label: "캠핑장 곤충",
    hint: "캠핑장에서 랜턴을 켜면 날아와요",
    toys: ["lantern"],
    revealMs: 750,
    onlyAt: 1,
    items: [
      { id: "moth", name: "나방", tier: "common" },
      { id: "ladybug", name: "무당벌레", tier: "common" },
      { id: "rhinoBeetle", name: "장수풍뎅이", tier: "uncommon" },
      { id: "firefly", name: "반딧불이", tier: "rare" },
    ],
  },
  {
    venue: "lake",
    label: "호숫가 낚시",
    hint: "호숫가에서 낚시를 하면 나와요",
    toys: ["fish"],
    // 안무(routines/fishing.ts)에서 챔질한 때부터 세어, 낚은 것이 눈앞에 매달릴 때 보여 준다.
    revealMs: 1500,
    items: [
      { id: "crucian", name: "붕어", tier: "common" },
      { id: "oldBoot", name: "낡은 장화", tier: "common" },
      { id: "carp", name: "잉어", tier: "uncommon" },
      { id: "catfish", name: "메기", tier: "uncommon" },
      { id: "goldenCarp", name: "황금 잉어", tier: "rare" },
    ],
  },
  {
    venue: "lookout",
    label: "전망대 풍경",
    hint: "전망대에서 망원경을 보면 보여요",
    toys: ["scope"],
    revealMs: 750,
    isSight: true,
    items: [
      { id: "airplane", name: "비행기", tier: "common" },
      { id: "hotAirBalloon", name: "열기구", tier: "common" },
      { id: "crescentMoon", name: "초승달", tier: "uncommon" },
      { id: "saturn", name: "토성", tier: "uncommon" },
      { id: "ufo", name: "비행접시", tier: "rare" },
    ],
  },
  {
    venue: "snow",
    label: "눈밭 보물",
    hint: "눈밭에서 눈 천사를 만들면 나와요",
    toys: ["angel"],
    // 안무(routines/angel.ts)에서 팔을 저은 때부터 세어, 일어나서 자국을 볼 때 보여 준다.
    revealMs: 2500,
    onlyAt: 1,
    items: [
      { id: "snowflake", name: "눈 결정", tier: "common" },
      { id: "redMitten", name: "빨간 장갑", tier: "common" },
      { id: "carrot", name: "당근", tier: "uncommon" },
      { id: "iceGem", name: "얼음 보석", tier: "rare" },
    ],
  },
  {
    venue: "spa",
    label: "온천 달걀",
    hint: "온천에서 달걀을 먹으면 나와요",
    toys: ["egg"],
    // 안무(routines/spa.ts)에서 첫입을 문 때부터 세어, 다 먹고 웃을 때 보여 준다.
    revealMs: 1500,
    items: [
      { id: "boiledEgg", name: "삶은 달걀", tier: "common" },
      { id: "roastedEgg", name: "구운 달걀", tier: "common" },
      { id: "softEgg", name: "반숙 달걀", tier: "uncommon" },
      { id: "heartEgg", name: "하트 달걀", tier: "rare" },
    ],
  },
  {
    venue: "harbor",
    label: "항구 낚시",
    hint: "항구에서 낚시를 하면 나와요",
    toys: ["fish"],
    revealMs: 1500,
    items: [
      { id: "mackerel", name: "고등어", tier: "common" },
      { id: "emptyCan", name: "빈 깡통", tier: "common" },
      { id: "squid", name: "오징어", tier: "uncommon" },
      { id: "octopus", name: "문어", tier: "uncommon" },
      { id: "pufferfish", name: "복어", tier: "rare" },
    ],
  },
  {
    venue: "falls",
    label: "폭포 산딸기",
    hint: "폭포에서 산딸기를 따면 나와요",
    toys: ["berryA", "berryB"],
    revealMs: 700,
    items: [
      { id: "raspberry", name: "산딸기", tier: "common" },
      { id: "blueberry", name: "블루베리", tier: "uncommon" },
      { id: "whiteRaspberry", name: "하얀 산딸기", tier: "rare" },
    ],
  },
] as const satisfies readonly IFindKindShape[];

export type TFindId = (typeof FIND_KINDS)[number]["items"][number]["id"];

export interface IFindItem {
  id: TFindId;
  name: string;
  tier: TFindTier;
}

export interface IFindKind extends Omit<IFindKindShape, "items"> {
  items: readonly IFindItem[];
}

const KINDS: readonly IFindKind[] = FIND_KINDS;
const ITEMS = new Map<string, IFindItem>(KINDS.flatMap(kind => kind.items.map(item => [item.id, item] as const)));
const SIGHTS = new Set<string>(KINDS.flatMap(kind => (kind.isSight ? kind.items.map(({ id }) => id) : [])));

export const FIND_TOTAL = ITEMS.size;

export const isFindId = (value: unknown): value is TFindId => typeof value === "string" && ITEMS.has(value);

/** 서버가 먼저 새것을 내주기 시작했으면 화면이 모르는 id가 올 수 있다 */
export const findItemOf = (id: string) => ITEMS.get(id);

const FOUND_WORDS = { fresh: "새로 찾았어요!", done: "찾았어요", first: "처음 찾으면" };
const SEEN_WORDS: typeof FOUND_WORDS = { fresh: "처음 봤어요!", done: "봤어요", first: "처음 보면" };

/** 찾은 것을 알리는 말. 망원경으로 본 것은 줍지 않아서 다르게 말한다 */
export const findWordsOf = (id: TFindId) => (SIGHTS.has(id) ? SEEN_WORDS : FOUND_WORDS);

/** 그 장소에서 찾는 종류. 찾을 것이 없는 곳이면 없다 */
export const findKindAt = (venue: string) => KINDS.find(kind => kind.venue === venue);

/** 놀 것을 쓴 것이 찾기인지 보고, 맞으면 그 종류를 준다. value는 놀 것이 정한 값이다 */
export const findKindOf = (venue: string, toy: string, value: number) => KINDS.find(kind => kind.venue === venue && kind.toys.includes(toy) && (kind.onlyAt === undefined || kind.onlyAt === value));

/** 둘이 모은 것 하나 */
export interface IFind {
  item: string;
  count: number;
  /** 내가 처음 찾았는지 */
  mine: boolean;
  firstAt: string;
}

/** 이번에 찾은 것 */
export interface IFound {
  item: string;
  count: number;
  /** 둘 다 처음 보는 것인지 */
  isNew: boolean;
  /** 이것으로 한 종류를 다 모았는지 */
  isSetDone: boolean;
  /** 이번에 받은 실타래 */
  reward: number;
  /** 받은 뒤의 내 실타래 */
  points: number;
}

/** 방금 찾은 것을 받아 둔 목록에 넣는다 */
export const withFound = (finds: readonly IFind[], { item, count }: Pick<IFound, "item" | "count">, at: string): IFind[] =>
  finds.some(find => find.item === item) ? finds.map(find => (find.item === item ? { ...find, count: Math.max(find.count, count) } : find)) : [...finds, { item, count, mine: true, firstAt: at }];

/** 화면이 아는 것만 센다 */
export const foundCountOf = (finds: readonly IFind[]) => finds.filter(({ item }) => ITEMS.has(item)).length;

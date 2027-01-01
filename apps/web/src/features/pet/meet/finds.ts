import type { TOutdoorId } from "./venueIds";

/**
 * 줍도감에 모으는 것. 무엇이 나올지는 서버(server/internal/pet/meet_find.go)가 뽑고, 여기에는 이름과 나오는 곳만 둔다.
 * 장소와 놀 것, 등급이 서버의 표와 같아야 한다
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
  /** 놀 것을 쓴 뒤 찾은 것이 보일 때까지의 시간(ms) */
  revealMs: number;
  /** 놀 것의 값이 이것일 때만 찾은 것으로 본다. 인형 뽑기는 놓치면 0이다 */
  onlyAt?: number;
  items: readonly { id: string; name: string; tier: TFindTier }[];
}

export const FIND_KINDS = [
  {
    venue: "beach",
    label: "바닷가 조개",
    hint: "바닷가에서 조개를 주우면 나와요",
    toys: ["shellA", "shellB", "shellC"],
    revealMs: 350,
    items: [
      { id: "whiteShell", name: "하얀 조개", tier: "common" },
      { id: "pinkShell", name: "분홍 조개", tier: "common" },
      { id: "conch", name: "소라", tier: "uncommon" },
      { id: "starfish", name: "불가사리", tier: "uncommon" },
      { id: "pearlShell", name: "진주 조개", tier: "rare" },
    ],
  },
  {
    venue: "forest",
    label: "숲속 보물",
    hint: "숲속에서 도토리를 주우면 나와요",
    toys: ["acornA", "acornB", "acornC"],
    revealMs: 350,
    items: [
      { id: "acorn", name: "도토리", tier: "common" },
      { id: "pinecone", name: "솔방울", tier: "common" },
      { id: "chestnut", name: "밤", tier: "uncommon" },
      { id: "clover", name: "네잎클로버", tier: "rare" },
    ],
  },
  {
    venue: "farm",
    label: "목장 사과",
    hint: "목장에서 사과를 따면 나와요",
    toys: ["apple"],
    revealMs: 350,
    items: [
      { id: "redApple", name: "빨간 사과", tier: "common" },
      { id: "greenApple", name: "풋사과", tier: "uncommon" },
      { id: "goldenApple", name: "황금 사과", tier: "rare" },
    ],
  },
  {
    venue: "falls",
    label: "폭포 산딸기",
    hint: "폭포에서 산딸기를 따면 나와요",
    toys: ["berryA", "berryB"],
    revealMs: 350,
    items: [
      { id: "raspberry", name: "산딸기", tier: "common" },
      { id: "blueberry", name: "블루베리", tier: "uncommon" },
      { id: "whiteRaspberry", name: "하얀 산딸기", tier: "rare" },
    ],
  },
  {
    venue: "lake",
    label: "호숫가 낚시",
    hint: "호숫가에서 낚시를 하면 나와요",
    toys: ["fish"],
    // 물고기가 찌를 무는 때(venuePropsField.tsx의 BITE)에 맞춘다.
    revealMs: 750,
    items: [
      { id: "crucian", name: "붕어", tier: "common" },
      { id: "oldBoot", name: "낡은 장화", tier: "common" },
      { id: "carp", name: "잉어", tier: "uncommon" },
      { id: "catfish", name: "메기", tier: "uncommon" },
      { id: "goldenCarp", name: "황금 잉어", tier: "rare" },
    ],
  },
  {
    venue: "harbor",
    label: "항구 낚시",
    hint: "항구에서 낚시를 하면 나와요",
    toys: ["fish"],
    revealMs: 750,
    items: [
      { id: "mackerel", name: "고등어", tier: "common" },
      { id: "emptyCan", name: "빈 깡통", tier: "common" },
      { id: "squid", name: "오징어", tier: "uncommon" },
      { id: "octopus", name: "문어", tier: "uncommon" },
      { id: "pufferfish", name: "복어", tier: "rare" },
    ],
  },
  {
    venue: "market",
    label: "시장 인형",
    hint: "시장에서 인형을 뽑으면 나와요",
    toys: ["claw"],
    // 집게가 인형을 물고 다 올라온 때(venuePropsTown.tsx의 CLAW_SECONDS)에 맞춘다.
    revealMs: 1400,
    onlyAt: 1,
    items: [
      { id: "bearDoll", name: "곰 인형", tier: "common" },
      { id: "rabbitDoll", name: "토끼 인형", tier: "common" },
      { id: "duckDoll", name: "오리 인형", tier: "uncommon" },
      { id: "crownBearDoll", name: "왕관 곰 인형", tier: "rare" },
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

export const FIND_TOTAL = ITEMS.size;

export const isFindId = (value: unknown): value is TFindId => typeof value === "string" && ITEMS.has(value);

/** 서버가 먼저 새것을 내주기 시작했으면 화면이 모르는 id가 올 수 있다 */
export const findItemOf = (id: string) => ITEMS.get(id);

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

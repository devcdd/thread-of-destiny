/**
 * 텃밭. 만나기의 목장에서 둘이 날마다 물을 줘서 식물 하나를 키우고, 다 자라면 거둔다.
 * 물이 얼마나 들고 실타래를 얼마나 받는지, 언제 심을 수 있는지는 서버(server/internal/pet/meet_garden.go)가 정해서 답에 실어 보낸다.
 * 여기에는 이름과 그림에 쓸 것만 두고, 서버의 gardenPlants와 같은 식물이 같은 차례로 있어야 한다
 */

/** 텃밭이 있는 장소와 놀 것 */
export const GARDEN = { venue: "farm", toy: "sprout" } as const;

const PLANTS = {
  tulip: "튤립",
  tomato: "토마토",
  strawberry: "딸기",
  carrot: "당근",
  sunflower: "해바라기",
  pumpkin: "호박",
} as const;

export type TPlantId = keyof typeof PLANTS;

export const PLANT_IDS = Object.keys(PLANTS) as TPlantId[];

export const isPlantId = (id: string): id is TPlantId => id in PLANTS;

/** 서버가 먼저 새 식물을 내기 시작했으면 화면이 모르는 것이 올 수 있다 */
export const plantLabelOf = (id: string) => (isPlantId(id) ? PLANTS[id] : "새로 나온 식물");

/** 심을 수 있는 씨앗 하나 */
export interface IGardenSeed {
  id: string;
  /** 다 자랄 때까지 드는 물 */
  goal: number;
  /** 거두면 두 사람이 저마다 받는 실타래 */
  reward: number;
  /** 둘이 이만큼 거두면 심을 수 있다 */
  opensAt: number;
  /** 둘이 지금까지 거둔 수 */
  count: number;
}

export interface IGarden {
  /** watered를 따진 날(YYYY-MM-DD) */
  day: string;
  /** 몇 번째로 심은 것인지. 거둘 때마다 하나씩 는다 */
  round: number;
  plant: string;
  growth: number;
  /** 오늘 물을 줬는지 */
  watered: { mine: boolean; partner: boolean };
  /** 같은 날 둘이 다 물을 주면 더 자라는 만큼 */
  bonus: number;
  plants: IGardenSeed[];
  /** 마지막으로 거둔 것 */
  last?: { plant: string; mine: boolean; at: string };
}

export const seedOf = ({ plants }: IGarden, id: string) => plants.find(seed => seed.id === id);

export const goalOf = (garden: IGarden) => seedOf(garden, garden.plant)?.goal ?? 1;

export const isGrown = (garden: IGarden) => garden.growth >= goalOf(garden);

export const harvestsOf = ({ plants }: Pick<IGarden, "plants">) => plants.reduce((sum, { count }) => sum + count, 0);

/** 오늘 내가 텃밭에서 할 일. 없으면 내일 다시 온다 */
export const gardenTodoOf = (garden: IGarden): "water" | "harvest" | undefined => (isGrown(garden) ? "harvest" : garden.watered.mine ? undefined : "water");

/** 둘이 날마다 물을 줄 때 다 자라기까지 걸리는 날 */
export const daysOf = ({ goal }: IGardenSeed, { bonus }: Pick<IGarden, "bonus">) => Math.ceil(goal / (2 + bonus));

/** 씨앗, 새싹, 자란 모습, 다 자란 모습 */
export type TPlantStage = 0 | 1 | 2 | 3;

export const STAGE_LABELS = ["씨앗", "새싹", "쑥쑥 자라는 중", "다 자랐어요"] as const;

export const stageOf = (growth: number, goal: number): TPlantStage => (growth <= 0 ? 0 : growth >= goal ? 3 : growth * 2 < goal ? 1 : 2);

/** 같은 단계에 처음 들어선 그림의 크기. 물을 줄 때마다 1까지 조금씩 커진다 */
const STAGE_FROM = 0.78;

/** 지금 단계의 그림을 얼마나 크게 그릴지. 물을 한 번 줘서 단계가 그대로여도 자란 것이 보이게 한다 */
export const plantScaleOf = (growth: number, goal: number) => {
  const stage = stageOf(growth, goal);
  if (stage === 0 || stage === 3) return 1;
  const same = Array.from({ length: goal - 1 }, (_, index) => index + 1).filter(at => stageOf(at, goal) === stage);
  return same.length < 2 ? 1 : STAGE_FROM + ((1 - STAGE_FROM) * same.indexOf(growth)) / (same.length - 1);
};

/** 장면에서 움직여 보여 줄 일 */
export type TGardenNews = { did: "water"; isMine: boolean } | { did: "harvest"; isMine: boolean; plant: string };

/** 텃밭이 prev에서 next로 바뀐 까닭. 씨앗만 바꿨거나 날이 바뀌었으면 없다 */
export const gardenNewsOf = (prev: IGarden, next: IGarden): TGardenNews | undefined => {
  if (next.round > prev.round && next.last) return { did: "harvest", isMine: next.last.mine, plant: next.last.plant };
  if (next.round !== prev.round || next.growth <= prev.growth) return undefined;
  const hadWatered = prev.day === next.day && prev.watered.mine;
  return { did: "water", isMine: next.watered.mine && !hadWatered };
};

/** 방금 거둬서 새로 심을 수 있게 된 씨앗 */
export const justOpenedOf = (garden: IGarden) => {
  const total = harvestsOf(garden);
  return garden.plants.filter(({ opensAt }) => opensAt > 0 && opensAt === total);
};

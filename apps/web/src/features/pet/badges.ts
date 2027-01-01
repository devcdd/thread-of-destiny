/**
 * 배지. 얼마나 하면 받는지와 보상은 서버(server/internal/pet/pet_badge.go)가 정하고 여기에는 이름과 문구만 둔다.
 * 서버의 배지마다 문구와 그림이 있는지는 badges.test.ts가 서버의 표를 읽어 본다
 */

interface IBadgeShape {
  id: string;
  name: string;
  /** 그 단계를 받는 조건. n은 서버가 준 수다 */
  goal: (n: string) => string;
  /** 조건만 읽으면 무엇을 세는지 모를 만한 것에 붙이는 설명 */
  hint?: (partnerName: string) => string;
}

/** 기록 창에 한 줄씩 놓는 묶음 */
export const BADGE_SHELVES = [
  {
    label: "돌보기",
    badges: [
      { id: "feed", name: "든든한 밥", goal: n => `밥 ${n}번 주기` },
      { id: "walk", name: "산책 단짝", goal: n => `산책 ${n}번 가기` },
      { id: "pat", name: "쓰담쓰담", goal: n => `${n}번 쓰다듬기` },
      { id: "love", name: "사랑 고백", goal: n => `사랑해 ${n}번 말하기` },
    ],
  },
  {
    label: "꾸준히",
    badges: [
      { id: "care", name: "정성 가득", goal: n => `돌보기를 모두 더해 ${n}번 하기` },
      { id: "days", name: "한결같이", goal: n => `${n}일 돌보기`, hint: () => "하루에 한 번만 돌봐도 하루로 쳐요" },
      { id: "streak", name: "빠짐없이", goal: n => `하루도 빠지지 않고 ${n}일 돌보기`, hint: () => "끊겨도 가장 길었던 날 수는 남아요" },
      { id: "level", name: "애정 듬뿍", goal: n => `애정 레벨 ${n} 되기` },
    ],
  },
  {
    label: "만나기",
    badges: [
      { id: "venues", name: "나들이", goal: n => `바깥 장소 ${n}곳 가 보기`, hint: () => "만나기에서 동네나 공원 같은 곳에 가면 돼요" },
      { id: "talks", name: "수다쟁이", goal: n => `말 ${n}번 남기기`, hint: () => "만나기에서 말하기를 누르면 남길 수 있어요" },
      { id: "finds", name: "수집가", goal: n => `줍도감에서 ${n}가지 찾기`, hint: () => "둘이 찾은 것을 합친 수예요" },
      { id: "sets", name: "도감 완성", goal: n => `줍도감 ${n}종류 다 모으기`, hint: () => "바닷가 조개처럼 한 줄을 다 채우면 한 종류예요" },
    ],
  },
  {
    label: "놀기와 꾸미기",
    badges: [
      { id: "tasks", name: "부지런히", goal: n => `오늘의 할 일을 다 한 날 ${n}일`, hint: () => "하루에 나오는 셋을 다 한 날만 들어가요" },
      { id: "games", name: "놀이 친구", goal: n => `미니게임 ${n}판 하기`, hint: () => "끝까지 하면 져도 들어가요" },
      { id: "wins", name: "승부사", goal: n => `미니게임 ${n}판 이기기`, hint: name => `${name}님 캐릭터와 혼자 한 판도 들어가요` },
      { id: "items", name: "멋쟁이", goal: n => `옷과 가구 ${n}개 모으기`, hint: name => `${name}님 캐릭터가 가진 옷과 가구예요. 색은 들어가지 않아요` },
    ],
  },
] as const satisfies readonly { label: string; badges: readonly IBadgeShape[] }[];

export type TBadgeId = (typeof BADGE_SHELVES)[number]["badges"][number]["id"];

export interface IBadgeInfo extends IBadgeShape {
  id: TBadgeId;
}

const INFOS = new Map<string, IBadgeInfo>(BADGE_SHELVES.flatMap(({ badges }) => badges.map((badge: IBadgeInfo) => [badge.id, badge] as const)));

/** 서버가 먼저 새 배지를 내기 시작했으면 화면이 모르는 id가 올 수 있다 */
export const badgeInfoOf = (id: string) => INFOS.get(id);

export interface IBadge {
  id: string;
  /** 지금까지 한 수. 마지막 단계를 넘어도 계속 는다 */
  count: number;
  /** 단계마다 이만큼 하면 받는다 */
  goals: number[];
  /** 받은 단계. 아직 없으면 0이다 */
  claimed: number;
  claimedAt?: string;
}

/** 받은 배지 하나. tier는 받은 단계 가운데 가장 높은 것이다 */
export interface IClaimedBadge {
  id: string;
  tier: number;
  at: string;
}

export interface IBadges {
  badges: IBadge[];
  /** 단계마다 받는 실타래 */
  rewards: number[];
  /** 지금 이어서 돌보고 있는 날 수 */
  streak: number;
  /** 상대가 받은 배지 */
  partner: IClaimedBadge[];
}

/** 방금 받은 배지 */
export interface IBadgeClaim {
  got: IClaimedBadge[];
  /** 이번에 받은 실타래 */
  earned: number;
  /** 받은 뒤의 내 실타래 */
  points: number;
}

/** 조건을 채운 단계 */
export const reachedTierOf = ({ count, goals }: Pick<IBadge, "count" | "goals">) => goals.filter(goal => count >= goal).length;

export const isBadgeReady = (badge: IBadge) => reachedTierOf(badge) > badge.claimed;

/** 지금 받을 수 있는 배지의 수. 서버가 GET /api/pet에 싣는 badgesReady와 같은 셈이다 */
export const readyCountOf = (badges: readonly IBadge[]) => badges.filter(isBadgeReady).length;

/** 배지 하나에서 지금 받을 실타래. 채운 단계가 여럿이면 더한다 */
export const readyRewardOf = (badge: IBadge, rewards: readonly number[]) => rewards.slice(badge.claimed, reachedTierOf(badge)).reduce((sum, reward) => sum + reward, 0);

/** 다음에 받을 단계의 목표와 보상. 다 받았으면 없다 */
export const nextTierOf = ({ goals, claimed }: IBadge, rewards: readonly number[]) => {
  const goal = goals[claimed];
  return goal === undefined ? undefined : { tier: claimed + 1, goal, reward: rewards[claimed] ?? 0 };
};

/** 기록 창 맨 위의 숫자 */
export interface IRecordCounts {
  days: number;
  /** 지금 이어서 돌보고 있는 날 수 */
  streak: number;
  /** 가장 길게 이어서 돌본 날 수 */
  longest: number;
  tasks: number;
  finds: number;
  games: number;
  wins: number;
  venues: number;
}

export const recordCountsOf = ({ badges, streak }: Pick<IBadges, "badges" | "streak">): IRecordCounts => {
  const countOf = (id: TBadgeId) => badges.find(badge => badge.id === id)?.count ?? 0;
  return { days: countOf("days"), streak, longest: countOf("streak"), tasks: countOf("tasks"), finds: countOf("finds"), games: countOf("games"), wins: countOf("wins"), venues: countOf("venues") };
};

/** 아직 0인 것이 있을 때 무엇을 하면 쌓이는지 알려 주는 한 줄 */
export const recordNoteOf = ({ days, streak, tasks, finds, games, venues }: IRecordCounts) => {
  if (days === 0) return "아직 기록이 없어요. 밥을 주거나 쓰다듬으면 여기에 하나씩 쌓여요.";
  if (streak === 0) return "오늘 한 번만 돌봐도 이어서 돌본 날이 다시 1일부터 쌓여요.";
  if (venues === 0 || finds === 0 || games === 0) return "만나기에서 여러 곳을 다니며 조개를 줍거나 미니게임을 하면 여기에 쌓여요.";
  if (tasks === 0) return "오늘의 할 일 셋을 다 하면 다 한 날이 쌓여요.";
  return undefined;
};

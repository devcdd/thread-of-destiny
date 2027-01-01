import { FIND_KINDS } from "@/features/pet/meet/finds";
import { isVenueId, type TVenueId } from "@/features/pet/meet/venueIds";
import { OUTDOORS } from "@/features/pet/meet/venuePlans";
import { venueLabelOf } from "@/features/pet/meet/venues";
import { koreanToday } from "@/shared/lib/dates";
import { josa } from "@/shared/lib/josa";

/**
 * 오늘의 할 일. 무엇이 나올지와 몇 번 해야 하는지, 보상은 서버(server/internal/pet/pet_task.go)가 정하고 여기에는 문구와 가는 곳만 둔다.
 * 서버가 내는 종류와 놀 것에 모두 문구가 있는지는 tasks.test.ts가 서버의 표를 읽어 본다
 */

export interface ITask {
  /** 돌보기와 그 밖의 것은 TASK_LABELS의 키고, 만나기의 놀 것이면 toy다 */
  kind: string;
  /** kind가 toy일 때 그 놀 것이 있는 장소와 놀 것의 id */
  venue?: string;
  toy?: string;
  goal: number;
}

export interface ITaskProgress extends ITask {
  count: number;
}

export interface ITasks {
  /** 이 할 일이 나온 날(YYYY-MM-DD) */
  day: string;
  tasks: ITaskProgress[];
  /** 하나를 해낼 때마다 받는 실타래 */
  reward: number;
  /** 셋을 다 하면 더 받는 실타래 */
  bonus: number;
}

/** 방금 한 일로 바뀐 오늘의 할 일 */
export interface ITaskNews extends ITasks {
  /** 이번에 끝난 것. 아직 남았으면 없다 */
  done?: ITask;
  /** 이번에 받은 실타래. 셋을 다 한 덤도 들어 있다 */
  earned: number;
  /** 받은 뒤의 내 실타래 */
  points: number;
}

/** 서버가 다른 요청으로는 몰라서 화면이 알려 주는 일 */
export type TToldTask = { kind: "toy"; venue: TVenueId; toy: string } | { kind: "hands" | "five" };

interface ITaskLabel {
  label: (partnerName: string, goal: number) => string;
  /** 어떻게 하는지 모를 만한 것에 붙이는 설명 */
  hint?: string;
}

export const TASK_LABELS: Record<string, ITaskLabel> = {
  hug: { label: (name, goal) => `${josa(name, "을", "를")} ${goal}번 안아주기` },
  pat: { label: (name, goal) => `${josa(name, "을", "를")} ${goal}번 쓰다듬기` },
  love: { label: (name, goal) => `${name}에게 사랑해 ${goal}번 말하기` },
  find: { label: (_, goal) => `줍도감에 넣을 것 ${goal}번 찾기`, hint: "만나기에서 조개를 줍거나 꽃을 구경하면 나와요" },
  talk: { label: () => "만나기에서 말 남기기", hint: "말하기를 눌러 한마디 남겨요" },
  hands: { label: name => `${josa(name, "과", "와")} 손잡기`, hint: "만나기에서 가까이 가면 할 수 있어요" },
  five: { label: name => `${josa(name, "과", "와")} 하이파이브 하기`, hint: "만나기에서 가까이 가면 할 수 있어요" },
  minigame: { label: name => `${josa(name, "과", "와")} 미니게임 한 판 하기`, hint: "만나기에서 가까이 가면 할 수 있어요. 끝까지 하면 져도 돼요" },
};

/** 놀 것에 적힌 말(verb)만 떼어 읽으면 무엇에 하는지 모르는 것 */
const TOY_LABELS: Record<string, string> = {
  "village:fountain": "분수에 동전 던지기",
  "village:mailbox": "우체통에 편지 넣기",
  "village:cat": "고양이 쓰다듬기",
  "park:pond": "연못에 돌 던지기",
  "farm:sheepA": "양 쓰다듬기",
  "farm:sprout": "텃밭 가꾸기",
  "forest:rabbit": "토끼 쓰다듬기",
  "snow:penguin": "펭귄 쓰다듬기",
  "spa:capybara": "카피바라 쓰다듬기",
  "harbor:gull": "갈매기 쓰다듬기",
  "falls:frog": "개구리 쓰다듬기",
};

const toyLabelOf = (venue: TVenueId, toy: string | undefined) =>
  TOY_LABELS[`${venue}:${toy}`] ?? (venue in OUTDOORS ? OUTDOORS[venue as keyof typeof OUTDOORS].toys.find(({ id }) => id === toy)?.verb : undefined);

const UNKNOWN = "새로 나온 할 일";

/** 할 일 한 줄. 그 장소에 이미 들어와 있으면 isThere로 장소 이름을 뺀다. 서버가 먼저 새 종류를 내기 시작했으면 화면이 모르는 것이 올 수 있다 */
export const taskLabelOf = ({ kind, venue, toy, goal }: ITask, partnerName: string, isThere = false) => {
  if (kind !== "toy") return TASK_LABELS[kind]?.label(partnerName, goal) ?? UNKNOWN;
  const label = isVenueId(venue) ? toyLabelOf(venue, toy) : undefined;
  if (!label || !isVenueId(venue)) return UNKNOWN;
  return isThere ? label : `${venueLabelOf(venue, partnerName)}에서 ${label}`;
};

export const taskHintOf = ({ kind }: ITask) => TASK_LABELS[kind]?.hint;

export const taskKeyOf = ({ kind, venue, toy }: ITask) => (kind === "toy" ? `${venue}:${toy}` : kind);

export const isTaskDone = ({ count, goal }: ITaskProgress) => count >= goal;

export const tasksLeft = (tasks: readonly ITaskProgress[]) => tasks.filter(task => !isTaskDone(task)).length;

const FIND_VENUES: readonly string[] = FIND_KINDS.map(({ venue }) => venue);

/** 할 일을 하러 갈 만나기의 장소. 돌보기 화면에서 하는 것이면 없다. mateAt은 상대가 지금 만나기에 와 있는 장소다 */
export const taskVenueOf = ({ kind, venue }: ITask, mateAt?: string | null): TVenueId | undefined => {
  if (kind === "toy") return isVenueId(venue) ? venue : undefined;
  // 바닷가에는 주울 것이 세 군데라 두 번 찾기가 가장 빠르다.
  if (kind === "find") return "beach";
  // 상대가 들어와 있지 않으면 상대 캐릭터는 제집에 있다.
  if (kind === "talk" || kind === "hands" || kind === "five" || kind === "minigame") return isVenueId(mateAt) ? mateAt : "partnerHome";
  return undefined;
};

/** 만나기의 venue에 들어섰을 때 알려 줄 할 일인지. 말 남기기는 어디서나 할 수 있어서 알리지 않는다 */
export const isTaskAt = (task: ITask, venue: TVenueId, mateAt?: TVenueId) =>
  task.kind === "find" ? FIND_VENUES.includes(venue) : task.kind !== "talk" && taskVenueOf(task, mateAt) === venue;

const DAY_MS = 86_400_000;
const KST_MS = 9 * 3_600_000;
/** 기기 시계가 서버보다 조금 앞서도 새 날의 것을 받도록 자정에서 이만큼 지나 받는다 */
const SETTLE_MS = 500;
/** 그래도 서버가 어제 것을 주면 이만큼 뒤에 다시 받는다 */
const RETRY_MS = 30_000;

/** 받아 둔 할 일(day)을 다시 받을 때까지의 시간(ms). 한국 시간으로 자정이 막 지난 때에 맞춘다. 화면이 다시 그려질 때마다 새로 재서, 자정 직후에 불려도 예약이 RETRY_MS로 밀리면 안 된다 */
export const taskRefreshMs = (day: string | undefined, now = Date.now(), today = koreanToday()) => {
  const passed = (now + KST_MS) % DAY_MS;
  if (day === undefined || day >= today) return DAY_MS - passed + SETTLE_MS;
  return passed < SETTLE_MS ? SETTLE_MS - passed : RETRY_MS;
};

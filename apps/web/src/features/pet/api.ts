import type { IBadgeClaim, IBadges } from "@/features/pet/badges";
import type { IFind, IFound } from "@/features/pet/meet/finds";
import type { IGarden } from "@/features/pet/meet/garden";
import type { IMeetPhoto, IMeetPhotoPage } from "@/features/pet/meet/photos";
import type { IKeepsake, IKeepsakeCounts, IKeepsakePage, TKeepsakeKind } from "@/features/pet/meet/keepsakes";
import type { TMinigame } from "@/features/pet/meet/minigame";
import type { TVenueId } from "@/features/pet/meet/venueIds";
import type { THomeItem } from "@/features/pet/room/homePlan";
import type { IRoomEdit } from "@/features/pet/room/roomPlan";
import type { ITaskNews, ITasks, TToldTask } from "@/features/pet/tasks";
import { request } from "@/shared/api/client";

/** 상대의 캐릭터를 바꾼다. 내 캐릭터는 상대가 꾸며 준다 */
export const putPartnerCharacter = (character: unknown) =>
  request<{ character: unknown }>("/api/couple/partner-character", { method: "PUT", body: JSON.stringify({ character }) });

export type TPetAction = "feed" | "snack" | "sleep" | "walk" | "hug" | "pat" | "sing" | "love";

export interface IPetState {
  /** 배부름, 기운, 기분. 0~100이다. 상대 캐릭터는 10 이하면 배고픔, 수면부족, 삐짐 상태이고 셋 다 0이면 엎어진다. 내 캐릭터는 앉아서 기다린다 */
  stats: { fullness: number; energy: number; happiness: number };
  /** 돌보기마다 다시 할 수 있을 때까지 남은 초. 지금 할 수 있으면 0 */
  waitSeconds: Record<TPetAction, number>;
  /** 행동마다 지금까지 한 횟수와 마지막 시각. 한 번도 안 한 행동은 없다. 예전 서버는 보내지 않는다 */
  history?: IPetHistory[];
  /** 상대 캐릭터의 애정 레벨과 보상. 예전 서버는 보내지 않는다 */
  affection?: IPetAffection;
  /** 지금 받을 수 있는 배지의 수. 예전 서버는 보내지 않는다 */
  badgesReady?: number;
}

/** 애정 레벨. 게이지를 실제로 채운 양이 경험치(xp)로 쌓인다 */
export interface IPetAffection {
  level: number;
  /** 누적 경험치 */
  xp: number;
  /** 지금 레벨이 시작된 누적 경험치 */
  levelXp: number;
  /** 다음 레벨이 되는 누적 경험치 */
  nextXp: number;
  /** 오늘이 기념일이나 생일이면 그 이름(예: 100일). 이날은 경험치가 두 배로 쌓인다 */
  fever?: string;
  /** 2레벨부터 40레벨까지의 실타래 보상이고, 레벨이 35를 넘으면 지금 레벨보다 5레벨 앞까지 늘어난다. 돌보는 사람에게만 온다. bonus면 5의 배수 레벨이라 3배다 */
  rewards?: { level: number; points: number; claimed: boolean; bonus?: boolean }[];
}

export interface IPetHistory {
  action: TPetAction;
  count: number;
  lastAt: string;
}

export type TPetGender = "male" | "female";

/** 캐릭터 주인이 고른 지금 기분. 키는 서버 petMoods와 같다 */
export type TPetMood = "calm" | "happy" | "flutter" | "excited" | "cheer" | "anxious" | "sad" | "gloomy" | "sick" | "tired" | "angry" | "rage" | "miss" | "wistful" | "sob" | "busy";

/** 상대가 고른 상태에 하는 답. 키는 서버 petMoodReplies와 같다 */
export type TPetMoodReply = "hug" | "ask" | "same";

/** 고른 기분과 고른 때. 서버는 고른 지 4시간이 지나면 보내지 않는다 */
export interface IPetMood {
  mood: TPetMood;
  at: string;
  /** 이 상태에 상대가 보낸 답. 내가 돌보는 캐릭터의 기분이면 내가 보낸 답이다. 예전 서버는 보내지 않는다 */
  replies?: TPetMoodReply[];
}

/** 방에 자유롭게 놓은 가구. 겹쳤을 때 아래에 오는 것부터다. null이면 그렇게 저장한 적이 없는 방이고, 빈 배열이면 저장했는데 가구가 없는 방이다. 좌표를 모르는 예전 서버는 필드를 보내지 않는다 */
export type THomeItems = THomeItem[] | null;

export interface IPet extends IPetState {
  /** 상대 캐릭터의 파츠 조합. 고르지 않았으면 null */
  character: unknown;
  /** 상대 캐릭터의 성별. null이면 아직 고르지 않아서 고르는 화면부터 보여 준다. 예전 서버는 보내지 않는다 */
  gender?: TPetGender | null;
  /** 성별 교환권 값(실타래) */
  genderSwapPrice?: number;
  /** 상대 캐릭터의 이름. 짓지 않았으면 null이고 예전 서버는 보내지 않는다 */
  name?: string | null;
  /** 지금 이름을 바꾸는 값(실타래). 처음 한 번은 0이다 */
  renamePrice?: number;
  /** 의상 상점. id는 "칸:파츠"(예: top:hoodie)다. 예전 서버는 보내지 않는다 */
  shop?: { id: string; price: number }[];
  /** 사지 않아도 입힐 수 있는 기본 옷 id */
  free?: string[];
  /** 상대 캐릭터의 옷장에 있는 옷 id */
  owned?: string[];
  /** 옷을 살 내 실타래 */
  points?: number;
  /** 개발 서버면 true. 남은 시간이 있어도 돌보기를 막지 않는다 */
  devMode?: boolean;
  /** 상대 캐릭터의 방(벽지, 바닥, 커튼, 가구). 꾸미지 않았으면 null. 그리기 전에 sanitizeHome으로 거른다 */
  home?: unknown;
  homeItems?: THomeItems;
  /** 상대가 고른 지금 기분. 고르지 않았으면 null이고 예전 서버는 보내지 않는다 */
  mood?: IPetMood | null;
  /** 상대가 돌보는 내 캐릭터와 방. 나는 상태와 내 기분만 본다. 예전 서버는 보내지 않는다 */
  mine?: IMyPet;
  /** 상대가 지금 만나기에 들어와 있으면 그 장소. 예전 서버는 보내지 않는다 */
  meet?: { partnerAt: string | null };
}

export interface IMyPet {
  character: unknown;
  home?: unknown;
  homeItems?: THomeItems;
  gender?: TPetGender | null;
  name?: string | null;
  stats: IPetState["stats"];
  history?: IPetHistory[];
  mood?: IPetMood | null;
  affection?: IPetAffection;
  owned?: string[];
  /** 오늘 이미 상대를 불렀으면 true. 예전 서버는 보내지 않는다 */
  asked?: boolean;
  /** 상대가 꾸며 준 것 가운데 아직 고맙다고 하지 않은 것. 일주일이 지나면 없어진다. 예전 서버는 보내지 않는다 */
  makeover?: IPetMakeover | null;
}

export interface IPetMakeover {
  /** 앞에 상대 이름만 붙이면 되는 말. 예: 트렌치코트를 사 줬어요 */
  text: string;
  at: string;
}

/** 상대 캐릭터의 모습과 게이지 */
export const getPet = () => request<IPet>("/api/pet");

/** 만나기에서 내 자리와 그사이 한 일을 올린다. 서버는 저장하지 않고 상대 화면으로 넘기고, 상대가 만나기에 있으면 상대의 마지막 자리를 돌려준다 */
export const postMeet = (beat: unknown) => request<{ partner: unknown; game?: unknown }>("/api/pet/meet", { method: "POST", body: JSON.stringify(beat) });

/** 만나기에서 나간다. 화면을 닫는 중에도 가게 keepalive로 보낸다 */
export const leaveMeet = (screen: string) => request<void>(`/api/pet/meet?c=${screen}`, { method: "DELETE", keepalive: true });

/** 상대를 만나기로 부른다. 상대에게 알림이 가고, 너무 자주 불렀으면 429, 살금살금 모드면 409와 함께 이유가 온다 */
export const callMeet = (venue: string) => request<void>("/api/pet/meet/call", { method: "POST", body: JSON.stringify({ venue }) });

/** solo는 상대 캐릭터와 혼자 하는 판을 시작하고, bot은 그 판에서 상대 캐릭터가 돌 하나나 카드 한 장을 두게 한다 */
export type TMinigameMove = { do: "invite" | "solo"; kind: TMinigame } | { do: "accept" } | { do: "move"; at: number } | { do: "bot" } | { do: "quit" };

/** 미니게임을 하자고 하거나 받고, 둘 자리를 정하고, 그만한다. readMinigame으로 읽을 바뀐 판이 돌아온다. 차례가 아니거나 둘 수 없는 자리면 409와 함께 이유가 온다 */
export const postMinigame = (move: TMinigameMove) => request<IWithTask>("/api/pet/meet/game", { method: "POST", body: JSON.stringify(move) });

/** 만나기의 대화에 남은 말 하나. seq는 보낸 차례다 */
export interface IMeetTalk {
  id: string;
  authorId: string;
  seq: number;
  body: string;
  createdAt: string;
}

export interface IMeetTalkPage {
  /** 보낸 차례 */
  talks: IMeetTalk[];
  /** 더 오래된 말이 있는지 */
  hasMore: boolean;
}

/** 만나기에서 나눈 말. before를 주면 그 차례보다 앞선 것을 준다 */
export const getMeetTalks = (before?: number) => request<IMeetTalkPage>(`/api/pet/meet/talks${before === undefined ? "" : `?before=${before}`}`);

/** 만나기에서 한 말을 남긴다. 상대에게 푸시는 가지 않는다 */
export const sendMeetTalk = ({ id, body }: { id: string; body: string }) => request<IMeetTalk & IWithTask>("/api/pet/meet/talks", { method: "POST", body: JSON.stringify({ id, body }) });

/** 둘이 만나기에서 찾은 것. 처음 찾은 차례다 */
export const getMeetFinds = () => request<{ finds: IFind[] }>("/api/pet/meet/finds");

/** 찾을 수 있는 놀 것을 썼다. 무엇을 찾았는지는 서버가 뽑고, 너무 자주 보내면 429가 온다 */
export const postMeetFind = (used: { venue: string; toy: string }) => request<IFound & IWithTask>("/api/pet/meet/finds", { method: "POST", body: JSON.stringify(used) });

/** 만나기에 둘이 남긴 글의 수와 장소에 그릴 것 */
export const getMeetKeepsakeCounts = () => request<IKeepsakeCounts>("/api/pet/meet/keepsakes");

/** 만나기에 남긴 글을 최근 것부터 준다. before를 주면 그 차례보다 앞선 것을 준다. 받고 아직 열어 보지 않은 편지에는 내용이 없다 */
export const getMeetKeepsakes = (kind: TKeepsakeKind, before?: number) => request<IKeepsakePage>(`/api/pet/meet/keepsakes/${kind}${before === undefined ? "" : `?before=${before}`}`);

/** 글을 남긴다. 하루에 남길 수 있는 수를 넘으면 429가 온다. 편지만 상대에게 푸시가 간다 */
export const postMeetKeepsake = (input: { id: string; kind: TKeepsakeKind; body: string }) => request<IKeepsake & IWithTask>("/api/pet/meet/keepsakes", { method: "POST", body: JSON.stringify(input) });

/** 받은 편지를 열어 본다. 이때부터 보낸 사람에게 읽은 것으로 보인다 */
export const readMeetLetter = (id: string) => request<IKeepsake>(`/api/pet/meet/keepsakes/${id}/read`, { method: "POST" });

/** 내가 남긴 글을 지운다 */
export const deleteMeetKeepsake = (id: string) => request<void>(`/api/pet/meet/keepsakes/${id}`, { method: "DELETE" });

/** 둘이 만나기에서 찍어 남긴 사진을 최근 것부터 준다. before를 주면 그 차례보다 앞선 것을 준다 */
export const getMeetPhotos = (before?: number) => request<IMeetPhotoPage>(`/api/pet/meet/photos${before === undefined ? "" : `?before=${before}`}`);

/** 찍은 사진을 남긴다. 같은 id로 다시 보내도 한 번만 남는다. 하루에 남길 수 있는 수를 넘으면 429, 사진첩이 가득 찼으면 409가 온다 */
export const keepMeetPhoto = ({ id, venue, blob }: { id: string; venue: TVenueId; blob: Blob }) =>
  request<IMeetPhoto>(`/api/pet/meet/photos?${new URLSearchParams({ id, venue })}`, { method: "POST", body: blob, headers: { "Content-Type": "image/jpeg" } });

/** 내가 찍은 사진을 지운다 */
export const deleteMeetPhoto = (id: string) => request<void>(`/api/pet/meet/photos/${id}`, { method: "DELETE" });

/** 방금 한 일로 센 오늘의 할 일. 오늘의 할 일이 아니거나 이미 끝난 일이면 없다 */
interface IWithTask {
  task?: ITaskNews;
}

/** 둘이 키우는 텃밭 */
export const getGarden = () => request<IGarden>("/api/pet/meet/garden");

/** 텃밭에 물을 준다. 오늘 이미 줬거나 다 자랐으면 409가 온다 */
export const waterGarden = () => request<IGarden & IWithTask>("/api/pet/meet/garden/water", { method: "POST" });

/** 다 자란 것을 거둔다. 두 사람 모두 실타래를 받고 다음 씨앗이 심긴다. 상대가 먼저 거뒀으면 409가 온다 */
export const harvestGarden = (round: number) => request<IGarden & IWithTask & { points: number }>("/api/pet/meet/garden/harvest", { method: "POST", body: JSON.stringify({ round }) });

/** 심긴 씨앗을 다른 것으로 바꾼다. 물을 한 번이라도 줬으면 409가 온다 */
export const pickSeed = (input: { round: number; plant: string }) => request<IGarden>("/api/pet/meet/garden/seed", { method: "PUT", body: JSON.stringify(input) });

/** 오늘의 할 일 세 가지와 몇 번 했는지 */
export const getPetTasks = () => request<ITasks>("/api/pet/tasks");

/** 서버가 다른 요청으로는 모르는 일을 했다고 알린다. 오늘의 할 일이 아니면 지금 상태만 온다 */
export const tellPetTask = (told: TToldTask) => request<ITasks & Partial<ITaskNews>>("/api/pet/tasks", { method: "POST", body: JSON.stringify(told) });

/** 배지마다 지금까지 한 수와 받은 단계. 기록 창의 숫자도 여기서 읽는다 */
export const getPetBadges = () => request<IBadges>("/api/pet/badges");

/** 배지 하나에서 채운 단계를 모두 받는다. badge를 빼면 모든 배지에서 받는다. 받을 게 없으면 409가 온다 */
export const claimPetBadges = (badge = "") => request<IBadges & IBadgeClaim>("/api/pet/badges", { method: "POST", body: JSON.stringify({ badge }) });

/** 둘이 함께 꾸미는 우리 방. 그리기 전에 sanitizeRoom으로 거른다 */
export const getSharedRoom = () => request<unknown>("/api/pet/room");

/** 우리 방에서 바꾼 것만 보내고 바뀐 방을 받는다. 남은 가구가 없으면 409와 함께 이유가 온다 */
export const editSharedRoom = (edit: IRoomEdit) => request<unknown>("/api/pet/room", { method: "POST", body: JSON.stringify(edit) });

/** 방에 놓을 것. home의 furniture에는 좌표를 모르는 예전 화면에 보일 것만 추려 담고, 놓은 가구 전부는 homeItems에 담는다. homeItems가 없으면 서버가 가진 좌표는 그대로 남는다 */
export interface IHomeOrder {
  home: unknown;
  homeItems?: THomeItem[];
}

/** 상대 캐릭터의 방을 꾸민다. 가구는 상대 옷장에 있는 것만 놓을 수 있다 */
export const putPartnerHome = (order: IHomeOrder) =>
  request<{ home: unknown; homeItems?: THomeItems }>("/api/couple/partner-home", { method: "PUT", body: JSON.stringify(order) });

export interface IPetCheckout {
  /** 사고 남은 내 실타래 */
  points: number;
  /** 새로 산 수. 다른 기기에서 먼저 산 것은 세지 않는다 */
  bought: number;
  /** 내가 키우는 상대 캐릭터의 외형에 있는 것 */
  owned: string[];
  /** 상대가 키우는 내 캐릭터의 외형에 있는 것 */
  mineOwned: string[];
  /** 구매하기로 입힌 상대 캐릭터. 보내지 않았으면 없다 */
  character?: unknown;
  /** 구매하기로 꾸민 상대 캐릭터의 방. 보내지 않았으면 없다 */
  home?: unknown;
  /** home과 같이 온다 */
  homeItems?: THomeItems;
}

/**
 * 상점에서 담은 것을 한 번에 산다. 실타래가 모자라거나 하나라도 사지 못하면 아무것도 사지 않는다.
 * 구매하기는 character와 home을 같이 보내 바로 입히고 놓는다. 외형에서 입혀 본 잠긴 색도 이렇게 열면서 입힌다. gift면 상대가 키우는 내 캐릭터의 외형에 넣고 상대에게 선물 팝업과 푸시가 간다
 */
export const checkoutPetItems = (order: { ids: string[]; gift?: boolean; character?: unknown } & Partial<IHomeOrder>) =>
  request<IPetCheckout>("/api/pet/checkout", { method: "POST", body: JSON.stringify(order) });

/** 상대 캐릭터를 돌본다. count는 기다림 없는 돌보기(안아주기, 쓰다듬기, 사랑해)를 연타한 수이고 서버가 30까지 센다. 아직 할 수 없으면 409와 함께 이유가 온다 */
export const carePet = (action: TPetAction, count = 1) =>
  request<IPetState & IWithTask>("/api/pet/care", { method: "POST", body: JSON.stringify({ action, count }) });

/** 상대 캐릭터의 성별을 처음 한 번 고른다. 꾸민 적이 없으면 그 성별의 기본 모습을 입혀서 돌려준다. 게이지는 하루 동안 40 밑으로 내려가지 않는다 */
export const pickPetGender = (gender: TPetGender) =>
  request<{ gender: TPetGender; character: unknown; stats: IPetState["stats"] }>("/api/pet/gender", { method: "POST", body: JSON.stringify({ gender }) });

/** 성별 교환권을 사서 상대 캐릭터의 성별을 to로 바꾼다. 새 성별의 기본 모습으로 갈아입고, 값은 내 실타래에서 빠진다. 이미 to면 409가 온다 */
export const swapPetGender = (to: TPetGender) =>
  request<{ gender: TPetGender; character: unknown; points: number }>("/api/pet/gender/swap", { method: "POST", body: JSON.stringify({ to }) });

/** 이름 변경권을 사서 상대 캐릭터의 이름을 바꾼다. 처음 한 번은 무료이고, renamePrice는 다음에 바꿀 값이다 */
export const renamePet = (name: string) =>
  request<{ name: string; points: number; renamePrice: number }>("/api/pet/name", { method: "POST", body: JSON.stringify({ name }) });

/** 내 지금 기분을 고른다. null이면 지운다. 기분이 바뀌면 상대에게 알림이 간다 */
export const setPetMood = (mood: TPetMood | null) =>
  request<{ mood: IPetMood | null }>("/api/pet/mood", { method: "POST", body: JSON.stringify({ mood: mood ?? "" }) });

/** 상대가 고른 상태에 답한다. 상태마다 같은 답은 한 번만 상대에게 알림이 간다. 그새 상태가 바뀌었으면 409와 함께 이유가 온다 */
export const replyPetMood = (mood: TPetMood, reply: TPetMoodReply) => request<void>("/api/pet/mood-reply", { method: "POST", body: JSON.stringify({ mood, reply }) });

/** 상대에게 내 캐릭터와 놀아 달라고 부른다. 상대에게 알림이 가고, 하루에 한 번이라 이미 불렀거나 살금살금 모드면 409와 함께 이유가 온다 */
export const askPet = () => request<void>("/api/pet/ask", { method: "POST" });

/** 상대가 내 캐릭터를 꾸며 준 것에 고맙다고 한다. 꾸며 준 것마다 한 번만 상대에게 알림이 가고, 살금살금 모드면 409와 함께 이유가 온다 */
export const thankPetMakeover = () => request<void>("/api/pet/thanks", { method: "POST" });

/** 애정 레벨 보상을 받는다. level을 빼면 받을 수 있는 것을 모두 받는다. 받을 게 없으면 409가 온다 */
export const claimPetLevelReward = (level = 0) =>
  request<{ affection: IPetAffection; points: number; claimed: number }>("/api/pet/level-rewards", { method: "POST", body: JSON.stringify({ level }) });

/** 개발 서버에서만 된다. 상대나 내 캐릭터의 게이지 하나를 0으로 내린다 */
export const drainPetGauge = (whose: "partner" | "mine", gauge: keyof IPetState["stats"]) =>
  request<void>("/api/pet/dev/drain", { method: "POST", body: JSON.stringify({ whose, gauge }) });

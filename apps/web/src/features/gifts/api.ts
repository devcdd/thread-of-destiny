import { request } from "@/shared/api/client";
import type { IPetAffection } from "@/features/pet/api";

/** 선물 상점의 한 가지. 가격은 서버가 정한다 */
export interface IGiftItem {
  kind: TGiftKind;
  name: string;
  /** 실타래 수 */
  price: number;
  /** 상점에서 묶어 보여 주는 갈래 이름. 예전 서버는 보내지 않는다 */
  group?: string;
  /** 받은 사람이 쓸 수 없고 선물함에 간직만 하는 선물 */
  keepsake?: boolean;
  /** 받은 사람이 쓰면 쌓이는 애정 경험치. 간직만 하는 선물은 0 */
  xp?: number;
}

/** 웹 그림 파일(assets/gifts/<kind>.svg)과 맞춘다 */
export type TGiftKind =
  | "candy"
  | "lollipop"
  | "cookie"
  | "gummy-bear"
  | "chocolate-bar"
  | "donut"
  | "macaron"
  | "heart-chocolate"
  | "pepero"
  | "cotton-candy"
  | "pudding"
  | "ice-cream"
  | "cupcake"
  | "cake-slice"
  | "strawberry"
  | "cherry"
  | "watermelon"
  | "onigiri"
  | "taiyaki"
  | "coffee"
  | "bubble-tea"
  | "pizza"
  | "burger"
  | "cherry-blossom"
  | "sunflower"
  | "heart-balloon"
  | "love-letter"
  | "gift-box"
  | "clover"
  | "snowman"
  | "mitten"
  | "christmas-tree"
  | "candle"
  | "perfume"
  | "music-box"
  | "ring"
  | "rainbow"
  | "moon"
  | "star";

export interface IGift {
  id: string;
  kind: TGiftKind;
  /** 상점의 이름. 상점에서 뺀 선물이면 "선물" */
  name: string;
  /** 내가 보냈으면 true, 받았으면 false */
  fromMe: boolean;
  createdAt: string;
  /** 주고받은 날(YYYY-MM-DD, 한국 날짜) */
  day: string;
  /** 받은 사람이 열어 본 때. 아직이면 null */
  seenAt: string | null;
  /** 받은 사람이 받은 선물 창에서 "고마워요"를 누른 때 */
  thankedAt?: string | null;
  /** 보낸 사람이 붙인 한마디. 없으면 빈 문자열 */
  note?: string;
  /** 받은 사람이 썼는지. 예전에 실타래로 바꾼 선물도 쓴 것으로 온다. 보낸 사람에게는 늘 false로 온다 */
  used?: boolean;
  /** 받은 사람이 지금 쓰면 쌓이는 애정 경험치. 쓸 수 없으면 0 */
  useXp?: number;
  /** 쓸 수 없고 간직만 하는 선물인지 */
  keepsake?: boolean;
}

export interface IGifts {
  /** 지금 쓸 수 있는 실타래(재화 이름이 실타래이고 API는 points라고 부른다) */
  points: number;
  pointsPerEntry: number;
  /** 기념일에 남긴 글로 받는 실타래 */
  pointsPerFever: number;
  /** 지난 날짜 쓰기 이용권 한 장 값(실타래). 예전 서버는 보내지 않는다 */
  passPrice?: number;
  /** 오늘이 기념일이면 그 이름(예: 300일, 1주년, 도윤 생일) */
  feverToday: string | null;
  catalog: IGiftItem[];
  /** 두 사람이 주고받은 선물. 최근 것부터 100개까지 온다 */
  gifts: IGift[];
  /** 두 사람이 연인 키우기 상점에서 주고받은 선물. 최근 것부터 100개까지 온다. 예전 서버는 보내지 않는다 */
  petGifts?: IPetGiftRecord[];
  /** 연인 키우기 캐릭터의 파츠 조합(그리기 전에 sanitizeCharacter로 거른다). 고르지 않았으면 null이고, 예전 서버는 보내지 않는다 */
  characters?: { mine: unknown; partner: unknown };
}

export const listGifts = () => request<IGifts>("/api/gifts");

/** 실타래로 선물을 사서 상대에게 보낸다. 실타래가 모자라면 409 */
export const sendGift = (kind: TGiftKind, note: string) =>
  request<{ points: number; gift: IGift; delivered: boolean }>("/api/gifts", { method: "POST", body: JSON.stringify({ kind, note }) });

/** 받은 선물을 써서 내가 키우는 상대 캐릭터에 애정 경험치를 쌓는다. 보낸 사람에게는 알리지 않는다 */
export const applyGift = (id: string) => request<{ xp: number; affection: IPetAffection }>(`/api/gifts/${id}/use`, { method: "POST" });

/** 실타래가 늘거나 준 일 하나. 화면에는 pointMoveLabel로 쓴다 */
export interface IPointMove {
  at: string;
  /** 받았으면 양수, 썼으면 음수 */
  amount: number;
  reason: string;
  /** reason이 gift면 선물 이름, item이면 상품 id, 그 밖에는 받은 레벨이나 완주한 수단, 운영자가 적은 사유 */
  detail: string;
  /** 한 번에 같이 받거나 산 것의 수. 1보다 크면 detail은 그 가운데 하나다 */
  count: number;
}

/** 최근 것부터 열 줄 */
export const getPointHistory = () => request<{ moves: IPointMove[] }>("/api/points/history");

/** 실타래로 지난 날짜 쓰기 이용권을 count장 산다 */
export const buyPasses = (count: number) =>
  request<{ points: number; passes: { granted: number; used: number; left: number } }>("/api/passes/buy", {
    method: "POST",
    body: JSON.stringify({ count }),
  });

export interface IReceivedGifts {
  /** 지금 상대에게 받은 선물 가운데 쓰지 않은 것 모두. 최근 것이 앞에 온다 */
  gifts: IGift[];
  /** 쓴 것까지 센 종류별 받은 수. 예전 서버는 보내지 않는다 */
  receivedCounts?: Partial<Record<TGiftKind, number>>;
}

export const getReceivedGifts = () => request<IReceivedGifts>("/api/gifts/received");

/** 관리자가 준 실타래 한 번. 받은 사람에게 팝업으로 알린다 */
export interface IPointGrant {
  id: string;
  amount: number;
  /** 관리자가 적은 사유 */
  note: string;
  createdAt: string;
}

/** 상점에서 선물하기로 받은 연인 키우기 옷이나 가구 하나 */
export interface IPetItemGift {
  id: string;
  /** 상품 id(예: hat:catears) */
  item: string;
  createdAt: string;
}

/** 주고받은 기록에 넣는 연인 키우기 선물 하나 */
export interface IPetGiftRecord extends IPetItemGift {
  /** 내가 보냈으면 true, 받았으면 false */
  fromMe: boolean;
  /** 받은 사람이 열어 본 때. 아직이면 null */
  seenAt: string | null;
  /** 받은 사람이 받은 선물 창에서 "고마워요"를 누른 때 */
  thankedAt: string | null;
}

/** 받았지만 아직 열어 보지 않은 것. 먼저 받은 것이 앞에 온다. 예전 서버는 grants와 petGifts를 보내지 않는다 */
export interface IUnseenGifts {
  gifts: IGift[];
  grants?: IPointGrant[];
  petGifts?: IPetItemGift[];
}

export const getUnseenGifts = () => request<IUnseenGifts>("/api/gifts/unseen");

export interface ISeenGifts {
  giftIds: string[];
  grantIds: string[];
  petGiftIds: string[];
  /** "고마워요"를 눌러 닫았으면 true. 보낸 사람의 받은 소식에 남는다 */
  isThankful: boolean;
}

export const markGiftsSeen = ({ giftIds, grantIds, petGiftIds, isThankful }: ISeenGifts) =>
  request<void>("/api/gifts/seen", { method: "POST", body: JSON.stringify({ ids: giftIds, grantIds, petGiftIds, thanks: isThankful }) });

/** 이번 주 출석. 요일마다 정한 실타래를 하루 한 번 받는다 */
export interface IAttendance {
  /** 이번 주 월요일부터 일요일까지 */
  week: { day: string; label: string; points: number; claimed: boolean; isToday: boolean }[];
  todayPoints: number;
  claimedToday: boolean;
}

export const getAttendance = () => request<IAttendance>("/api/attendance");

/** 오늘 출석 보상을 받는다. 이미 받았으면 409가 온다 */
export const claimAttendance = () => request<{ attendance: IAttendance; claimed: number; points: number }>("/api/attendance", { method: "POST" });

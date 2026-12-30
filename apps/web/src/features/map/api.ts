import type { IPlace, ILatLng } from "@/shared/api/types";
import { request } from "@/shared/api/client";
import type { IBucketLink } from "@/features/bucket/api";
import type { TTravelerId } from "./travel";

/** near를 주면 가게 이름 검색을 그 자리에서 가까운 순으로 한다. 서버는 이 위치를 남기지 않는다 */
export const searchPlaces = (q: string, near?: ILatLng) =>
  request<{ places: IPlace[] }>(
    `/api/location/search?${new URLSearchParams({ q, ...(near && { lat: near.lat.toFixed(4), lng: near.lng.toFixed(4) }) })}`,
  ).then(({ places }) => places);

/** 지도를 길게 누른 자리의 건물 이름이나 주소. 바다 위처럼 주소가 없으면 null이다. 좌표는 누른 자리 그대로 온다 */
export const addressAt = (at: ILatLng) =>
  request<{ place: IPlace | null }>(`/api/location/address?${new URLSearchParams({ lat: at.lat.toFixed(6), lng: at.lng.toFixed(6) })}`).then(({ place }) => place);

/** 지도에서 보낸 것. 출발할 때의 두 사람 위치(from, to) 사이 실 위로 간다 */
export interface IMapTrip {
  id: string;
  traveler: TTravelerId;
  fromMe: boolean;
  from: ILatLng;
  to: ILatLng;
  distanceKm: number;
  startedAt: string;
  arrivesAt: string;
  /** 마주 오던 것과 만나 멈추는 때들. 만날 때마다 거기서 meetPauseSeconds만큼 머물고, 다시 갈 때 밀린 길을 meetBoostSeconds 안에 따라잡는다. 예전 서버는 보내지 않는다 */
  pauses?: string[];
  /** 내가 보낸 것이면 완주했을 때 받을 실타래. 오늘 이 수단으로 이미 받았거나 상대가 보낸 것이면 0이다 */
  reward: number;
  /** 실을 따라 지나는 시/군/구. 예전 서버는 보내지 않고, 출발할 때 구하지 못했으면 비어 있다 */
  regions?: ITripRegion[];
}

/** 실을 따라 간 몫이 from(0~1)부터 다음 구간 전까지 지나는 시/군/구. name이 비면 바다 위나 해외다 */
export interface ITripRegion {
  from: number;
  name: string;
}

export interface IMapState {
  /** 서버의 지금. 기기 시계와 차이를 맞춰 두 사람 화면에서 마커가 같은 자리에 있게 한다 */
  now: string;
  trips: IMapTrip[];
  /** 두 사람이 보낸 것이 가는 중에 실 위에서 만나는 때와 자리 */
  meeting: { id: string; metAt: string; at: ILatLng } | null;
  /** 지금 거리로 수단마다 완주하면 받을 실타래. 두 사람 위치가 없으면 비어 있다 */
  rewards: { traveler: TTravelerId; points: number; rewardedToday: boolean }[];
  /** 만났을 때 두 사람이 하루 한 번 받는 실타래 */
  meetPoints: number;
  /** 만남 보상을 하루에 받을 수 있는 횟수. 예전 서버는 보내지 않는다 */
  meetRewardsPerDay?: number;
  /** 만나서 머무는 시간(초). 예전 서버는 보내지 않는다 */
  meetPauseSeconds?: number;
  /** 다시 갈 때 머문 시간만큼 밀린 길을 부스터로 따라잡는 시간(초). 예전 서버는 보내지 않는다 */
  meetBoostSeconds?: number;
  /** 두 사람이 꽂은 깃발. 꽂은 순서이고 뽑아 둔 것(hidden)도 들어 있다. 예전 서버는 보내지 않는다 */
  flags?: IMapFlag[];
  /** 내가 깃발을 새로 꽂을 때 따지는 두 사람의 깃발 수 한도. 한도가 없으면 0이고 예전 서버는 보내지 않는다 */
  flagsMax?: number;
  /** 색을 따로 고르지 않은 깃발을 칠할 규칙별 색. 고르지 않은 규칙은 빈 문자열이고 예전 서버는 보내지 않는다 */
  flagColors?: IFlagColors;
  /** 상대가 위치 공유를 켜 둔 동안의 기기 위치. 공유하지 않으면 null이다. 켠 동안에는 변경 스트림으로 바로 바뀐다(changes.ts) */
  partnerLive?: ILiveLocation | null;
}

/** 깃발 색을 정하는 규칙. 내가 꽂은 깃발, 상대가 꽂은 깃발, 갔던 곳, 여러 번 간 곳이다 */
export type TFlagColorRule = "mine" | "partner" | "visited" | "revisited";

export type IFlagColors = Record<TFlagColorRule, string>;

/** 지도에 꽂은 깃발. 주소 검색에서 고른 곳이고 두 사람이 같이 본다 */
export interface IMapFlag {
  id: string;
  /** 검색 결과의 이름이거나 꽂은 사람이 고쳐 쓴 이름 */
  name: string;
  /** 검색 결과의 주소. 없으면 빈 문자열 */
  address: string;
  lat: number;
  lng: number;
  /** 내가 꽂은 것인지 */
  mine: boolean;
  /** 꽂은 시각. 뽑았다가 다시 꽂아도 처음 꽂은 시각이고 예전 서버는 보내지 않는다 */
  createdAt?: string;
  /** 깃발을 눌러 고른 색(#rrggbb). 고르지 않았으면 빈 문자열이고 깃발 색 규칙(flagColors)대로 그린다. 예전 서버는 보내지 않는다 */
  color?: string;
  /** 두 사람이 남긴 메모. 없으면 빈 문자열이고 예전 서버는 보내지 않는다 */
  memo?: string;
  /** 깃발에 단 표시. FLAG_MARKS 순서이고 예전 서버는 보내지 않는다 */
  marks?: TFlagMark[];
  /** 이 깃발을 갈 곳으로 고른 버킷리스트. 담은 순서이고 예전 서버는 보내지 않는다 */
  buckets?: IBucketLink[];
  /** 지도에서 뽑은 깃발. 지도에는 띄우지 않고, 다시 꽂거나 지울 때까지 뽑아 둔 곳에 남는다 */
  hidden?: boolean;
}

/** 지도에 띄울 깃발. 뽑아서 숨긴 깃발은 뺀다 */
export const shownFlags = (flags: readonly IMapFlag[] | undefined) => flags?.filter(flag => !flag.hidden) ?? [];

/** 깃발에 다는 표시. 서버 map_flags.go의 flagMarkOrder와 같은 순서다 */
export const FLAG_MARKS = ["visited", "star", "heart"] as const;

export type TFlagMark = (typeof FLAG_MARKS)[number];

export const getMap = () => request<IMapState>("/api/map");

export type TWeatherKind = "clear" | "partly" | "cloudy" | "rain" | "snow";

/** 등록 위치의 지금 날씨. 서버 weather.go의 weather와 같다 */
export interface IWeather {
  kind: TWeatherKind;
  tempC: number;
  /** 해가 진 뒤인지 */
  night: boolean;
  /** 해가 뜨고 지는 무렵인지. 밤이면 아니다 */
  golden?: boolean;
}

/** 위치가 없거나 해외이거나 기상청에서 받지 못하면 null이다 */
export interface ICoupleWeather {
  mine: IWeather | null;
  partner: IWeather | null;
}

/** mineLive면 내 날씨를 서버에 올린 공유 위치로 본다. 상대가 공유 중이면 상대 날씨는 늘 공유 위치로 본다 */
export const getWeather = (mineLive: boolean) => request<ICoupleWeather>(`/api/map/weather${mineLive ? "?mine=live" : ""}`);

/** 위치를 아직 등록하지 않은 상대에게 등록해 달라고 알린다. 하루에 한 번만 되고, 살금살금 모드면 409가 온다 */
export const askPartnerLocation = () => request<void>("/api/map/ask-location", { method: "POST" });

/** 고른 수단을 상대에게 보낸다. 가는 중인 것이 있으면 끝내고 새로 보낸다. 도착한 것을 아직 누르지 않았으면 409가 온다 */
export const startTrip = (traveler: TTravelerId) =>
  request<IMapState>("/api/map/trips", { method: "POST", body: JSON.stringify({ traveler }) });

/**
 * 주소 검색에서 고른 곳에 깃발을 꽂는다. 커플마다 50개까지이고 넘으면 409가 온다. 슈퍼 프리미엄이 꽂을 때는 한도가 없다.
 * marks는 꽂으면서 다는 표시다. quiet면 상대에게 깃발 알림을 보내지 않는다. 먹도감이나 일정만 붙은 자리를 고치다 저절로 꽂는 깃발에 쓴다
 */
export type TPlantFlag = Pick<IMapFlag, "name" | "address" | "lat" | "lng"> & { color: string; memo: string; marks?: TFlagMark[]; quiet?: boolean };

/** 깃발을 꽂은 답. flagId는 꽂았거나 다시 띄운 깃발이고 예전 서버는 보내지 않는다 */
export type TPlantedFlag = IMapState & { flagId?: string };

/** 깃발을 꽂는다. color가 비었으면 깃발 색 규칙을 따른다. 뽑아 둔 깃발 자리면 서버가 새로 꽂지 않고 그 깃발을 다시 띄운다 */
export const plantFlag = (flag: TPlantFlag) =>
  request<TPlantedFlag>("/api/map/flags", { method: "POST", body: JSON.stringify(flag) });

/** 깃발 색 규칙 하나의 색을 바꾼다. 빈 문자열이면 기본 색으로 되돌린다. 두 사람 지도에 같이 바뀐다 */
export const setFlagRuleColor = (rule: TFlagColorRule, color: string) =>
  request<IMapState>("/api/map/flag-colors", { method: "PUT", body: JSON.stringify({ rule, color }) });

/** 깃발 색을 바꾼다. 빈 문자열이면 깃발 색 규칙을 따르게 되돌린다. 상대가 꽂은 것도 바꿀 수 있다 */
export const setFlagColor = (id: string, color: string) =>
  request<IMapState>(`/api/map/flags/${id}/color`, { method: "PUT", body: JSON.stringify({ color }) });

/** 깃발 메모를 고친다. 빈 문자열이면 지운다. 상대가 꽂은 것도 고칠 수 있다 */
export const setFlagMemo = (id: string, memo: string) =>
  request<IMapState>(`/api/map/flags/${id}/memo`, { method: "PUT", body: JSON.stringify({ memo }) });

/** 깃발에 단 표시를 통째로 바꾼다. 빈 배열이면 모두 뗀다. 상대가 꽂은 것도 바꿀 수 있다 */
export const setFlagMarks = (id: string, marks: TFlagMark[]) =>
  request<IMapState>(`/api/map/flags/${id}/marks`, { method: "PUT", body: JSON.stringify({ marks }) });

/** 깃발 이름을 고친다. 상대가 꽂은 것도 고칠 수 있다 */
export const renameFlag = (id: string, name: string) =>
  request<IMapState>(`/api/map/flags/${id}/name`, { method: "PUT", body: JSON.stringify({ name }) });

/** 깃발을 뽑는다. 상대가 꽂은 것도 뽑을 수 있다 */
export const removeFlag = (id: string) => request<IMapState>(`/api/map/flags/${id}`, { method: "DELETE" });

/** 한 자리를 뽑거나 다시 꽂을 때 보내는 것들의 id */
export interface IPlaceIds {
  flagId?: string;
  foodIds: string[];
  playIds: string[];
  schedulePlaceIds: string[];
}

/** 지도의 한 자리를 뽑는다. 깃발과 먹도감 음식, 놀도감 작품, 일정 장소를 지우지 않고 지도에서만 빼서, 뽑아 둔 곳이나 각 편집 창에서 다시 꽂을 수 있다 */
export const pullPlace = (input: IPlaceIds) =>
  request<IMapState>("/api/map/pull", { method: "POST", body: JSON.stringify(input) });

/** 뽑아 둔 깃발을 다시 꽂는다. 깃발이 꽉 찼으면 409가 온다 */
export const showFlag = (id: string) => request<void>(`/api/map/flags/${id}/shown`, { method: "PUT" });

/** 뽑아 둔 깃발을 이름과 메모까지 지운다. 되돌릴 수 없고, 버킷리스트의 갈 곳이면 409가 온다 */
export const deletePulledFlag = (id: string) => request<IMapState>(`/api/map/flags/${id}/pulled`, { method: "DELETE" });

export interface ILiveLocation extends ILatLng {
  /** 바라보는 방향(북쪽에서 시계 방향 도). 모르면 null이다 */
  heading: number | null;
  /** 서버가 받은 때(ISO) */
  at: string;
}

/** 내 지금 위치를 상대 지도에 보여 준다. 공유를 켠 동안 위치가 바뀌거나 1분이 지날 때마다 보낸다 */
/** start는 공유를 켠 뒤 처음 보낼 때 붙인다. 같은 사람이 다른 기기에서 켜 둔 공유를 이 화면이 가져간다. 다른 기기가 가져갔으면 409로 실패한다 */
export const shareLive = (at: ILatLng & { heading?: number }, start: boolean) =>
  request<void>("/api/map/live", { method: "PUT", body: JSON.stringify({ lat: at.lat, lng: at.lng, heading: at.heading ?? null, start }) });

/** 위치 공유를 멈춘다. 서버도 2분 넘게 새 위치가 없으면 지운다 */
export const stopLive = () => request<void>("/api/map/live", { method: "DELETE" });

/** 도착한 내 것을 눌러 완주를 확인한다. reward는 이번에 받은 실타래이고 오늘 그 수단으로 이미 받았으면 0이다 */
export const claimTrip = (id: string) => request<{ reward: number; points: number; map: IMapState }>(`/api/map/trips/${id}/claim`, { method: "POST" });

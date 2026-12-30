import type { ILatLng, IUser } from "@/shared/api/types";
import type { IMapState, IMapTrip } from "./api";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { formatTravelTime, ratioBetween, regionAt, TRAVELERS, tripPaceAt, tripRatio, type IMeetPace } from "./travel";

// 지도 화면의 카카오 JavaScript 지도(MapPage)와 앱의 네이티브 지도(NativeMapLayer)가 같이 쓰는 계산이다.

export type TWho = "mine" | "partner";

export interface IPin {
  who: TWho;
  user: IUser;
  color: string;
  lat: number;
  lng: number;
  /** 주면 프로필 사진 대신 연인 키우기 캐릭터로 그린다 */
  character?: ICharacterSpec;
  /** 캐릭터를 구운 그림 주소. 없으면 character를 선으로 그린다 */
  portrait?: string;
  /** 캐릭터 위로 내리는 비나 눈. 캐릭터로 그릴 때만 쓴다 */
  falling?: "rain" | "snow";
  /** 사진이나 캐릭터 대신 그 사람 색 지붕을 얹은 집으로 그린다. 기기 위치를 쓰는 동안 등록한 곳을 작게 보여 줄 때 쓴다 */
  isHome?: boolean;
}

/** 지도 위의 한 곳. 좌표이거나, 두 사람을 이은 실을 따라 ratio(0~1)만큼 간 곳이다. 실 위의 자리는 지도마다 실을 긋는 평면이 달라서 그리는 쪽이 푼다 */
export type TMapSpot = ILatLng | { from: ILatLng; to: ILatLng; ratio: number };

export type TMeeting = IMapState["meeting"];

type TTripPath = Pick<IMapTrip, "startedAt" | "arrivesAt" | "pauses" | "from" | "to">;

export const travelerOf = (trip: Pick<IMapTrip, "traveler">) => TRAVELERS.find(t => t.id === trip.traveler);

export interface ITripFrame {
  ratio: number;
  /** 지금 지나는 시/군/구. 서버가 아직 채우지 않았으면 없다 */
  region: string | undefined;
  /** 상대 쪽 것이 실 위에서 이것보다 앞에 있는지. 상대 쪽 것이 없으면 undefined다 */
  isOtherAhead: boolean | undefined;
  arrived: boolean;
  /** 화면에 보이는 남은 시간 글자 */
  remainingText: string;
  isPaused: boolean;
  isBoosting: boolean;
  /** 빠르기가 바뀌는 때(ms). 멈추거나 부스터를 쓰기 시작하는 때를 놓치지 않게 이때 다시 계산한다 */
  until: number;
}

/** 서버 시계로 now(ms)일 때 실 위를 가는 것의 모습 */
export const tripFrame = (
  trip: TTripPath,
  regions: IMapTrip["regions"],
  other: TTripPath | undefined,
  pace: IMeetPace,
  now: number,
  meeting: Pick<NonNullable<TMeeting>, "metAt" | "at"> | null | undefined,
): ITripFrame => {
  const arrivesMs = Date.parse(trip.arrivesAt);
  const ratio = tripRatio(trip, pace, now, meeting);
  let isOtherAhead: boolean | undefined;
  if (other) {
    const r = tripRatio(other, pace, now, meeting);
    const spot = { lat: other.from.lat + (other.to.lat - other.from.lat) * r, lng: other.from.lng + (other.to.lng - other.from.lng) * r };
    isOtherAhead = ratioBetween(trip.from, trip.to, spot) > ratio;
  }
  const { rate, until } = tripPaceAt(trip, pace, now);
  return {
    ratio,
    region: regionAt(regions, ratio),
    isOtherAhead,
    arrived: now >= arrivesMs,
    remainingText: formatTravelTime(Math.max(0, (arrivesMs - now) / 1000)),
    isPaused: rate === 0,
    isBoosting: rate > 1 && now < arrivesMs,
    until,
  };
};

export interface ITripLabel {
  /** 보낸 사람 색으로 칠하는 수단 이름 */
  name: string;
  /** 이름 뒤에 본문 색으로 잇는 글자 */
  suffix: string;
  /** 지나는 곳을 알면 남은 시간과 함께 둘째 줄에 쓴다 */
  caption?: string;
  /** 내 것이 도착해서 눌러 완주를 확인할 차례. 실 색 바탕에 흰 글씨로 그린다 */
  claim?: boolean;
}

/** 실 위를 가는 것의 머리 위 이름표. 누가 보낸 것인지는 이름 색으로 알 수 있어서 수단 이름만 쓴다 */
export const tripLabel = (fromMe: boolean, travelerName: string, frame: ITripFrame): ITripLabel => {
  const left = `${frame.remainingText} 남음`;
  if (frame.arrived) return fromMe ? { name: "", suffix: "도착! 눌러서 완주 확인", claim: true } : { name: travelerName, suffix: " 도착!" };
  // 지나는 곳을 알면 남은 시간을 그 옆으로 내린다.
  if (frame.region) return { name: travelerName, suffix: "", caption: `${frame.region} · ${left}` };
  return { name: travelerName, suffix: ` · ${left}` };
};

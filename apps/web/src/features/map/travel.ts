import { josa } from "@/shared/lib/josa";
import { storage } from "@/shared/lib/storage";
export type TTravelerId = "turtle" | "rabbit" | "bolt" | "pigeon" | "eagle" | "train" | "plane" | "rocket" | "light";

export interface ITraveler {
  id: TTravelerId;
  name: string;
  /** 시속(km/h) */
  kmh: number;
}

// 빠르기는 서버 server/internal/geo/map_trips.go의 travelerSpecs와 같아야 목록에 보이는 시간과 실제로 가는 시간이 맞는다.
// 거북이는 육지 거북이 걷는 빠르기, 토끼는 산토끼가 가장 빨리 달릴 때, 볼트는 100m 세계 기록 9.58초의 평균 빠르기다.
// 비둘기는 경주 비둘기가 먼 길을 날 때의 평균 빠르기, 독수리는 흰머리수리가 먹이를 보고 내리꽂을 때의 빠르기다.
// 로켓은 2026년 9월 처음 궤도에 오른 스타십 14번째 시험 비행의 고도(약 275km)에서 궤도를 도는 빠르기다.
export const TRAVELERS: ITraveler[] = [
  { id: "turtle", name: "거북이", kmh: 0.3 },
  { id: "bolt", name: "우사인 볼트", kmh: 37.6 },
  { id: "rabbit", name: "토끼", kmh: 56 },
  { id: "pigeon", name: "비둘기", kmh: 80 },
  { id: "train", name: "기차", kmh: 100 },
  { id: "eagle", name: "독수리", kmh: 160 },
  { id: "plane", name: "비행기", kmh: 900 },
  { id: "rocket", name: "로켓", kmh: 27_900 },
  { id: "light", name: "빛", kmh: 299_792.458 * 3600 },
];

/** 목록에 붙이는 빠르기. 빛처럼 시속으로 쓰면 너무 긴 것은 초속 만 km로 줄인다(시속 0.3km, 시속 27,900km, 초속 30만km) */
export const formatSpeed = (kmh: number) =>
  kmh >= 1_000_000 ? `초속 ${Math.round(kmh / 3600 / 10_000).toLocaleString("ko-KR")}만km` : `시속 ${kmh.toLocaleString("ko-KR")}km`;

export const travelSeconds = (km: number, kmh: number) => (km / kmh) * 3600;

const unit = (value: number, name: string) => (value > 0 ? `${value.toLocaleString("ko-KR")}${name}` : "");
const join = (...parts: string[]) => parts.filter(Boolean).join(" ");

/** 걸리는 시간을 큰 단위 두 개까지만 읽기 쉽게 쓴다(0.0011초, 12.5초, 21분 46초, 3시간 16분, 45일 9시간) */
export function formatTravelTime(seconds: number): string {
  if (seconds < 1) return `${Number(seconds.toPrecision(2)).toLocaleString("ko-KR", { maximumSignificantDigits: 2 })}초`;
  if (seconds < 60) return `${(Math.round(seconds * 10) / 10).toLocaleString("ko-KR")}초`;
  const total = Math.round(seconds);
  if (total < 3600) return join(unit(Math.floor(total / 60), "분"), unit(total % 60, "초"));
  const minutes = Math.round(seconds / 60);
  if (minutes < 24 * 60) return join(unit(Math.floor(minutes / 60), "시간"), unit(minutes % 60, "분"));
  const hours = Math.round(seconds / 3600);
  return join(unit(Math.floor(hours / 24), "일"), unit(hours % 24, "시간"));
}

interface ITripTiming {
  startedAt: string;
  arrivesAt: string;
  /** 만나서 멈추기 시작한 때들. 예전 서버는 보내지 않는다 */
  pauses?: string[];
}

const pauseStarts = (trip: ITripTiming) => (trip.pauses ?? []).map(at => Date.parse(at)).sort((a, b) => a - b);

/** 만나면 pauseMs만큼 머물고, 다시 갈 때 그만큼 밀린 길을 boostMs 안에 부스터로 따라잡는다. 서버의 meetPauseSeconds와 meetBoostSeconds다 */
export interface IMeetPace {
  pauseMs: number;
  /** 0이면 부스터 없이 머문 만큼 늦게 닿는다. 예전 서버가 그렇다 */
  boostMs: number;
}

/** from(ms)부터 다음 구간이 시작할 때까지 평소 빠르기의 rate배로 간다. 멈춘 동안은 0이고 부스터를 쓰는 동안은 1보다 크다 */
interface ITripLeg {
  from: number;
  rate: number;
}

// 서버 server/internal/geo/map_trips.go의 TripPath.Legs와 똑같이 끊어야 두 사람 화면과 서버가 같은 자리를 본다.
// 멈춘 동안 또 만나면 마지막에 만난 때부터 다시 세고, 부스터를 쓰다가 또 만나면 못 따라잡은 길을 다음 부스터로 넘긴다.
const legsOf = (trip: ITripTiming, pace: IMeetPace): ITripLeg[] => {
  const boostRate = pace.pauseMs > 0 && pace.boostMs > 0 ? pace.pauseMs / pace.boostMs : 1;
  const startedAt = Date.parse(trip.startedAt);
  const starts = pauseStarts(trip);
  const legs: ITripLeg[] = [{ from: startedAt, rate: 1 }];
  let owed = 0;
  let boostFrom = 0;
  for (let i = 0; i < starts.length; ) {
    const start = Math.max(starts[i]!, startedAt);
    let end = starts[i]! + pace.pauseMs;
    for (i += 1; i < starts.length && starts[i]! <= end; i += 1) end = starts[i]! + pace.pauseMs;
    if (legs.length > 1 && legs.at(-1)!.from > start) {
      legs.pop();
      owed -= (start - boostFrom) * boostRate;
    } else {
      owed = 0;
    }
    owed += end - start;
    boostFrom = end;
    legs.push({ from: start, rate: 0 }, { from: end, rate: boostRate }, { from: end + owed / boostRate, rate: 1 });
  }
  return legs;
};

/** t(ms)까지 간 길을 평소 빠르기로 가는 ms로 센 것 */
const goneAt = (legs: ITripLeg[], t: number) =>
  legs.reduce((gone, leg, index) => gone + Math.max(0, Math.min(t, legs[index + 1]?.from ?? Infinity) - leg.from) * leg.rate, 0);

/** 쉬지 않고 평소 빠르기로 갈 때 걸리는 ms */
export const tripMovingMs = (trip: ITripTiming, pace: IMeetPace) => goneAt(legsOf(trip, pace), Date.parse(trip.arrivesAt));

/** 서버 시계로 now(ms)일 때 평소의 몇 배로 가는지(rate)와 그 빠르기가 바뀌는 때(until). 만나서 멈췄으면 0, 부스터를 쓰면 1보다 크다 */
export const tripPaceAt = (trip: ITripTiming, pace: IMeetPace, now: number) => {
  const legs = legsOf(trip, pace);
  const index = legs.findLastIndex(leg => leg.from <= now);
  return { rate: legs[index]?.rate ?? 1, until: legs[index + 1]?.from ?? Infinity };
};

// 서버 server/internal/geo/map_trips.go의 arrivalNoticeAfter와 같다. 이보다 빨리 닿는 것은 서버가 도착을 알리지 않는다.
const ARRIVAL_NOTICE_AFTER_SECONDS = 10;

/** 보낸 직후에 띄우는 안내. 바로 닿는 것은 지도에 곧장 완주 확인이 떠서 안내하지 않는다 */
export const departureText = ({ startedAt, arrivesAt }: ITripTiming) => {
  const seconds = (Date.parse(arrivesAt) - Date.parse(startedAt)) / 1000;
  return seconds < ARRIVAL_NOTICE_AFTER_SECONDS ? undefined : `${formatTravelTime(seconds)} 뒤에 도착해요. 도착하면 알려 줄게요`;
};

/** 만나서 멈춘 동안인지 */
export const isTripPaused = (trip: ITripTiming, pace: IMeetPace, now: number) => tripPaceAt(trip, pace, now).rate === 0;

/** 서버 시계로 now(ms)일 때 실을 따라 간 몫(0~1). 만나서 멈춘 동안은 그 자리에 머물고, 다시 갈 때 부스터로 따라잡는다 */
export const tripProgress = (trip: ITripTiming, pace: IMeetPace, now: number) => {
  const legs = legsOf(trip, pace);
  const moving = goneAt(legs, Date.parse(trip.arrivesAt));
  if (moving <= 0) return 1;
  return Math.min(1, Math.max(0, goneAt(legs, now) / moving));
};

interface IPoint {
  lat: number;
  lng: number;
}

/** from에서 to로 곧게 이은 선에서 point가 놓인 몫(0~1) */
export const ratioBetween = (from: IPoint, to: IPoint, point: IPoint) => {
  const lat = to.lat - from.lat;
  const lng = to.lng - from.lng;
  const length = lat * lat + lng * lng;
  if (length === 0) return 0;
  return Math.min(1, Math.max(0, ((point.lat - from.lat) * lat + (point.lng - from.lng) * lng) / length));
};

interface IMeetingSpot {
  metAt: string;
  at: IPoint;
}

/** trip이 meeting에서 멈추는지. 만나는 둘은 pauses에 만나는 때를 똑같이 갖는다 */
export const meetsAt = (trip: ITripTiming, meeting: IMeetingSpot) => pauseStarts(trip).includes(Date.parse(meeting.metAt));

/**
 * 서버 시계로 now(ms)일 때 실을 따라 간 몫(0~1). 만나서 멈춘 동안은 지난 시간으로 세지 않고 서버가 적어 둔 만난 자리에서 되짚는다.
 * 빛은 1ms도 안 돼서 만나는데 화면은 ms까지만 알아서, 시간으로 세면 출발지나 도착지가 나온다
 */
export const tripRatio = (trip: ITripTiming & { from: IPoint; to: IPoint }, pace: IMeetPace, now: number, meeting?: IMeetingSpot | null) => {
  if (meeting && meetsAt(trip, meeting)) {
    const metAt = Date.parse(meeting.metAt);
    // 서버는 만난 자리를 출발지와 도착지 사이를 위도와 경도로 고르게 나눠 적는다.
    if (now >= metAt && now < metAt + pace.pauseMs) return ratioBetween(trip.from, trip.to, meeting.at);
  }
  return tripProgress(trip, pace, now);
};

/** 실을 따라 간 몫이 ratio일 때 지나는 시/군/구. 모르는 곳이거나 구간이 없으면 undefined다 */
export const regionAt = (regions: readonly { from: number; name: string }[] | undefined, ratio: number) =>
  regions?.findLast(region => region.from <= ratio)?.name || undefined;

/**
 * 이름표를 띄울 화면 방향(단위 벡터, 아래가 +y). 실 위에서 상대가 보낸 것이 앞에 있으면 뒤쪽으로, 지나쳤으면 앞쪽으로 띄워서 둘이 가까워져도 이름표가 겹치지 않는다.
 * 지도는 메르카토르라 위도 1도가 경도 1도보다 1/cos(위도)배 길게 그려진다
 */
export const labelAway = (from: IPoint, to: IPoint, ratio: number, otherRatio: number) => {
  const x = to.lng - from.lng;
  const y = -(to.lat - from.lat) / Math.cos((((from.lat + to.lat) / 2) * Math.PI) / 180);
  const length = Math.hypot(x, y);
  if (length === 0) return { x: 0, y: -1 };
  const sign = otherRatio > ratio ? -1 : 1;
  return { x: (sign * x) / length, y: (sign * y) / length };
};

const seenTripKey = (userId: string) => `tod.mapSeenTrip.${userId}`;

/** 상대가 보낸 것을 지도에서 봤다고 기기에 남긴다. 이것저것 탭의 지도 보기 버튼이 빨간 점을 끈다 */
export const markTripSeen = (userId: string, tripId: string) => storage.set(seenTripKey(userId), tripId);

const seenTripOf = (userId: string) => storage.get(seenTripKey(userId));

/** 상대가 보낸 것이 아직 가는 중이고 내가 지도에서 보지 않았는지 */
export const isPartnerTripUnseen = (
  trips: { id: string; fromMe: boolean; arrivesAt: string }[],
  nowMs: number,
  seenTripId: string | null,
) => trips.some(trip => !trip.fromMe && Date.parse(trip.arrivesAt) > nowMs && trip.id !== seenTripId);

export const hasUnseenPartnerTrip = (userId: string, trips: { id: string; fromMe: boolean; arrivesAt: string }[], nowMs = Date.now()) =>
  isPartnerTripUnseen(trips, nowMs, seenTripOf(userId));

/** 운명의 실을 꺼 둔 동안 지도에 안 그려서 놓치는 것. arrived는 내 것이 도착해 완주 확인을 기다리는 것이고, coming은 상대 것이 가는 중인 것이다 */
export type THiddenTravel = "arrived" | "coming";

/** 눌러야 끝나는 내 완주 확인을 상대 것이 오는 중인 것보다 먼저 알린다 */
export const hiddenTravelOf = (trips: readonly { fromMe: boolean; arrivesAt: string }[], nowMs: number): THiddenTravel | undefined => {
  if (trips.some(trip => trip.fromMe && Date.parse(trip.arrivesAt) <= nowMs)) return "arrived";
  return trips.some(trip => !trip.fromMe && Date.parse(trip.arrivesAt) > nowMs) ? "coming" : undefined;
};

/** "로켓과 빛"처럼 이름들을 과/와로 잇는다 */
const joinNames = (names: readonly string[]) =>
  names.length < 2 ? (names[0] ?? "") : `${josa(names.slice(0, -1).join(", "), "과", "와")} ${names.at(-1)}`;

/** 찾아가기 도움말의 완주 보상 규칙. 서버는 수단마다 하루 한 번만 완주 보상을 주고, 보상이 0인 수단(로켓, 빛)은 완주해도 주지 않는다 */
export const rewardRuleText = (rewards: readonly { traveler: TTravelerId; points: number }[] | undefined) => {
  const rewardless = TRAVELERS.filter(traveler => rewards?.find(reward => reward.traveler === traveler.id)?.points === 0).map(traveler => traveler.name);
  const base = "완주 보상은 수단마다 하루에 한 번 받아요.";
  return rewardless.length > 0 ? `${base} ${josa(joinNames(rewardless), "은", "는")} 완주 보상이 없어요.` : base;
};

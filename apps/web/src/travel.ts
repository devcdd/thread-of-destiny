export type TTravelerId = "turtle" | "rabbit" | "bolt" | "train" | "plane" | "rocket" | "light";

export interface ITraveler {
  id: TTravelerId;
  name: string;
  /** 시속(km/h) */
  kmh: number;
}

// 빠르기는 서버 server/map_trips.go의 travelerSpecs와 같아야 목록에 보이는 시간과 실제로 가는 시간이 맞는다.
// 거북이는 육지 거북이 걷는 빠르기, 토끼는 산토끼가 가장 빨리 달릴 때, 볼트는 100m 세계 기록 9.58초의 평균 빠르기다.
// 로켓은 2026년 9월 처음 궤도에 오른 스타십 14번째 시험 비행의 고도(약 275km)에서 궤도를 도는 빠르기다.
export const TRAVELERS: ITraveler[] = [
  { id: "turtle", name: "거북이", kmh: 0.3 },
  { id: "rabbit", name: "토끼", kmh: 56 },
  { id: "bolt", name: "우사인 볼트", kmh: 37.6 },
  { id: "train", name: "기차", kmh: 100 },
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

/** from부터 to까지 가운데 멈춰 있던 ms. 멈춘 동안 또 만나 겹친 시간은 한 번만 센다 */
const pausedBetween = (starts: number[], pauseMs: number, from: number, to: number) => {
  let total = 0;
  let covered = from;
  for (const start of starts) {
    const begin = Math.max(start, covered);
    const end = Math.min(start + pauseMs, to);
    if (end > begin) {
      total += end - begin;
      covered = end;
    }
  }
  return total;
};

/** 멈춘 시간을 뺀, 실제로 가는 데 걸리는 ms. pauseMs는 서버의 meetPauseSeconds다 */
export const tripMovingMs = (trip: ITripTiming, pauseMs: number) => {
  const startedAt = Date.parse(trip.startedAt);
  const arrivesAt = Date.parse(trip.arrivesAt);
  return arrivesAt - startedAt - pausedBetween(pauseStarts(trip), pauseMs, startedAt, arrivesAt);
};

/** 만나서 멈춘 동안인지 */
export const isTripPaused = (trip: ITripTiming, pauseMs: number, now: number) => pauseStarts(trip).some(start => now >= start && now < start + pauseMs);

/** 서버 시계로 now(ms)일 때 실을 따라 간 몫(0~1). 만나서 멈춘 동안은 그 자리에 머물고, 도착은 그만큼 늦다 */
export const tripProgress = (trip: ITripTiming, pauseMs: number, now: number) => {
  const moving = tripMovingMs(trip, pauseMs);
  if (moving <= 0) return 1;
  const startedAt = Date.parse(trip.startedAt);
  const moved = now - startedAt - pausedBetween(pauseStarts(trip), pauseMs, startedAt, now);
  return Math.min(1, Math.max(0, moved / moving));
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
export const tripRatio = (trip: ITripTiming & { from: IPoint; to: IPoint }, pauseMs: number, now: number, meeting?: IMeetingSpot | null) => {
  if (meeting && meetsAt(trip, meeting)) {
    const metAt = Date.parse(meeting.metAt);
    // 서버는 만난 자리를 출발지와 도착지 사이를 위도와 경도로 고르게 나눠 적는다.
    if (now >= metAt && now < metAt + pauseMs) return ratioBetween(trip.from, trip.to, meeting.at);
  }
  return tripProgress(trip, pauseMs, now);
};

const seenTripKey = (userId: string) => `tod.mapSeenTrip.${userId}`;

/** 상대가 보낸 것을 지도에서 봤다고 기기에 남긴다. 이것저것 탭의 지도 보기 버튼이 빨간 점을 끈다 */
export const markTripSeen = (userId: string, tripId: string) => {
  try {
    localStorage.setItem(seenTripKey(userId), tripId);
  } catch {
    // 저장소가 막힌 브라우저에서는 점이 남아 있을 뿐이다.
  }
};

const seenTripOf = (userId: string) => {
  try {
    return localStorage.getItem(seenTripKey(userId));
  } catch {
    return null;
  }
};

/** 상대가 보낸 것이 아직 가는 중이고 내가 지도에서 보지 않았는지 */
export const isPartnerTripUnseen = (
  trips: { id: string; fromMe: boolean; arrivesAt: string }[],
  nowMs: number,
  seenTripId: string | null,
) => trips.some(trip => !trip.fromMe && Date.parse(trip.arrivesAt) > nowMs && trip.id !== seenTripId);

export const hasUnseenPartnerTrip = (userId: string, trips: { id: string; fromMe: boolean; arrivesAt: string }[], nowMs = Date.now()) =>
  isPartnerTripUnseen(trips, nowMs, seenTripOf(userId));

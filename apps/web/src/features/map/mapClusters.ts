import type { ILatLng } from "@/shared/api/types";
import { metersBetween, type IMapPlace } from "./mapPlaces";

// 앱 지도는 확대 단계를 거꾸로 센다. 앱의 16이 카카오 JavaScript 지도의 4다.
export const webLevelOfNative = (zoom: number) => 20 - zoom;

export const nativeLevelOfWeb = (level: number) => 20 - level;

// 마커 동그라미(34px)가 많이 겹치기 전에 묶는다.
const CLUSTER_PX = 40;

// 이 단계(축척 50m쯤)까지 확대하면 고르지 않은 마커에도 이름을 띄운다. 이보다 멀면 이름표끼리 겹친다.
export const LABEL_LEVEL = 3;

// 카카오 JavaScript 지도에서 가장 가까이 본 확대 단계
const CLOSEST_MAP_LEVEL = 1;

// 이 단계(축척 500m쯤)까지 확대하면 작은 묶음은 묶지 않고 펼쳐 둔다. 더 멀리 보면 펼친 줄이 둘레 마커를 많이 가린다.
const AUTO_SPREAD_LEVEL = 6;

// 묶음 동그라미에 적히는 수(+3)가 이만큼까지인 묶음만 펼친다. 넷이 한 줄로 서도 184px이다.
const AUTO_SPREAD_OTHERS_MAX = 3;

// 펼친 마커끼리 이만큼(px) 띄운다. 넓힌 터치 영역(44px)이 서로 겹치지 않는 거리다.
const SPREAD_GAP_PX = 46;

// 이 수까지는 한 줄로 펼친다. 여섯 개면 폭이 264px이라 좁은 화면에도 다 들어온다.
const SPREAD_ROW_MAX = 6;

// metersBetween과 같은 지구 반지름으로 잰 위도 1도의 길이(m)
const METERS_PER_DEGREE = (6_371_000 * Math.PI) / 180;

/** 카카오 JavaScript 지도의 확대 단계 level에서 화면 1px이 몇 m인지. 메르카토르 지도라 위도가 높을수록 짧다 */
export const metersPerPixel = (level: number, lat: number) => (156_543.03 * Math.cos((lat * Math.PI) / 180)) / 2 ** (20 - level);

/** 화면에서 가까이 붙어 하나로 그리는 자리들. others가 있으면 묶인 수를 적은 동그라미로 그린다 */
export interface IPlaceCluster {
  lead: IMapPlace;
  others: IMapPlace[];
  /** 그릴 자리. 펼친 묶음의 자리만 실제 좌표에서 비켜나 있고, 없으면 lead의 좌표에 그린다 */
  at?: ILatLng;
}

/** 확대해도 갈라지지 않아서 center를 가운데 두고 펼쳐 놓은 자리들 */
export interface IPlaceSpread {
  keys: readonly string[];
  center: ILatLng;
}

/**
 * 지금 확대 단계에서 CLUSTER_PX 안에 붙는 자리를 묶는다. 깃발이 꽂힌 자리가 먼저 대표가 되고, 대표 자리에 그대로 그려서 묶여도 마커가 옮겨 다니지 않는다.
 * 고른 자리(keepKey)는 카드가 가리키는 곳이라 묶지 않는다. level을 모르면 묶지 않는다
 */
export const clusterPlaces = (places: readonly IMapPlace[], level: number | undefined, keepKey?: string): IPlaceCluster[] => {
  if (level === undefined) return places.map(lead => ({ lead, others: [] }));
  const order = [...places].sort((a, b) => Number(b.key === keepKey) - Number(a.key === keepKey) || Number(Boolean(b.flag)) - Number(Boolean(a.flag)));
  const taken = new Set<string>();
  const clusters: IPlaceCluster[] = [];
  for (const lead of order) {
    if (taken.has(lead.key)) continue;
    taken.add(lead.key);
    const cluster: IPlaceCluster = { lead, others: [] };
    clusters.push(cluster);
    if (lead.key === keepKey) continue;
    const reach = CLUSTER_PX * metersPerPixel(level, lead.lat);
    for (const other of order) {
      if (taken.has(other.key) || other.key === keepKey || metersBetween(lead, other) > reach) continue;
      taken.add(other.key);
      cluster.others.push(other);
    }
  }
  return clusters;
};

/** 묶음을 누르면 갈 확대 단계. 묶인 자리가 처음 갈라지는 단계라 필요한 만큼만 확대한다. 가장 가까이 봐도 한데 묶이면 undefined다 */
export const expansionLevel = ({ lead, others }: IPlaceCluster, level: number) => {
  const members = [lead, ...others];
  for (let next = level - 1; next >= CLOSEST_MAP_LEVEL; next--) {
    if (clusterPlaces(members, next).length > 1) return next;
  }
  return undefined;
};

/** 묶인 자리들을 둘러싼 네모의 한가운데. 묶음을 풀 때 대표 자리 대신 여기를 화면 가운데에 둬야 풀린 마커가 한쪽으로 쏠리지 않는다 */
export const clusterCenter = ({ lead, others }: IPlaceCluster): ILatLng => {
  const lats = [lead, ...others].map(place => place.lat);
  const lngs = [lead, ...others].map(place => place.lng);
  return { lat: (Math.min(...lats) + Math.max(...lats)) / 2, lng: (Math.min(...lngs) + Math.max(...lngs)) / 2 };
};

/**
 * center를 가운데 두고 count개를 펼쳐 놓을 자리. SPREAD_ROW_MAX개까지는 가로 한 줄로 놓아서 고른 마커 위에 뜨는 이름표가 다른 마커를 가리지 않게 하고,
 * 더 많으면 화면 폭을 넘지 않게 위에서 시계 방향으로 둥글게 놓는다
 */
export const spreadSpots = (center: ILatLng, count: number, level: number): ILatLng[] => {
  const pixel = metersPerPixel(level, center.lat);
  const metersPerLng = METERS_PER_DEGREE * Math.cos((center.lat * Math.PI) / 180);
  if (count <= SPREAD_ROW_MAX) {
    return Array.from({ length: count }, (_, index) => ({ lat: center.lat, lng: center.lng + ((index - (count - 1) / 2) * SPREAD_GAP_PX * pixel) / metersPerLng }));
  }
  const radius = (SPREAD_GAP_PX / (2 * Math.sin(Math.PI / count))) * pixel;
  return Array.from({ length: count }, (_, index) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * index) / count;
    return {
      // 화면은 아래가 남쪽이라 위도는 거꾸로 옮긴다.
      lat: center.lat - (radius * Math.sin(angle)) / METERS_PER_DEGREE,
      lng: center.lng + (radius * Math.cos(angle)) / metersPerLng,
    };
  });
};

/**
 * 지도에 그릴 마커들. 펼친 자리(spread)는 묶지 않고 spreadSpots의 자리에 하나씩 놓는다.
 * AUTO_SPREAD_LEVEL까지 확대했으면 +AUTO_SPREAD_OTHERS_MAX까지의 작은 묶음도 묶음의 한가운데에 펼쳐 놓고, 나머지는 clusterPlaces대로 묶는다
 */
export const layoutPlaces = (places: readonly IMapPlace[], level: number | undefined, keepKey?: string, spread?: IPlaceSpread): IPlaceCluster[] => {
  if (level === undefined) return clusterPlaces(places, level, keepKey);
  const fanned = spread ? places.filter(place => spread.keys.includes(place.key)) : [];
  // 거르기로 하나만 남으면 펼칠 것이 없어서 제자리에 그린다.
  const spreads = spread && fanned.length >= 2 ? [{ members: fanned, center: spread.center }] : [];
  const rest = places.filter(place => !spreads.some(({ members }) => members.includes(place)));
  // 고른 자리를 빼고 묶으면 고를 때마다 펼친 자리가 바뀌어서, 작은 묶음은 고른 자리와 상관없이 정한다.
  if (level <= AUTO_SPREAD_LEVEL) {
    for (const cluster of clusterPlaces(rest, level)) {
      if (cluster.others.length === 0 || cluster.others.length > AUTO_SPREAD_OTHERS_MAX) continue;
      // 서쪽에 있는 자리를 왼쪽에 둬야 펼친 줄이 실제 자리와 어긋나 보이지 않는다.
      spreads.push({ members: [cluster.lead, ...cluster.others].sort((a, b) => a.lng - b.lng), center: clusterCenter(cluster) });
    }
  }
  const spreadKeys = new Set(spreads.flatMap(({ members }) => members.map(place => place.key)));
  return [
    ...clusterPlaces(
      rest.filter(place => !spreadKeys.has(place.key)),
      level,
      keepKey,
    ),
    ...spreads.flatMap(({ members, center }) => {
      const spots = spreadSpots(center, members.length, level);
      return members.map((lead, index) => ({ lead, others: [], at: spots[index] }));
    }),
  ];
};

// 사람 사진(48px)과 자리 마커(34px)가 겹치지 않는 가운데 사이 거리(px). 사진이 위에 그려져서 겹치면 자리 마커를 누를 수 없다.
const PIN_CLEAR_PX = 44;

/**
 * 두 사람 사진(pins) 밑에 깔려 누를 수 없는 자리 마커를 사진 바깥으로 비켜 그린다. 사진에서 멀어지는 쪽으로 밀고, 좌표가 같으면 위로 올린다.
 * 실제 좌표는 그대로라 비켜 그린 자리만 at에 둔다. level을 모르면 그대로 둔다
 */
export const nudgeFromPins = (clusters: readonly IPlaceCluster[], pins: readonly ILatLng[], level: number | undefined): IPlaceCluster[] => {
  if (level === undefined || pins.length === 0) return [...clusters];
  return clusters.map(cluster => {
    let at = cluster.at ?? cluster.lead;
    for (const pin of pins) {
      const pixel = metersPerPixel(level, pin.lat);
      const metersPerLng = METERS_PER_DEGREE * Math.cos((pin.lat * Math.PI) / 180);
      const east = ((at.lng - pin.lng) * metersPerLng) / pixel;
      const north = ((at.lat - pin.lat) * METERS_PER_DEGREE) / pixel;
      const gap = Math.hypot(east, north);
      if (gap >= PIN_CLEAR_PX) continue;
      const [unitEast, unitNorth] = gap < 1 ? [0, 1] : [east / gap, north / gap];
      at = { lat: pin.lat + (unitNorth * PIN_CLEAR_PX * pixel) / METERS_PER_DEGREE, lng: pin.lng + (unitEast * PIN_CLEAR_PX * pixel) / metersPerLng };
    }
    return at === (cluster.at ?? cluster.lead) ? cluster : { ...cluster, at };
  });
};

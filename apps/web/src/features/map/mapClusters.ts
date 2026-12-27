import type { ILatLng } from "@/shared/api/types";
import { metersBetween, type IMapPlace } from "./mapPlaces";

// 앱 지도는 확대 단계를 거꾸로 센다. 앱의 16이 카카오 JavaScript 지도의 4다.
export const webLevelOfNative = (zoom: number) => 20 - zoom;

export const nativeLevelOfWeb = (level: number) => 20 - level;

// 마커 동그라미(34px)가 많이 겹치기 전에 묶는다. 작은 묶음을 펼칠 때도 이만큼 떼어 놓아서, 묶음이 풀리는 단계에서 마커가 튀지 않는다.
const CLUSTER_PX = 40;

// 펼치거나 비켜 그린 마커는 다른 마커의 동그라미(34px)에 닿지 않게 이만큼(px) 떨어뜨린다.
const MARK_CLEAR_PX = 36;

// 이 단계(축척 50m쯤)까지 확대하면 고르지 않은 마커에도 이름을 띄운다. 이보다 멀면 이름표끼리 겹친다.
export const LABEL_LEVEL = 3;

// 카카오 JavaScript 지도에서 가장 가까이 본 확대 단계
const CLOSEST_MAP_LEVEL = 1;

// 묶기를 시작하는 단계. 앱 지도는 카카오 JavaScript 지도보다 더 가까이 볼 수 있어서 그보다 아래에서 시작한다.
const FINEST_LEVEL = -1;

// 이 단계(축척 500m쯤)까지 확대하면 작은 묶음은 묶지 않고 펼쳐 둔다. 더 멀리 보면 펼친 마커가 실제 자리에서 너무 멀어진다.
const AUTO_SPREAD_LEVEL = 6;

// 묶음 동그라미에 적히는 수(+3)가 이만큼까지인 묶음만 펼친다.
const AUTO_SPREAD_OTHERS_MAX = 3;

// 눌러서 펼친 마커끼리 이만큼(px) 띄운다. 넓힌 터치 영역(44px)이 서로 겹치지 않는 거리다.
const SPREAD_GAP_PX = 46;

// 이 수까지는 한 줄로 펼친다. 여섯 개면 폭이 264px이라 좁은 화면에도 다 들어온다.
const SPREAD_ROW_MAX = 6;

// metersBetween과 같은 지구 반지름으로 잰 위도 1도의 길이(m)
const METERS_PER_DEGREE = (6_371_000 * Math.PI) / 180;

/** 카카오 JavaScript 지도의 확대 단계 level에서 화면 1px이 몇 m인지. 메르카토르 지도라 위도가 높을수록 짧다 */
export const metersPerPixel = (level: number, lat: number) => (156_543.03 * Math.cos((lat * Math.PI) / 180)) / 2 ** (20 - level);

const pixelsBetween = (a: ILatLng, b: ILatLng, level: number) => metersBetween(a, b) / metersPerPixel(level, a.lat);

/** 화면에서 가까이 붙어 하나로 그리는 자리들. others가 있으면 묶인 수를 적은 동그라미로 그린다 */
export interface IPlaceCluster {
  lead: IMapPlace;
  others: IMapPlace[];
  /** 그릴 자리. 다른 마커나 사람 사진과 겹쳐서 비켜 그릴 때만 있고, 없으면 lead의 좌표에 그린다 */
  at?: ILatLng;
}

/** 확대해도 갈라지지 않아서 center를 가운데 두고 펼쳐 놓은 자리들 */
export interface IPlaceSpread {
  keys: readonly string[];
  center: ILatLng;
}

/** 아직 하나도 합치지 않은 자리들. 앞에 있는 자리가 대표가 되니 깃발이 꽂힌 자리를 앞에 둔다 */
const unmerged = (places: readonly IMapPlace[]): IPlaceCluster[] =>
  [...places].sort((a, b) => Number(Boolean(b.flag)) - Number(Boolean(a.flag))).map(lead => ({ lead, others: [] }));

/** 대표 자리끼리 CLUSTER_PX 안에 붙는 묶음을 앞에 있는 묶음으로 합친다 */
const mergeNear = (clusters: readonly IPlaceCluster[], level: number) => {
  const merged: IPlaceCluster[] = [];
  for (const { lead, others } of clusters) {
    const near = merged.find(cluster => pixelsBetween(cluster.lead, lead, level) <= CLUSTER_PX);
    if (near) near.others.push(lead, ...others);
    else merged.push({ lead, others: [...others] });
  }
  return merged;
};

/**
 * 지금 확대 단계에서 CLUSTER_PX 안에 붙는 자리를 묶는다. 깃발이 꽂힌 자리가 먼저 대표가 되고, 대표 자리에 그대로 그린다.
 * 단계마다 따로 묶으면 축척을 바꿀 때 대표와 묶이는 자리가 뒤바뀌어 마커가 옮겨 다닌다. 그래서 가장 가까이 본 단계부터 한 단계씩 멀어지며 합치기만 한다.
 * 고른 자리(keepKey)는 카드가 가리키는 곳이라 묶음에서 빼낸다. level을 모르면 묶지 않는다
 */
export const clusterPlaces = (places: readonly IMapPlace[], level: number | undefined, keepKey?: string): IPlaceCluster[] => {
  if (level === undefined) return places.map(lead => ({ lead, others: [] }));
  let clusters = unmerged(places);
  for (let step = Math.min(FINEST_LEVEL, level); step <= level; step++) clusters = mergeNear(clusters, step);
  return clusters.flatMap(cluster => takeOut(cluster, level, keepKey));
};

/** 묶음에서 고른 자리만 따로 그리고 나머지는 다시 묶는다 */
const takeOut = (cluster: IPlaceCluster, level: number, keepKey: string | undefined): IPlaceCluster[] => {
  const members = [cluster.lead, ...cluster.others];
  const kept = members.find(place => place.key === keepKey);
  if (!kept || members.length === 1) return [cluster];
  return [{ lead: kept, others: [] }, ...clusterPlaces(members.filter(place => place !== kept), level)];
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

// 이만큼(m)도 안 떨어진 자리는 어느 쪽으로 비켜날지 정할 수 없어서 같은 자리로 보고 동쪽부터 놓는다.
const SAME_SPOT_METERS = 1;

// 비켜날 쪽에 다른 마커가 있으면 이 각도(도)만큼 돌린 자리 가운데 실제 자리와 가장 가까운 곳을 고른다. 같은 자리끼리는 앞에 적은 순서(동, 서, 남, 북)대로 놓는다.
const PART_TURNS = [0, 180, -90, 90, 15, -15, 30, -30, 45, -45, 60, -60, 75, -75, 105, -105, 120, -120, 135, -135, 150, -150, 165, -165];

/**
 * 작은 묶음을 펼쳐 놓을 자리. 대표 자리는 실제 좌표에 그대로 두고, 앞 자리와 겹치는 자리만 실제 방향으로 CLUSTER_PX만큼 비켜 놓는다.
 * 비켜나는 방향이 확대 단계와 상관없어서, 확대할수록 실제 자리에 가까워지다가 겹치지 않으면 실제 자리에 놓인다.
 * 이미 그린 다른 마커(around)도 피하고, 실제 자리에서 CLUSTER_PX 안에 피할 자리가 없으면 undefined다
 */
export const partSpots = (members: readonly ILatLng[], level: number, around: readonly ILatLng[] = []): ILatLng[] | undefined => {
  const origin = members[0]!;
  const pixel = metersPerPixel(level, origin.lat);
  const metersPerLng = METERS_PER_DEGREE * Math.cos((origin.lat * Math.PI) / 180);
  const pointOf = (at: ILatLng) => ({ x: ((at.lng - origin.lng) * metersPerLng) / pixel, y: ((at.lat - origin.lat) * METERS_PER_DEGREE) / pixel });
  const gapTo = (from: { x: number; y: number }, to: { x: number; y: number }) => Math.hypot(to.x - from.x, to.y - from.y);
  const blocked = around.map(pointOf);
  const placed: { x: number; y: number }[] = [];
  const result: ILatLng[] = [];
  // 딱 CLUSTER_PX만큼 비켜 놓은 자리가 소수점 오차로 막힌 자리가 되지 않게 조금 봐준다.
  const isFree = (spot: { x: number; y: number }) => placed.every(other => gapTo(other, spot) >= CLUSTER_PX - 0.01) && blocked.every(other => gapTo(other, spot) >= MARK_CLEAR_PX);
  for (const member of members) {
    const real = pointOf(member);
    if (isFree(real)) {
      placed.push(real);
      result.push(member);
      continue;
    }
    const spots = placed
      .flatMap(other => {
        const straight = gapTo(other, real) * pixel < SAME_SPOT_METERS ? 0 : Math.atan2(real.y - other.y, real.x - other.x);
        return PART_TURNS.map(turn => {
          const angle = straight + (turn * Math.PI) / 180;
          return { x: other.x + Math.cos(angle) * CLUSTER_PX, y: other.y + Math.sin(angle) * CLUSTER_PX };
        });
      })
      .filter(spot => isFree(spot) && gapTo(spot, real) <= CLUSTER_PX + 0.01);
    if (spots.length === 0) return undefined;
    // 거리가 같으면 앞의 것을 남겨야 같은 자리끼리 놓는 순서가 지켜진다.
    const spot = spots.reduce((best, each) => (gapTo(each, real) < gapTo(best, real) - 0.01 ? each : best));
    placed.push(spot);
    result.push({ lat: origin.lat + (spot.y * pixel) / METERS_PER_DEGREE, lng: origin.lng + (spot.x * pixel) / metersPerLng });
  }
  return result;
};

/** 묶음마다 마커를 그릴 자리(spots). 펼친 묶음은 members마다 하나씩, 펼치지 않은 묶음은 대표 자리 하나다 */
interface IDrawnCluster {
  cluster: IPlaceCluster;
  members: IMapPlace[];
  spots: ILatLng[];
}

/**
 * 작은 묶음을 partSpots의 자리에 펼치고, 피할 자리가 없으면 묶어 둔다. taken은 눌러서 펼친 마커들이 이미 쓰는 자리다.
 * 더 가까이 봤을 때 묶여 있던 자리(grouped)가 든 묶음은 펼치지 않는다. 멀리서 펼쳐 둔 마커가 확대하면 도로 묶이지 않게 한다
 */
const drawClusters = (clusters: readonly IPlaceCluster[], level: number, taken: readonly ILatLng[], grouped: ReadonlySet<string>): IDrawnCluster[] => {
  const drawn: IDrawnCluster[] = clusters.map(cluster => ({ cluster, members: [cluster.lead, ...cluster.others], spots: [cluster.lead] }));
  // 작은 묶음부터 자리를 잡아야 좁은 곳에서 더 많이 펼쳐진다.
  const small = drawn
    .filter(({ members }) => members.length > 1 && members.length <= AUTO_SPREAD_OTHERS_MAX + 1 && !members.some(({ key }) => grouped.has(key)))
    .sort((a, b) => a.members.length - b.members.length);
  for (const item of small) {
    const around = [...taken, ...drawn.flatMap(other => (other === item ? [] : other.spots))];
    item.spots = partSpots(item.members, level, around) ?? item.spots;
  }
  return drawn;
};

const isGrouped = ({ members, spots }: IDrawnCluster) => spots.length < members.length;

/**
 * 지도에 그릴 마커들. 눌러서 펼친 자리(spread)는 묶지 않고 spreadSpots의 자리에 하나씩 놓는다.
 * AUTO_SPREAD_LEVEL까지 확대했으면 +AUTO_SPREAD_OTHERS_MAX까지의 작은 묶음도 겹치지 않을 때 펼쳐 놓고, 나머지는 clusterPlaces대로 묶는다
 */
export const layoutPlaces = (places: readonly IMapPlace[], level: number | undefined, keepKey?: string, spread?: IPlaceSpread): IPlaceCluster[] => {
  if (level === undefined) return clusterPlaces(places, level, keepKey);
  const fanned = spread ? places.filter(place => spread.keys.includes(place.key)) : [];
  // 거르기로 하나만 남으면 펼칠 것이 없어서 제자리에 그린다.
  const pressed = fanned.length >= 2 ? fanned : [];
  const pressedSpotsAt = (step: number) => (spread && pressed.length > 0 ? spreadSpots(spread.center, pressed.length, step) : []);
  const rest = places.filter(place => !pressed.includes(place));
  const pressedPlaces = pressedSpotsAt(level).map((at, index) => ({ lead: pressed[index]!, others: [], at }));
  if (level > AUTO_SPREAD_LEVEL) return [...clusterPlaces(rest, level, keepKey), ...pressedPlaces];
  // 고른 자리를 빼고 묶으면 고를 때마다 펼친 자리가 바뀌어서, 작은 묶음은 고른 자리와 상관없이 정한다.
  let clusters = unmerged(rest);
  let drawn: IDrawnCluster[] = [];
  for (let step = Math.min(FINEST_LEVEL, level); step <= level; step++) {
    const grouped = new Set(drawn.filter(isGrouped).flatMap(({ members }) => members.map(({ key }) => key)));
    clusters = mergeNear(clusters, step);
    drawn = drawClusters(clusters, step, pressedSpotsAt(step), grouped);
  }
  return [
    ...drawn.flatMap(item =>
      isGrouped(item)
        ? takeOut(item.cluster, level, keepKey)
        : item.members.map((lead, index) => ({ lead, others: [], ...(item.spots[index] !== lead && { at: item.spots[index] }) })),
    ),
    ...pressedPlaces,
  ];
};

// 사람 사진(48px)과 자리 마커(34px)가 겹치지 않는 가운데 사이 거리(px). 사진이 위에 그려져서 겹치면 자리 마커를 누를 수 없다.
const PIN_CLEAR_PX = 44;

// 사진 한가운데와 이만큼(px)도 안 떨어진 마커는 늘 위로 올린다. GPS가 조금씩 흔들릴 때마다 마커가 사진 둘레를 돌지 않게 한다.
const PIN_CENTER_PX = 8;

// 곧장 민 자리에 다른 마커가 있으면 이 각도(도)만큼 차례로 돌려 빈 자리를 찾는다.
const NUDGE_TURNS = [0, 30, -30, 60, -60, 90, -90, 120, -120, 150, -150, 180];

/**
 * 사람 사진(people) 밑에 깔려 누를 수 없는 자리 마커를 사진 바깥으로 비켜 그린다. 사진에서 멀어지는 쪽으로 밀고, 거의 같은 자리면 위로 올린다.
 * 실제 좌표는 그대로라 비켜 그린 자리만 at에 둔다. level을 모르면 그대로 둔다
 */
export const nudgeFromPeople = (clusters: readonly IPlaceCluster[], people: readonly ILatLng[], level: number | undefined): IPlaceCluster[] => {
  if (level === undefined || people.length === 0) return [...clusters];
  const spotOf = (cluster: IPlaceCluster): ILatLng => cluster.at ?? cluster.lead;
  const coverOf = (at: ILatLng) => people.find(person => pixelsBetween(person, at, level) < PIN_CLEAR_PX);
  const placed = clusters.map(spotOf).filter(at => !coverOf(at));
  return clusters.map(cluster => {
    const at = spotOf(cluster);
    const person = coverOf(at);
    if (!person) return cluster;
    const pixel = metersPerPixel(level, person.lat);
    const metersPerLng = METERS_PER_DEGREE * Math.cos((person.lat * Math.PI) / 180);
    const east = (at.lng - person.lng) * metersPerLng;
    const north = (at.lat - person.lat) * METERS_PER_DEGREE;
    const straight = Math.hypot(east, north) < PIN_CENTER_PX * pixel ? 0 : Math.atan2(east, north);
    const spots = NUDGE_TURNS.map(turn => {
      const angle = straight + (turn * Math.PI) / 180;
      return {
        lat: person.lat + (Math.cos(angle) * PIN_CLEAR_PX * pixel) / METERS_PER_DEGREE,
        lng: person.lng + (Math.sin(angle) * PIN_CLEAR_PX * pixel) / metersPerLng,
      };
    });
    // 등록 위치와 기기 위치가 같으면 두 사진까지의 거리가 모두 PIN_CLEAR_PX라서, 소수점 오차로 막힌 자리가 되지 않게 1px을 봐준다.
    const isFree = (spot: ILatLng) =>
      people.every(other => pixelsBetween(other, spot, level) >= PIN_CLEAR_PX - 1) && placed.every(other => pixelsBetween(other, spot, level) >= MARK_CLEAR_PX);
    const spot = spots.find(isFree) ?? spots[0]!;
    placed.push(spot);
    return { ...cluster, at: spot };
  });
};

// 고른 마커(지름 42px) 가장자리에서 실제 자리의 점까지 선이 보일 만큼 떨어져야 꼬리를 단다.
const TAIL_MIN_PX = 32;

/** 펼치거나 비켜 그린 마커에서 실제 자리까지의 거리(px). x는 동쪽, y는 남쪽이다. 실제 자리에 그렸거나 마커가 덮을 만큼 가까우면 undefined다 */
export const tailOf = ({ lead, at }: IPlaceCluster, level: number | undefined) => {
  if (level === undefined || !at || pixelsBetween(at, lead, level) < TAIL_MIN_PX) return undefined;
  const pixel = metersPerPixel(level, at.lat);
  return {
    x: Math.round(((lead.lng - at.lng) * METERS_PER_DEGREE * Math.cos((at.lat * Math.PI) / 180)) / pixel),
    y: Math.round(((at.lat - lead.lat) * METERS_PER_DEGREE) / pixel),
  };
};

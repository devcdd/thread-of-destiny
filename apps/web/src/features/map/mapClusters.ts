import type { ILatLng } from "@/shared/api/types";
import { metersBetween, type IMapPlace } from "./mapPlaces";

// 앱 지도는 확대 단계를 거꾸로 센다. 앱의 16이 카카오 JavaScript 지도의 4다.
export const webLevelOfNative = (zoom: number) => 20 - zoom;

export const nativeLevelOfWeb = (level: number) => 20 - level;

// 마커 동그라미(34px)가 많이 겹치기 전에 묶는다.
const CLUSTER_PX = 40;

// 이 단계(축척 50m쯤)까지 확대하면 고르지 않은 마커에도 이름을 띄운다. 이보다 멀면 이름표끼리 겹친다.
export const LABEL_LEVEL = 3;

/** 카카오 JavaScript 지도의 확대 단계 level에서 화면 1px이 몇 m인지. 메르카토르 지도라 위도가 높을수록 짧다 */
export const metersPerPixel = (level: number, lat: number) => (156_543.03 * Math.cos((lat * Math.PI) / 180)) / 2 ** (20 - level);

/** 화면에서 가까이 붙어 하나로 그리는 자리들. lead를 그리고 나머지 수를 붙인다 */
export interface IPlaceCluster {
  lead: IMapPlace;
  others: IMapPlace[];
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

/**
 * at을 화면 가운데보다 offsetPx 위에 두려면 둘 지도 가운데. 앱 지도처럼 돌아갈 수 있는 지도에서 쓴다.
 * rotation은 화면 위가 가리키는 방위(북쪽에서 시계 방향 도)라서, 가운데는 화면 아래쪽 방위로 옮긴다
 */
export const centerBelow = (at: ILatLng, level: number, offsetPx: number, rotation = 0): ILatLng => {
  const meters = offsetPx * metersPerPixel(level, at.lat);
  const bearing = ((rotation + 180) * Math.PI) / 180;
  const metersPerDegree = 111_320;
  return {
    lat: at.lat + (meters * Math.cos(bearing)) / metersPerDegree,
    lng: at.lng + (meters * Math.sin(bearing)) / (metersPerDegree * Math.cos((at.lat * Math.PI) / 180)),
  };
};

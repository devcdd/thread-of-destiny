import type { IKakaoLatLng, IKakaoMap, IKakaoMaps, IKakaoShape } from "@/shared/lib/kakaoMap";

const SVG = "http://www.w3.org/2000/svg";
// 둥근 끝이 굵기만큼 늘어나서, 보이는 땀은 4px쯤 길어지고 틈은 그만큼 줄어든다.
const DASH = "5 9";
const WIDTH = 3;

let nextId = 0;

/** (0,0)에서 (dx,dy)로 가는 선 중 사각형 안에 드는 구간을 0~1 비율로 돌려준다. 안 들면 undefined다 */
const clip = (dx: number, dy: number, left: number, top: number, right: number, bottom: number): [number, number] | undefined => {
  let enter = 0;
  let exit = 1;
  for (const [p, q] of [
    [-dx, -left],
    [dx, right],
    [-dy, -top],
    [dy, bottom],
  ] as const) {
    if (p === 0) {
      if (q < 0) return undefined;
      continue;
    }
    const t = q / p;
    if (p < 0) enter = Math.max(enter, t);
    else exit = Math.min(exit, t);
  }
  return enter <= exit ? [enter, exit] : undefined;
};

/**
 * 두 사람 자리를 잇는 실. 카카오 Polyline은 한 줄에 한 색만 받아서, 두 사람 색을 잇는 그라데이션 점선을 SVG로 그려 오버레이로 얹는다.
 * 끄는 동안은 오버레이가 지도와 같이 움직이고, 지도가 멈출 때마다 화면 위 자리를 다시 잰다
 */
export const drawThreadLine = (
  maps: IKakaoMaps,
  map: IKakaoMap,
  container: HTMLElement,
  from: IKakaoLatLng,
  to: IKakaoLatLng,
  fromColor: string,
  toColor: string,
): IKakaoShape => {
  const gradientId = `thread-gradient-${nextId++}`;
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("width", "1");
  svg.setAttribute("height", "1");
  svg.setAttribute("aria-hidden", "true");
  // 크기가 0인 svg는 아예 그리지 않아서 1px로 두고 넘치는 선을 보이게 한다.
  svg.style.overflow = "visible";
  svg.style.pointerEvents = "none";
  svg.style.display = "block";
  const gradient = document.createElementNS(SVG, "linearGradient");
  gradient.id = gradientId;
  gradient.setAttribute("gradientUnits", "userSpaceOnUse");
  gradient.setAttribute("x1", "0");
  gradient.setAttribute("y1", "0");
  for (const [offset, color] of [["0", fromColor], ["1", toColor]] as const) {
    const stop = document.createElementNS(SVG, "stop");
    stop.setAttribute("offset", offset);
    stop.setAttribute("stop-color", color);
    gradient.append(stop);
  }
  const defs = document.createElementNS(SVG, "defs");
  defs.append(gradient);
  const lineOf = (stroke: string, width: number, opacity: number) => {
    const line = document.createElementNS(SVG, "line");
    line.setAttribute("stroke", stroke);
    line.setAttribute("stroke-width", String(width));
    line.setAttribute("stroke-opacity", String(opacity));
    line.setAttribute("stroke-linecap", "round");
    line.setAttribute("stroke-dasharray", DASH);
    return line;
  };
  // 길과 지하철 선이 많은 곳에서도 땀이 묻히지 않게 흰 테두리를 한 겹 깐다.
  const halo = lineOf("#ffffff", WIDTH + 2, 0.8);
  const thread = lineOf(`url(#${gradientId})`, WIDTH, 0.95);
  svg.append(defs, halo, thread);

  const holder = document.createElement("div");
  holder.append(svg);
  const overlay = new maps.CustomOverlay({ map, position: map.getCenter(), content: holder, xAnchor: 0, yAnchor: 0, zIndex: 0 });

  const measure = () => {
    // 카카오는 자리가 화면에서 먼 오버레이를 그리지 않아서, 멈출 때마다 화면 가운데에 다시 붙이고 거기서부터 잰다.
    const center = map.getCenter();
    overlay.setPosition(center);
    const projection = map.getProjection();
    const origin = projection.containerPointFromCoords(center);
    const start = projection.containerPointFromCoords(from);
    const end = projection.containerPointFromCoords(to);
    const sx = start.x - origin.x;
    const sy = start.y - origin.y;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    gradient.setAttribute("x1", String(sx));
    gradient.setAttribute("y1", String(sy));
    gradient.setAttribute("x2", String(sx + dx));
    gradient.setAttribute("y2", String(sy + dy));
    // 크게 확대하면 선이 수십만 px까지 길어져 브라우저가 점선을 아예 그리지 않는다. 화면 둘레 한 화면까지만 잘라 그린다.
    const width = container.clientWidth;
    const height = container.clientHeight;
    const clipped = clip(dx, dy, -start.x - width, -start.y - height, 2 * width - start.x, 2 * height - start.y);
    for (const line of [halo, thread]) {
      line.style.display = clipped ? "" : "none";
      if (!clipped) continue;
      line.setAttribute("x1", String(sx + dx * clipped[0]));
      line.setAttribute("y1", String(sy + dy * clipped[0]));
      line.setAttribute("x2", String(sx + dx * clipped[1]));
      line.setAttribute("y2", String(sy + dy * clipped[1]));
      // 잘라 낸 앞부분만큼 무늬를 밀어서, 지도를 옮겨 다시 잘라도 땀 자리가 그대로다.
      line.setAttribute("stroke-dashoffset", String(-Math.hypot(dx, dy) * clipped[0]));
    }
  };
  measure();
  maps.event.addListener(map, "zoom_changed", measure);
  maps.event.addListener(map, "idle", measure);

  return {
    setMap: next => {
      if (next) return;
      maps.event.removeListener(map, "zoom_changed", measure);
      maps.event.removeListener(map, "idle", measure);
      overlay.setMap(null);
    },
  };
};

/** 방 그림판. 바닥이 끝나는 맨 아래가 y = 330이다 */
export const ART_WIDTH = 360;
export const ART_HEIGHT = 330;
export const CENTER_X = ART_WIDTH / 2;

/** 방 그림을 화면에 놓는 자리. zoom은 그림 한 칸의 CSS 픽셀 수이고 top은 그림 원점이 놓이는 화면 높이다 */
export interface IShot {
  zoom: number;
  top: number;
}

/** 가구까지 방이 다 보이는 폭. 화면에 이보다 좁게 보이면 나머지는 캐릭터를 따라 옆으로 밀어서 보여 준다 */
export const ROOM_SPAN = 390;
/** 크게 보기에서 세로로 보일 그림 높이. 이만큼 당기면 서 있는 캐릭터가 화면 높이의 3분의 1쯤 된다 */
const FULL_SPAN = 520;
/** 세로로 이보다 많이 보이면 천장에 매단 끈의 끝이 드러난다 */
const MAX_SPAN = 556;
/** 가로로 이만큼은 보여야 양갈래 머리가 잘리지 않는다 */
const MIN_WIDTH = 250;
/** 그림판 아래로 더 보여 줄 바닥의 상한 */
const MAX_FLOOR = 100;

/** 평소 방. 그림을 방 아래에 붙인다 */
export const restShot = (roomHeight: number, zoom: number): IShot => ({ zoom, top: roomHeight - ART_HEIGHT * zoom });

/** 크게 보기. 방을 당겨 캐릭터를 키우고, 그래도 남는 높이는 천장 쪽과 바닥 앞쪽에 나눈다 */
export const fullShot = (width: number, height: number, restZoom: number): IShot => {
  const zoom = Math.max(restZoom, height / MAX_SPAN, Math.min(height / FULL_SPAN, width / MIN_WIDTH));
  const spare = Math.max(0, height / zoom - ART_HEIGHT);
  return { zoom, top: height - (ART_HEIGHT + Math.min(MAX_FLOOR, spare * 0.5)) * zoom };
};

/** 화면 가운데에서 양옆으로 밀 수 있는 거리. 방이 다 보이면 0이다 */
export const panReachOf = (width: number, zoom: number) => Math.max(0, (ROOM_SPAN - width / zoom) / 2);

/** CSS cubic-bezier(0.32, 0.72, 0, 1). PetSheet가 같은 곡선으로 움직여서 방과 시트 사이가 벌어지지 않는다 */
export const glideAt = (t: number) => {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  let s = t;
  for (let i = 0; i < 8; i++) s -= (0.96 * s * (1 - s) ** 2 + s ** 3 - t) / (0.96 * (1 - s) ** 2 - 1.92 * s * (1 - s) + 3 * s ** 2);
  return 2.16 * s * (1 - s) ** 2 + 3 * s ** 2 * (1 - s) + s ** 3;
};

export const mixShot = (from: IShot, to: IShot, k: number): IShot => ({ zoom: from.zoom + (to.zoom - from.zoom) * k, top: from.top + (to.top - from.top) * k });

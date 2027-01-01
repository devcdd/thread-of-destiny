/** 방 그림판. 바닥이 끝나는 맨 아래가 y = 330이다 */
export const ART_WIDTH = 360;
export const ART_HEIGHT = 330;
export const CENTER_X = ART_WIDTH / 2;

/** 방 그림을 화면에 놓는 자리. zoom은 그림 한 칸의 CSS 픽셀 수이고 top은 그림 원점이 놓이는 화면 높이다 */
export interface IShot {
  zoom: number;
  top: number;
}

/** 폰에서 평소에 보이는 방의 폭. 나머지는 캐릭터를 따라 옆으로 밀어서 보여 준다 */
export const HOME_SPAN = 330;
/** 가까이 보기에서 세로로 보일 그림 높이. 이만큼 당기면 서 있는 캐릭터가 화면 높이의 3분의 1쯤 된다 */
const FULL_SPAN = 520;
/** 세로로 이보다 많이 보이면 천장에 매단 끈의 끝이 드러난다 */
const MAX_SPAN = 556;
/** 가로로 이만큼은 보여야 양갈래 머리가 잘리지 않는다 */
const MIN_WIDTH = 250;
/** 그림판 아래로 더 보여 줄 바닥의 상한 */
const MAX_FLOOR = 100;
/** 그림판 위로 보여 줄 수 있는 벽의 높이. 천장에 매단 끈을 여기까지 긋는다 */
export const WALL_REACH = 470;
/** 방 바닥을 그려 두는 끝. 버튼 묶음 뒤로 비치는 바닥까지 덮는다 */
export const STAGE_FLOOR_END = 640;

/** canvas에 그릴 픽셀 수의 상한. 화면을 다 채운 방은 패널이 붙은 방보다 2배 넘게 넓어서, 큰 화면에서는 이만큼만 그리고 늘려 보여 준다 */
const PIXEL_BUDGET = 2_400_000;

/** width x height(CSS px)의 canvas를 그릴 배율. 기기 배율을 따르되 3배와 PIXEL_BUDGET을 넘기지 않는다 */
export const canvasRatioOf = (width: number, height: number, deviceRatio: number) => {
  const ratio = Math.min(3, Math.max(1, deviceRatio || 1));
  return Math.max(1, Math.min(ratio, Math.sqrt(PIXEL_BUDGET / Math.max(1, width * height))));
};

/** fitting은 패널 위의 낮은 방에 캐릭터를 꽉 채운 외형과 상점의 미리 보기, home은 화면을 다 채운 평소 방이다. whole과 close는 버튼을 치운 구경하기의 두 구도로, 집을 잘라 본 듯한 방 전체와 캐릭터에 가까운 모습이다 */
export type TFraming = "fitting" | "home" | "whole" | "close";
/** 방이 화면 높이를 다 쓰는 구도인지. fitting은 아래에 패널이 붙어서 그림판 높이에서 끝난다 */
export const isTallFraming = (framing: TFraming) => framing !== "fitting";

/** 서 있는 캐릭터의 발밑 여백부터 머리끝까지 높이 */
export const STANDING_HEIGHT = 245;
/** 패널이 붙은 방을 이보다 작게 줄이지는 않는다 */
export const MIN_ZOOM = 0.7;
/** 태블릿처럼 큰 화면에서도 이보다 크게 당기지 않는다 */
const FITTING_MAX_ZOOM = 1.5;
/** home에서 아래 버튼 묶음 위로 보여 줄 앞쪽 바닥 */
const HOME_FLOOR = 26;
/** home에서 위쪽 버튼과 방 사이가 이만큼 남기 전에는 방을 올리지 않는다. 낮은 화면에서 창문이 위쪽 버튼에 닿지 않게 한다 */
const HOME_SLACK = 60;
/** home에서 남는 높이 가운데 앞쪽 바닥으로 돌리는 몫. 나머지는 벽이 된다 */
const HOME_LIFT = 0.16;
/** home에서 위아래 버튼 사이에 다 보여야 하는 그림 높이. 서 있는 캐릭터의 머리끝부터 앞쪽 바닥까지다 */
const HOME_STAND = 271;
/** home에서 위아래 버튼 사이에 이만큼은 보여야 서 있는 캐릭터가 그 높이의 30%를 넘지 않는다 */
const HOME_AIR = 580;
/** HOME_AIR를 맞추려고 방을 이보다 작게 줄이지는 않는다. 작은 폰에서 캐릭터를 누르고 문지르기 어려워진다 */
const HOME_SMALL_ZOOM = 0.8;
/** 눕힌 폰처럼 낮은 화면에서도 방을 이보다 작게 줄이지는 않는다 */
const HOME_MIN_ZOOM = 0.6;

/** 평소 방. 그림을 방 아래에 붙인다 */
export const restShot = (roomHeight: number, zoom: number): IShot => ({ zoom, top: roomHeight - ART_HEIGHT * zoom });

/** 외형과 상점의 미리 보기. 위에서 clear만큼 비우고 남는 높이에 서 있는 캐릭터를 채운다 */
export const fittingShot = (width: number, roomHeight: number, clear: number): IShot =>
  restShot(roomHeight, Math.max(MIN_ZOOM, Math.min(FITTING_MAX_ZOOM, width / MIN_WIDTH, (roomHeight - clear) / STANDING_HEIGHT)));

/** 가까이 보기. 방을 당겨 캐릭터를 키우고, 그래도 남는 높이는 천장 쪽과 바닥 앞쪽에 나눈다 */
export const closeShot = (width: number, height: number, restZoom: number): IShot => {
  const zoom = Math.max(restZoom, height / MAX_SPAN, Math.min(height / FULL_SPAN, width / MIN_WIDTH));
  const spare = Math.max(0, height / zoom - ART_HEIGHT);
  return { zoom, top: height - (ART_HEIGHT + Math.min(MAX_FLOOR, spare * 0.5)) * zoom };
};

/** 방 전체 보기. area(그림 좌표)가 화면에 다 들어오게 하고 세로로 가운데에 둔다 */
export const wholeShot = (width: number, height: number, area: { left: number; right: number; top: number; bottom: number }): IShot => {
  const zoom = Math.min(width / (area.right - area.left), height / (area.bottom - area.top));
  return { zoom, top: height / 2 - ((area.top + area.bottom) / 2) * zoom };
};

/**
 * 화면을 다 채운 평소 방. 캐릭터가 위아래 버튼 사이에서 30% 안쪽이 되게 줄이되, 방(roomSpan)보다 넓게 보이거나 폰에서 너무 작아지지 않는 데서 멈춘다. 바닥은 아래 버튼 묶음 위에 놓는다.
 * clear는 위아래에서 버튼이 덮는 높이(px)다. 그려 둔 벽과 바닥의 끝이 보이지 않는 데까지만 올리고 내린다
 */
export const homeShot = (width: number, height: number, clear: { top: number; bottom: number }, roomSpan: number): IShot => {
  const free = height - clear.top - clear.bottom;
  const zoom = Math.min(width / HOME_SPAN, Math.max(HOME_SMALL_ZOOM, width / roomSpan, free / HOME_AIR), Math.max(HOME_MIN_ZOOM, free / HOME_STAND));
  const rest = height - clear.bottom - (ART_HEIGHT + HOME_FLOOR) * zoom;
  const top = rest - Math.max(0, rest - clear.top - HOME_SLACK) * HOME_LIFT;
  return { zoom, top: Math.min(WALL_REACH * zoom, Math.max(top, height - STAGE_FLOOR_END * zoom)) };
};

/** 쉴 때 비추는 가운데(CENTER_X)에서 카메라를 옆으로 밀 수 있는 거리. 방의 양 끝(left, right)보다 바깥은 비추지 않고, 방이 화면에 다 들어오면 방 한가운데에 둔다 */
export const panLimitsOf = (width: number, zoom: number, { left, right }: { left: number; right: number }) => {
  const half = width / zoom / 2;
  const middle = (left + right) / 2 - CENTER_X;
  return { left: Math.min(middle, left + half - CENTER_X), right: Math.max(middle, right - half - CENTER_X) };
};

/** 카메라를 양 끝까지 밀었을 때 화면에 드는 벽과 바닥의 양옆 끝 */
export const seenSpanOf = (width: number, zoom: number, room: { left: number; right: number }) => {
  const half = width / zoom / 2;
  const limits = panLimitsOf(width, zoom, room);
  return { left: CENTER_X + limits.left - half, right: CENTER_X + limits.right + half };
};

/** 캐릭터가 가운데에서 dx만큼 벗어났을 때 카메라를 밀 거리. reach는 캐릭터가 버튼에 가리지 않고 설 수 있는 거리다 */
export const followPan = (dx: number, reach: number) => Math.sign(dx) * Math.max(0, Math.abs(dx) - reach);

/** CSS cubic-bezier(0.32, 0.72, 0, 1). PetSheet가 같은 곡선으로 움직여서 방과 시트 사이가 벌어지지 않는다 */
export const glideAt = (t: number) => {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  let s = t;
  for (let i = 0; i < 8; i++) s -= (0.96 * s * (1 - s) ** 2 + s ** 3 - t) / (0.96 * (1 - s) ** 2 - 1.92 * s * (1 - s) + 3 * s ** 2);
  return 2.16 * s * (1 - s) ** 2 + 3 * s ** 2 * (1 - s) + s ** 3;
};

export const mixShot = (from: IShot, to: IShot, k: number): IShot => ({ zoom: from.zoom + (to.zoom - from.zoom) * k, top: from.top + (to.top - from.top) * k });

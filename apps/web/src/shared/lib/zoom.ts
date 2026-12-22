/** 사진 확대 상태. x, y는 사진 가운데가 원래 자리에서 옮겨 간 거리(px)다 */
export interface IZoom {
  scale: number;
  x: number;
  y: number;
}

export interface IPoint {
  x: number;
  y: number;
}

export interface ISize {
  width: number;
  height: number;
}

export const ZOOM_MAX = 4;
export const ZOOM_DOUBLE_TAP = 2.5;
export const NO_ZOOM: IZoom = { scale: 1, x: 0, y: 0 };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * 시작할 때 손가락(from)이 가리키던 사진 위의 점이 지금 손가락(to) 아래에 오도록 배율을 바꾼다.
 * 두 손가락 가운데가 움직이면 사진도 따라 옮겨진다. center는 옮기기 전 사진의 가운데다.
 */
export const zoomBetween = (start: IZoom, from: IPoint, to: IPoint, scale: number, center: IPoint): IZoom => {
  const next = clamp(scale, 1, ZOOM_MAX);
  const photoX = (from.x - center.x - start.x) / start.scale;
  const photoY = (from.y - center.y - start.y) / start.scale;
  return { scale: next, x: to.x - center.x - next * photoX, y: to.y - center.y - next * photoY };
};

/**
 * 확대한 사진이 화면 가장자리 안쪽으로 들어와 빈 곳이 보이지 않게 옮긴 거리를 줄인다.
 * restY는 옮기기 전 사진 가운데가 화면 가운데에서 떨어진 거리(px)다. 위에 있으면 음수다
 */
export const keepInView = (zoom: IZoom, photo: ISize, view: ISize, restY = 0): IZoom => {
  const maxX = Math.max(0, (photo.width * zoom.scale - view.width) / 2);
  const overY = (photo.height * zoom.scale - view.height) / 2;
  const maxY = Math.abs(overY);
  // 세로가 화면보다 작으면 제자리에 두고, 제자리에서 커지다 가장자리를 넘을 때만 안으로 민다.
  const y = clamp(overY > 0 ? zoom.y : 0, -maxY - restY, maxY - restY);
  // || 0은 -0을 0으로 맞춘다.
  return { scale: zoom.scale, x: clamp(zoom.x, -maxX, maxX) || 0, y: y || 0 };
};

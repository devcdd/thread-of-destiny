/** 미리보기 확대 상태. scale은 1부터고, x와 y는 보이는 자리의 가운데를 한 장의 폭과 높이에 대한 비율(0~1)로 적는다 */
export interface ISheetZoom {
  scale: number;
  x: number;
  y: number;
}

/** 한 장 위의 자리와 상자. 폭과 높이에 대한 비율이다 */
export interface IRatioBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 확대하지 않았을 때 한 장의 크기(w, h)와 미리보기가 쓸 수 있는 자리의 크기(px) */
export interface IZoomFit {
  w: number;
  h: number;
  areaW: number;
  areaH: number;
}

/** 미리보기 가운데에서 떨어진 거리(px) */
export interface IOffset {
  x: number;
  y: number;
}

export const SHEET_ZOOM_MAX = 6;
export const SHEET_ZOOM_DOUBLE_TAP = 2.5;
export const NO_SHEET_ZOOM: ISheetZoom = { scale: 1, x: 0.5, y: 0.5 };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

// 한 장이 쓸 수 있는 자리보다 커지면 그 자리만큼만 보인다. 보이는 몫을 한 장에 대한 비율로 돌려준다.
const shownOf = (scale: number, fit: IZoomFit) => ({ x: Math.min(1, fit.areaW / (fit.w * scale)), y: Math.min(1, fit.areaH / (fit.h * scale)) });

/** 한 장 바깥이 보이지 않게 가운데를 안쪽으로 민다. 자리보다 작은 쪽은 가운데에 둔다 */
export const clampZoom = (zoom: ISheetZoom, fit: IZoomFit): ISheetZoom => {
  const scale = clamp(zoom.scale, 1, SHEET_ZOOM_MAX);
  const shown = shownOf(scale, fit);
  return { scale, x: clamp(zoom.x, shown.x / 2, 1 - shown.x / 2), y: clamp(zoom.y, shown.y / 2, 1 - shown.y / 2) };
};

/** 미리보기 가운데에서 at만큼 떨어진 곳에 있는 한 장 위의 자리 */
export const sheetPointOf = (zoom: ISheetZoom, fit: IZoomFit, at: IOffset) => ({ x: zoom.x + at.x / (fit.w * zoom.scale), y: zoom.y + at.y / (fit.h * zoom.scale) });

/** 시작할 때 from 아래에 있던 한 장 위의 자리가 지금 to 아래에 오게 배율을 바꾼다. 두 손가락 가운데가 움직이면 따라 옮겨진다 */
export const zoomAround = (start: ISheetZoom, fit: IZoomFit, from: IOffset, to: IOffset, scale: number): ISheetZoom => {
  const point = sheetPointOf(start, fit, from);
  const next = clamp(scale, 1, SHEET_ZOOM_MAX);
  return clampZoom({ scale: next, x: point.x - to.x / (fit.w * next), y: point.y - to.y / (fit.h * next) }, fit);
};

/** 손가락이 dx, dy(px)만큼 움직인 만큼 한 장을 따라 옮긴다 */
export const panZoom = (start: ISheetZoom, fit: IZoomFit, dx: number, dy: number): ISheetZoom =>
  clampZoom({ ...start, x: start.x - dx / (fit.w * start.scale), y: start.y - dy / (fit.h * start.scale) }, fit);

/** 한 장 위의 상자가 미리보기 자리를 꽉 채우는 확대 */
export const zoomToBox = (box: IRatioBox, fit: IZoomFit): ISheetZoom =>
  clampZoom({ scale: Math.min(fit.areaW / (box.w * fit.w), fit.areaH / (box.h * fit.h)), x: box.x + box.w / 2, y: box.y + box.h / 2 }, fit);

export const lerpZoom = (from: ISheetZoom, to: ISheetZoom, t: number): ISheetZoom => ({
  scale: from.scale + (to.scale - from.scale) * t,
  x: from.x + (to.x - from.x) * t,
  y: from.y + (to.y - from.y) * t,
});

/** 프레임 좌표로 그린 한 장에서 지금 보이는 자리(viewBox)와 그 자리를 그릴 크기(px) */
export const viewOf = (zoom: ISheetZoom, fit: IZoomFit, frame: { w: number; h: number }) => {
  const { scale, x, y } = clampZoom(zoom, fit);
  const shown = shownOf(scale, fit);
  return {
    view: { x: (x - shown.x / 2) * frame.w, y: (y - shown.y / 2) * frame.h, w: shown.x * frame.w, h: shown.y * frame.h },
    size: { w: fit.w * scale * shown.x, h: fit.h * scale * shown.y },
  };
};

/** 칸 안에서 사진을 얼마나 키우고 어디로 옮겼는지. x, y는 -1~1이고 1이면 사진의 왼쪽(위쪽) 끝이 칸에 붙는다 */
export interface IPlacement {
  zoom: number;
  x: number;
  y: number;
  flip: boolean;
}

export interface IRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** step이 크면 끄는 동안 사진 크기가 툭툭 끊겨 보여서 1%씩 바꾼다 */
export const ZOOM = { min: 1, max: 2.6, step: 0.01 } as const;

export const DEFAULT_PLACEMENT: IPlacement = { zoom: 1, x: 0, y: 0, flip: false };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** 칸을 빈틈없이 덮도록 키운 뒤 zoom만큼 더 키우고 x, y만큼 옮긴 사진의 자리 */
export const coverRect = (slot: IRect, photo: { w: number; h: number }, placement: IPlacement): IRect => {
  const scale = Math.max(slot.w / photo.w, slot.h / photo.h) * clamp(placement.zoom, ZOOM.min, ZOOM.max);
  const w = photo.w * scale;
  const h = photo.h * scale;
  return {
    x: slot.x + (slot.w - w) / 2 + (clamp(placement.x, -1, 1) * (w - slot.w)) / 2,
    y: slot.y + (slot.h - h) / 2 + (clamp(placement.y, -1, 1) * (h - slot.h)) / 2,
    w,
    h,
  };
};

/** 프레임 좌표로 dx, dy만큼 끌었을 때의 자리. 칸 밖으로 넘친 만큼만 움직이고, 넘친 것이 없는 쪽은 그대로 둔다 */
export const panBy = (slot: IRect, photo: { w: number; h: number }, placement: IPlacement, dx: number, dy: number): IPlacement => {
  const rect = coverRect(slot, photo, placement);
  const spareX = rect.w - slot.w;
  const spareY = rect.h - slot.h;
  return {
    ...placement,
    x: spareX > 0.5 ? clamp(placement.x + (2 * dx) / spareX, -1, 1) : placement.x,
    y: spareY > 0.5 ? clamp(placement.y + (2 * dy) / spareY, -1, 1) : placement.y,
  };
};

/** 크기를 바꿔도 보던 곳이 그대로 보이게 x, y는 두고 zoom만 바꾼다 */
export const zoomTo = (placement: IPlacement, zoom: number): IPlacement => ({ ...placement, zoom: clamp(zoom, ZOOM.min, ZOOM.max) });

/** 사진이 이보다 더 늘어나면 저장본에서 흐려 보여서 자리 맞추기에서 알린다 */
export const BLUR_UPSCALE = 1.3;

/** 저장본에서 사진을 원래 화소보다 몇 배 늘려 그리는지. exportScale은 프레임 좌표를 저장본 화소로 바꾸는 배율이다 */
export const upscaleOf = (slot: IRect, photo: { w: number; h: number }, placement: IPlacement, exportScale: number) =>
  photo.w > 0 ? (coverRect(slot, photo, placement).w * exportScale) / photo.w : 1;

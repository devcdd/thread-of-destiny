/** 메뉴를 띄울 곳. 좌표는 모두 화면 기준이다 */
export interface IMenuSpot {
  /** 누른 자리 */
  x: number;
  y: number;
  /** 누른 요소의 자리 */
  rect: Pick<DOMRect, "top" | "bottom">;
  /** 손가락으로 눌렀는지 */
  isTouch: boolean;
}

export interface IMenuPlace {
  left: number;
  top: number;
  /** 아래에 자리가 없어서 위로 올렸는지 */
  isAbove: boolean;
}

interface ISize {
  width: number;
  height: number;
}

// 화면 끝과 메뉴 사이에 남기는 틈
const EDGE = 8;
// 누른 요소와 메뉴 사이의 틈
const GAP = 6;

/**
 * 메뉴의 왼쪽 위 모서리를 정한다. 마우스로 열면 누른 자리에서 오른쪽 아래로 펼치고, 화면을 넘으면 안쪽으로 당기거나 위로 올린다.
 * 손가락으로 열면 누른 요소의 아래에 놓고, 자리가 없으면 위에 놓는다. 손가락 밑에 메뉴가 깔리면 손을 뗄 때 오는 클릭이 메뉴를 고른다
 */
export const placeMenu = (spot: IMenuSpot, menu: ISize, screen: ISize): IMenuPlace => {
  const fitLeft = (left: number) => Math.max(EDGE, Math.min(left, screen.width - menu.width - EDGE));
  if (!spot.isTouch) {
    const isAbove = spot.y + menu.height > screen.height - EDGE;
    return { left: fitLeft(spot.x), top: isAbove ? Math.max(EDGE, spot.y - menu.height) : spot.y, isAbove };
  }
  const isAbove = spot.rect.bottom + GAP + menu.height > screen.height - EDGE;
  return { left: fitLeft(spot.x - menu.width / 2), top: isAbove ? spot.rect.top - GAP - menu.height : spot.rect.bottom + GAP, isAbove };
};

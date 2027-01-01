interface IBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * 캐릭터 머리 위에 띄우는 것의 왼쪽 위 자리(px). hudTop은 말풍선과 이름표가 시작하는 높이고, area는 버튼에 가리지 않는 영역이다.
 * 머리 위에 자리가 모자라면 말풍선을 덮는 대신 발밑으로 내리고, 거기도 모자라면 캐릭터와 말풍선에서 half만큼 떨어진 옆에 둔다. 좁아서 옆에도 못 두면 area 맨 위에 둔다
 */
export const floatSpotOf = ({ anchor, hudTop, area, width, height, half, gap }: { anchor: { x: number; bottom: number }; hudTop: number; area: IBox; width: number; height: number; half: number; gap: number }) => {
  const x = Math.min(Math.max(anchor.x - width / 2, area.left), Math.max(area.left, area.right - width));
  const above = hudTop - gap - height;
  if (above >= area.top) return { x, y: above };
  const below = anchor.bottom + gap;
  if (below + height <= area.bottom) return { x, y: below };
  const right = anchor.x + half + gap;
  if (right + width <= area.right) return { x: right, y: area.top };
  const left = anchor.x - half - gap - width;
  return { x: left >= area.left ? left : x, y: area.top };
};

export interface IFloatPin {
  x: number;
  /** 아래 끝. 줄이 늘어도 먼저 뜬 줄이 밀리지 않게 아래를 붙든다 */
  bottom: number;
  isMoving: boolean;
}

/** 이만큼 벌어지기 전에는 따라가지 않는다. 무게를 옮기거나 폴짝이는 몸짓마다 글자가 흔들리지 않게 한다 */
const LOOSE = 18;

/** 가운데가 x고 아래 끝이 bottom인 것이 box에 걸치는지 */
const touches = (x: number, bottom: number, { width, height }: { width: number; height: number }, box: IBox) =>
  x + width / 2 > box.left && x - width / 2 < box.right && bottom > box.top && bottom - height < box.bottom;

/** 띄운 자리에 붙들어 두고, 침대로 가는 것처럼 캐릭터가 멀어지면 부드럽게 따라간다. 줄이 늘거나 말풍선이 커져서 붙든 자리가 말풍선(bubble)을 덮으면 바로 비킨다 */
export const pinFloat = (pin: IFloatPin | undefined, x: number, bottom: number, size = { width: 0, height: 0 }, bubble?: IBox): IFloatPin => {
  if (!pin) return { x, bottom, isMoving: false };
  if (bubble && touches(pin.x, pin.bottom, size, bubble) && !touches(x, bottom, size, bubble)) return { x, bottom, isMoving: false };
  const far = Math.hypot(x - pin.x, bottom - pin.bottom);
  if (far <= (pin.isMoving ? 1 : LOOSE)) return { ...pin, isMoving: false };
  return { x: pin.x + (x - pin.x) * 0.22, bottom: pin.bottom + (bottom - pin.bottom) * 0.22, isMoving: true };
};

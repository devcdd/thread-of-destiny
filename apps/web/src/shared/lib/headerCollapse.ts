/** 맨 위에서 이만큼까지는 언제나 펼쳐 둔다. 페이지 머리의 높이와 같다 */
export const TOP_ZONE = 56;
/** 한 방향으로 이만큼 이어서 내려야 줄인다. 손가락이 떨리는 정도로는 줄지 않는다 */
export const DOWN_TRAVEL = 24;
/** 위로는 조금만 올려도 바로 펼친다 */
export const UP_TRAVEL = 10;

export interface IHeaderCollapse {
  isCompact: boolean;
  y: number;
  /** 같은 방향으로 이어서 움직인 거리. 아래로 내리면 양수다 */
  travel: number;
}

export const startHeaderCollapse = (y: number): IHeaderCollapse => ({ isCompact: false, y: Math.max(0, y), travel: 0 });

/**
 * 스크롤 위치가 바뀔 때마다 페이지 머리를 줄일지 펼칠지 정한다.
 * maxY는 끝까지 내렸을 때의 위치, jump는 이보다 크게 한 번에 움직이면 손으로 민 것이 아니라고 보는 거리다
 */
export const stepHeaderCollapse = (state: IHeaderCollapse, rawY: number, maxY: number, jump: number): IHeaderCollapse => {
  // iOS는 맨 위와 맨 아래에서 튕기는 동안 범위 밖의 값을 줘서, 되돌아올 때 반대 방향으로 민 것처럼 보인다.
  const y = Math.min(Math.max(rawY, 0), Math.max(maxY, 0));
  const delta = y - state.y;
  if (delta === 0) return state;
  if (y <= TOP_ZONE) return { isCompact: false, y, travel: 0 };
  // 화면을 옮기거나 대화 맨 아래로 보낼 때처럼 코드가 한 번에 옮긴 것은 방향으로 세지 않는다.
  if (Math.abs(delta) > jump) return { ...state, y, travel: 0 };
  const travel = Math.sign(delta) === Math.sign(state.travel) ? state.travel + delta : delta;
  const isCompact = travel >= DOWN_TRAVEL ? true : travel <= -UP_TRAVEL ? false : state.isCompact;
  return { isCompact, y, travel };
};

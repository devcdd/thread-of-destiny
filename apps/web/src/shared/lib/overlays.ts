/** 팝업의 뒤 배경 종류. 앱이 탭바에 같은 농도의 막을 덮는 데 쓴다. sheet는 탭 자리까지 덮어서 앱 탭바를 숨긴다 */
export type TOverlayKind = "modal" | "photo" | "sheet";

export interface IOverlay {
  kind: TOverlayKind;
  /** 열린 차례. Esc를 걸어 둔 곳과 앞뒤를 견줄 수 있게 같은 줄에서 번호를 받는다. 한 번도 열지 않았으면 0이다 */
  order: number;
}

let lastOrder = 0;

/** 팝업이 열리거나 Esc를 받기 시작할 때마다 하나씩 커지는 번호 */
export const nextOrder = () => ++lastOrder;

// 열린 팝업을 연 순서대로 쌓는다. 마지막이 맨 위 팝업이다.
const openOverlays: IOverlay[] = [];
const listeners = new Set<() => void>();

export const subscribeOverlays = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** 숨은 화면이 다시 보여서 도로 여는 팝업은 처음 받은 번호를 지킨다. 겹친 팝업은 안쪽 것부터 다시 열려서 번호를 새로 주면 앞뒤가 뒤집힌다 */
export const openOverlay = (overlay: IOverlay) => {
  if (overlay.order === 0) overlay.order = nextOrder();
  openOverlays.push(overlay);
  openOverlays.sort((a, b) => a.order - b.order);
  listeners.forEach(listener => listener());
};

export const closeOverlay = (overlay: IOverlay) => {
  const index = openOverlays.indexOf(overlay);
  if (index >= 0) openOverlays.splice(index, 1);
  listeners.forEach(listener => listener());
};

/** 이벤트 처리 중에 팝업이 열려 있는지 볼 때 쓴다 */
export const isOverlayOpen = () => openOverlays.length > 0;

/** 맨 위 팝업. 열린 팝업이 없으면 undefined다 */
export const topOverlay = () => openOverlays.at(-1);

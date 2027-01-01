import type { ReactNode } from "react";

/**
 * 그림을 k배로 줄여 세운다. 캐릭터의 키에 견준 크기를 여기서 맞추고, 바깥선의 굵기는 구울 때 정해서 줄여도 가늘어지지 않는다.
 * data-part의 @ 뒤에 적는 축은 함께 줄지 않으니 줄인 뒤의 좌표로 적는다
 */
export const sized =
  <P extends object>(k: number, draw: (props: P) => ReactNode) =>
  (props: P) => <g transform={`scale(${k})`}>{draw(props)}</g>;

import { useRef } from "react";

/** 매번 렌더한 최신 값을 담는 ref. 이펙트를 다시 걸지 않고 그 안에서 최신 콜백이나 값을 읽을 때 쓴다 */
export const useLatestRef = <T>(value: T) => {
  const ref = useRef(value);
  ref.current = value;
  return ref;
};

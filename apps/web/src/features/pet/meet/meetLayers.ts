/** under는 캐릭터 canvas 아래, over는 위다. between은 아래에 그리고 뒤에 선 캐릭터의 자리에만 위에 한 번 더 그린다 */
export type TMeetLayer = "gpu" | "under" | "between" | "over";

/**
 * 깊이 순서로 놓인 것을 GPU로 그린 캐릭터의 앞뒤로 나눈다. GPU 캐릭터는 한 canvas에 모여 있어서,
 * 두 캐릭터 사이에 놓인 것은 어느 한쪽에만 그리면 한 캐릭터와 앞뒤가 뒤바뀐다
 */
export const layersOf = (isOnGpu: readonly boolean[]): TMeetLayer[] => {
  const first = isOnGpu.indexOf(true);
  const last = isOnGpu.lastIndexOf(true);
  return isOnGpu.map((isActor, index) => (isActor ? "gpu" : first < 0 || index < first ? "under" : index < last ? "between" : "over"));
};

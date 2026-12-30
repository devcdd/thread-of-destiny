/** 같은 씨앗이면 늘 같은 차례로 나오는 0에서 1 사이의 수. 두 사람의 화면에 풀과 꽃, 나뭇잎이 똑같이 나게 한다 */
export const seeded = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};

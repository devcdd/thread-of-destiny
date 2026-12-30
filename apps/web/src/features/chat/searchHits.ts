/**
 * 보고 있는 메시지의 앞뒤 검색 결과. hits는 최근 것부터 늘어놓은 것이다.
 * id가 아니라 차례로 찾아서, 보던 메시지가 그 사이 지워져 결과에서 빠져도 이어서 옮겨 갈 수 있다
 */
export const hitsAround = <T extends { seq: number }>(hits: readonly T[], seq: number) => ({
  older: hits.find(hit => hit.seq < seq),
  newer: hits.findLast(hit => hit.seq > seq),
  /** 최근 것부터 센 순서 */
  position: hits.filter(hit => hit.seq >= seq).length,
});

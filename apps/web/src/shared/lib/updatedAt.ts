/** 수정 창을 연 뒤에 누가 같은 것을 고쳤는지. base는 창을 연 때, live는 다시 받은 목록의 updatedAt이다. 예전 서버는 보내지 않아서 그때는 알 수 없다 */
export const isChangedSince = (base: string | undefined, live: string | undefined) =>
  base !== undefined && live !== undefined && Date.parse(live) > Date.parse(base);

/** 서버 pokeMessage와 같은 문장. 푸시를 못 받는 웹 화면의 토스트에 쓴다 */
export const pokeMessage = (name: string, count: number) =>
  count <= 1 ? `${name}님이 콕 찔렀어요!` : `${name}님이 ${count}번 찔렀어요!`;

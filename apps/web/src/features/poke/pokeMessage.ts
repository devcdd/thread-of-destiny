import { josa } from "@/shared/lib/josa";

/** 서버 pokeMessage와 같은 문장. 푸시를 못 받는 웹 화면의 토스트에 쓴다 */
export const pokeMessage = (name: string, count: number) =>
  count <= 1 ? `${name}님이 콕 찔렀어요!` : `${name}님이 ${count.toLocaleString("ko-KR")}번 찔렀어요!`;

/**
 * 찌른 사람에게 보여 줄 문장. delivered가 false면 상대 기기가 없거나 상대가 콕 찌르기 알림을 껐거나 밤에는 조용히 받거나 업무모드인 것인데,
 * 까닭을 말하면 상대의 설정이 드러나서 어느 쪽이든 맞는 받은 소식만 알려 준다
 */
export const pokeResultMessage = (name: string, { count, delivered }: { count: number; delivered: boolean }, isQuiet: boolean) => {
  const did = `${josa(name, "을", "를")} ${count > 1 ? `${count}번` : "콕"} 찔렀어요`;
  if (isQuiet) return `${did}. 살금살금 모드라 알림은 보내지 않았어요`;
  return delivered ? did : `${did}. 받은 소식에서 볼 수 있어요`;
};

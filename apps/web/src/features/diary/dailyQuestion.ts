import { josa } from "@/shared/lib/josa";
import type { IDailyAnswer } from "./api";

/**
 * 질문의 {상대} 자리를 읽는 사람의 상대 이름으로 채운다.
 * {상대:이/가}처럼 쓴 자리는 이름의 받침에 맞춰 앞의 조사나 뒤의 조사를 붙인다.
 */
export const fillQuestion = (body: string, partnerName: string) =>
  body.replace(/\{상대(?::([^/{}]+)\/([^/{}]+))?\}/g, (_whole, withFinal?: string, withoutFinal?: string) =>
    withFinal && withoutFinal ? josa(partnerName, withFinal, withoutFinal) : partnerName,
  );

/**
 * 답 창의 입력칸 상태. 아직 답하지 않았으면 open이고, 답했으면 입력칸을 두지 않는다.
 * 답했는데 쓰던 글이 남아 있으면 leftover다. 다른 기기에서 먼저 답했거나, 여러 번 답할 수 있던 때 쓰다 만 글이다
 */
export const answerFieldOf = (mine: IDailyAnswer[], body: string): "open" | "leftover" | undefined => {
  if (mine.length === 0) return "open";
  const written = body.trim();
  // 남긴 답과 같은 글은 이미 저장된 것이라 남은 글로 치지 않는다.
  return written && !mine.some(each => each.body === written) ? "leftover" : undefined;
};

import { josa } from "@/shared/lib/josa";

/**
 * 질문의 {상대} 자리를 읽는 사람의 상대 이름으로 채운다.
 * {상대:이/가}처럼 쓴 자리는 이름의 받침에 맞춰 앞의 조사나 뒤의 조사를 붙인다.
 */
export const fillQuestion = (body: string, partnerName: string) =>
  body.replace(/\{상대(?::([^/{}]+)\/([^/{}]+))?\}/g, (_whole, withFinal?: string, withoutFinal?: string) =>
    withFinal && withoutFinal ? josa(partnerName, withFinal, withoutFinal) : partnerName,
  );

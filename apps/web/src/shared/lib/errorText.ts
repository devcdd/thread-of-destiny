/** 무엇이 잘못됐는지 사용자에게 알릴 말이 없을 때 쓴다. 서버의 httpx.InternalErrorMessage와 같은 문구다 */
export const TROUBLE_TEXT = "잠시 문제가 생겼어요. 잠시 후 다시 해 주세요";

export const errorText = (reason: unknown) => {
  const text = reason instanceof Error ? reason.message : typeof reason === "string" ? reason : "";
  return text.trim() ? text : TROUBLE_TEXT;
};

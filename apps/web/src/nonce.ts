const toHex = (bytes: Uint8Array) => Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");

export const randomNonce = () => toHex(crypto.getRandomValues(new Uint8Array(32)));

/** 서버는 원문 nonce를 sha256 소문자 hex로 바꿔 애플 토큰의 nonce와 비교한다 */
export const sha256Hex = async (text: string) =>
  toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))));

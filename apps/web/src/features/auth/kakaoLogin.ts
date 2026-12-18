import { exchangeKakaoCode } from "./api";
import { isSameOriginPath } from "@/app/router";

// 카카오 웹 로그인. 서버가 PKCE challenge를 서명한 state에 담아 카카오에 다녀온 뒤 /auth/kakao?code=…로 돌려보낸다.
// code만으로는 세션을 못 받고, 처음 요청한 이 브라우저만 아는 verifier가 있어야 바꿀 수 있다.

const VERIFIER_KEY = "tod.kakao.verifier";
const RETURN_KEY = "tod.kakao.returnTo";
const PENDING_INVITE_KEY = "tod.pendingInvite";
const PENDING_INVITER_KEY = "tod.pendingInviter";

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

export const makePkce = async () => {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(48)));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return { verifier, challenge: base64url(new Uint8Array(digest)) };
};

const storage = {
  get: (key: string) => {
    try {
      return sessionStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string | null) => {
    try {
      if (value === null) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, value);
    } catch {
      // 저장소를 못 쓰면 로그인 뒤 처음 화면으로 돌아간다.
    }
  },
};

/** 카카오 로그인 페이지로 보낸다. 끝나면 지금 보던 주소로 돌아온다 */
export const startKakaoLogin = async () => {
  const { verifier, challenge } = await makePkce();
  storage.set(VERIFIER_KEY, verifier);
  const here = location.pathname + location.search;
  storage.set(RETURN_KEY, isSameOriginPath(here) ? here : "/");
  const query = new URLSearchParams({ redirect_to: `${location.origin}/auth/kakao`, code_challenge: challenge });
  location.href = `/api/auth/kakao/start?${query}`;
};

const KAKAO_ERRORS: Record<string, string> = {
  access_denied: "카카오 로그인을 취소했어요.",
  state_mismatch: "로그인을 시작한 브라우저에서 이어지지 않았어요. 이 화면에서 처음부터 다시 시도해 주세요.",
  state_expired: "로그인 시간이 지났어요. 처음부터 다시 로그인해 주세요.",
};

/** 로그인을 시작한 화면의 주소. 로그인 화면 주소로 돌아가면 다시 로그인 화면이 떠서 처음 화면으로 보낸다 */
export const kakaoReturnPath = () => {
  const returnTo = storage.get(RETURN_KEY);
  return returnTo && isSameOriginPath(returnTo) && !returnTo.startsWith("/auth/") ? returnTo : "/";
};

/** /auth/kakao 화면에서 부른다. 성공하면 돌아갈 주소를 준다 */
export const completeKakaoLogin = async (params: URLSearchParams) => {
  const error = params.get("error");
  if (error) throw new Error(KAKAO_ERRORS[error] ?? "카카오 로그인에 실패했어요. 다시 시도해 주세요.");
  const code = params.get("code");
  const verifier = storage.get(VERIFIER_KEY);
  if (!code || !verifier) throw new Error("로그인 정보가 없어요. 처음부터 다시 시도해 주세요.");
  await exchangeKakaoCode(code, verifier);
  storage.set(VERIFIER_KEY, null);
  const returnTo = kakaoReturnPath();
  storage.set(RETURN_KEY, null);
  return returnTo;
};

/** 초대 링크에서 "맞아요"를 누른 뒤 로그인, 닉네임 설정을 거치는 동안 초대 코드와 초대한 사람 이름을 들고 있는다 */
export const pendingInvite = {
  get: () => storage.get(PENDING_INVITE_KEY),
  /** 닉네임 화면에서 누구와 이어지는지, 연결에 실패했을 때 누구에게 새 링크를 받을지 알리는 데 쓴다. 초대 코드는 받은 뒤에 쓰이거나 만료돼서 이름을 다시 물을 수 없다 */
  inviterName: () => storage.get(PENDING_INVITER_KEY),
  set: (code: string | null, inviterName?: string) => {
    storage.set(PENDING_INVITE_KEY, code);
    storage.set(PENDING_INVITER_KEY, code === null ? null : (inviterName ?? null));
  },
};

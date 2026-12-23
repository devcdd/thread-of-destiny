import { type ISession, type TDevKey, loadSession, saveSession, post, request } from "@/shared/api/client";
import { lastLoginMethod } from "./loginMethod";

export interface IProviders {
  apple: boolean;
  /** 웹의 카카오 로그인(REST) */
  kakao: boolean;
  /** 앱의 네이티브 카카오 로그인 */
  kakaoNative: boolean;
  dev: boolean;
  /** 이메일 로그인. 예전 서버는 보내지 않는다 */
  email?: boolean;
}

export const getProviders = () => request<IProviders>("/api/auth/providers");

/** 카카오 로그인을 마친 뒤 code와 PKCE verifier를 세션으로 바꾼다 */
export const exchangeKakaoCode = async (code: string, codeVerifier: string) => {
  const session = await post<ISession>("/api/auth/kakao/exchange", { code, codeVerifier });
  saveSession({ accessToken: session.accessToken, refreshToken: session.refreshToken });
  lastLoginMethod.set("kakao");
};

/** 앱이 카카오 SDK로 받은 액세스 토큰을 세션으로 바꾼다 */
export const kakaoNativeSignIn = async (accessToken: string) => {
  const session = await post<ISession>("/api/auth/kakao/native", { accessToken });
  saveSession({ accessToken: session.accessToken, refreshToken: session.refreshToken });
  lastLoginMethod.set("kakao");
};

export const devSignIn = async (key: TDevKey) => {
  const session = await post<ISession>("/api/auth/dev", { key });
  saveSession({ accessToken: session.accessToken, refreshToken: session.refreshToken, devKey: key });
};

export const emailSignIn = async (email: string, password: string) => {
  const session = await post<ISession>("/api/auth/email", { email, password });
  saveSession({ accessToken: session.accessToken, refreshToken: session.refreshToken });
  lastLoginMethod.set("email");
};

export const appleSignIn = async (credential: { idToken: string; nonce: string; code?: string; redirectUri?: string }) => {
  const session = await post<ISession>("/api/auth/apple", credential);
  saveSession({ accessToken: session.accessToken, refreshToken: session.refreshToken });
  lastLoginMethod.set("apple");
};

export const signOut = async () => {
  const session = loadSession();
  saveSession(undefined);
  if (session) await post("/api/auth/signout", { refreshToken: session.refreshToken }).catch(() => undefined);
};

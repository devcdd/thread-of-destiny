import { randomNonce, sha256Hex } from "./nonce";
import { callNative, HAS_NATIVE_BRIDGE } from "./shell";

const SERVICE_ID = import.meta.env.VITE_APPLE_SERVICE_ID as string | undefined;
const REDIRECT_URI = import.meta.env.VITE_APPLE_REDIRECT_URI as string | undefined;
const APPLE_JS = "https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js";

interface IAppleIDAuth {
  init(config: { clientId: string; scope: string; redirectURI: string; nonce: string; usePopup: boolean }): void;
  signIn(): Promise<{ authorization: { id_token: string } }>;
}

/** 사용자가 로그인 창을 닫았다. 실패로 알리지 않는다 */
export class AppleSignInCancelled extends Error {}

/** 앱 안이면 네이티브 로그인을, 브라우저면 Services ID가 빌드에 들어 있어야 쓸 수 있다 */
export const CAN_SIGN_IN_WITH_APPLE = HAS_NATIVE_BRIDGE || Boolean(SERVICE_ID && REDIRECT_URI);

let scriptLoading: Promise<IAppleIDAuth> | undefined;

const loadAppleJS = () => {
  scriptLoading ??= new Promise<IAppleIDAuth>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = APPLE_JS;
    script.onload = () => {
      const auth = (window as { AppleID?: { auth: IAppleIDAuth } }).AppleID?.auth;
      if (auth) resolve(auth);
      else reject(new Error("애플 로그인 스크립트를 읽지 못했어요"));
    };
    script.onerror = () => {
      scriptLoading = undefined;
      reject(new Error("애플 로그인 스크립트를 불러오지 못했어요"));
    };
    document.head.append(script);
  });
  return scriptLoading;
};

/** 팝업은 클릭 직후에 열려야 Safari가 막지 않아서, 로그인 화면이 뜰 때 스크립트를 미리 받아 둔다 */
export const preloadAppleSignIn = () => {
  if (!HAS_NATIVE_BRIDGE && SERVICE_ID && REDIRECT_URI) void loadAppleJS().catch(() => undefined);
};

const webIdToken = async (hashedNonce: string) => {
  if (!SERVICE_ID || !REDIRECT_URI) throw new Error("애플 로그인은 아직 준비 중이에요");
  const auth = await loadAppleJS();
  auth.init({ clientId: SERVICE_ID, scope: "email", redirectURI: REDIRECT_URI, nonce: hashedNonce, usePopup: true });
  try {
    const { authorization } = await auth.signIn();
    return authorization.id_token;
  } catch (reason) {
    // 애플 JS는 Error가 아니라 { error: "popup_closed_by_user" } 같은 객체로 reject한다.
    const code = (reason as { error?: string } | undefined)?.error;
    if (code === "popup_closed_by_user" || code === "user_cancelled_authorize") throw new AppleSignInCancelled();
    throw new Error("애플 로그인을 마치지 못했어요");
  }
};

const nativeIdToken = async (hashedNonce: string) => {
  try {
    return await callNative<string>({ type: "appleSignIn", nonce: hashedNonce });
  } catch (reason) {
    if (reason instanceof Error && reason.message === "canceled") throw new AppleSignInCancelled();
    throw reason;
  }
};

/**
 * 애플에서 id_token을 받는다. 애플에는 nonce의 sha256(hex)만 넘기고, 원문은 서버에 보내서
 * 서버가 다시 해시해 토큰 안의 값과 맞춰 본다(server/auth.go verifyAppleIDToken).
 */
export const requestAppleIdToken = async () => {
  const nonce = randomNonce();
  const hashedNonce = await sha256Hex(nonce);
  const idToken = HAS_NATIVE_BRIDGE ? await nativeIdToken(hashedNonce) : await webIdToken(hashedNonce);
  return { idToken, nonce };
};

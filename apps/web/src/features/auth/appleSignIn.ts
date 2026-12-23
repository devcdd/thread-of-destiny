import { randomNonce, sha256Hex } from "./nonce";
import { callNative, HAS_NATIVE_BRIDGE } from "@/shared/lib/shell";

const SERVICE_ID = import.meta.env.VITE_APPLE_SERVICE_ID as string | undefined;
const REDIRECT_URI = import.meta.env.VITE_APPLE_REDIRECT_URI as string | undefined;
const APPLE_JS = "https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js";

interface IAppleIDAuth {
  init(config: { clientId: string; scope: string; redirectURI: string; nonce: string; usePopup: boolean }): void;
  signIn(): Promise<{ authorization: { id_token: string; code?: string } }>;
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

// Safari는 클릭 처리 중에 바로 연 팝업만 허용한다. 클릭 뒤에 nonce 해시나 스크립트 로딩을 await하면
// 팝업이 막혀 signIn이 실패한다. 그래서 로그인 화면이 뜰 때 nonce를 만들고 init까지 마쳐 두고,
// 클릭하면 다른 await 없이 곧바로 signIn을 부른다.
let prepared: { auth: IAppleIDAuth; nonce: string } | undefined;
let preparing: Promise<void> | undefined;

const prepareWeb = () => {
  preparing ??= (async () => {
    if (!SERVICE_ID || !REDIRECT_URI) return;
    const auth = await loadAppleJS();
    const nonce = randomNonce();
    auth.init({ clientId: SERVICE_ID, scope: "email", redirectURI: REDIRECT_URI, nonce: await sha256Hex(nonce), usePopup: true });
    prepared = { auth, nonce };
  })().finally(() => {
    preparing = undefined;
  });
  return preparing;
};

export const preloadAppleSignIn = () => {
  if (!HAS_NATIVE_BRIDGE) void prepareWeb().catch(() => undefined);
};

const WEB_ERRORS: Record<string, string> = {
  popup_blocked_by_browser: "브라우저가 애플 로그인 창을 막았어요. 팝업 차단을 풀고 다시 눌러 주세요.",
};

const webSignIn = async () => {
  const ready = prepared;
  // 준비가 안 끝났으면 이번 클릭에서는 팝업을 열 수 없다. 준비를 마치고 한 번 더 누르게 한다.
  if (!ready) {
    await prepareWeb();
    throw new Error("애플 로그인을 준비했어요. 한 번 더 눌러 주세요.");
  }
  // 같은 nonce를 두 번 쓰지 않게 바로 비우고, 다음 시도를 위해 새로 준비한다.
  prepared = undefined;
  const signingIn = ready.auth.signIn();
  void prepareWeb().catch(() => undefined);
  try {
    const { authorization } = await signingIn;
    return { idToken: authorization.id_token, code: authorization.code, nonce: ready.nonce };
  } catch (reason) {
    // 애플 JS는 Error가 아니라 { error: "popup_closed_by_user" } 같은 객체로 reject한다.
    const code = (reason as { error?: string } | undefined)?.error ?? "unknown";
    if (code === "popup_closed_by_user" || code === "user_cancelled_authorize") throw new AppleSignInCancelled();
    throw new Error(WEB_ERRORS[code] ?? `애플 로그인을 마치지 못했어요 (${code})`);
  }
};

interface IAppleCredential {
  idToken: string;
  code?: string;
  /** code를 받을 때 애플에 넘긴 주소. Android 앱만 돌려준다 */
  redirectUri?: string;
}

// 예전 iOS 앱은 id_token 문자열만, 지금 앱은 code도 함께 돌려준다.
const nativeCredential = async (hashedNonce: string): Promise<IAppleCredential> => {
  try {
    const result = await callNative<string | IAppleCredential>({ type: "appleSignIn", nonce: hashedNonce });
    return typeof result === "string" ? { idToken: result } : result;
  } catch (reason) {
    if (reason instanceof Error && reason.message === "canceled") throw new AppleSignInCancelled();
    throw reason;
  }
};

/**
 * 애플에서 id_token과 authorization code를 받는다. code는 서버가 탈퇴할 때 애플 토큰을 철회하려고 받아 둔다. 애플에는 nonce의 sha256(hex)만 넘기고, 원문은 서버에 보내서
 * 서버가 다시 해시해 토큰 안의 값과 맞춰 본다(server/internal/account/auth.go verifyAppleIDToken).
 * 웹은 팝업 차단을 피하려고 클릭 핸들러 안에서 await 없이 바로 불러야 한다.
 */
export const requestAppleCredential = async (): Promise<IAppleCredential & { nonce: string }> => {
  if (!HAS_NATIVE_BRIDGE) return webSignIn();
  const nonce = randomNonce();
  return { ...(await nativeCredential(await sha256Hex(nonce))), nonce };
};

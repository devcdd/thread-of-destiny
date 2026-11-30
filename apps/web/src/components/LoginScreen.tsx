import { useEffect, useState } from "react";
import { appleSignIn, kakaoNativeSignIn, type IProviders } from "../api";
import { AppleSignInCancelled, CAN_SIGN_IN_WITH_APPLE, preloadAppleSignIn, requestAppleIdToken } from "../appleSignIn";
import { haptic } from "../haptics";
import { startKakaoLogin } from "../kakaoLogin";
import { callNative, HAS_NATIVE_BRIDGE } from "../shell";

/**
 * 애플, 카카오 로그인 버튼. 초대 받기 화면에서도 쓴다.
 * 웹의 카카오는 로그인 페이지로 이동했다가 돌아온다. 애플과 앱의 카카오(카카오톡 앱 또는 SDK 창)는
 * 이 화면을 떠나지 않고 끝난 뒤 onSignedIn을 부른다
 */
export const LoginButtons = ({ providers, onSignedIn }: { providers?: IProviders; onSignedIn: () => void }) => {
  const [notice, setNotice] = useState<string>();
  const [isMoving, setIsMoving] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  useEffect(preloadAppleSignIn, []);

  const apple = async () => {
    if (!providers?.apple || !CAN_SIGN_IN_WITH_APPLE) {
      setNotice("애플 로그인은 아직 준비 중이에요.");
      return;
    }
    setNotice(undefined);
    setIsSigningIn(true);
    try {
      const { idToken, nonce } = await requestAppleIdToken();
      await appleSignIn(idToken, nonce);
      haptic("success");
      onSignedIn();
    } catch (reason) {
      if (reason instanceof AppleSignInCancelled) return;
      haptic("error");
      setNotice(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setIsSigningIn(false);
    }
  };
  const kakaoInApp = async () => {
    setNotice(undefined);
    setIsSigningIn(true);
    try {
      const accessToken = await callNative<string>({ type: "kakaoSignIn" });
      await kakaoNativeSignIn(accessToken);
      haptic("success");
      onSignedIn();
    } catch (reason) {
      if (reason instanceof Error && reason.message === "canceled") return;
      haptic("error");
      setNotice(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setIsSigningIn(false);
    }
  };
  const kakao = () => {
    if (HAS_NATIVE_BRIDGE && providers?.kakaoNative) {
      void kakaoInApp();
      return;
    }
    if (!providers?.kakao) {
      setNotice("카카오 로그인은 아직 준비 중이에요.");
      return;
    }
    setIsMoving(true);
    startKakaoLogin().catch(() => {
      setIsMoving(false);
      haptic("error");
      setNotice("카카오 로그인을 시작하지 못했어요.");
    });
  };
  return (
    <div className="flex w-full flex-col gap-3">
      <button
        type="button"
        disabled={isSigningIn}
        onClick={() => void apple()}
        className="flex h-12 items-center justify-center gap-2 rounded-xl bg-black font-sans text-[15px] font-semibold text-white disabled:opacity-60"
      >
        <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden>
          <path d="M16.37 12.62c-.02-2.13 1.74-3.15 1.82-3.2-1-1.45-2.54-1.65-3.08-1.67-1.31-.13-2.56.77-3.22.77-.67 0-1.69-.75-2.78-.73-1.43.02-2.75.83-3.48 2.11-1.49 2.58-.38 6.39 1.07 8.48.71 1.02 1.55 2.17 2.65 2.13 1.07-.04 1.47-.69 2.76-.69 1.29 0 1.65.69 2.78.67 1.15-.02 1.87-1.04 2.57-2.07.81-1.18 1.14-2.33 1.16-2.39-.03-.01-2.22-.85-2.25-3.41zM14.26 6.36c.59-.71.98-1.7.87-2.69-.85.03-1.88.57-2.49 1.28-.55.63-1.03 1.64-.9 2.61.95.07 1.92-.48 2.52-1.2z" />
        </svg>
        Apple로 계속하기
      </button>
      <button
        type="button"
        disabled={isMoving || isSigningIn}
        onClick={kakao}
        className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[#FEE500] font-sans text-[15px] font-semibold text-black/85"
      >
        <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden>
          <path d="M12 3.5c-5.25 0-9.5 3.33-9.5 7.44 0 2.66 1.78 5 4.46 6.31-.2.73-.71 2.63-.81 3.04-.13.5.18.5.39.36.16-.1 2.55-1.73 3.58-2.43.61.09 1.24.14 1.88.14 5.25 0 9.5-3.33 9.5-7.42S17.25 3.5 12 3.5z" />
        </svg>
        {isMoving ? "카카오로 이동하는 중" : "카카오로 계속하기"}
      </button>
      {notice && <p className="mt-1 text-center text-[0.9rem] text-muted">{notice}</p>}
    </div>
  );
};

export const LoginScreen = ({ providers, onSignedIn }: { providers?: IProviders; onSignedIn: () => void }) => (
  <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center px-6 pb-24">
    <h1 className="w-full max-w-80">
      <img src="/logo.svg" alt="운명의 실" className="w-full" />
    </h1>
    <p className="mt-3 text-center text-muted">같이 있지 않아도 우리는 연결되어 있어</p>
    <div className="mt-12 w-full">
      <LoginButtons providers={providers} onSignedIn={onSignedIn} />
    </div>
    {providers?.dev && (
      <p className="mt-8 text-center text-[0.85rem] text-muted">
        테스트할 때는 오른쪽 아래 버튼으로 남자, 여자, 새 사람 모드로 들어갈 수 있어요.
      </p>
    )}
  </main>
);

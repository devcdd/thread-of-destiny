import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { appleSignIn, kakaoNativeSignIn, type IProviders } from "../api";
import { AppleSignInCancelled, CAN_SIGN_IN_WITH_APPLE, preloadAppleSignIn, requestAppleIdToken } from "../appleSignIn";
import { haptic } from "../haptics";
import { startKakaoLogin } from "../kakaoLogin";
import { callNative, HAS_NATIVE_BRIDGE } from "../shell";

// 애플 가이드라인은 직접 그린 애플 로고를 금지한다. 애플 서버가 그려 주는 공식 버튼 이미지를 버튼 폭에 맞춰 받는다.
// 어두운 배경에서는 검은 버튼을 쓰지 말라고 해서 다크 모드에서는 흰 버튼으로 바꾼다.
const APPLE_BUTTON_HEIGHT = 48;

const appleButtonImage = (width: number, color: "black" | "white") =>
  `https://appleid.cdn-apple.com/appleid/button?${new URLSearchParams({
    height: String(APPLE_BUTTON_HEIGHT),
    width: String(width),
    color,
    border: "false",
    type: "continue",
    border_radius: "12",
    locale: "ko_KR",
    scale: "3",
  })}`;

const AppleButton = ({ disabled, onClick }: { disabled: boolean; onClick: () => void }) => {
  const ref = useRef<HTMLButtonElement>(null);
  const [width, setWidth] = useState<number>();
  useLayoutEffect(() => {
    const button = ref.current;
    if (!button) return;
    // 가이드라인의 최소 폭이 140pt다.
    const measure = () => setWidth(Math.max(140, Math.floor(button.getBoundingClientRect().width)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(button);
    return () => observer.disconnect();
  }, []);
  return (
    <button
      ref={ref}
      type="button"
      aria-label="Apple로 계속하기"
      disabled={disabled}
      onClick={onClick}
      className="relative h-12 overflow-hidden rounded-xl bg-black disabled:opacity-60 dark:bg-white"
    >
      {width && (
        <>
          <img src={appleButtonImage(width, "black")} alt="" className="absolute inset-0 size-full dark:hidden" />
          <img src={appleButtonImage(width, "white")} alt="" className="absolute inset-0 hidden size-full dark:block" />
        </>
      )}
    </button>
  );
};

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
      <AppleButton disabled={isSigningIn} onClick={() => void apple()} />
      {/* 글자 크기는 애플 공식 버튼(버튼 높이의 43%)에 맞춘다. */}
      <button
        type="button"
        disabled={isMoving || isSigningIn}
        onClick={kakao}
        className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[#FEE500] font-sans text-[20px] font-medium text-black/85"
      >
        <svg viewBox="0 0 24 24" className="size-6 fill-current" aria-hidden>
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

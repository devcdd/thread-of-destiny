import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { appleSignIn, emailSignIn, kakaoNativeSignIn, type IProviders } from "@/features/auth/api";
import { AppleSignInCancelled, CAN_SIGN_IN_WITH_APPLE, preloadAppleSignIn, requestAppleCredential } from "@/features/auth/appleSignIn";
import { haptic } from "@/shared/lib/haptics";
import { startKakaoLogin } from "@/features/auth/kakaoLogin";
import { lastLoginMethod, type TLoginMethod } from "@/features/auth/loginMethod";
import { APP_INTRO } from "@/shared/lib/appIntro";
import { callNative, HAS_NATIVE_BRIDGE } from "@/shared/lib/shell";
import { errorText } from "@/shared/lib/errorText";
import { focusNextOnEnter } from "@/shared/lib/keyboard";
import { PolicyLink } from "@/features/account/components/PolicyLink";
import { ChevronIcon, cx, INK_BUTTON_OFF, TAP_AREA_Y } from "@/shared/ui/ui";

// 애플 가이드라인은 직접 그린 애플 로고를 금지한다. 애플 서버가 그려 주는 공식 버튼 이미지를 버튼 폭에 맞춰 받는다.
// 어두운 배경에서는 검은 버튼을 쓰지 말라고 해서 다크 모드에서는 흰 버튼으로 바꾼다.
// 이미지 높이가 px로 고정이라 버튼도 글꼴 설정(rem)을 따르지 않고 48px로 둔다.
const APPLE_BUTTON_HEIGHT = 48;

/** 로그인과 초대 화면의 카카오 버튼. 높이와 글자 크기는 애플 공식 버튼(버튼 높이의 43%)에 맞춘다 */
export const KAKAO_BUTTON =
  "flex h-[48px] items-center justify-center gap-2 rounded-xl bg-[#FEE500] font-sans text-[20px] font-medium text-black/85 enabled:active:opacity-60";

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
      disabled={disabled}
      onClick={onClick}
      className="relative h-[48px] overflow-hidden rounded-xl bg-black font-sans text-[20px] font-medium text-white enabled:active:opacity-60 disabled:opacity-60 dark:bg-white dark:text-black"
    >
      {/* 공식 버튼 그림이 이 글자를 덮는다. 그림을 받지 못하면 글자가 남아서 무슨 버튼인지 알 수 있다. */}
      Apple로 계속하기
      {width && (
        <>
          <span className="absolute inset-0 bg-size-[100%_100%] dark:hidden" style={{ backgroundImage: `url("${appleButtonImage(width, "black")}")` }} />
          <span className="absolute inset-0 hidden bg-size-[100%_100%] dark:block" style={{ backgroundImage: `url("${appleButtonImage(width, "white")}")` }} />
        </>
      )}
    </button>
  );
};

class SignInStuck extends Error {}

const STUCK_MS = 4000;

/**
 * 카카오톡 같은 다른 앱에 다녀온 뒤 앱이 답을 주지 않으면 버튼이 영영 잠긴다.
 * 화면이 다시 보이고 STUCK_MS 안에 답이 없으면 SignInStuck으로 끝내고, 그 뒤에 온 답은 버린다
 */
const untilStuck = <T,>(task: Promise<T>) =>
  new Promise<T>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cleanup = () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", watch);
    };
    const watch = () => {
      clearTimeout(timer);
      if (document.visibilityState !== "visible") return;
      timer = setTimeout(() => {
        cleanup();
        reject(new SignInStuck());
      }, STUCK_MS);
    };
    document.addEventListener("visibilitychange", watch);
    task.then(
      value => {
        cleanup();
        resolve(value);
      },
      (reason: unknown) => {
        cleanup();
        reject(reason);
      },
    );
  });

const STUCK_NOTICE = "로그인이 끝나지 않았어요. 다시 눌러 주세요.";

const EMAIL_FIELD = "h-12 w-full min-w-0 rounded-xl border border-line bg-card px-4 text-ink outline-none focus:border-ink/40";

/** 이메일 로그인. 회원가입은 아직 없어서 서버에서 만든 계정만 들어온다. 버튼을 눌러 펼치고 접으며, 지난번에 이메일로 들어왔으면 펼친 채로 시작한다 */
const EmailLogin = ({ disabled, last, onSignedIn }: { disabled: boolean; last?: TLoginMethod; onSignedIn: () => void }) => {
  const [isOpen, setIsOpen] = useState(last === "email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [error, setError] = useState<string>();
  const formId = useId();
  return (
    <>
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={formId}
        onClick={() => setIsOpen(open => !open)}
        className={cx("mx-auto -my-1 flex items-center gap-0.5 px-2 py-2 text-[0.9rem] text-muted hover:text-ink active:opacity-60", TAP_AREA_Y)}
      >
        따로 받은 이메일 계정으로 로그인
        <span className={cx("transition-transform", isOpen ? "-rotate-90" : "rotate-90")}>
          <ChevronIcon direction="right" />
        </span>
      </button>
      {isOpen && (
        <form
          id={formId}
          className="flex flex-col gap-2"
          onSubmit={event => {
            event.preventDefault();
            setIsSigningIn(true);
            setError(undefined);
            emailSignIn(email, password)
              .then(() => {
                haptic("success");
                onSignedIn();
              })
              .catch((reason: unknown) => {
                haptic("error");
                setError(errorText(reason));
              })
              .finally(() => setIsSigningIn(false));
          }}
        >
          <p className="mb-1 text-center text-[0.85rem] break-keep text-muted">처음이라면 카카오나 Apple로 시작해 주세요.</p>
          <input
            type="email"
            aria-label="이메일"
            placeholder="이메일"
            autoComplete="username"
            autoCapitalize="none"
            enterKeyHint="next"
            onKeyDown={focusNextOnEnter}
            required
            value={email}
            onChange={event => setEmail(event.target.value)}
            className={EMAIL_FIELD}
          />
          <input
            type="password"
            aria-label="비밀번호"
            placeholder="비밀번호"
            autoComplete="current-password"
            // 마지막 칸이라 Enter로 바로 로그인한다.
            enterKeyHint="go"
            required
            value={password}
            onChange={event => setPassword(event.target.value)}
            className={EMAIL_FIELD}
          />
          <button
            type="submit"
            disabled={disabled || isSigningIn || !email.trim() || !password}
            className={cx("h-12 rounded-xl bg-ink font-bold text-paper enabled:active:opacity-60", INK_BUTTON_OFF)}
          >
            {isSigningIn ? "로그인하는 중" : "이메일로 로그인"}
          </button>
          {error && <p className="text-center text-[0.9rem] text-thread">{error}</p>}
        </form>
      )}
    </>
  );
};

const LastUsed = ({ method, last }: { method: TLoginMethod; last?: TLoginMethod }) =>
  method === last ? <p className="-mt-1.5 text-center text-[0.8rem] text-muted">지난번에 쓴 방법이에요</p> : null;

/**
 * 애플, 카카오 로그인 버튼. 초대 받기 화면에서도 쓴다.
 * 웹의 카카오는 로그인 페이지로 이동했다가 돌아온다. 애플과 앱의 카카오(카카오톡 앱 또는 SDK 창)는
 * 이 화면을 떠나지 않고 끝난 뒤 onSignedIn을 부른다
 */
export const LoginButtons = ({ providers, onSignedIn }: { providers?: IProviders; onSignedIn: () => void }) => {
  const [notice, setNotice] = useState<string>();
  const [isMoving, setIsMoving] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [last] = useState(lastLoginMethod.get);
  useEffect(preloadAppleSignIn, []);

  const apple = async () => {
    if (!providers?.apple || !CAN_SIGN_IN_WITH_APPLE) {
      setNotice("애플 로그인은 아직 준비 중이에요.");
      return;
    }
    setNotice(undefined);
    setIsSigningIn(true);
    try {
      await appleSignIn(await untilStuck(requestAppleCredential()));
      haptic("success");
      onSignedIn();
    } catch (reason) {
      if (reason instanceof AppleSignInCancelled) return;
      if (reason instanceof SignInStuck) {
        setNotice(STUCK_NOTICE);
        return;
      }
      haptic("error");
      setNotice(errorText(reason));
    } finally {
      setIsSigningIn(false);
    }
  };
  const kakaoInApp = async () => {
    setNotice(undefined);
    setIsSigningIn(true);
    try {
      const accessToken = await untilStuck(callNative<string>({ type: "kakaoSignIn" }));
      await kakaoNativeSignIn(accessToken);
      haptic("success");
      onSignedIn();
    } catch (reason) {
      if (reason instanceof Error && reason.message === "canceled") return;
      if (reason instanceof SignInStuck) {
        setNotice(STUCK_NOTICE);
        return;
      }
      haptic("error");
      setNotice(errorText(reason));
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
      <LastUsed method="apple" last={last} />
      <button
        type="button"
        disabled={isMoving || isSigningIn}
        onClick={kakao}
        className={KAKAO_BUTTON}
      >
        <svg viewBox="0 0 24 24" className="size-6 fill-current" aria-hidden>
          <path d="M12 3.5c-5.25 0-9.5 3.33-9.5 7.44 0 2.66 1.78 5 4.46 6.31-.2.73-.71 2.63-.81 3.04-.13.5.18.5.39.36.16-.1 2.55-1.73 3.58-2.43.61.09 1.24.14 1.88.14 5.25 0 9.5-3.33 9.5-7.42S17.25 3.5 12 3.5z" />
        </svg>
        {isMoving ? "카카오로 이동하는 중" : "카카오로 계속하기"}
      </button>
      <LastUsed method="kakao" last={last} />
      {providers?.email && <EmailLogin disabled={isMoving || isSigningIn} last={last} onSignedIn={onSignedIn} />}
      {notice && <p className="mt-1 text-center text-[0.9rem] text-thread">{notice}</p>}
      <p className="mt-1 text-center text-[0.8rem] break-keep text-muted">
        만 14세 이상만 가입할 수 있어요.
        <br />
        계속하면 <PolicyLink path="/terms" className="underline underline-offset-2" />과{" "}
        <PolicyLink path="/privacy" className="underline underline-offset-2" />에 동의하게 돼요.
      </p>
    </div>
  );
};

export const LoginScreen = ({ providers, onSignedIn }: { providers?: IProviders; onSignedIn: () => void }) => (
  <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-24">
    <h1 className="w-full max-w-80">
      <img src="/logo.svg" alt="운명의 실" className="w-full" />
    </h1>
    <p className="mt-3 text-center text-muted">같이 있지 않아도 우리는 연결되어 있어</p>
    <p className="mt-4 text-center break-keep whitespace-pre-line">{APP_INTRO}</p>
    <div className="mt-10 w-full">
      <LoginButtons providers={providers} onSignedIn={onSignedIn} />
    </div>
    {providers?.dev && (
      <p className="mt-8 text-center text-[0.85rem] text-muted">
        테스트할 때는 오른쪽 아래 버튼으로 남자, 여자, 새 사람 모드로 들어갈 수 있어요.
      </p>
    )}
    <p className="mt-10 text-[0.85rem] text-muted">
      <PolicyLink path="/support" className="underline-offset-4 hover:underline" />
    </p>
  </main>
);

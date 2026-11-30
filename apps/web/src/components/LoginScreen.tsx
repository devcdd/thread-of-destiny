import { useState } from "react";
import type { IProviders } from "../api";
import { ThreadMark } from "./ThreadMark";

/** 애플과 카카오 로그인은 버튼만 있다. 서버에 키를 채우면 providers가 true로 바뀐다 */
export const LoginScreen = ({ providers }: { providers?: IProviders }) => {
  const [notice, setNotice] = useState<string>();
  const tryLogin = (name: string, isReady: boolean | undefined) =>
    setNotice(isReady ? `${name} 로그인은 곧 붙일 예정이에요.` : `${name} 로그인은 아직 준비 중이에요.`);

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center px-6 pb-24">
      <ThreadMark className="mb-6 w-40" />
      <h1 className="text-[2rem] font-bold">운명의 실</h1>
      <p className="mt-2 text-center text-muted">같이 있지 않아도 우리는 연결되어 있어</p>
      <div className="mt-12 flex w-full flex-col gap-3">
        <button
          type="button"
          onClick={() => tryLogin("애플", providers?.apple)}
          className="flex h-12 items-center justify-center gap-2 rounded-xl bg-black font-sans text-[15px] font-semibold text-white"
        >
          <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden>
            <path d="M16.37 12.62c-.02-2.13 1.74-3.15 1.82-3.2-1-1.45-2.54-1.65-3.08-1.67-1.31-.13-2.56.77-3.22.77-.67 0-1.69-.75-2.78-.73-1.43.02-2.75.83-3.48 2.11-1.49 2.58-.38 6.39 1.07 8.48.71 1.02 1.55 2.17 2.65 2.13 1.07-.04 1.47-.69 2.76-.69 1.29 0 1.65.69 2.78.67 1.15-.02 1.87-1.04 2.57-2.07.81-1.18 1.14-2.33 1.16-2.39-.03-.01-2.22-.85-2.25-3.41zM14.26 6.36c.59-.71.98-1.7.87-2.69-.85.03-1.88.57-2.49 1.28-.55.63-1.03 1.64-.9 2.61.95.07 1.92-.48 2.52-1.2z" />
          </svg>
          Apple로 계속하기
        </button>
        <button
          type="button"
          onClick={() => tryLogin("카카오", providers?.kakao)}
          className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[#FEE500] font-sans text-[15px] font-semibold text-black/85"
        >
          <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden>
            <path d="M12 3.5c-5.25 0-9.5 3.33-9.5 7.44 0 2.66 1.78 5 4.46 6.31-.2.73-.71 2.63-.81 3.04-.13.5.18.5.39.36.16-.1 2.55-1.73 3.58-2.43.61.09 1.24.14 1.88.14 5.25 0 9.5-3.33 9.5-7.42S17.25 3.5 12 3.5z" />
          </svg>
          카카오로 계속하기
        </button>
      </div>
      {notice && <p className="mt-4 text-center text-[0.9rem] text-muted">{notice}</p>}
      {providers?.dev && (
        <p className="mt-8 text-center text-[0.85rem] text-muted">
          테스트할 때는 오른쪽 아래 버튼으로 남자나 여자 모드로 들어갈 수 있어요.
        </p>
      )}
    </main>
  );
};

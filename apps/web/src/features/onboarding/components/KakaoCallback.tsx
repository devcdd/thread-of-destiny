import { useEffect, useRef, useState } from "react";
import { completeKakaoLogin, kakaoReturnPath } from "@/features/auth/kakaoLogin";
import { navigate } from "@/app/router";
import { Button } from "@/shared/ui/ui";
import { Centered } from "./Centered";
import { errorText } from "@/shared/lib/errorText";

/** /auth/kakao — 카카오 로그인을 마치고 돌아온 화면. code를 세션으로 바꾸고 보던 곳으로 돌아간다 */
export const KakaoCallback = ({ onSignedIn }: { onSignedIn: () => Promise<void> }) => {
  const [error, setError] = useState<string>();
  // StrictMode에서 두 번 불려도 code는 한 번만 쓸 수 있어서 한 번만 바꾼다.
  const startedRef = useRef(false);
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    completeKakaoLogin(new URLSearchParams(location.search))
      .then(async returnTo => {
        await onSignedIn();
        navigate(returnTo, { replace: true });
      })
      .catch(reason => setError(errorText(reason)));
  }, [onSignedIn]);

  return (
    <Centered>
      {error ? (
        <>
          <p className="text-center text-thread">{error}</p>
          {/* 초대 링크에서 시작했으면 그 화면으로 돌아가야 받은 초대를 잃지 않는다. */}
          <Button className="mt-6" onClick={() => navigate(kakaoReturnPath(), { replace: true })}>
            로그인 화면으로
          </Button>
        </>
      ) : (
        <p className="text-muted">로그인하는 중</p>
      )}
    </Centered>
  );
};

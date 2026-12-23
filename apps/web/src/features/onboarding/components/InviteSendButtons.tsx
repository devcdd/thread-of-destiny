import { useEffect, useState } from "react";
import { KAKAO_BUTTON } from "@/features/auth/components/LoginScreen";
import { inviteUrl } from "@/features/onboarding/inviteCode";
import { formatWrittenAt } from "@/shared/lib/dates";
import { errorText } from "@/shared/lib/errorText";
import { KAKAO_JS_KEY, shareInviteToKakao } from "@/shared/lib/kakaoShare";
import { copyText, nativeApp, supports } from "@/shared/lib/nativeApp";
import { useToast } from "@/shared/ui/Toast";
import { Button } from "@/shared/ui/ui";

/** 앱에서는 앱의 공유 창을, Safari에서는 브라우저 공유 창을 쓴다. 둘 다 없으면 undefined라 버튼을 숨긴다 */
const useShareTarget = () => {
  const [target, setTarget] = useState<"app" | "browser">();
  useEffect(() => {
    void supports("share").then(native => setTarget(native ? "app" : typeof navigator.share === "function" ? "browser" : undefined));
  }, []);
  return target;
};

/** 초대 링크를 상대에게 보내는 버튼들. 링크를 만드는 화면과, 내가 보낸 링크를 내가 연 화면에서 쓴다 */
export const InviteSendButtons = ({ code, inviterName, expiresAt }: { code: string; inviterName: string; expiresAt: string }) => {
  const [error, setError] = useState<string>();
  const shareTarget = useShareTarget();
  const toast = useToast();
  const url = inviteUrl(code);

  const copy = () => {
    setError(undefined);
    void copyText(url)
      .then(() => toast("초대 링크를 복사했어요"))
      .catch(() => setError("복사하지 못했어요. 링크를 길게 눌러 직접 복사해 주세요."));
  };

  const shareToKakao = () => {
    setError(undefined);
    void shareInviteToKakao(url, inviterName, expiresAt).catch(reason => setError(errorText(reason)));
  };

  const shareElsewhere = async () => {
    setError(undefined);
    // 받은 사람이 나중에 읽어도 맞게 남은 시간 대신 닫히는 시각을 보낸다.
    const text = `${inviterName}님이 운명의 실로 초대했어요. 링크는 ${formatWrittenAt(expiresAt)}까지 열 수 있어요.`;
    try {
      if (shareTarget === "app") await nativeApp.share({ text, url });
      else await navigator.share({ title: "운명의 실 초대", text, url });
    } catch (reason) {
      // 공유 창을 그냥 닫은 것은 실패가 아니다.
      if (reason instanceof DOMException && reason.name === "AbortError") return;
      setError(errorText(reason));
    }
  };

  return (
    <div className="flex w-full flex-col gap-3">
      {KAKAO_JS_KEY && (
        <button type="button" onClick={shareToKakao} className={KAKAO_BUTTON}>
          카카오톡으로 보내기
        </button>
      )}
      {shareTarget && (
        <Button size="lg" onClick={() => void shareElsewhere()}>
          다른 앱으로 보내기
        </Button>
      )}
      <Button size="lg" onClick={copy}>
        링크 복사하기
      </Button>
      {error && (
        <p role="alert" className="text-center text-[0.9rem] break-keep text-thread">
          {error}
        </p>
      )}
    </div>
  );
};

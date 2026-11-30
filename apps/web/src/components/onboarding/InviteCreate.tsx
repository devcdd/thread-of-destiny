import { useCallback, useEffect, useState } from "react";
import { createInvite, type IInvite, type IUser } from "../../api";
import { KAKAO_JS_KEY, shareInviteToKakao } from "../../kakaoShare";
import { useToast } from "../Toast";
import { Avatar, Button } from "../ui";
import { Centered } from "./Centered";

// 상대가 초대를 받았는지 알려고 화면을 열어 둔 동안 이 간격으로 내 상태를 다시 본다.
const POLL_MS = 5000;

const inviteUrl = (code: string) => `${location.origin}/invite?code=${code}`;

const remainingText = (expiresAt: string, now: number) => {
  const left = Math.max(0, Date.parse(expiresAt) - now);
  const minutes = Math.floor(left / 60000);
  const seconds = Math.floor((left % 60000) / 1000);
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
};

/** 상대가 없을 때 나오는 화면. 1시간 동안 쓸 수 있는 초대 링크를 만들어 카카오톡이나 복사로 보낸다 */
export const InviteCreate = ({
  user,
  onPartnerJoined,
  onSignOut,
}: {
  user: IUser;
  onPartnerJoined: () => Promise<void>;
  onSignOut: () => void;
}) => {
  const [invite, setInvite] = useState<IInvite>();
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState<string>();
  const [isCreating, setIsCreating] = useState(false);
  const toast = useToast();

  const make = useCallback(() => {
    setIsCreating(true);
    setError(undefined);
    createInvite()
      .then(setInvite)
      .catch(reason => setError(reason instanceof Error ? reason.message : String(reason)))
      .finally(() => setIsCreating(false));
  }, []);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") void onPartnerJoined();
    }, POLL_MS);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
    };
  }, [onPartnerJoined]);

  const isExpired = invite ? Date.parse(invite.expiresAt) <= now : false;
  const url = invite ? inviteUrl(invite.code) : "";

  const copy = () => {
    void navigator.clipboard
      .writeText(url)
      .then(() => toast("초대 링크를 복사했어요"))
      .catch(() => setError("복사하지 못했어요. 링크를 길게 눌러 직접 복사해 주세요."));
  };

  return (
    <Centered onSignOut={onSignOut}>
      <div className="flex items-center gap-2">
        <Avatar user={user} color="var(--color-thread)" size={32} />
        <span className="font-bold">{user.nickname}</span>
      </div>
      <h1 className="mt-4 text-center text-[1.3rem] font-bold">이제 상대를 초대해 볼까요?</h1>
      <p className="mt-2 text-center text-[0.9rem] text-muted">
        링크는 1시간 동안 한 번만 쓸 수 있어요. 상대가 링크를 열고 로그인하면 바로 이어져요.
      </p>

      {!invite || isExpired ? (
        <Button variant="primary" className="mt-8 h-12 w-full" disabled={isCreating} onClick={make}>
          {isCreating ? "만드는 중" : isExpired ? "새 초대 링크 만들기" : "초대 링크 만들기"}
        </Button>
      ) : (
        <div className="mt-8 flex w-full flex-col gap-3">
          <div className="rounded-2xl border border-line bg-card px-4 py-3">
            <p className="font-sans text-[13px] break-all select-all">{url}</p>
            <p className="mt-1 text-[0.8rem] text-muted">{remainingText(invite.expiresAt, now)} 남음</p>
          </div>
          {KAKAO_JS_KEY && (
            <button
              type="button"
              onClick={() =>
                void shareInviteToKakao(url, user.nickname).catch(reason =>
                  setError(reason instanceof Error ? reason.message : String(reason)),
                )
              }
              className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[#FEE500] font-sans text-[15px] font-semibold text-black/85"
            >
              카카오톡으로 보내기
            </button>
          )}
          <Button className="h-12" onClick={copy}>
            링크 복사하기
          </Button>
          <button type="button" onClick={make} className="text-[0.85rem] text-muted hover:text-ink">
            새 링크로 바꾸기
          </button>
        </div>
      )}
      {error && <p className="mt-4 text-center text-[0.9rem] text-thread">{error}</p>}
      <p className="mt-8 text-center text-[0.8rem] text-muted">상대가 초대를 받으면 이 화면이 저절로 넘어가요.</p>
    </Centered>
  );
};

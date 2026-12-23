import { useEffect, useRef, useState } from "react";
import { getMyInvite, type IInvite } from "@/features/onboarding/api";
import { type IUser } from "@/shared/api/types";
import { formatDayLabel, koreanToday } from "@/shared/lib/dates";
import { KAKAO_JS_KEY, shareInviteToKakao } from "@/shared/lib/kakaoShare";
import { useCreateInviteMutation } from "@/features/onboarding/mutations";
import { useSaveProfileMutation } from "@/features/account/mutations";
import { copyText, nativeApp, supports } from "@/shared/lib/nativeApp";
import { haptic } from "@/shared/lib/haptics";
import { KAKAO_BUTTON } from "@/features/auth/components/LoginScreen";
import { navigate } from "@/app/router";
import { useToast } from "@/shared/ui/Toast";
import { Avatar, Button, cx, DateInput, TAP_AREA_Y } from "@/shared/ui/ui";
import { Centered } from "./Centered";
import { OpenInApp } from "./OpenInApp";
import { inviteCodeFrom } from "@/features/onboarding/inviteCode";
import { errorText } from "@/shared/lib/errorText";
import { useNow } from "@/shared/hooks/useNow";

const inviteUrl = (code: string) => `${location.origin}/invite?code=${code}`;

const remainingText = (expiresAt: string, now: number) => {
  const left = Math.max(0, Date.parse(expiresAt) - now);
  const minutes = Math.floor(left / 60000);
  const seconds = Math.floor((left % 60000) / 1000);
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
};

const FIELD = "h-12 w-full min-w-0 rounded-xl border border-line bg-card px-4 outline-none focus:border-ink/40";

/** 받은 초대를 연결하지 못했을 때. 초대 코드는 그새 쓰이거나 만료됐을 수 있어서 초대한 사람 이름은 미리 들고 있던 것이고 없을 수도 있다 */
export interface IJoinError {
  message: string;
  inviterName: string | null;
}

/** 이름과 사진. 상대는 초대를 받을 때 이것을 보고 맞는 사람인지 확인해서, 설정을 열 수 없는 연결 전에도 여기서 고친다 */
const ProfileLine = ({ user }: { user: IUser }) => {
  const toast = useToast();
  const profile = useSaveProfileMutation();
  const busy = profile.isPending ? profile.variables.kind : undefined;
  // undefined면 고치는 중이 아니다.
  const [draft, setDraft] = useState<string>();
  const fileRef = useRef<HTMLInputElement>(null);

  const saveNickname = () => {
    const nickname = draft?.trim() ?? "";
    if (!nickname || nickname === user.nickname) {
      setDraft(undefined);
      return;
    }
    profile.mutate(
      { kind: "nickname", nickname },
      {
        onSuccess: () => {
          setDraft(undefined);
          toast("이름을 바꿨어요");
        },
        onError: () => haptic("error"),
      },
    );
  };

  return (
    <div className="flex w-full flex-col items-center">
      {draft === undefined ? (
        <div className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1">
          <Avatar user={user} color="var(--color-thread)" size={32} />
          <span className="ml-0.5 font-bold break-all">{user.nickname}</span>
          <Button size="sm" variant="ghost" aria-label="이름 수정하기" disabled={busy !== undefined} onClick={() => setDraft(user.nickname)}>
            수정하기
          </Button>
          <Button size="sm" variant="ghost" disabled={busy !== undefined} onClick={() => fileRef.current?.click()}>
            {busy === "avatar" ? "올리는 중" : user.avatarUrl ? "사진 바꾸기" : "사진 넣기"}
          </Button>
        </div>
      ) : (
        <form
          className="flex w-full items-center gap-1.5"
          onSubmit={event => {
            event.preventDefault();
            saveNickname();
          }}
        >
          <input
            autoFocus
            enterKeyHint="done"
            aria-label="닉네임"
            value={draft}
            maxLength={20}
            onChange={event => setDraft(event.target.value)}
            className={FIELD}
          />
          <Button type="submit" variant="primary" size="lg" disabled={busy !== undefined || !draft.trim()}>
            {busy === "nickname" ? "저장 중" : "저장"}
          </Button>
          <Button variant="ghost" size="lg" className="px-3" disabled={busy !== undefined} onClick={() => setDraft(undefined)}>
            취소
          </Button>
        </form>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) profile.mutate({ kind: "avatar", file }, { onSuccess: () => toast("프로필 사진을 바꿨어요"), onError: () => haptic("error") });
        }}
      />
      {profile.error && <p className="mt-2 text-center text-[0.85rem] text-thread">{profile.error.message}</p>}
    </div>
  );
};

/** 상대가 먼저 링크를 보냈는데 앱을 새로 깔았으면 받은 링크 없이 이 화면에 온다. 붙여 넣으면 받는 화면으로 가서 누가 보냈는지 확인하고 받는다 */
const ReceivedInvite = ({ onReceive }: { onReceive: () => void }) => {
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  // 앱과 Safari 모두 누를 때만 클립보드를 읽는다. 처음부터 읽으면 iOS가 붙여 넣기를 허락할지 묻는 창을 띄운다.
  const canPaste = typeof navigator.clipboard?.readText === "function";

  const receive = (value: string) => {
    const code = inviteCodeFrom(value);
    if (!code) {
      setError("초대 링크나 코드를 찾지 못했어요. 받은 링크를 그대로 붙여 넣어 주세요.");
      return;
    }
    onReceive();
    navigate(`/invite?code=${encodeURIComponent(code)}`);
  };

  const paste = () => {
    setError(undefined);
    navigator.clipboard
      .readText()
      .then(value => {
        if (!inviteCodeFrom(value)) {
          setError("복사한 내용에 초대 링크가 없어요. 받은 링크를 복사한 뒤 다시 눌러 주세요.");
          return;
        }
        setText(value.trim());
      })
      .catch(() => setError("붙여 넣지 못했어요. 칸을 길게 눌러 직접 붙여 넣어 주세요."));
  };

  return (
    <div className="mt-8 w-full border-t border-dashed border-line pt-5">
      <p className="font-bold">받은 초대 링크가 있나요?</p>
      <p className="mt-1 text-[0.8rem] break-keep text-muted">상대가 먼저 링크를 보냈다면 여기에 붙여 넣어 주세요. 링크 전체나 코드만 넣어도 돼요.</p>
      <form
        className="mt-2 flex gap-1.5"
        onSubmit={event => {
          event.preventDefault();
          receive(text);
        }}
      >
        <input
          aria-label="받은 초대 링크나 코드"
          placeholder="초대 링크나 코드"
          enterKeyHint="go"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={text}
          onChange={event => {
            setText(event.target.value);
            setError(undefined);
          }}
          className={FIELD}
        />
        {canPaste && !text.trim() ? (
          <Button size="lg" onClick={paste}>
            붙여 넣기
          </Button>
        ) : (
          <Button type="submit" variant="primary" size="lg" disabled={!text.trim()}>
            받기
          </Button>
        )}
      </form>
      {error && <p className="mt-2 text-[0.85rem] break-keep text-thread">{error}</p>}
    </div>
  );
};

/** 앱에서는 앱의 공유 창을, Safari에서는 브라우저 공유 창을 쓴다. 둘 다 없으면 undefined라 버튼을 숨긴다 */
const useShareTarget = () => {
  const [target, setTarget] = useState<"app" | "browser">();
  useEffect(() => {
    void supports("share").then(native => setTarget(native ? "app" : typeof navigator.share === "function" ? "browser" : undefined));
  }, []);
  return target;
};

/**
 * 상대가 없을 때 나오는 화면. 1시간 동안 쓸 수 있는 초대 링크를 만들어 카카오톡이나 다른 앱, 복사로 보낸다.
 * 상대가 초대를 받았는지는 App의 내 정보 쿼리가 5초마다 확인해서, 연결되면 이 화면이 저절로 바뀐다
 */
export const InviteCreate = ({
  user,
  onSignOut,
  onDeleteAccount,
  joinError,
  onJoinErrorDone,
}: {
  user: IUser;
  onSignOut: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  /** 받은 초대를 연결하지 못했으면 그 이유. 새 링크를 만들거나 다른 초대를 받으러 가면 onJoinErrorDone으로 지운다 */
  joinError?: IJoinError;
  onJoinErrorDone: () => void;
}) => {
  const [invite, setInvite] = useState<IInvite>();
  const now = useNow();
  const [error, setError] = useState<string>();
  const [dateError, setDateError] = useState<string>();
  const createInvite = useCreateInviteMutation();
  const [startedOn, setStartedOn] = useState("");
  const [isConfirmingRenew, setIsConfirmingRenew] = useState(false);
  const dateFieldRef = useRef<HTMLLabelElement>(null);
  const shareTarget = useShareTarget();
  const toast = useToast();
  const today = koreanToday();

  const make = () => {
    // 버튼을 막아 두면 무엇이 빠졌는지 알 수 없어서, 눌렀을 때 날짜 칸으로 데려가 알린다.
    if (!startedOn) {
      setDateError("사귄 날을 먼저 골라 주세요.");
      haptic("warning");
      const field = dateFieldRef.current?.querySelector("input");
      field?.focus();
      try {
        field?.showPicker();
      } catch {
        // showPicker를 모르거나 막은 브라우저는 초점만 옮긴다.
      }
      return;
    }
    setError(undefined);
    createInvite.mutate(startedOn, {
      onSuccess: next => {
        setInvite(next);
        setIsConfirmingRenew(false);
        onJoinErrorDone();
      },
      onError: reason => setError(reason.message),
    });
  };

  // 카카오톡에 다녀오는 사이 화면이 새로 불러와져도 보낸 링크를 다시 보여 준다. 새로 만들면 보낸 링크가 지워진다.
  useEffect(() => {
    void getMyInvite()
      .then(mine => {
        if (!mine) return;
        setInvite(current => current ?? mine);
        setStartedOn(current => current || (mine.startedOn ?? ""));
      })
      .catch(() => undefined);
  }, []);

  const isExpired = invite ? Date.parse(invite.expiresAt) <= now : false;
  const url = invite ? inviteUrl(invite.code) : "";

  const copy = () => {
    void copyText(url)
      .then(() => toast("초대 링크를 복사했어요"))
      .catch(() => setError("복사하지 못했어요. 링크를 길게 눌러 직접 복사해 주세요."));
  };

  const shareElsewhere = async () => {
    if (!invite) return;
    // 카카오 카드처럼 링크를 열어야 하는 시간을 같이 보낸다.
    const minutesLeft = Math.max(1, Math.ceil((Date.parse(invite.expiresAt) - Date.now()) / 60000));
    const text = `${user.nickname}님이 운명의 실로 초대했어요. 링크는 ${minutesLeft}분 동안 열 수 있어요.`;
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
    <Centered onSignOut={onSignOut} onDeleteAccount={onDeleteAccount}>
      <ProfileLine user={user} />
      {user.partnerLeftOn && (
        <p className="mt-4 w-full rounded-2xl bg-thread/10 px-4 py-2.5 text-center text-[0.9rem] break-keep text-thread">
          {formatDayLabel(user.partnerLeftOn)}에 상대와 연결이 끊기고 함께 쓴 기록이 지워졌어요. 연인 키우기는 새 상대와 처음부터 다시 시작해요.
        </p>
      )}
      {joinError && (
        <div role="alert" className="mt-4 w-full rounded-2xl bg-thread/10 px-4 py-2.5 text-center text-[0.9rem] break-keep text-thread">
          <p>{joinError.message}</p>
          <p className="mt-1">
            {joinError.inviterName ? `${joinError.inviterName}님에게` : "초대한 사람에게"} 새 링크를 받거나, 아래에서 내 링크를 만들어 보내도 돼요.
          </p>
        </div>
      )}
      <h1 className="mt-4 text-center text-[1.3rem] font-bold">이제 상대를 초대해 볼까요?</h1>
      <p className="mt-2 text-center text-[0.9rem] text-muted">
        링크는 1시간 동안 한 번만 쓸 수 있어요. 상대가 링크를 열고 로그인하면 바로 이어져요.
      </p>

      <label ref={dateFieldRef} className="mt-8 flex w-full min-w-0 flex-col gap-1.5">
        <span className="font-bold">우리가 사귄 날</span>
        <DateInput
          value={startedOn}
          max={today}
          aria-invalid={dateError !== undefined}
          onChange={event => {
            setStartedOn(event.target.value);
            setDateError(undefined);
          }}
        />
        {dateError && <span className="text-[0.85rem] text-thread">{dateError}</span>}
        <span className="text-[0.8rem] text-muted">이 날부터 며칠째인지 세고, 지난 날짜 이용권도 이 달부터 한 달에 한 장씩 쌓여요.</span>
      </label>

      {!invite || isExpired ? (
        <Button variant="primary" size="lg" className="mt-6 w-full" disabled={createInvite.isPending} onClick={make}>
          {createInvite.isPending ? "만드는 중" : isExpired ? "새 초대 링크 만들기" : "초대 링크 만들기"}
        </Button>
      ) : (
        <div className="mt-6 flex w-full flex-col gap-3">
          {invite.startedOn !== startedOn && (
            <p className="text-center text-[0.85rem] text-thread">사귄 날을 바꿨어요. 새 링크로 바꿔야 반영돼요.</p>
          )}
          <div className="rounded-2xl border border-line bg-card px-4 py-3">
            <p className="font-sans text-[13px] break-all select-all">{url}</p>
            <p className="mt-1 text-[0.8rem] text-muted">{remainingText(invite.expiresAt, now)} 남음</p>
          </div>
          {KAKAO_JS_KEY && (
            <button
              type="button"
              onClick={() =>
                void shareInviteToKakao(url, user.nickname).catch(reason =>
                  setError(errorText(reason)),
                )
              }
              className={KAKAO_BUTTON}
            >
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
          {isConfirmingRenew ? (
            <div className="flex flex-wrap items-center justify-end gap-1 border-t border-dashed border-line pt-3">
              <span className="mr-auto text-[0.85rem] break-keep">앞에 보낸 링크는 못 쓰게 돼요.</span>
              <Button variant="ghost" onClick={() => setIsConfirmingRenew(false)}>
                취소
              </Button>
              <Button variant="primary" disabled={createInvite.isPending} onClick={make}>
                {createInvite.isPending ? "만드는 중" : "바꾸기"}
              </Button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsConfirmingRenew(true)}
              className={cx("-my-2 self-center px-1 py-2 text-[0.85rem] text-muted hover:text-ink active:opacity-60", TAP_AREA_Y)}
            >
              새 링크로 바꾸기
            </button>
          )}
        </div>
      )}
      {error && <p className="mt-4 text-center text-[0.9rem] text-thread">{error}</p>}
      <ReceivedInvite onReceive={onJoinErrorDone} />
      <OpenInApp path="/" label="앱에서 이어 하기" description="iPhone 앱에서 쓰면 알림도 받을 수 있어요. 앱에서는 같은 방법으로 한 번 더 로그인해 주세요." />
      <p className="mt-8 text-center text-[0.8rem] text-muted">상대가 초대를 받으면 이 화면이 저절로 넘어가요.</p>
      {!user.partnerLeftOn && (
        <p className="mt-2 text-center text-[0.8rem] break-keep text-muted">쓰던 계정이 있다면 로그아웃하고 그때 쓴 로그인 방법으로 들어와 주세요.</p>
      )}
    </Centered>
  );
};

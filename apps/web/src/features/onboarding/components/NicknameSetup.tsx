import { useState } from "react";
import { useSaveProfileMutation } from "@/features/account/mutations";
import { pendingInvite } from "@/features/auth/kakaoLogin";
import { Button } from "@/shared/ui/ui";
import { Centered } from "./Centered";

/** 첫 로그인 뒤 한 번. 상대 화면과 초대 카드에 이 이름이 나온다 */
export const NicknameSetup = ({ onSignOut, onDeleteAccount }: { onSignOut: () => Promise<void>; onDeleteAccount: () => Promise<void> }) => {
  const [nickname, setNickname] = useState("");
  const profile = useSaveProfileMutation();
  const isSaving = profile.isPending;
  const submit = () => profile.mutate({ kind: "nickname", nickname });
  // 초대 링크에서 "맞아요"를 누르고 들어왔으면 이름을 정한 뒤 곧바로 이어지는 상대를 알려 준다.
  const [joining] = useState(() => (pendingInvite.get() ? { inviterName: pendingInvite.inviterName() } : undefined));
  return (
    <Centered onSignOut={onSignOut} onDeleteAccount={onDeleteAccount}>
      {joining && (
        <p className="mb-4 w-full rounded-2xl bg-thread/10 px-4 py-2.5 text-center text-[0.9rem] break-keep text-thread-strong">
          이름을 정하면 {joining.inviterName ? `${joining.inviterName}님과` : "초대한 사람과"} 이어져요.
        </p>
      )}
      <h1 className="text-[1.3rem] font-bold">뭐라고 불러 드릴까요?</h1>
      <p className="mt-2 text-center text-[0.9rem] text-muted">상대 화면과 초대 카드에 이 이름이 보여요.</p>
      <form
        className="mt-8 flex w-full flex-col gap-3"
        onSubmit={event => {
          event.preventDefault();
          if (nickname.trim()) submit();
        }}
      >
        <input
          value={nickname}
          maxLength={20}
          autoFocus
          enterKeyHint="done"
          placeholder="닉네임"
          onChange={event => setNickname(event.target.value)}
          className="h-12 rounded-2xl border border-line bg-card px-4 text-center text-[1.1rem] outline-none focus:border-ink/40"
        />
        {profile.error && <p className="text-center text-[0.9rem] text-thread">{profile.error.message}</p>}
        <Button type="submit" variant="primary" className="h-12" disabled={isSaving || !nickname.trim()}>
          {isSaving ? "저장하는 중" : "이 이름으로 할게요"}
        </Button>
      </form>
      <p className="mt-6 text-center text-[0.8rem] break-keep text-muted">쓰던 계정이 있다면 로그아웃하고 그때 쓴 로그인 방법으로 들어와 주세요.</p>
    </Centered>
  );
};

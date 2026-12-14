import { useState } from "react";
import { updateMe } from "../../api";
import { Button } from "../ui";
import { Centered } from "./Centered";

/** 첫 로그인 뒤 한 번. 상대 화면과 초대 카드에 이 이름이 나온다 */
export const NicknameSetup = ({ onDone, onSignOut }: { onDone: () => Promise<void>; onSignOut: () => void }) => {
  const [nickname, setNickname] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string>();
  const submit = () => {
    setIsSaving(true);
    setError(undefined);
    updateMe({ nickname })
      .then(onDone)
      .catch(reason => setError(reason instanceof Error ? reason.message : String(reason)))
      .finally(() => setIsSaving(false));
  };
  return (
    <Centered onSignOut={onSignOut}>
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
        {error && <p className="text-center text-[0.9rem] text-thread">{error}</p>}
        <Button type="submit" variant="primary" className="h-12" disabled={isSaving || !nickname.trim()}>
          {isSaving ? "저장하는 중" : "이 이름으로 할게요"}
        </Button>
      </form>
      <p className="mt-6 text-center text-[0.8rem] break-keep text-muted">쓰던 계정이 있다면 로그아웃하고 그때 쓴 로그인 방법으로 들어와 주세요.</p>
    </Centered>
  );
};

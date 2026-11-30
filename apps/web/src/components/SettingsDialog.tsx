import { useRef, useState, type ReactNode } from "react";
import { deleteAvatar, updateNickname, uploadAvatar, type IUser } from "../api";
import { resizeAvatar } from "../resizeAvatar";
import { FONT_OPTIONS, type TFont } from "../settings";
import { Avatar, Button, Modal, Segmented } from "./ui";

interface ISettingsDialogProps {
  user: IUser;
  color: string;
  font: TFont;
  onFontChange: (font: TFont) => void;
  onUserChange: (user: IUser) => void;
  onSignOut: () => void;
  onClose: () => void;
}

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="border-b border-line py-4 last:border-b-0">
    <p className="mb-2 text-[0.85rem] text-muted">{label}</p>
    {children}
  </div>
);

export const SettingsDialog = ({ user, color, font, onFontChange, onUserChange, onSignOut, onClose }: ISettingsDialogProps) => {
  const [nickname, setNickname] = useState(user.nickname);
  const [busy, setBusy] = useState<"avatar" | "nickname">();
  const [error, setError] = useState<string>();
  const fileRef = useRef<HTMLInputElement>(null);

  const run = (kind: "avatar" | "nickname", task: () => Promise<IUser>) => {
    setBusy(kind);
    setError(undefined);
    task()
      .then(onUserChange)
      .catch(reason => setError(reason instanceof Error ? reason.message : String(reason)))
      .finally(() => setBusy(undefined));
  };

  return (
    <Modal label="설정" onClose={onClose}>
      <h2 className="text-[1.2rem] font-bold">설정</h2>
      <Row label="내 프로필">
        <div className="flex items-center gap-3">
          <Avatar user={user} color={color} size={56} />
          <div className="flex flex-wrap gap-1.5">
            <Button disabled={busy !== undefined} onClick={() => fileRef.current?.click()}>
              {busy === "avatar" ? "올리는 중" : "사진 바꾸기"}
            </Button>
            {user.avatarUrl && (
              <Button variant="ghost" disabled={busy !== undefined} onClick={() => run("avatar", deleteAvatar)}>
                지우기
              </Button>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={event => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) run("avatar", async () => uploadAvatar(await resizeAvatar(file)));
            }}
          />
        </div>
        <form
          className="mt-3 flex gap-1.5"
          onSubmit={event => {
            event.preventDefault();
            run("nickname", () => updateNickname(nickname));
          }}
        >
          <input
            value={nickname}
            maxLength={20}
            onChange={event => setNickname(event.target.value)}
            className="h-9 min-w-0 flex-1 rounded-full border border-line bg-paper/60 px-3 outline-none focus:border-ink/40"
          />
          <Button type="submit" disabled={busy !== undefined || !nickname.trim() || nickname === user.nickname}>
            {busy === "nickname" ? "바꾸는 중" : "닉네임 바꾸기"}
          </Button>
        </form>
        {error && <p className="mt-2 text-[0.85rem] text-thread">{error}</p>}
      </Row>
      <Row label="글꼴">
        <Segmented options={FONT_OPTIONS} value={font} onChange={onFontChange} />
      </Row>
      <div className="flex justify-between pt-4">
        <Button variant="ghost" onClick={onSignOut}>
          로그아웃
        </Button>
        <Button variant="primary" onClick={onClose}>
          닫기
        </Button>
      </div>
    </Modal>
  );
};

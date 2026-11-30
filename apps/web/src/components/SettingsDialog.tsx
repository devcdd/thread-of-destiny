import { useRef, useState, type ReactNode } from "react";
import { deleteAvatar, updateMe, uploadAvatar, type IUser } from "../api";
import { PALETTE } from "../colors";
import { haptic } from "../haptics";
import { resizeAvatar } from "../resizeAvatar";
import { FONT_OPTIONS, THEME_OPTIONS, type TFont, type TTheme } from "../settings";
import { Avatar, Button, cx, Modal, Segmented } from "./ui";

interface ISettingsDialogProps {
  user: IUser;
  color: string;
  font: TFont;
  onFontChange: (font: TFont) => void;
  theme: TTheme;
  onThemeChange: (theme: TTheme) => void;
  onUserChange: (user: IUser) => void;
  onSignOut: () => void;
  /** 연결 끊기(회원 탈퇴). 실패하면 reject해서 창에 이유를 보여 준다 */
  onDeleteAccount: () => Promise<void>;
  onClose: () => void;
}

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="border-b border-line py-4 last:border-b-0">
    <p className="mb-2 text-[0.85rem] text-muted">{label}</p>
    {children}
  </div>
);

type TBusy = "avatar" | "nickname" | "color";

export const SettingsDialog = ({
  user,
  color,
  font,
  onFontChange,
  theme,
  onThemeChange,
  onUserChange,
  onSignOut,
  onDeleteAccount,
  onClose,
}: ISettingsDialogProps) => {
  const [nickname, setNickname] = useState(user.nickname);
  const [busy, setBusy] = useState<TBusy>();
  const [error, setError] = useState<string>();
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const deleteAccount = () => {
    setIsDeleting(true);
    setError(undefined);
    onDeleteAccount().catch(reason => {
      haptic("error");
      setError(reason instanceof Error ? reason.message : String(reason));
      setIsDeleting(false);
    });
  };
  const fileRef = useRef<HTMLInputElement>(null);

  const run = (kind: TBusy, task: () => Promise<IUser>) => {
    setBusy(kind);
    setError(undefined);
    task()
      .then(user => {
        haptic("success");
        onUserChange(user);
      })
      .catch(reason => {
        haptic("error");
        setError(reason instanceof Error ? reason.message : String(reason));
      })
      .finally(() => setBusy(undefined));
  };

  return (
    <Modal label="설정" onClose={onClose} className="max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain">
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
            run("nickname", () => updateMe({ nickname }));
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
      <Row label="내 색">
        <div className="flex flex-wrap items-center gap-2">
          {PALETTE.map(swatch => (
            <button
              key={swatch}
              type="button"
              aria-label={`색 ${swatch}`}
              aria-pressed={swatch === user.color}
              disabled={busy !== undefined}
              onClick={() => run("color", () => updateMe({ color: swatch }))}
              className={cx(
                "size-8 rounded-full border-2 transition-transform",
                swatch === color ? "scale-110 border-ink" : "border-transparent hover:scale-105",
              )}
              style={{ background: swatch }}
            />
          ))}
          {user.color && (
            <Button variant="ghost" className="h-8 px-2" disabled={busy !== undefined} onClick={() => run("color", () => updateMe({ color: "" }))}>
              기본 색
            </Button>
          )}
        </div>
        <p className="mt-2 text-[0.8rem] text-muted">상대 화면에서도 내 글과 댓글이 이 색으로 보여요.</p>
      </Row>
      <Row label="화면 모드">
        <Segmented options={THEME_OPTIONS} value={theme} onChange={onThemeChange} />
      </Row>
      <Row label="글꼴">
        <Segmented options={FONT_OPTIONS} value={font} onChange={onFontChange} />
      </Row>
      <Row label="연결 끊기">
        {isConfirmingDelete ? (
          <>
            <p className="text-[0.9rem] text-thread">
              내 계정과 우리 둘의 글, 댓글, 사진, 질문이 모두 지워지고 상대와의 연결도 끊겨요. 되돌릴 수 없어요.
            </p>
            <div className="mt-3 flex gap-2">
              <Button variant="ghost" disabled={isDeleting} onClick={() => setIsConfirmingDelete(false)}>
                그만두기
              </Button>
              <Button className="border-thread text-thread" disabled={isDeleting} onClick={deleteAccount}>
                {isDeleting ? "지우는 중" : "연결 끊고 탈퇴하기"}
              </Button>
            </div>
          </>
        ) : (
          <Button
            variant="ghost"
            className="px-0 text-muted hover:text-thread"
            onClick={() => {
              haptic("warning");
              setIsConfirmingDelete(true);
            }}
          >
            연결 끊기(회원 탈퇴)
          </Button>
        )}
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

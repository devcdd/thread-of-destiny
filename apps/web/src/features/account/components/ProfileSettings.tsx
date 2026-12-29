import { useEffect, useRef, useState } from "react";
import { useSaveProfileMutation, type TProfileChange } from "@/features/account/mutations";
import { useDraft } from "@/features/account/useDraft";
import type { IUser } from "@/shared/api/types";
import { useLeaveConfirm } from "@/shared/hooks/useLeaveConfirm";
import { isHardToRead, PALETTE, PALETTE_NAMES, RAINBOW } from "@/shared/lib/colors";
import { haptic } from "@/shared/lib/haptics";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { useToast } from "@/shared/ui/Toast";
import { Avatar, Button, cx } from "@/shared/ui/ui";
import { Row, SettingsCard, SettingsScreen, useSettingsBack } from "./SettingsLayout";

// 색 고르기 창은 끄는 동안 값을 계속 보내서, 손을 멈춘 뒤에 한 번만 저장한다.
const CUSTOM_COLOR_SAVE_MS = 600;

/** partnerColor는 내 색이 같으면 알리는 데 쓴다 */
export const ProfileSettings = ({ user, color, partnerColor }: { user: IUser; color: string; partnerColor?: string }) => {
  const toast = useToast();
  const goBack = useSettingsBack();
  const profile = useSaveProfileMutation();
  const busy = profile.isPending ? profile.variables.kind : undefined;
  const nickname = useDraft(user.nickname);
  const [askLeave, leaveDialog] = useLeaveConfirm(nickname.isDirty, {
    title: "바꾼 닉네임을 저장하지 않았어요",
    onSave: async () => {
      await profile.mutateAsync({ kind: "nickname", nickname: nickname.trimmed });
      toast("저장했어요");
    },
    onDiscard: nickname.reset,
  });
  const fileRef = useRef<HTMLInputElement>(null);
  const [isRemovingPhoto, setIsRemovingPhoto] = useState(false);

  const save = (change: TProfileChange, done: string, onSettled?: () => void) =>
    profile.mutate(change, {
      onSuccess: () => toast(done),
      onError: () => haptic("error"),
      onSettled,
    });

  const [customDraft, setCustomDraft] = useState<string>();
  const customTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(customTimerRef.current), []);
  const shownColor = customDraft ?? color;
  const isCustom = customDraft !== undefined || !PALETTE.includes(color);
  const pickCustom = (value: string) => {
    setCustomDraft(value);
    clearTimeout(customTimerRef.current);
    customTimerRef.current = setTimeout(() => {
      // 서버는 형식만 보므로 읽기 어려운 색은 여기서 막는다. 고른 색은 아래 안내와 함께 그대로 보여 준다.
      if (isHardToRead(value)) {
        haptic("warning");
        return;
      }
      // 저장이 끝나 color가 바뀐 뒤에 지워야 예전 색으로 잠깐 돌아가지 않는다.
      save({ kind: "color", color: value }, "내 색을 바꿨어요", () => setCustomDraft(undefined));
    }, CUSTOM_COLOR_SAVE_MS);
  };

  // 사진, 닉네임, 색이 저장 하나를 같이 써서 실패한 것이 무엇인지 보고 그 칸에 알린다.
  const profileError = profile.error && profile.variables?.kind !== "color" ? profile.error.message : undefined;
  const colorError = profile.error && profile.variables?.kind === "color" ? profile.error.message : undefined;

  return (
    <SettingsScreen title="프로필" onBack={() => askLeave(goBack)}>
      <SettingsCard>
        <Row label="사진과 닉네임">
          <div className="flex items-center gap-3">
            <Avatar user={user} color={color} size={56} />
            <div className="flex flex-wrap gap-1.5">
              <Button disabled={busy !== undefined} onClick={() => fileRef.current?.click()}>
                {busy === "avatar" ? "올리는 중" : user.avatarUrl ? "사진 바꾸기" : "사진 넣기"}
              </Button>
              {user.avatarUrl && (
                <Button variant="ghost" disabled={busy !== undefined} onClick={() => setIsRemovingPhoto(true)}>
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
                if (file) save({ kind: "avatar", file }, "프로필 사진을 바꿨어요");
              }}
            />
          </div>
          <form
            className="mt-3 flex gap-1.5"
            onSubmit={event => {
              event.preventDefault();
              if (nickname.isDirty) save({ kind: "nickname", nickname: nickname.trimmed }, "닉네임을 바꿨어요");
            }}
          >
            <input
              enterKeyHint="done"
              aria-label="닉네임"
              value={nickname.value}
              maxLength={20}
              onChange={event => nickname.set(event.target.value)}
              className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-card px-4 outline-none focus:border-ink/40"
            />
            <Button type="submit" size="lg" disabled={busy !== undefined || !nickname.isDirty}>
              {busy === "nickname" ? "바꾸는 중" : "닉네임 바꾸기"}
            </Button>
          </form>
          {profileError && <p className="mt-2 text-[0.85rem] text-thread">{profileError}</p>}
        </Row>
        <Row label="내 색">
          <div className="flex flex-wrap items-center gap-3">
            {PALETTE.map(swatch => {
              const isSelected = swatch === color && customDraft === undefined;
              return (
                <button
                  key={swatch}
                  type="button"
                  aria-label={PALETTE_NAMES[swatch] ?? swatch}
                  aria-pressed={isSelected}
                  disabled={busy !== undefined}
                  onClick={() => save({ kind: "color", color: swatch }, "내 색을 바꿨어요")}
                  className={cx(
                    "relative size-8 rounded-full border-2 transition-transform after:absolute after:-inset-1.5",
                    isSelected ? "scale-110 border-ink" : "border-transparent hover:scale-105",
                  )}
                  style={{ background: swatch }}
                />
              );
            })}
            <label
              title="직접 고르기"
              className={cx(
                "relative size-8 rounded-full border-2 transition-transform after:absolute after:-inset-1.5",
                isCustom ? "scale-110 border-ink" : "border-transparent hover:scale-105",
              )}
              style={{ background: isCustom ? shownColor : RAINBOW }}
            >
              <input
                type="color"
                aria-label="색 직접 고르기"
                value={shownColor}
                disabled={busy !== undefined}
                onChange={event => pickCustom(event.target.value)}
                className="absolute inset-0 size-full opacity-0"
              />
            </label>
            {user.color && (
              <Button variant="ghost" size="sm" disabled={busy !== undefined} onClick={() => save({ kind: "color", color: "" }, "기본 색으로 돌렸어요")}>
                기본 색
              </Button>
            )}
          </div>
          <p className="mt-2 text-[0.8rem] text-muted">상대 화면에서도 내 글과 댓글이 이 색으로 보여요.</p>
          {isCustom && isHardToRead(shownColor) && (
            <p className="mt-1 text-[0.8rem] text-thread">
              {customDraft === undefined
                ? "이 색은 밝은 화면이나 어두운 화면에서 글자가 잘 안 보일 수 있어요."
                : "이 색은 밝은 화면이나 어두운 화면에서 글자가 잘 안 보여서 저장하지 않았어요. 조금 더 진하거나 연한 색을 골라 주세요."}
            </p>
          )}
          {partnerColor && shownColor.toLowerCase() === partnerColor.toLowerCase() && (
            <p className="mt-1 text-[0.8rem] text-thread">상대 색과 같아서 누가 쓴 글인지 알아보기 어려워요.</p>
          )}
          {colorError && <p className="mt-1 text-[0.85rem] text-thread">{colorError}</p>}
        </Row>
      </SettingsCard>
      {isRemovingPhoto && (
        <ConfirmDialog
          title="프로필 사진을 지울까요?"
          description="지운 사진은 되돌릴 수 없어요. 다시 쓰려면 새로 올려 주세요."
          confirmLabel="지우기"
          workingLabel="지우는 중"
          onConfirm={() => profile.mutateAsync({ kind: "avatar", file: null }).then(() => toast("프로필 사진을 지웠어요"))}
          onClose={() => setIsRemovingPhoto(false)}
        />
      )}
      {leaveDialog}
    </SettingsScreen>
  );
};

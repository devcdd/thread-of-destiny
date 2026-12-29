import { useState } from "react";
import { lastLoginMethod, type TLoginMethod } from "@/features/auth/loginMethod";
import type { IUnlink, IUser } from "@/shared/api/types";
import { formatDayLabel } from "@/shared/lib/dates";
import { hasAnyDraft } from "@/shared/lib/drafts";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { Button } from "@/shared/ui/ui";
import { SettingsCard, SettingsScreen, useSettingsBack } from "./SettingsLayout";
import { UnlinkSetting } from "./UnlinkSetting";

const LOGIN_METHOD_NAMES: Record<TLoginMethod, string> = { apple: "Apple", kakao: "카카오", email: "이메일" };

export const AccountSettings = ({
  partner,
  unlink,
  today,
  onSignOut,
  onDeleteAccount,
}: {
  partner: IUser;
  /** 신청해 둔 연결 끊기 */
  unlink?: IUnlink;
  /** 한국 시간 기준 오늘(YYYY-MM-DD) */
  today: string;
  /** 앞사람의 캐시를 다 비운 뒤에 끝난다 */
  onSignOut: () => Promise<void>;
  /** 회원 탈퇴. 실패하면 reject해서 창에 이유를 보여 준다 */
  onDeleteAccount: () => Promise<void>;
}) => {
  const goBack = useSettingsBack();
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string>();
  const deleteAccount = () => {
    setIsDeleting(true);
    setDeleteError(undefined);
    onDeleteAccount().catch(reason => {
      haptic("error");
      setDeleteError(errorText(reason));
      setIsDeleting(false);
    });
  };
  // 창을 열 때 한 번 본다. 이 기기의 초안을 모두 지우는 동작은 그대로 두고 미리 알리기만 한다.
  const [signOutDrafts, setSignOutDrafts] = useState<boolean>();
  // 이 값을 남기기 전에 로그인한 기기에는 없다.
  const [loginMethod] = useState(lastLoginMethod.get);

  return (
    <SettingsScreen title="계정" onBack={goBack}>
      <SettingsCard>
        <button
          type="button"
          onClick={() => setSignOutDrafts(hasAnyDraft())}
          className="flex min-h-14 w-full flex-col items-start justify-center gap-0.5 border-b border-line py-4 text-left active:opacity-60"
        >
          <span className="text-[0.9rem]">로그아웃</span>
          {loginMethod && <span className="text-[0.8rem] text-muted">지금은 {LOGIN_METHOD_NAMES[loginMethod]}로 로그인했어요.</span>}
        </button>
        <UnlinkSetting partner={partner} unlink={unlink} today={today} />
        <div className="py-4">
          {isConfirmingDelete ? (
            <>
              <p className="text-[0.9rem] break-keep text-thread">
                {unlink
                  ? `30일 뒤에 내 계정이 지워지고, 그 전에 다시 로그인하면 되돌릴 수 있어요. 우리 둘의 기록은 신청해 둔 연결 끊기로 ${formatDayLabel(unlink.on)}에 먼저 지워져요. 신청하면 ${partner.nickname}님에게 알림이 가요.`
                  : `30일 뒤에 내 계정과 우리 둘이 함께 쌓은 모든 기록이 지워지고 상대와의 연결도 끊겨요. ${partner.nickname}님이 쓴 기록도 함께 지워져요. 신청하면 ${partner.nickname}님에게 알림이 가고, 상대 화면에도 지워지는 날이 보여요. 그 전에 다시 로그인하면 되돌릴 수 있어요.`}
              </p>
              <div className="mt-3 flex gap-2">
                <Button variant="ghost" disabled={isDeleting} onClick={() => setIsConfirmingDelete(false)}>
                  그만두기
                </Button>
                <Button className="border-thread text-thread" disabled={isDeleting} onClick={deleteAccount}>
                  {isDeleting ? "신청하는 중" : "탈퇴 신청하기"}
                </Button>
              </div>
            </>
          ) : (
            <button
              type="button"
              className="-my-4 flex w-full flex-col items-start gap-0.5 py-4 text-left active:opacity-60"
              onClick={() => {
                haptic("warning");
                setIsConfirmingDelete(true);
              }}
            >
              <span className="text-[0.9rem] font-bold text-thread">회원 탈퇴</span>
              <span className="text-[0.8rem] text-muted">탈퇴하면 상대와의 연결도 끊겨요.</span>
            </button>
          )}
          {deleteError && <p className="mt-2 text-[0.85rem] text-thread">{deleteError}</p>}
        </div>
      </SettingsCard>
      {signOutDrafts !== undefined && (
        <ConfirmDialog
          title="로그아웃할까요?"
          description={`${signOutDrafts ? "이 기기에 쓰다 만 글이 있어요. 로그아웃하면 지워져요. " : ""}${
            loginMethod
              ? `다시 들어올 때도 ${LOGIN_METHOD_NAMES[loginMethod]}로 로그인해 주세요. 다른 방법으로 들어오면 새 계정이 만들어져요.`
              : "다시 들어올 때는 지금과 같은 로그인 방법을 써 주세요."
          }`}
          confirmLabel="로그아웃"
          workingLabel="로그아웃하는 중"
          tone="neutral"
          onConfirm={onSignOut}
          onClose={() => setSignOutDrafts(undefined)}
        />
      )}
    </SettingsScreen>
  );
};

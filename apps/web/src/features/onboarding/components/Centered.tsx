import { useState, type ReactNode } from "react";
import { PolicyLink } from "@/features/account/components/PolicyLink";
import { haptic } from "@/shared/lib/haptics";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { cx, TAP_AREA_ROW } from "@/shared/ui/ui";

/**
 * 온보딩 화면 공통 틀. 위에 로고를 두고 가운데에 내용을 놓고, 맨 아래에 고객 지원을 둔다.
 * onSignOut을 주면 그 옆에 로그아웃을 두고, 끝날 때까지 로그아웃하는 중으로 막아 둔다.
 * onDeleteAccount는 설정을 열 수 없는 상대가 없는 사람에게 준다. 그 옆에 회원 탈퇴를 둔다
 */
export const Centered = ({
  children,
  onSignOut,
  onDeleteAccount,
}: {
  children: ReactNode;
  onSignOut?: () => Promise<void>;
  onDeleteAccount?: () => Promise<void>;
}) => {
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const signOut = () => {
    if (!onSignOut) return;
    setIsSigningOut(true);
    void onSignOut().finally(() => setIsSigningOut(false));
  };
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-16">
      <img src="/logo.svg" alt="운명의 실" className="mb-8 w-full max-w-64" />
      {children}
      <div className="mt-10 flex flex-wrap items-center justify-center gap-6 text-[0.85rem] text-muted">
        {onSignOut && (
          <button
            type="button"
            disabled={isSigningOut}
            onClick={signOut}
            className={cx("underline-offset-4 enabled:hover:text-ink enabled:hover:underline disabled:opacity-60", TAP_AREA_ROW)}
          >
            {isSigningOut ? "로그아웃하는 중" : "로그아웃"}
          </button>
        )}
        {onDeleteAccount && (
          <button
            type="button"
            onClick={() => {
              haptic("warning");
              setIsConfirmingDelete(true);
            }}
            className={cx("underline-offset-4 hover:text-ink hover:underline", TAP_AREA_ROW)}
          >
            회원 탈퇴
          </button>
        )}
        <PolicyLink path="/support" className="underline-offset-4 hover:underline" />
      </div>
      {isConfirmingDelete && onDeleteAccount && (
        <ConfirmDialog
          title="회원 탈퇴를 신청할까요?"
          description="30일 뒤에 내 계정이 지워져요. 그 전에 다시 로그인하면 되돌릴 수 있어요."
          confirmLabel="탈퇴 신청하기"
          workingLabel="신청하는 중"
          onConfirm={onDeleteAccount}
          onClose={() => setIsConfirmingDelete(false)}
        />
      )}
    </main>
  );
};

import { useEffect, useRef, useState, type ReactNode } from "react";
import { type IUnlink, type IUser } from "@/shared/api/types";
import { isHardToRead, PALETTE, PALETTE_NAMES } from "@/shared/lib/colors";
import { haptic } from "@/shared/lib/haptics";
import { HAND_FONTS, TEXT_SIZES, type TTextSize } from "@/shared/lib/fonts";
import { POLICY_LINKS } from "@/shared/lib/links";
import { useHasUnseenPatch } from "@/features/patch-notes/queries";
import { useSaveProfileMutation, useUpdateBirthdayMutation, useUpdateStartedOnMutation, type TProfileChange } from "@/features/account/mutations";
import { goBackOr, navigate, setLeaveGuard, type TSettingsFocus } from "@/app/router";
import { THEME_OPTIONS, type TFont, type TTheme } from "@/shared/lib/settings";
import { LiveShareSetting } from "./LiveShareSetting";
import { LocationSetting } from "./LocationSetting";
import { NotificationRow, QuietModeRow } from "./NotificationRow";
import { UnlinkSetting } from "./UnlinkSetting";
import { BackTitle, goUpTo, PageHeader } from "@/shared/ui/PageHeader";
import { useToast } from "@/shared/ui/Toast";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { lastLoginMethod, type TLoginMethod } from "@/features/auth/loginMethod";
import { hasAnyDraft } from "@/shared/lib/drafts";
import { copyText } from "@/shared/lib/nativeApp";
import { useAppInfo } from "@/shared/hooks/useAppInfo";
import { useFocusItem } from "@/shared/hooks/useFocusItem";
import { useLeaveConfirm } from "@/shared/hooks/useLeaveConfirm";
import { versionLabel } from "@/features/account/versionLabel";
import { canUseGpu, setGpuMode, useGpuMode } from "@/shared/lib/gpuMode";
import { Toggle } from "@/shared/ui/Toggle";
import { Avatar, Button, ChevronIcon, cx, DateInput, Segmented, TAP_AREA_Y } from "@/shared/ui/ui";
import { errorText } from "@/shared/lib/errorText";
import { formatDayLabel } from "@/shared/lib/dates";

interface ISettingsPageProps {
  /** 주소의 ?focus=. 끄적끄적의 할 일 목록이나 받은 소식에서 들어오면 그 칸까지 내려가 잠깐 강조한다 */
  focus?: TSettingsFocus;
  user: IUser;
  color: string;
  /** 상대와 연결됐을 때만 있다. 내 색이 같으면 알린다 */
  partnerColor?: string;
  font: TFont;
  onFontChange: (font: TFont) => void;
  handFontId: string;
  onHandFontChange: (id: string) => void;
  textSize: TTextSize;
  onTextSizeChange: (size: TTextSize) => void;
  theme: TTheme;
  onThemeChange: (theme: TTheme) => void;
  /** 상대와 연결됐을 때만 있다. 있으면 사귄 날을 고칠 수 있다 */
  startedOn?: string;
  /** 한국 시간 기준 오늘(YYYY-MM-DD) */
  today: string;
  /** 상대와 연결됐을 때만 있다. 있으면 두 사람의 생일을 고칠 수 있다 */
  partner?: IUser;
  /** 신청해 둔 연결 끊기 */
  unlink?: IUnlink;
  /** 내 위치와 상대 위치의 이름. 등록하지 않았으면 없다 */
  location?: string;
  partnerLocation?: string;
  /** 지도에 찍을 위치가 있고 이 빌드가 지도를 쓸 수 있는지 */
  hasMap: boolean;
  /** 두 사람 모두 위치를 등록했을 때만 있다 */
  distanceKm?: number | null;
  /** 상대와 연결됐을 때만 있다 */
  partnerName?: string;
  /** 앞사람의 캐시를 다 비운 뒤에 끝난다 */
  onSignOut: () => Promise<void>;
  /** 회원 탈퇴. 실패하면 reject해서 창에 이유를 보여 준다 */
  onDeleteAccount: () => Promise<void>;
  isAdmin: boolean;
}

/** label이 없으면 이름 줄 없이 내용만 둔다. 스위치처럼 이름을 안에 들고 있는 칸이 쓴다 */
const Row = ({ id, label, action, children }: { id?: string; label?: string; action?: ReactNode; children: ReactNode }) => (
  <div id={id} className="border-b border-line py-4 last:border-b-0">
    {label !== undefined && (
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-[0.85rem] text-muted">{label}</p>
        {action}
      </div>
    )}
    {children}
  </div>
);

/** 설정 묶음 하나. 작은 제목 아래 카드 하나에 줄을 모은다 */
const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-6 first-of-type:mt-2">
    <h2 className="mb-2 px-2 text-[0.85rem] font-bold text-muted">{title}</h2>
    <div className="rounded-3xl border border-line bg-card px-5">{children}</div>
  </section>
);

const LOGIN_METHOD_NAMES: Record<TLoginMethod, string> = { apple: "Apple", kakao: "카카오", email: "이메일" };

const WEB_VERSION = import.meta.env.VITE_APP_VERSION as string | undefined;

/** 고객 지원에 문의할 때 적을 버전. 누르면 복사한다 */
const VersionLine = () => {
  const toast = useToast();
  const { info } = useAppInfo();
  const label = versionLabel(info, WEB_VERSION);
  if (!label) return null;
  return (
    <button
      type="button"
      onClick={() =>
        void copyText(label)
          .then(() => toast("버전을 복사했어요"))
          .catch(() => toast("복사하지 못했어요", "error"))
      }
      className="relative mx-auto mt-4 block px-2 py-1 text-[0.8rem] text-muted tabular-nums after:absolute after:inset-x-0 after:-inset-y-2 active:opacity-60"
    >
      {label}
    </button>
  );
};

/** 저장을 눌러야 바뀌는 칸에서 고치던 값. 손대지 않은 동안은 저장된 값을 따라가서, 그새 상대가 바꾼 날짜를 예전 날짜로 되돌리지 않는다 */
const useDraft = (saved: string) => {
  const [draft, setDraft] = useState<string>();
  if (draft === saved) setDraft(undefined);
  const value = draft ?? saved;
  const trimmed = value.trim();
  return { value, trimmed, isDirty: trimmed !== "" && trimmed !== saved, set: setDraft, reset: () => setDraft(undefined) };
};

const BirthdayField = ({ label, user, today, draft }: { label: string; user: IUser; today: string; draft: ReturnType<typeof useDraft> }) => {
  const toast = useToast();
  const saved = user.birthday ?? "";
  const birthday = useUpdateBirthdayMutation();
  const isSaving = birthday.isPending;
  const save = () =>
    birthday.mutate(
      { userId: user.id, birthday: draft.value },
      { onSuccess: () => toast(`${label === "나" ? "내" : `${label}의`} 생일을 저장했어요`), onError: () => haptic("error") },
    );
  // 토스트는 설정을 나간 뒤에도 남아 있어서, 화면이 없어도 끝을 알리게 mutateAsync로 부른다.
  const restore = () =>
    birthday.mutateAsync({ userId: user.id, birthday: saved }).then(
      () => toast("생일을 되돌렸어요"),
      (reason: unknown) => toast(errorText(reason), "error"),
    );
  const clear = () =>
    birthday.mutateAsync({ userId: user.id, birthday: "" }).then(
      () => toast("생일을 지웠어요. 누르면 되돌려요", "light", undefined, () => void restore()),
      () => haptic("error"),
    );
  return (
    <div>
      <div className="flex items-center gap-2">
        <span className="w-16 shrink-0 truncate text-[0.9rem]">{label}</span>
        <DateInput aria-label={`${label} 생일`} value={draft.value} max={today} onChange={event => draft.set(event.target.value)} />
        {draft.isDirty ? (
          <Button variant="primary" size="lg" disabled={isSaving} onClick={save}>
            {isSaving ? "저장 중" : "저장"}
          </Button>
        ) : (
          saved && (
            <Button variant="ghost" size="lg" disabled={isSaving} onClick={() => void clear()}>
              지우기
            </Button>
          )
        )}
      </div>
      {birthday.error && <p className="mt-1 text-[0.85rem] text-thread">{birthday.error.message}</p>}
    </div>
  );
};

// 직접 고르기 동그라미. 아직 고르지 않았을 때 무지개로 "아무 색이나"를 보여 준다.
const RAINBOW = "conic-gradient(#e05a5a, #e0c05a, #6fbf6f, #5aa8e0, #8a6fe0, #e05aa8, #e05a5a)";
// 색 고르기 창은 끄는 동안 값을 계속 보내서, 손을 멈춘 뒤에 한 번만 저장한다.
const CUSTOM_COLOR_SAVE_MS = 600;

// 설정은 어디서 열었든 이것저것 탭으로 돌아간다.
const goBack = () => goUpTo("/gifts");

const rowIdOf = (focus: string) => `settings-${focus}`;
// 설정의 칸은 서버에서 받는 목록이 아니라 늘 그려져 있다.
const ALWAYS_SHOWN = { isFetching: false, dataUpdatedAt: 0, errorUpdatedAt: 0, refetch: () => undefined };

export const SettingsPage = ({
  focus,
  user,
  color,
  partnerColor,
  font,
  onFontChange,
  handFontId,
  onHandFontChange,
  textSize,
  onTextSizeChange,
  theme,
  onThemeChange,
  startedOn,
  today,
  partner,
  unlink,
  location,
  partnerLocation,
  hasMap,
  distanceKm,
  partnerName,
  onSignOut,
  onDeleteAccount,
  isAdmin,
}: ISettingsPageProps) => {
  const toast = useToast();
  useFocusItem({ id: focus, param: "focus", stateOf: () => "shown", query: ALWAYS_SHOWN, elementId: rowIdOf });
  // 할 일 목록이나 받은 소식에서 들어왔으면 보던 화면으로 돌아간다. focus는 내려간 뒤 주소에서 빠져서 처음 값을 둔다.
  const [isFromLink] = useState(focus !== undefined);
  const profile = useSaveProfileMutation();
  const busy = profile.isPending ? profile.variables.kind : undefined;
  const startedOnMutation = useUpdateStartedOnMutation();
  const birthdayMutation = useUpdateBirthdayMutation();
  const nickname = useDraft(user.nickname);
  const startedOnDraft = useDraft(startedOn ?? "");
  const myBirthday = useDraft(user.birthday ?? "");
  const partnerBirthday = useDraft(partner?.birthday ?? "");
  const saveStartedOn = () =>
    startedOnMutation.mutate(startedOnDraft.value, {
      onSuccess: () => toast("사귄 날을 바꿨어요"),
      onError: () => haptic("error"),
    });
  const isDateDirty = startedOnDraft.isDirty || myBirthday.isDirty || partnerBirthday.isDirty;
  const [askLeave, leaveDialog] = useLeaveConfirm(nickname.isDirty || isDateDirty, {
    title: `바꾼 ${nickname.isDirty ? (isDateDirty ? "닉네임과 날짜를" : "닉네임을") : "날짜를"} 저장하지 않았어요`,
    onSave: async () => {
      if (nickname.isDirty) await profile.mutateAsync({ kind: "nickname", nickname: nickname.trimmed });
      if (startedOnDraft.isDirty) await startedOnMutation.mutateAsync(startedOnDraft.value);
      if (myBirthday.isDirty) await birthdayMutation.mutateAsync({ userId: user.id, birthday: myBirthday.value });
      if (partner && partnerBirthday.isDirty) await birthdayMutation.mutateAsync({ userId: partner.id, birthday: partnerBirthday.value });
      toast("저장했어요");
    },
    onDiscard: () => [nickname, startedOnDraft, myBirthday, partnerBirthday].forEach(draft => draft.reset()),
  });
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string>();
  const deleteAccount = () => {
    setIsDeleting(true);
    setDeleteError(undefined);
    // 계정이 바뀌면 고치던 값도 쓸 데가 없어서, 끄적끄적으로 옮기는 것을 막지 않게 푼다.
    setLeaveGuard(undefined);
    onDeleteAccount().catch(reason => {
      haptic("error");
      setDeleteError(errorText(reason));
      setIsDeleting(false);
    });
  };
  const fileRef = useRef<HTMLInputElement>(null);
  // 창을 열 때 한 번 본다. 이 기기의 초안을 모두 지우는 동작은 그대로 두고 미리 알리기만 한다.
  const [signOutDrafts, setSignOutDrafts] = useState<boolean>();
  // 이 값을 남기기 전에 로그인한 기기에는 없다.
  const [loginMethod] = useState(lastLoginMethod.get);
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
    <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader>
        <BackTitle title="설정" onBack={() => askLeave(isFromLink ? goBackOr("/gifts") : goBack)} />
      </PageHeader>
      <Section title="프로필">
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
      </Section>
      <Section title="우리 둘">
        {startedOn && (
          <Row id={rowIdOf("started-on")} label="사귄 날">
            <div className="flex items-center gap-2">
              <DateInput aria-label="사귄 날" value={startedOnDraft.value} max={today} onChange={event => startedOnDraft.set(event.target.value)} />
              {startedOnDraft.isDirty && (
                <Button variant="primary" size="lg" disabled={startedOnMutation.isPending} onClick={saveStartedOn}>
                  {startedOnMutation.isPending ? "저장 중" : "저장"}
                </Button>
              )}
            </div>
            <p className="mt-2 text-[0.8rem] text-muted">두 사람 화면 모두 이 날부터 며칠째인지 세요.</p>
            {startedOnMutation.error && <p className="mt-2 text-[0.85rem] text-thread">{startedOnMutation.error.message}</p>}
          </Row>
        )}
        {partner && (
          <Row id={rowIdOf("birthday")} label="생일">
            <div className="space-y-2">
              <BirthdayField label="나" user={user} today={today} draft={myBirthday} />
              <BirthdayField label={partner.nickname} user={partner} today={today} draft={partnerBirthday} />
            </div>
            <p className="mt-2 text-[0.8rem] text-muted">등록하면 해마다 우리 캘린더에 생일이 들어가요. 상대 생일도 여기서 넣을 수 있어요.</p>
          </Row>
        )}
        <Row
          id={rowIdOf("location")}
          label="내 위치"
          action={
            hasMap && (
              <button
                type="button"
                onClick={() => {
                  haptic("selection");
                  navigate("/settings/map");
                }}
                className={cx("-my-2 flex items-center rounded-full py-2 pl-2 text-[0.85rem] font-bold text-thread active:opacity-60", TAP_AREA_Y)}
              >
                지도 보기
                <ChevronIcon direction="right" />
              </button>
            )
          }
        >
          <LocationSetting
            label={location}
            partnerLabel={partnerLocation}
            distanceKm={distanceKm}
            partnerName={partnerName}
          />
          {partner && <LiveShareSetting partner={partner} />}
        </Row>
        <QuietModeRow Row={Row} />
      </Section>
      <Section title="알림">
        <NotificationRow Row={Row} />
      </Section>
      <Section title="화면">
        <Row label="화면 모드">
          <Segmented options={THEME_OPTIONS} value={theme} onChange={onThemeChange} />
        </Row>
        <Row label="글꼴">
          <div className="relative">
            <select
              aria-label="글꼴"
              value={font === "sans" ? "sans" : handFontId}
              onChange={event => {
                const id = event.target.value;
                if (id === "sans") return onFontChange("sans");
                onHandFontChange(id);
                onFontChange("hand");
              }}
              className="block h-12 w-full appearance-none rounded-xl border border-line bg-card pr-10 pl-4 text-ink outline-none focus:border-ink/40"
            >
              <optgroup label="손글씨">
                {HAND_FONTS.map(({ id, label }) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="기본">
                <option value="sans">프리텐다드</option>
              </optgroup>
            </select>
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 fill-none stroke-muted stroke-2"
            >
              <path d="M6 9.5l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </Row>
        <Row label="글자 크기">
          {/* Segmented는 버튼마다 최소 폭이 있어서 네 개를 두면 큰 글자에서 카드 밖으로 넘친다. 칸 폭을 넷으로 나눠 쓴다. */}
          <div className="grid grid-cols-4 rounded-full border border-line bg-paper p-0.5">
            {TEXT_SIZES.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === textSize}
                onClick={() => onTextSizeChange(id)}
                className={cx(
                  "flex min-h-8 min-w-0 items-center justify-center rounded-full px-1 py-1 text-center text-[0.85rem] leading-tight break-keep transition-colors",
                  TAP_AREA_Y,
                  id === textSize ? "bg-ink text-paper" : "text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[0.8rem] text-muted">이 기기의 모든 화면에서 글자와 버튼이 같이 커지거나 작아져요.</p>
        </Row>
        <GpuModeRow />
      </Section>
      <Section title="계정">
        <button
          type="button"
          onClick={() => setSignOutDrafts(hasAnyDraft())}
          className="flex min-h-14 w-full flex-col items-start justify-center gap-0.5 border-b border-line py-4 text-left active:opacity-60"
        >
          <span className="text-[0.9rem]">로그아웃</span>
          {loginMethod && <span className="text-[0.8rem] text-muted">지금은 {LOGIN_METHOD_NAMES[loginMethod]}로 로그인했어요.</span>}
        </button>
        {partner && <UnlinkSetting partner={partner} unlink={unlink} today={today} />}
        <div className="py-4">
          {isConfirmingDelete ? (
            <>
              <p className="text-[0.9rem] break-keep text-thread">
                {unlink
                  ? `30일 뒤에 내 계정이 지워지고, 그 전에 다시 로그인하면 되돌릴 수 있어요. 우리 둘의 기록은 신청해 둔 연결 끊기로 ${formatDayLabel(unlink.on)}에 먼저 지워져요. 신청하면 ${partnerName ?? "상대"}님에게 알림이 가요.`
                  : `30일 뒤에 내 계정과 우리 둘이 함께 쌓은 모든 기록이 지워지고 상대와의 연결도 끊겨요. ${partnerName ?? "상대"}님이 쓴 기록도 함께 지워져요. 신청하면 ${partnerName ?? "상대"}님에게 알림이 가고, 상대 화면에도 지워지는 날이 보여요. 그 전에 다시 로그인하면 되돌릴 수 있어요.`}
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
      </Section>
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
          onConfirm={() => {
            setLeaveGuard(undefined);
            return onSignOut();
          }}
          onClose={() => setSignOutDrafts(undefined)}
        />
      )}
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
      {isAdmin && (
        <button
          type="button"
          onClick={() => navigate("/admin")}
          className="mt-6 flex w-full items-center justify-between rounded-3xl border border-line bg-card px-5 py-4 text-[0.9rem] hover:border-ink/40 active:opacity-60"
        >
          어드민
          <span className="text-muted">
            <ChevronIcon direction="right" />
          </span>
        </button>
      )}
      <nav aria-label="패치노트와 정책, 고객 지원" className="mt-6 rounded-3xl border border-line bg-card px-5">
        <PatchNotesLink />
        {POLICY_LINKS.map(({ label, path }) => (
          <button
            key={path}
            type="button"
            onClick={() => navigate(path)}
            className="flex w-full items-center justify-between border-b border-line py-4 text-[0.9rem] last:border-b-0 hover:text-ink active:opacity-60"
          >
            {label}
            <span className="text-muted">
              <ChevronIcon direction="right" />
            </span>
          </button>
        ))}
      </nav>
      <VersionLine />
    </main>
  );
};

/** 테스트 중인 기능이라 처음에는 꺼져 있다 */
const GpuModeRow = () => {
  const isOn = useGpuMode();
  const [isSupported] = useState(canUseGpu);
  return (
    <Row>
      <Toggle
        label="GPU 모드"
        hint={isSupported ? "연인 키우기를 더 입체감 있게 그려요. 아직 테스트 중이고, 배터리를 더 쓸 수 있어요." : "이 기기에서는 GPU 모드를 쓸 수 없어요."}
        checked={isOn && isSupported}
        disabled={!isSupported}
        onChange={() => {
          haptic("selection");
          setGpuMode(!isOn);
        }}
      />
    </Row>
  );
};

/** 패치노트로 가는 줄. 아직 안 본 패치노트가 있으면 푸터처럼 점을 단다 */
const PatchNotesLink = () => {
  const unseen = useHasUnseenPatch();
  return (
    <button type="button" onClick={() => navigate("/patch-notes")} className="flex w-full items-center justify-between border-b border-line py-4 text-[0.9rem] hover:text-ink active:opacity-60">
      <span className="flex items-center gap-1.5">
        패치노트
        {unseen && (
          <>
            <span aria-hidden className="size-1.5 rounded-full bg-thread" />
            <span className="sr-only">새 소식 있음</span>
          </>
        )}
      </span>
      <span className="text-muted">
        <ChevronIcon direction="right" />
      </span>
    </button>
  );
};

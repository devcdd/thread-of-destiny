import type { ComponentProps } from "react";
import { navigate, type TSettingsFocus, type TSettingsSection } from "@/app/router";
import { versionLabel } from "@/features/account/versionLabel";
import { useHasUnseenPatch } from "@/features/patch-notes/queries";
import type { IUnlink, IUser } from "@/shared/api/types";
import { useAppInfo } from "@/shared/hooks/useAppInfo";
import { haptic } from "@/shared/lib/haptics";
import { POLICY_LINKS } from "@/shared/lib/links";
import { copyText } from "@/shared/lib/nativeApp";
import { goUpTo } from "@/shared/ui/PageHeader";
import { useToast } from "@/shared/ui/Toast";
import { Avatar, ChevronIcon } from "@/shared/ui/ui";
import { AccountSettings } from "./AccountSettings";
import { CoupleSettings } from "./CoupleSettings";
import { DisplaySettings, type IDisplaySettingsProps } from "./DisplaySettings";
import { LocationSettings } from "./LocationSettings";
import { NotificationRow } from "./NotificationRow";
import { ProfileSettings } from "./ProfileSettings";
import { Row, SettingsCard, SettingsScreen, useSettingsBack } from "./SettingsLayout";

interface ISettingsPageProps extends Pick<ComponentProps<typeof AccountSettings>, "onSignOut" | "onDeleteAccount">, Pick<ComponentProps<typeof LocationSettings>, "hasMap" | "distanceKm"> {
  /** 없으면 묶음을 고르는 첫 화면이다 */
  section?: TSettingsSection;
  /** 주소의 ?focus=. 끄적끄적의 할 일 목록이나 받은 소식에서 들어오면 그 칸까지 내려가 잠깐 강조한다 */
  focus?: TSettingsFocus;
  user: IUser;
  partner: IUser;
  color: string;
  partnerColor: string;
  display: IDisplaySettingsProps;
  startedOn: string;
  /** 한국 시간 기준 오늘(YYYY-MM-DD) */
  today: string;
  /** 신청해 둔 연결 끊기 */
  unlink?: IUnlink;
  /** 내 위치와 상대 위치의 이름. 등록하지 않았으면 없다 */
  location?: string;
  partnerLocation?: string;
  isAdmin: boolean;
}

/** 설정. 첫 화면에서 묶음을 고르면 한 단계 안쪽 화면(/settings/<묶음>)으로 들어간다 */
export const SettingsPage = ({ section, ...props }: ISettingsPageProps) => {
  const { focus, user, partner, today } = props;
  switch (section) {
    case "profile":
      return <ProfileSettings user={user} color={props.color} partnerColor={props.partnerColor} />;
    case "couple":
      return <CoupleSettings focus={focus} user={user} partner={partner} startedOn={props.startedOn} today={today} />;
    case "location":
      return <LocationSettings focus={focus} partner={partner} label={props.location} partnerLabel={props.partnerLocation} hasMap={props.hasMap} distanceKm={props.distanceKm} />;
    case "notifications":
      return <NotificationSettings />;
    case "display":
      return <DisplaySettings {...props.display} />;
    case "account":
      return <AccountSettings partner={partner} unlink={props.unlink} today={today} onSignOut={props.onSignOut} onDeleteAccount={props.onDeleteAccount} />;
    default:
      return <SettingsHome user={user} color={props.color} location={props.location} isAdmin={props.isAdmin} />;
  }
};

const NotificationSettings = () => {
  const goBack = useSettingsBack();
  return (
    <SettingsScreen title="알림" onBack={goBack}>
      <SettingsCard>
        <NotificationRow Row={Row} />
      </SettingsCard>
    </SettingsScreen>
  );
};

const open = (section: TSettingsSection) => () => {
  haptic("selection");
  navigate(`/settings/${section}`);
};

const SettingsHome = ({ user, color, location, isAdmin }: { user: IUser; color: string; location?: string; isAdmin: boolean }) => {
  const sections: { section: TSettingsSection; label: string; caption: string }[] = [
    { section: "couple", label: "우리 둘", caption: "사귄 날, 생일, 살금살금 모드" },
    { section: "location", label: "내 위치", caption: location ?? "아직 등록하지 않았어요" },
    { section: "notifications", label: "알림", caption: "받을 알림, 밤에는 조용히 받기" },
    { section: "display", label: "화면", caption: "화면 모드, 글꼴, 글자 크기, 효과음" },
    { section: "account", label: "계정", caption: "로그아웃, 연결 끊기, 회원 탈퇴" },
  ];
  return (
    // 설정은 어디서 열었든 이것저것 탭으로 돌아간다.
    <SettingsScreen title="설정" onBack={() => goUpTo("/gifts")}>
      <button
        type="button"
        onClick={open("profile")}
        className="flex w-full items-center gap-3 rounded-3xl border border-line bg-card px-5 py-4 text-left hover:border-ink/40 active:opacity-60"
      >
        <Avatar user={user} color={color} size={48} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold">{user.nickname}</span>
          <span className="mt-0.5 block text-[0.8rem] text-muted">프로필 사진, 닉네임, 내 색</span>
        </span>
        <span className="shrink-0 text-muted">
          <ChevronIcon direction="right" />
        </span>
      </button>
      <nav aria-label="설정 묶음" className="rounded-3xl border border-line bg-card px-5">
        {sections.map(({ section, label, caption }) => (
          <button
            key={section}
            type="button"
            onClick={open(section)}
            className="flex w-full items-center gap-3 border-b border-line py-3.5 text-left last:border-b-0 active:opacity-60"
          >
            <span className="min-w-0 flex-1">
              <span className="block">{label}</span>
              <span className="mt-0.5 block truncate text-[0.8rem] text-muted">{caption}</span>
            </span>
            <span className="shrink-0 text-muted">
              <ChevronIcon direction="right" />
            </span>
          </button>
        ))}
      </nav>
      {isAdmin && (
        <button
          type="button"
          onClick={() => navigate("/admin")}
          className="flex w-full items-center justify-between rounded-3xl border border-line bg-card px-5 py-4 text-[0.9rem] hover:border-ink/40 active:opacity-60"
        >
          어드민
          <span className="text-muted">
            <ChevronIcon direction="right" />
          </span>
        </button>
      )}
      <nav aria-label="패치노트와 정책, 고객 지원" className="rounded-3xl border border-line bg-card px-5">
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
    </SettingsScreen>
  );
};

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
      className="relative mx-auto block px-2 py-1 text-[0.8rem] text-muted tabular-nums after:absolute after:inset-x-0 after:-inset-y-2 active:opacity-60"
    >
      {label}
    </button>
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

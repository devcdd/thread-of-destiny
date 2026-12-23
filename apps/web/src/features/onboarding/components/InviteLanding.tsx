import { useEffect, useState } from "react";
import { ApiError } from "@/shared/api/client";
import type { IMe } from "@/shared/api/types";
import type { IProviders } from "@/features/auth/api";
import { pendingInvite } from "@/features/auth/kakaoLogin";
import type { TInviteStatus } from "@/features/onboarding/api";
import { useInvite } from "@/features/onboarding/queries";
import { navigate } from "@/app/router";
import { LoginButtons } from "@/features/auth/components/LoginScreen";
import { APP_INTRO } from "@/shared/lib/appIntro";
import { Avatar, Button } from "@/shared/ui/ui";
import { LoadState } from "@/shared/ui/LoadState";
import { useToast } from "@/shared/ui/Toast";
import { Centered } from "./Centered";
import { InviteSendButtons } from "./InviteSendButtons";
import { OpenInApp } from "./OpenInApp";

const formatFullDate = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일`;
};

const CLOSED_TEXT: Record<Exclude<TInviteStatus, "valid">, { title: string; hint: string }> = {
  used: { title: "이미 쓰인 초대예요.", hint: "초대한 사람에게 새 초대를 보내 달라고 해 주세요." },
  expired: { title: "초대가 만료됐어요. 초대는 하루 동안만 열려 있어요.", hint: "초대한 사람에게 새 초대를 보내 달라고 해 주세요." },
  replaced: { title: "새 링크로 바뀐 초대예요.", hint: "가장 나중에 받은 링크를 열어 주세요." },
};

/**
 * /invite?code=… — 받은 사람이 링크를 연 화면. 누가 보냈는지 보여 주고 맞는지 묻는다.
 * "맞아요"를 누르면 코드를 들고 있다가 로그인, 닉네임 설정 뒤 App이 연결한다
 */
export const InviteLanding = ({
  me,
  providers,
  onConfirm,
  onSignedIn,
}: {
  me: IMe | null;
  providers?: IProviders;
  onConfirm: () => void;
  /** 애플처럼 이 화면을 떠나지 않고 끝나는 로그인을 마쳤을 때 */
  onSignedIn: () => void;
}) => {
  const code = new URLSearchParams(location.search).get("code") ?? "";
  const inviteQuery = useInvite(code);
  const invite = inviteQuery.data;
  const [answer, setAnswer] = useState<"yes" | "no">();
  const toast = useToast();

  // 이어질 때 쓴 링크나 서로 보낸 다른 링크를 다시 연 것이다. 대화에 남은 초대 카드로 앱에 돌아오는 사람도 있어서 막지 않고 끄적끄적으로 보낸다.
  const linkedPartner = invite?.linked && me?.couple ? me.partner : undefined;
  const linkedName = linkedPartner?.nickname;
  const isJustLinked = me?.couple?.justLinked === true;
  useEffect(() => {
    if (linkedName === undefined) return;
    pendingInvite.set(null);
    // 막 이어진 사람에게는 이어진 화면이 같은 말을 한다.
    if (!isJustLinked) toast(`이미 ${linkedName}님과 이어져 있어요`);
    navigate("/", { replace: true });
  }, [linkedName, isJustLinked, toast]);

  const isMine = invite?.status === "valid" && invite.mine === true;
  // "맞아요"를 누르고 로그인하고 돌아왔으면 다시 묻지 않고 닉네임 설정과 연결로 넘긴다. 로그인해 보니 내가 보낸 초대면 받지 않고 상대에게 보내게 한다.
  const isReturning = Boolean(me && !me.couple && code) && pendingInvite.get() === code.toUpperCase();
  const isChecked = !inviteQuery.isPending;
  useEffect(() => {
    if (!isReturning || !isChecked) return;
    if (isMine) pendingInvite.set(null);
    else onConfirm();
  }, [isReturning, isChecked, isMine, onConfirm]);

  // 이어질 때 쓴 링크를 로그인하지 않은 브라우저에서 다시 열면 누구인지 몰라서, 로그인하러 가게 한다.
  const isUsedForGuest = invite?.status === "used" && !me;
  const home = (
    <Button className="mt-6" onClick={() => navigate("/", { replace: true })}>
      {isUsedForGuest ? "로그인하기" : "처음으로"}
    </Button>
  );

  if (!code) {
    return (
      <Centered>
        <p className="text-center text-thread">초대 코드가 없는 주소예요.</p>
        {home}
      </Centered>
    );
  }
  // 없는 초대는 다시 받아도 같아서 다시 시도를 두지 않는다.
  if (inviteQuery.error instanceof ApiError && inviteQuery.error.status === 404) {
    return (
      <Centered>
        <p role="alert" className="text-center break-keep text-thread">
          {inviteQuery.error.message}
        </p>
        {home}
      </Centered>
    );
  }
  if (!invite || linkedPartner || (isReturning && !isMine)) {
    return (
      <Centered>
        <LoadState query={inviteQuery} loadingText="초대를 확인하는 중" className="" />
        {inviteQuery.isError && home}
      </Centered>
    );
  }
  if (invite.status !== "valid") {
    return (
      <Centered>
        <p className="text-center break-keep">{CLOSED_TEXT[invite.status].title}</p>
        <p className="mt-2 text-center text-[0.9rem] break-keep text-muted">
          {isUsedForGuest && "이 초대로 이어졌다면 로그인하면 돼요. 아니라면 "}
          {CLOSED_TEXT[invite.status].hint}
        </p>
        {home}
      </Centered>
    );
  }
  const name = invite.inviter.nickname;
  if (me && isMine) {
    return (
      <Centered>
        <p className="mb-6 text-center break-keep">내가 보낸 초대예요. 이 링크를 상대에게 보내 주세요.</p>
        <InviteSendButtons code={invite.code} inviterName={name} expiresAt={invite.expiresAt} />
        {home}
      </Centered>
    );
  }
  if (me?.couple) {
    return (
      <Centered>
        <p className="text-center">이미 다른 사람과 연결되어 있어서 이 초대를 받을 수 없어요.</p>
        {home}
      </Centered>
    );
  }
  if (answer === "no") {
    return (
      <Centered>
        <p className="text-center">초대를 받지 않았어요. 아는 사람이 보낸 링크가 아니라면 닫아 주세요.</p>
        {home}
      </Centered>
    );
  }

  return (
    <Centered>
      <Avatar user={invite.inviter} color="var(--color-thread)" size={64} />
      <h1 className="mt-4 text-center text-[1.3rem] leading-snug font-bold break-keep">{name}님이 보낸 초대가 맞나요?</h1>
      <p className="mt-3 text-center break-keep whitespace-pre-line">{APP_INTRO}</p>
      <p className="mt-3 text-center text-[0.9rem] text-muted">맞으면 {me ? "" : "로그인하고 "}{name}님과 이어져요.</p>
      {invite.startedOn && (
        <p className="mt-1 text-center text-[0.9rem] break-keep text-muted">
          사귄 날은 {formatFullDate(invite.startedOn)}로 시작해요.
          <br />
          날짜가 다르면 이어진 뒤 설정에서 수정할 수 있어요.
        </p>
      )}
      {answer === "yes" && !me ? (
        <div className="mt-8 w-full">
          <LoginButtons providers={providers} onSignedIn={onSignedIn} />
        </div>
      ) : (
        <div className="mt-8 flex w-full flex-col gap-2">
          <Button
            variant="primary"
            className="h-12"
            onClick={() => {
              pendingInvite.set(invite.code, name);
              setAnswer("yes");
              // 이미 로그인한 상태면 바로 닉네임 확인과 연결로 넘어간다.
              if (me) onConfirm();
            }}
          >
            네, 맞아요
          </Button>
          <Button variant="ghost" className="h-12" onClick={() => setAnswer("no")}>
            아니에요
          </Button>
        </div>
      )}
      <OpenInApp
        path={`/invite?code=${encodeURIComponent(invite.code)}`}
        label="앱에서 초대 받기"
        description="앱이 없으면 App Store로 안내해요. 앱을 설치했다면 이 링크를 다시 눌러 주세요. 앱에서는 한 번 더 로그인해요. 그래도 초대가 보이지 않으면 앱의 받은 초대 링크 칸에 이 링크를 붙여 넣어 주세요."
        copyUrl={location.href}
      />
    </Centered>
  );
};

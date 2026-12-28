import { useEffect } from "react";
import { APP_TABS, TabIcon } from "@/app/components/BottomBar";
import { navigate } from "@/app/router";
import type { TTabPath } from "@/app/tabs";
import { ThreadMark } from "@/features/diary/components/ThreadMark";
import { useSeeLinkMutation } from "@/features/onboarding/mutations";
import type { IUser } from "@/shared/api/types";
import { inkOf } from "@/shared/lib/colors";
import { daysTogether } from "@/shared/lib/dates";
import { haptic } from "@/shared/lib/haptics";
import { Avatar, Button } from "@/shared/ui/ui";
import { AddToHomeScreen } from "./OpenInApp";

const TAB_INTROS: Record<TTabPath, string> = {
  "/": "하루에 한 편씩 글을 남기고 댓글을 달아요",
  "/calendar": "둘의 일정과 기념일이 모여요",
  "/decide": "둘이 이야기하고 같이 정해요",
  "/gifts": "지도와 버킷리스트, 연인 키우기가 있어요",
};

/** 실 끝의 프로필과 그 아래 이름 */
const End = ({ user, color }: { user: IUser; color: string }) => (
  <span className="relative flex">
    <Avatar user={user} color={color} size={52} />
    <span className="absolute top-full left-1/2 mt-1 w-20 -translate-x-1/2 truncate text-center text-[0.9rem] font-bold" style={{ color: inkOf(color) }}>
      {user.nickname}
    </span>
  </span>
);

/** 이어지고 처음 여는 화면. 두 사람이 저마다 한 번씩 보고, 버튼을 누르면 서버에 봤다고 남겨서 다시 뜨지 않는다 */
export const LinkedScreen = ({
  user,
  partner,
  startedOn,
  today,
  colors,
}: {
  user: IUser;
  partner: IUser;
  startedOn: string;
  today: string;
  colors: { mine: string; partner: string };
}) => {
  const seeLink = useSeeLinkMutation();
  useEffect(() => {
    haptic("success");
  }, []);
  const writeFirst = () => {
    // 이 화면이 닫히면 바로 오늘 글쓰기가 열리게 주소를 먼저 바꿔 둔다.
    navigate("/?write=1", { replace: true });
    seeLink.mutate();
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <ThreadMark
        className="w-full max-w-72"
        leftColor={colors.mine}
        rightColor={colors.partner}
        written={{ left: true, right: true }}
        ends={{ left: <End user={user} color={colors.mine} />, right: <End user={partner} color={colors.partner} /> }}
      />
      <h1 className="mt-12 text-center text-[1.4rem] leading-snug font-bold break-keep">{partner.nickname}님과 이어졌어요</h1>
      <p className="mt-1.5 text-center text-muted">
        함께한 지 <span className="font-bold text-thread">{daysTogether(startedOn, today).toLocaleString()}일째</span>예요.
      </p>
      <ul className="mt-7 flex w-full flex-col gap-3 rounded-3xl border border-line bg-card px-5 py-4">
        {APP_TABS.map(({ path, label }) => (
          <li key={path} className="flex items-start gap-3">
            <span className="mt-0.5 text-thread">
              <TabIcon path={path} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">{label}</span>
              <span className="block text-[0.85rem] leading-snug break-keep text-muted">{TAB_INTROS[path]}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-center text-[0.85rem] break-keep text-muted">
        글을 쓰거나 앱을 열면 실타래가 쌓여요.
        <br />
        모아서 선물을 보낼 수 있어요.
      </p>
      <AddToHomeScreen className="mt-5" />
      <Button variant="primary" size="lg" className="mt-7 w-full" disabled={seeLink.isPending} onClick={writeFirst}>
        오늘 첫 글 쓰기
      </Button>
      <Button variant="ghost" size="lg" className="mt-1 w-full" disabled={seeLink.isPending} onClick={() => seeLink.mutate()}>
        먼저 둘러보기
      </Button>
    </main>
  );
};

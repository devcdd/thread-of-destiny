import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { haptic } from "../haptics";
import { useHoldRepeat } from "../useHoldRepeat";
import { formatDayLabel } from "../dates";
import { josa } from "../josa";
import { addPoke, getPendingPokes, setPokeResultHandler, subscribePokes } from "../pokeQueue";
import { useMe, useUnseenGifts } from "../queries";
import { canGoBack, navigate } from "../router";
import { useToast } from "./Toast";
import { BackIcon, cx, GearIcon, GiftIcon, PokeIcon } from "./ui";

// 보이는 크기(36px)는 그대로 두고 after로 세로 누르는 자리를 44px까지 넓힌다.
// 오른쪽 위 버튼이 셋이라 400px보다 좁은 화면은 32px, 340px 이하는 28px로 줄여 일상 기록 날짜 버튼과 부딪히지 않게 한다.
const HEADER_ICON = "rounded-full p-2 max-[399px]:p-1.5 max-[340px]:p-1 text-muted after:absolute after:inset-x-0 after:-inset-y-1 hover:bg-card hover:text-ink active:opacity-60";
// 선물 아이콘은 24px이라 여백을 2px씩 줄여 버튼 크기를 다른 버튼과 맞춘다.
const GIFT_ICON = "rounded-full p-1.5 max-[399px]:p-1 max-[340px]:p-0.5 text-muted after:absolute after:inset-x-0 after:-inset-y-1 hover:bg-card hover:text-ink active:opacity-60";

/**
 * 페이지 머리. 오른쪽 위는 선물, 콕 찌르기, 설정 버튼이다. 설정과 통계 화면은 onOpenSettings를 넘기지 않아서 둘 다 숨긴다.
 * 상대가 탈퇴를 신청했으면 그 아래에 언제 지워지는지 알린다
 */
export const PageHeader = ({ children, onOpenSettings }: { children: ReactNode; onOpenSettings?: () => void }) => (
  <>
    {/* 높이를 내용에 맡기면 화면마다 오른쪽 아이콘의 세로 위치가 달라진다. 가장 큰 내용인 일상 기록 날짜 버튼(40px)에 맞춘다. */}
    <header className="flex h-14 items-center gap-1 select-none">
      {children}
      {onOpenSettings && (
        <div className="ml-auto flex shrink-0 items-center gap-0.5 max-[340px]:gap-0 min-[400px]:gap-1.5">
          <GiftButton />
          <PokeButton />
          <button type="button" aria-label="설정" onClick={onOpenSettings} className={cx(HEADER_ICON, "relative")}>
            <GearIcon />
          </button>
        </div>
      )}
    </header>
    <PartnerLeavingNotice />
  </>
);

/** 탭에 없는 화면의 제목. 누르면 앞 화면으로 돌아간다 */
export const BackTitle = ({ title, onBack }: { title: string; onBack: () => void }) => (
  <h1 className="min-w-0">
    <button type="button" onClick={onBack} className="flex min-w-0 items-center gap-1 rounded-full py-1.5 pr-3 pl-1.5 text-muted hover:text-ink">
      <BackIcon />
      <span className="truncate text-[1.2rem] font-bold text-ink">{title}</span>
    </button>
  </h1>
);

/** 앞 화면이 있으면 그리로, 주소로 바로 열었으면 fallback으로 간다 */
export const goBackOr = (fallback: string) => () => (canGoBack() ? history.back() : navigate(fallback));

const PartnerLeavingNotice = () => {
  const partner = useMe().data?.partner;
  if (!partner?.leavingOn) return null;
  return (
    <p className="mb-3 rounded-2xl bg-thread/10 px-4 py-2.5 text-[0.9rem] break-keep text-thread">
      {josa(partner.nickname, "이", "가")} 탈퇴를 신청해서 {formatDayLabel(partner.leavingOn)}에 우리 둘의 기록이 모두 사라져요.
    </p>
  );
};

const PokeButton = () => {
  const me = useMe().data;
  const partner = me?.partner;
  const isQuiet = me?.quietMode ?? false;
  const toast = useToast();
  const pending = useSyncExternalStore(subscribePokes, getPendingPokes);
  const [bump, setBump] = useState(0);
  const pokeOne = () => {
    haptic("light");
    addPoke();
    setBump(value => value + 1);
  };
  const hold = useHoldRepeat(pokeOne);
  const nickname = partner?.nickname;
  useEffect(() => {
    if (!nickname) return;
    return setPokeResultHandler(result => {
      if ("error" in result) {
        toast(result.error instanceof Error ? result.error.message : String(result.error), "error");
        return;
      }
      const did = `${josa(nickname, "을", "를")} ${result.count > 1 ? `${result.count}번` : "콕"} 찔렀어요`;
      toast(
        isQuiet
          ? `${did}. 살금살금 모드라 알림은 보내지 않았어요`
          : result.delivered
            ? did
            : `${did}. ${josa(nickname, "이", "가")} 앱 알림을 켜지 않아서 화면을 보고 있을 때만 알 수 있어요`,
        "heavy",
      );
    });
  }, [nickname, isQuiet, toast]);
  if (!partner) return null;

  return (
    <button
      type="button"
      aria-label={`${partner.nickname} 콕 찌르기`}
      {...hold.handlers}
      onClick={() => {
        if (!hold.consumeClick()) pokeOne();
      }}
      className={cx(HEADER_ICON, "relative select-none [-webkit-touch-callout:none]")}
    >
      <span key={bump} className={cx("block", bump > 0 && "animate-[like-pop_220ms_ease-out]")}>
        <PokeIcon />
      </span>
      {pending > 0 && (
        <span className="absolute top-0 right-0 min-w-4.5 rounded-full bg-thread px-1 text-center font-sans text-[11px] leading-[18px] font-semibold text-paper tabular-nums">
          {pending}
        </span>
      )}
    </button>
  );
};

/** 선물 화면으로 간다. 열어 보지 않은 선물이나 관리자가 준 실타래가 있으면 점을 찍는다 */
const GiftButton = () => {
  const partner = useMe().data?.partner;
  const unseenData = useUnseenGifts(Boolean(partner)).data;
  const unseen = (unseenData?.gifts.length ?? 0) + (unseenData?.grants?.length ?? 0);
  if (!partner) return null;
  return (
    <button type="button" aria-label={unseen > 0 ? `선물, 열어 보지 않은 선물 ${unseen}개` : "선물"} onClick={() => navigate("/gifts")} className={cx(GIFT_ICON, "relative")}>
      <GiftIcon />
      {unseen > 0 && <span aria-hidden className="absolute top-1 right-1 size-2 rounded-full bg-thread" />}
    </button>
  );
};

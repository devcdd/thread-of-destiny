import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { formatDayLabel } from "@/shared/lib/dates";
import { startHeaderCollapse, stepHeaderCollapse } from "@/shared/lib/headerCollapse";
import { josa } from "@/shared/lib/josa";
import { getPendingPokes, setPokeResultHandler, subscribePokes } from "@/features/poke/pokeQueue";
import { useGifts } from "@/features/gifts/queries";
import { useMe } from "@/features/account/queries";
import { canGoBack, navigate } from "@/app/router";
import { goBack, isScreenHeld, underPath, useIsScreenActive } from "@/app/screenStack";
import { IS_NATIVE_SHELL } from "@/shared/lib/shell";
import { InboxButton } from "@/features/inbox/components/InboxButton";
import { PokeDialog } from "@/features/poke/components/PokeDialog";
import { useToast } from "./Toast";
import { BackIcon, cx, isOverlayOpen, Modal, PokeIcon, YarnIcon } from "./ui";

// 보이는 크기(36px)는 그대로 두고 after로 세로 누르는 자리를 44px까지 넓힌다.
const HEADER_ICON = "rounded-full p-2 text-muted after:absolute after:inset-x-0 after:-inset-y-1 hover:bg-card hover:text-ink active:opacity-60";

/** 스크롤을 내리는 동안 머리를 줄여 둘지 알려 준다. 앱 안에서만 줄이고 브라우저에서는 늘 펼쳐 둔다. expand는 스크롤과 상관없이 바로 펼친다 */
const useHeaderCollapse = () => {
  const [isCompact, setIsCompact] = useState(false);
  const stateRef = useRef(startHeaderCollapse(0));
  // 숨겨 둔 화면의 머리는 지금 화면의 스크롤에 반응하지 않는다. 다시 보일 때 그 화면의 스크롤로 새로 시작한다.
  const isActive = useIsScreenActive();
  useEffect(() => {
    if (!IS_NATIVE_SHELL || !isActive) return;
    stateRef.current = startHeaderCollapse(window.scrollY);
    const handleScroll = () => {
      // 팝업이 body를 붙잡거나 화면을 옆으로 움직이느라 붙잡는 동안은 scrollY가 0으로 읽혀서, 맨 위로 올라간 것으로 보지 않게 건너뛴다.
      if (isOverlayOpen() || isScreenHeld()) return;
      const maxY = document.documentElement.scrollHeight - window.innerHeight;
      stateRef.current = stepHeaderCollapse(stateRef.current, window.scrollY, maxY, window.innerHeight / 2);
      setIsCompact(stateRef.current.isCompact);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [isActive]);
  const expand = useCallback(() => {
    stateRef.current = { ...stateRef.current, isCompact: false, travel: 0 };
    setIsCompact(false);
  }, []);
  return [isCompact, expand] as const;
};

/**
 * 페이지 머리. 탭 화면은 hasActions로 오른쪽 위에 상대의 소식, 콕 찌르기, 내 실타래 수를 둔다. 설정은 이것저것 탭 아래에서 연다.
 * 그 화면에만 있는 오른쪽 버튼은 end로 넘긴다. 앱에서는 스크롤을 내리면 조금 줄고, 위로 올리거나 머리를 누르면 다시 커진다.
 * 상대가 탈퇴를 신청했으면 그 아래에 언제 지워지는지 알린다
 */
export const PageHeader = ({ children, end, hasActions = false }: { children: ReactNode; end?: ReactNode; hasActions?: boolean }) => {
  const [isCompact, expand] = useHeaderCollapse();
  return (
    <>
      {/* 머리는 화면에 붙여 두고 그 자리는 같은 높이의 빈칸으로 채운다. 머리가 줄어도 이 높이는 그대로라서 아래 내용이 밀리지 않는다. */}
      <div aria-hidden className="h-14" />
      {/* sticky로 두면 iOS에서 맨 위를 끌어 내릴 때 머리까지 내용과 함께 끌려 내려와서, fixed로 화면에 붙인다. 아래 내용만 출렁인다. */}
      {/* 가로는 main과 같은 폭과 여백으로 맞춘다. */}
      {/* fixed가 쌓임 맥락을 만들어서 머리 안에서 연 팝업이 상태 표시줄 띠(z-30) 밑에 깔린다. 팝업이 열린 동안은 팝업 높이(z-45)로 올린다. */}
      {/* 줄어든 동안 배경 아래로 남는 빈 자리가 밑의 내용을 누르는 것을 막지 않게, 배경과 안쪽 버튼만 누를 수 있게 한다. */}
      <header
        data-compact={isCompact ? "" : undefined}
        onClick={expand}
        className="page-header pointer-events-none fixed inset-x-0 top-0 z-20 pt-[max(0.75rem,env(safe-area-inset-top))] select-none has-[[role=dialog]]:z-[45]"
      >
        {/* 위쪽 여백(main의 pt)까지 덮어서, 스크롤한 내용이 머리 위 틈으로 비치지 않는다. */}
        <div aria-hidden className="page-header-bg pointer-events-auto absolute inset-0 -z-10 bg-paper" />
        {/* 높이를 내용에 맡기면 화면마다 오른쪽 버튼의 세로 위치가 달라진다. 가장 큰 내용인 끄적끄적 날짜 버튼(40px)에 맞춘다. */}
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-1 px-3 sm:px-6">
          {/* 줄어들 때 왼쪽 묶음은 왼쪽 끝에, 오른쪽 묶음은 오른쪽 끝에 붙어 있게 따로 줄인다. */}
          <div className="page-header-side flex min-w-0 flex-1 origin-left items-center gap-1 *:pointer-events-auto">{children}</div>
          {(end !== undefined || hasActions) && (
            <div className="page-header-side flex shrink-0 origin-right items-center gap-1.5 *:pointer-events-auto">
              {end}
              {hasActions && (
                <>
                  <InboxButton className={HEADER_ICON} />
                  <PokeButton />
                  <WalletButton />
                </>
              )}
            </div>
          )}
        </div>
      </header>
      <PartnerLeavingNotice />
    </>
  );
};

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
export const goBackOr = (fallback: string) => () => (canGoBack() ? goBack() : navigate(fallback));

/**
 * 윗 단계 화면인 path로 돌아간다. 바로 앞 화면이 그 주소면 뒤로 가서 보던 자리 그대로 꺼내고,
 * 알림이나 다른 화면에서 건너왔으면 그 주소를 새로 연다
 */
export const goUpTo = (path: string) => (underPath() === path ? goBack() : navigate(path));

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
  const [isOpen, setIsOpen] = useState(false);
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
    <>
      <button type="button" aria-label={`${partner.nickname} 콕 찌르기`} onClick={() => setIsOpen(true)} className={cx(HEADER_ICON, "relative")}>
        <PokeIcon />
        {pending > 0 && (
          <span className="absolute top-0 right-0 min-w-4.5 rounded-full bg-thread px-1 text-center font-sans text-[11px] leading-[18px] font-semibold text-paper tabular-nums">
            {pending}
          </span>
        )}
      </button>
      {isOpen && <PokeDialog partnerName={partner.nickname} isQuiet={isQuiet} onClose={() => setIsOpen(false)} />}
    </>
  );
};

const formatNumber = (n: number) => n.toLocaleString("ko-KR");

/** 내 실타래 수. 누르면 실타래 받는 방법을 알려 준다 */
const WalletButton = () => {
  const data = useGifts().data;
  const [isOpen, setIsOpen] = useState(false);
  if (!data) return null;

  return (
    <>
      <button
        type="button"
        aria-label={`내 실타래 ${formatNumber(data.points)}개`}
        onClick={() => setIsOpen(true)}
        className="flex shrink-0 items-center gap-1 rounded-full py-1.5 pr-2.5 pl-1.5 font-bold tabular-nums hover:bg-card active:opacity-60"
      >
        <YarnIcon className="size-6" />
        {formatNumber(data.points)}
      </button>
      {isOpen && (
        <Modal label="내 실타래" title={`내 실타래 ${formatNumber(data.points)}개`} onClose={() => setIsOpen(false)}>
          <p className="text-[0.95rem] break-keep text-muted">
            끄적끄적을 남기면 하루에 한 번 실타래 {data.pointsPerEntry}개를 받아요. 기념일과 생일에는 피버타임이라 {data.pointsPerFever}개를 받아요.
          </p>
        </Modal>
      )}
    </>
  );
};

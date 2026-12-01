import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { haptic } from "../haptics";
import { josa } from "../josa";
import { addPoke, getPendingPokes, setPokeResultHandler, subscribePokes } from "../pokeQueue";
import { useMe } from "../queries";
import { useToast } from "./Toast";
import { cx, GearIcon, PokeIcon } from "./ui";

/** 페이지 머리. 오른쪽 위는 늘 콕 찌르기와 설정 버튼이다 */
export const PageHeader = ({ children, onOpenSettings }: { children: ReactNode; onOpenSettings: () => void }) => (
  // 높이를 내용에 맡기면 화면마다 오른쪽 아이콘의 세로 위치가 달라진다. 가장 큰 내용인 일상 기록 날짜 버튼(40px)에 맞춘다.
  <header className="flex h-14 items-center gap-1 select-none">
    {children}
    <div className="ml-auto flex shrink-0 items-center">
      <PokeButton />
      <button type="button" aria-label="설정" onClick={onOpenSettings} className="rounded-full p-2 text-muted hover:bg-card hover:text-ink">
        <GearIcon />
      </button>
    </div>
  </header>
);

const PokeButton = () => {
  const partner = useMe().data?.partner;
  const toast = useToast();
  const pending = useSyncExternalStore(subscribePokes, getPendingPokes);
  const [bump, setBump] = useState(0);
  const nickname = partner?.nickname;
  useEffect(() => {
    if (!nickname) return;
    return setPokeResultHandler(result => {
      if ("error" in result) {
        toast(result.error instanceof Error ? result.error.message : String(result.error), "error");
        return;
      }
      const did = `${josa(nickname, "을", "를")} ${result.count > 1 ? `${result.count}번` : "콕"} 찔렀어요`;
      toast(result.delivered ? did : `${did}. ${josa(nickname, "이", "가")} 앱 알림을 켜지 않아서 화면을 보고 있을 때만 알 수 있어요`, "heavy");
    });
  }, [nickname, toast]);
  if (!partner) return null;

  return (
    <button
      type="button"
      aria-label={`${partner.nickname} 콕 찌르기`}
      onClick={() => {
        haptic("light");
        addPoke();
        setBump(value => value + 1);
      }}
      className="relative rounded-full p-2 text-muted hover:bg-card hover:text-ink"
    >
      <span key={bump} className={cx("block", bump > 0 && "animate-[like-pop_220ms_ease-out]")}>
        <PokeIcon />
      </span>
      {pending > 0 && (
        <span className="absolute top-0 right-0 min-w-4.5 rounded-full bg-thread px-1 text-center font-sans text-[11px] leading-[18px] font-semibold text-white tabular-nums">
          {pending}
        </span>
      )}
    </button>
  );
};

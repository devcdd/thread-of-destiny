import { useEffect, useState, type ReactNode } from "react";
import { pokePartner } from "../api";
import { josa } from "../josa";
import { useMe } from "../queries";
import { useToast } from "./Toast";
import { GearIcon, PokeIcon } from "./ui";

/** 페이지 머리. 오른쪽 위는 늘 콕 찌르기와 설정 버튼이다 */
export const PageHeader = ({ children, onOpenSettings }: { children: ReactNode; onOpenSettings: () => void }) => (
  <header className="flex min-h-12 items-center gap-1 py-2 select-none">
    {children}
    <div className="ml-auto flex shrink-0 items-center">
      <PokeButton />
      <button type="button" aria-label="설정" onClick={onOpenSettings} className="rounded-full p-2 text-muted hover:bg-card hover:text-ink">
        <GearIcon />
      </button>
    </div>
  </header>
);

// 연달아 눌러 상대 휴대폰이 계속 울리지 않게 한다. 서버도 같은 간격으로 막는다.
const POKE_COOLDOWN_MS = 5000;

const PokeButton = () => {
  const partner = useMe().data?.partner;
  const toast = useToast();
  const [isBusy, setIsBusy] = useState(false);
  const [isCooling, setIsCooling] = useState(false);
  useEffect(() => {
    if (!isCooling) return;
    const timer = setTimeout(() => setIsCooling(false), POKE_COOLDOWN_MS);
    return () => clearTimeout(timer);
  }, [isCooling]);
  if (!partner) return null;

  const poke = async () => {
    setIsBusy(true);
    try {
      const { delivered } = await pokePartner();
      toast(
        delivered
          ? `${josa(partner.nickname, "을", "를")} 콕 찔렀어요`
          : `콕 찔렀어요. ${josa(partner.nickname, "이", "가")} 앱 알림을 켜지 않아서 화면을 보고 있을 때만 알 수 있어요`,
        "heavy",
      );
      setIsCooling(true);
    } catch (reason) {
      toast(reason instanceof Error ? reason.message : String(reason), "error");
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <button
      type="button"
      aria-label={`${partner.nickname} 콕 찌르기`}
      disabled={isBusy || isCooling}
      onClick={() => void poke()}
      className="rounded-full p-2 text-muted hover:bg-card hover:text-ink disabled:opacity-40"
    >
      <PokeIcon />
    </button>
  );
};

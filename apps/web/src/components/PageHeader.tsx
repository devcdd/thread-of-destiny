import { useState, type ReactNode } from "react";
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

const PokeButton = () => {
  const partner = useMe().data?.partner;
  const toast = useToast();
  const [isBusy, setIsBusy] = useState(false);
  if (!partner) return null;

  const poke = async () => {
    setIsBusy(true);
    try {
      const { delivered } = await pokePartner();
      toast(
        delivered
          ? `${josa(partner.nickname, "을", "를")} 콕 찔렀어요`
          : `콕 찔렀지만 ${josa(partner.nickname, "이", "가")} 앱 알림을 켜지 않아서 전하지 못했어요`,
        "heavy",
      );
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
      disabled={isBusy}
      onClick={() => void poke()}
      className="rounded-full p-2 text-muted hover:bg-card hover:text-ink disabled:opacity-40"
    >
      <PokeIcon />
    </button>
  );
};

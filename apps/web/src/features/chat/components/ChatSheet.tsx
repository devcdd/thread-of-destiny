import type { ReactNode } from "react";
import { CHAT_EFFECTS, type TChatEffect } from "@/features/chat/effects/chatEffects";
import { cx } from "@/shared/ui/ui";
import { EffectIcon } from "./ChatIcons";

const SheetIcon = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className="size-6" aria-hidden>
    {children}
  </svg>
);

const Item = ({ icon, label, badge = 0, news, onClick }: { icon: ReactNode; label: string; badge?: number; news?: string; onClick: () => void }) => (
  <button type="button" onClick={onClick} className="flex flex-col items-center gap-1.5 rounded-2xl py-1 text-[0.85rem] whitespace-nowrap active:opacity-60">
    <span className="relative flex size-13 items-center justify-center rounded-2xl border border-line bg-paper">
      {icon}
      {badge > 0 && (
        <span className="absolute -top-1.5 -right-1.5 min-w-4.5 rounded-full bg-thread px-1 text-center font-sans text-[11px] leading-[18px] font-semibold text-paper">{badge}</span>
      )}
      {news && (
        <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-thread">
          <span className="sr-only">{news}</span>
        </span>
      )}
    </span>
    {label}
  </button>
);

const GRID = "mx-auto grid max-w-md grid-cols-4 gap-1";

/** + 를 누르면 키보드 자리에 올라오는 시트의 내용. 자리와 움직임은 ChatPage가 맡는다 */
export const ChatSheet = ({
  waiting,
  hasBalanceNews,
  effect,
  onOpen,
  onPickEffect,
}: {
  waiting: number;
  hasBalanceNews: boolean;
  effect: TChatEffect | undefined;
  onOpen: (path: string) => void;
  onPickEffect: (effect: TChatEffect) => void;
}) => (
  <div className="h-full overflow-y-auto overscroll-contain rounded-t-3xl border-t border-line bg-card px-4 pt-5 pb-[calc(env(safe-area-inset-bottom)+1rem)] select-none">
    <div role="group" aria-label="같이 하기" className={GRID}>
      <Item
        label="새 질문"
        onClick={() => onOpen("/decide/new")}
        icon={
          <SheetIcon>
            <path d="M12 4.2c4.7 0 8.4 3 8.4 7s-3.7 7-8.4 7c-.8 0-1.6-.1-2.3-.3L5.8 20l.6-3.3c-1.7-1.3-2.8-3.2-2.8-5.5 0-4 3.7-7 8.4-7Z" />
            <path d="M12 8.3v5.8M9.1 11.2h5.8" />
          </SheetIcon>
        }
      />
      <Item
        label="정하자"
        badge={waiting}
        onClick={() => onOpen("/decide/questions")}
        icon={
          <SheetIcon>
            <path d="M10 6.5h10M10 12h10M10 17.5h10" />
            <path d="m3.8 6.5 1.3 1.3 2.2-2.6M3.8 12l1.3 1.3 2.2-2.6M3.8 17.5l1.3 1.3 2.2-2.6" />
          </SheetIcon>
        }
      />
      <Item
        label="밸런스게임"
        news={hasBalanceNews ? "새 소식이 있어요" : undefined}
        onClick={() => onOpen("/decide/balance")}
        icon={
          <SheetIcon>
            <path d="M12 4v16M8 20h8M4.5 7.5 12 6l7.5 1.5" />
            <path d="M4.5 7.5 2 13.5a2.7 2.7 0 0 0 5 0ZM19.5 7.5 17 13.5a2.7 2.7 0 0 0 5 0Z" />
          </SheetIcon>
        }
      />
    </div>
    <h2 className="mx-auto mt-4 mb-2 max-w-md px-2 text-[0.85rem] text-muted">화면에 띄우는 효과</h2>
    <div className={GRID}>
      {CHAT_EFFECTS.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          aria-pressed={effect === id}
          onClick={() => onPickEffect(id)}
          className="flex flex-col items-center gap-1.5 rounded-2xl py-1 text-[0.85rem] active:opacity-60"
        >
          <span className={cx("flex size-13 items-center justify-center rounded-2xl border bg-paper", effect === id ? "border-ink" : "border-line")}>
            <EffectIcon effect={id} />
          </span>
          {label}
        </button>
      ))}
    </div>
  </div>
);

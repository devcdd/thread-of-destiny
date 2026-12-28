import type { ReactNode } from "react";
import { navigate } from "@/app/router";
import { CHAT_EFFECTS, type TChatEffect } from "@/features/chat/effects/chatEffects";
import { CAN_RECORD_VOICE } from "@/features/diary/voice";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { cx } from "@/shared/ui/ui";
import { EffectIcon, MegaphoneIcon } from "./ChatIcons";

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

const GRID = "mx-auto grid max-w-md grid-cols-4 gap-x-1 gap-y-3";

/** + 를 누르면 입력칸을 덮으며 올라오는 시트 */
export const ChatSheet = ({
  waiting,
  hasBalanceNews,
  effect,
  onPickPhotos,
  onRecord,
  onNotice,
  onPickEffect,
  onClose,
}: {
  waiting: number;
  hasBalanceNews: boolean;
  effect: TChatEffect | undefined;
  onPickPhotos: () => void;
  onRecord: () => void;
  onNotice: () => void;
  onPickEffect: (effect: TChatEffect) => void;
  onClose: () => void;
}) => (
  <BottomSheet label="채팅에서 꺼내기" onClose={onClose}>
    {close => {
      const pick = (act: () => void) => () => {
        close();
        act();
      };
      return (
        <>
          <div role="group" aria-label="보내기와 같이 하기" className={cx(GRID, "pt-1")}>
            <Item
              label="사진"
              onClick={pick(onPickPhotos)}
              icon={
                <SheetIcon>
                  <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
                  <circle cx="8.8" cy="9.6" r="1.6" />
                  <path d="m4 17 4.6-4.2 3.2 2.8 3.4-3.8 5 5" />
                </SheetIcon>
              }
            />
            {CAN_RECORD_VOICE && (
              <Item
                label="음성 메시지"
                onClick={pick(onRecord)}
                icon={
                  <SheetIcon>
                    <rect x="9" y="3" width="6" height="11" rx="3" />
                    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
                  </SheetIcon>
                }
              />
            )}
            <Item
              label="선물하기"
              onClick={pick(() => navigate("/gifts/shop"))}
              icon={
                <SheetIcon>
                  <path d="M4.5 11.5h15V19a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19ZM3.5 7.8h17v3.7h-17ZM12 7.8v12.7" />
                  <path d="M12 7.8C9 7.8 7.2 6.9 7.2 5.3 7.2 4.2 8 3.5 9 3.5c1.7 0 2.6 1.9 3 4.3.4-2.4 1.3-4.3 3-4.3 1 0 1.8.7 1.8 1.8 0 1.6-1.8 2.5-4.8 2.5Z" />
                </SheetIcon>
              }
            />
            <Item label="공지사항" onClick={pick(onNotice)} icon={<MegaphoneIcon className="size-6" />} />
            <Item
              label="새 질문"
              onClick={pick(() => navigate("/decide/new"))}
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
              onClick={pick(() => navigate("/decide/questions"))}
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
              onClick={pick(() => navigate("/decide/balance"))}
              icon={
                <SheetIcon>
                  <path d="M12 4v16M8 20h8M4.5 7.5 12 6l7.5 1.5" />
                  <path d="M4.5 7.5 2 13.5a2.7 2.7 0 0 0 5 0ZM19.5 7.5 17 13.5a2.7 2.7 0 0 0 5 0Z" />
                </SheetIcon>
              }
            />
          </div>
          <h2 className="mx-auto mt-5 mb-2 max-w-md px-2 text-[0.85rem] text-muted">화면에 띄우는 효과</h2>
          <div className={GRID}>
            {CHAT_EFFECTS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={effect === id}
                onClick={pick(() => onPickEffect(id))}
                className="flex flex-col items-center gap-1.5 rounded-2xl py-1 text-[0.85rem] active:opacity-60"
              >
                <span className={cx("flex size-13 items-center justify-center rounded-2xl border bg-paper", effect === id ? "border-ink" : "border-line")}>
                  <EffectIcon effect={id} />
                </span>
                {label}
              </button>
            ))}
          </div>
        </>
      );
    }}
  </BottomSheet>
);

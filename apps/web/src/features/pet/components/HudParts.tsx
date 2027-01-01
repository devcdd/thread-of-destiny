import type { ComponentProps, CSSProperties, ReactNode } from "react";
import { HUD_ZONE } from "@/features/pet/useHudTray";
import { cx } from "@/shared/ui/ui";

type TButtonProps = Omit<ComponentProps<"button">, "type" | "aria-label">;

/**
 * 방과 풍경 위에 뜨는 버튼 한 칸. 이름을 그림과 같은 칸 안에 적어서 글자에 테두리를 두르지 않아도 읽힌다. badge는 모서리에 겹치는 표시다.
 * 돌보기의 오른쪽 줄과 만나기의 아래 줄이 같이 쓴다
 */
export const HudKey = ({ label, name = label, badge, className, children, ...props }: { label: string; /** 화면 낭독기가 읽을 이름 */ name?: string; badge?: ReactNode } & TButtonProps) => (
  <button
    type="button"
    aria-label={name}
    className={cx("game-key pointer-events-auto relative flex size-14 shrink-0 flex-col items-center justify-center rounded-[1.15rem] aria-expanded:[--key:#ffc9a0]", className)}
    {...props}
  >
    {children}
    <span aria-hidden className="text-[0.68rem] leading-[0.95rem] font-bold whitespace-nowrap">
      {label}
    </span>
    {badge}
  </button>
);

/** 방 아래에 붙는 줄. 펼친 판이나 알림은 줄 위에 놓지만, 키보드로는 줄 다음에 닿게 뒤에 둔다. 눕힌 화면에서는 줄 오른쪽에 놓아서 줄이 움직이지 않는다 */
export const Dock = ({ children }: { children: ReactNode }) => (
  <div {...HUD_ZONE} className="pointer-events-none flex flex-col-reverse items-center gap-2 px-3 pt-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] lying:flex-row lying:items-end">
    {children}
  </div>
);

/** 아래 줄의 게이지 세 칸. 상대 캐릭터와 내 캐릭터를 오갈 때 줄과 고리가 그대로이게 두 화면이 같이 쓴다. 칸마다 h-14다 */
export const DockRow = ({ label, children }: { label: string; children: ReactNode }) => (
  <ul aria-label={label} className="game-float game-tile game-lift pointer-events-auto grid w-full max-w-md grid-cols-3 rounded-[1.5rem] p-1 lying:w-[21.5rem] lying:shrink-0">
    {children}
  </ul>
);

/** 아래 줄과 같은 면에 글과 버튼을 한 줄로 놓는 칸 */
export const DockNote = ({ action, className, children }: { action?: ReactNode; className?: string; children: ReactNode }) => (
  <div className={cx("game-float game-tile game-lift pointer-events-auto flex w-full max-w-md items-center gap-2.5 rounded-[1.5rem] py-1.5 pr-2 pl-4", className)}>
    <div className="min-w-0 flex-1 leading-snug wrap-anywhere break-keep">{children}</div>
    {action}
  </div>
);

/** 펼친 것을 담는 판. 버튼 줄과 같은 면이라 어느 화면에서 펼쳐도 모양이 같다 */
export const HudTray = ({ id, label, className, children }: { id: string; label: string; className?: string; children: ReactNode }) => (
  <div id={id} role="group" aria-label={label} {...HUD_ZONE} className={cx("game-float game-tile game-lift pointer-events-auto flex rounded-[1.5rem] p-1.5 max-[359px]:p-1 motion-safe:animate-[gift-open_160ms_ease-out]", className)}>
    {children}
  </div>
);

/** 판 위의 한 칸. note는 이름 밑의 작은 글자다. 이름이 긴 칸이 더 넓게 쓰도록 글자 폭에 맞춰 자리를 나눈다 */
export const HudItem = ({ label, name, icon, note, badge, isDim, className, ...props }: { label: string; name?: string; icon: ReactNode; note?: ReactNode; badge?: ReactNode; isDim?: boolean } & Omit<TButtonProps, "children">) => (
  <button
    type="button"
    aria-label={name}
    className={cx("relative flex min-h-14 min-w-[min(2.75rem,44px)] flex-auto flex-col items-center justify-center rounded-[1.1rem] px-0.5 transition-opacity active:translate-y-0.5 disabled:pointer-events-none disabled:opacity-45 aria-pressed:bg-(--game-accent)/55", className)}
    {...props}
  >
    <span className="relative flex h-9 items-center justify-center">
      <span className={cx("flex h-full items-center", isDim && "opacity-45")}>{icon}</span>
      {badge}
    </span>
    <span className="text-[0.72rem] leading-[1.05rem] font-bold whitespace-nowrap max-[374px]:text-[min(0.66rem,3.5vw)]">{label}</span>
    {note !== undefined && <span className="text-[0.68rem] leading-[0.9rem] whitespace-nowrap text-muted tabular-nums max-[374px]:text-[min(0.62rem,3.3vw)]">{note}</span>}
  </button>
);

/** 남은 수를 알리는 빨간 동그라미 */
export const CountBadge = ({ count, className = "-top-1.5 -right-1.5" }: { count: number; className?: string }) =>
  count > 0 && (
    <span aria-hidden className={cx("absolute z-1 min-w-4.5 rounded-full bg-thread px-1 text-center font-sans text-[11px] leading-[18px] font-semibold text-paper", className)}>
      {count > 9 ? "9+" : count}
    </span>
  );

/** 게이지 고리를 두른 그림과 그 옆의 이름과 값. 고리의 색이 어느 게이지인지 알린다. 글자를 크게 해도 세 칸이 서로 겹치지 않게 크기를 화면 폭으로 묶는다 */
export const GaugeFace = ({ icon, color, value, isLow, isDim, label, note }: { icon: ReactNode; color: string; value: number; /** 바닥나서 눈에 띄게 둔다 */ isLow?: boolean; isDim?: boolean; label: string; note: ReactNode }) => (
  <span className="flex min-w-0 items-center justify-center gap-1.5 max-[359px]:gap-1">
    <span className="relative flex size-[min(3rem,14.2vw)] shrink-0 items-center justify-center max-[359px]:size-[min(2.5rem,13.3vw)]">
      <svg viewBox="0 0 48 48" className="absolute inset-0 size-full -rotate-90" fill="none" aria-hidden>
        <circle cx="24" cy="24" r="20.4" strokeWidth={7} className="stroke-(--game-line-day)" />
        <circle cx="24" cy="24" r="20.4" strokeWidth={4.6} stroke="#efe2d2" />
        {/* 0이어도 색이 조금 보여야 어느 게이지인지 안다. */}
        <circle
          cx="24"
          cy="24"
          r="20.4"
          strokeWidth={4.6}
          pathLength={100}
          strokeDasharray={`${Math.max(4, value)} 100`}
          className="stroke-(--ring) transition-[stroke-dasharray] duration-700"
          style={{ "--ring": isLow ? "var(--color-thread)" : `color-mix(in oklab, ${color} 90%, var(--game-fade))` } as CSSProperties}
        />
      </svg>
      <span className={cx("relative flex h-7 justify-center max-[359px]:h-6", isDim && "opacity-45")}>{icon}</span>
    </span>
    {/* 값의 글자 수가 달라도 고리가 제자리에 있게 폭을 잡아 둔다. */}
    <span className="min-w-[min(2.75rem,13vw)] text-left whitespace-nowrap max-[359px]:min-w-[min(2.4rem,12.8vw)]">
      <span className="block text-[min(0.84rem,4.1vw)] leading-[1.1rem] font-bold max-[359px]:text-[min(0.74rem,3.95vw)]">{label}</span>
      <span className={cx("block text-[min(0.7rem,3.35vw)] leading-[0.95rem] tabular-nums max-[359px]:text-[min(0.64rem,3.41vw)]", isLow ? "font-bold text-thread" : "text-muted")}>{note}</span>
    </span>
  </span>
);

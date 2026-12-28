import type { ReactNode } from "react";
import type { TChatEffect } from "@/features/chat/effects/chatEffects";
import { cx } from "@/shared/ui/ui";

/** 보내기. 오른쪽 위로 날아가는 종이비행기로, 접힌 안쪽 면은 옅게 칠한다 */
export const PaperPlaneIcon = ({ className = "size-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden>
    <path d="M20.9 3.1 2.9 9.6c-.7.3-.7 1.2 0 1.5l6.5 2.7Z" fill="currentColor" />
    <path d="M20.9 3.1 14.4 21.1c-.3.7-1.2.7-1.5 0l-2.7-6.5Z" fill="currentColor" />
    <path d="M9.4 13.8v5.3c0 .6.7.9 1.1.5l2-2.1-2.3-2.9Z" fill="currentColor" opacity={0.5} />
  </svg>
);

export const MegaphoneIcon = ({ className = "size-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
    <path d="M4 10v4a1.2 1.2 0 0 0 1.2 1.2H8l9 4.3V4.5L8 8.8H5.2A1.2 1.2 0 0 0 4 10ZM8 8.8v6.4M8.5 15.2l1 4.8h2.3l-.8-3.6M19.8 9.8a3.2 3.2 0 0 1 0 4.4" />
  </svg>
);

export const SearchIcon = ({ className = "size-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" className={className} aria-hidden>
    <circle cx="10.8" cy="10.8" r="6.3" />
    <path d="m15.5 15.5 4.5 4.5" />
  </svg>
);

export const ReplyIcon = ({ className = "size-4.5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
    <path d="M9.5 6 4 11.5 9.5 17M4.5 11.5H14a6 6 0 0 1 6 6V19" />
  </svg>
);

export const PlusIcon = ({ className = "size-6" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className={className} aria-hidden>
    <path d="M12 5.5v13M5.5 12h13" />
  </svg>
);

const EFFECT_SHAPES: Record<TChatEffect, ReactNode> = {
  fireworks: (
    <>
      <path d="M12 3v3.6M12 17.4V21M3 12h3.6M17.4 12H21M5.6 5.6l2.6 2.6M15.8 15.8l2.6 2.6M18.4 5.6l-2.6 2.6M8.2 15.8l-2.6 2.6" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" />
    </>
  ),
  moon: <path d="M19.8 14.4A8.3 8.3 0 1 1 9.6 4.2a6.6 6.6 0 0 0 10.2 10.2Z" fill="currentColor" fillOpacity={0.2} />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" fill="currentColor" fillOpacity={0.2} />
      <path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6" />
    </>
  ),
  hearts: (
    <path
      d="M12 19.6C6.4 15.6 3.6 12.5 3.6 9.2a4.3 4.3 0 0 1 8.4-1.4 4.3 4.3 0 0 1 8.4 1.4c0 3.3-2.8 6.4-8.4 10.4Z"
      fill="currentColor"
      fillOpacity={0.2}
    />
  ),
};

const EFFECT_COLORS: Record<TChatEffect, string> = {
  fireworks: "text-[#8a63d2] dark:text-[#b79af0]",
  moon: "text-[#5a6fc0] dark:text-[#9db0f5]",
  sun: "text-[#cf7a12] dark:text-[#f5b355]",
  hearts: "text-thread",
};

export const EffectIcon = ({ effect, className = "size-6" }: { effect: TChatEffect; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className={cx(EFFECT_COLORS[effect], className)} aria-hidden>
    {EFFECT_SHAPES[effect]}
  </svg>
);

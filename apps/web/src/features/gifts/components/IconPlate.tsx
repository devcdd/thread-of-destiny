import type { CSSProperties, ReactNode } from "react";
import { useIsRelief } from "@/features/pet/relief";
import { cx } from "@/shared/ui/ui";

/** 아이콘 밑에 까는 둥근 받침. 크기는 className으로 정한다 */
export const IconPlate = ({ color, className, children }: { color: string; className: string; children: ReactNode }) => (
  <span
    className={cx("flex shrink-0 items-center justify-center rounded-full", useIsRelief() ? "game-plate" : "bg-[color-mix(in_srgb,var(--plate)_32%,var(--color-card))]", className)}
    style={{ "--plate": color } as CSSProperties}
  >
    {children}
  </span>
);

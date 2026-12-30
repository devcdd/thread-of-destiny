import { YarnBallIcon } from "@/features/pet/components/PetIcons";
import { cx } from "@/shared/ui/ui";

export const formatNumber = (n: number) => n.toLocaleString("ko-KR");

/** 실타래 아이콘과 개수 */
export const YarnCount = ({ value, className, iconClassName = "size-5" }: { value: number; className?: string; iconClassName?: string }) => (
  <span className={cx("inline-flex items-center gap-0.5 tabular-nums", className)}>
    <YarnBallIcon className={cx("shrink-0", iconClassName)} />
    <span className="sr-only">실타래 </span>
    {formatNumber(value)}
  </span>
);

import { cx, YarnIcon } from "@/shared/ui/ui";

export const formatNumber = (n: number) => n.toLocaleString("ko-KR");

/** 실타래 아이콘과 개수 */
export const YarnCount = ({ value, className, iconClassName = "size-4" }: { value: number; className?: string; iconClassName?: string }) => (
  <span className={cx("inline-flex items-center gap-0.5 tabular-nums", className)}>
    <YarnIcon className={iconClassName} />
    <span className="sr-only">실타래 </span>
    {formatNumber(value)}
  </span>
);

import { cx, PersonDots } from "./ui";

/**
 * 카드마다 PersonDots로 찍은 사람 색이 누구인지 알리는 범례. 화면 읽기 프로그램은 카드마다 누가 했는지 따로 읽어서 범례는 숨긴다
 */
export const AuthorLegend = ({ colors, partnerName, className }: { colors: { mine: string; partner: string }; partnerName: string; className?: string }) => (
  <span aria-hidden className={cx("flex shrink-0 items-center gap-2.5 text-[0.75rem] text-muted", className)}>
    <span className="flex items-center gap-1">
      <PersonDots mine={colors.mine} />나
    </span>
    <span className="flex min-w-0 items-center gap-1">
      <PersonDots partner={colors.partner} />
      <span className="max-w-24 truncate">{partnerName}</span>
    </span>
  </span>
);

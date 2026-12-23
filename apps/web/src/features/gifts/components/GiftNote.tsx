import { cx } from "@/shared/ui/ui";

/** 보낸 사람이 선물에 붙인 한마디. 없으면 그리지 않는다 */
export const GiftNote = ({ note, className }: { note: string | undefined; className?: string }) =>
  note ? <p className={cx("rounded-2xl bg-paper px-4 py-2.5 text-center text-[0.95rem] text-balance break-keep [overflow-wrap:anywhere]", className)}>{note}</p> : null;

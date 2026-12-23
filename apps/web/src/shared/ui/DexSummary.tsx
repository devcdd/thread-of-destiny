import { AuthorLegend } from "./AuthorLegend";

/** 먹도감과 놀도감 위쪽 카드. 추가할수록 덜 채운 것처럼 보이지 않게 막대 없이 개수와 한 줄만 적는다 */
export const DexSummary = ({
  title,
  done,
  total,
  caption,
  colors,
  partnerName,
}: {
  title: string;
  done: number;
  total: number;
  caption: string;
  colors: { mine: string; partner: string };
  partnerName: string;
}) => (
  <section className="mt-2 rounded-3xl border border-line bg-card px-5 py-4">
    <p className="flex items-baseline gap-1.5">
      <span className="font-bold">{title}</span>
      <span className="ml-auto text-[1.4rem] leading-none font-bold tabular-nums">{done}</span>
      <span className="text-muted tabular-nums">/ {total}</span>
    </p>
    <div className="mt-1.5 flex items-end gap-3">
      <p className="min-w-0 flex-1 text-[0.85rem] break-keep text-muted">{caption}</p>
      {total > 0 && <AuthorLegend colors={colors} partnerName={partnerName} className="pb-0.5" />}
    </div>
  </section>
);

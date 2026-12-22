import { cx } from "@/shared/ui/ui";
import { YarnCount } from "./YarnCount";

/** 사기 전에 합계와 남는 실타래를 보여 주는 표의 한 줄. 남는 실타래가 모자라면 빨갛게 쓴다 */
export const PriceRow = ({ label, value, isBold = false }: { label: string; value: number; isBold?: boolean }) => (
  <div className={cx("flex items-center justify-between", isBold ? "font-bold" : value < 0 ? "text-thread" : "text-muted")}>
    <dt>{label}</dt>
    <dd>
      <YarnCount value={value} />
    </dd>
  </div>
);

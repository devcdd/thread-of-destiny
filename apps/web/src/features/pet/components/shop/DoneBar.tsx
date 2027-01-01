import { FloatingBar } from "@/features/pet/components/FloatingBar";
import { Button } from "@/shared/ui/ui";
import { formatNumber } from "./YarnCount";

/** 입히거나 놓은 뒤에 담은 것 막대가 있던 자리에 뜨는 막대. 상점의 방은 작아서, 넓은 방으로 보러 가는 버튼을 둔다 */
export const DoneBar = ({ text, points, onSee }: { text: string; points: number; onSee: () => void }) => (
  <FloatingBar>
    <p role="status" className="min-w-0 flex-1 pl-2 leading-tight break-keep">
      <span className="line-clamp-2 text-[0.95rem] font-bold">{text}</span>
      <span className="block text-[0.8rem] text-muted tabular-nums">남은 실타래 {formatNumber(points)}개</span>
    </p>
    <Button variant="primary" onClick={onSee} className="h-11 shrink-0">
      보러 가기
    </Button>
  </FloatingBar>
);

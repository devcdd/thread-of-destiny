import type { ReactNode } from "react";
import { josa } from "@/shared/lib/josa";
import { Button, Modal, YarnIcon } from "@/shared/ui/ui";
import { itemLabelOf } from "@/features/pet/wardrobe";

/** 잠긴 색을 실타래로 여는 창. id는 색 상품 id이고 hex는 보여 줄 색이다 */
export const UnlockColorModal = ({
  id,
  hex,
  price,
  points,
  earnHint,
  isBusy,
  onUnlock,
  onClose,
}: {
  id: string;
  hex: string;
  price: number;
  points: number;
  /** 실타래가 모자랄 때 버튼 아래에 붙이는 모으는 법 */
  earnHint: ReactNode;
  isBusy: boolean;
  onUnlock: () => void;
  onClose: () => void;
}) => {
  const lacks = price - points;
  return (
    <Modal label="색 열기" title={`${josa(itemLabelOf(id), "을", "를")} 열까요?`} onClose={() => !isBusy && onClose()}>
      <div className="flex items-center gap-3">
        <span className="size-12 shrink-0 rounded-full border-2 border-ink/70" style={{ background: hex }} />
        <p className="text-[0.9rem] break-keep text-muted">한 번 열면 이 칸에서 계속 쓸 수 있어요</p>
      </div>
      <p className="mt-3 flex items-center justify-between rounded-2xl bg-paper px-4 py-3 text-[0.9rem] tabular-nums">
        <span className="text-muted">지금 실타래</span>
        <span className="flex items-center gap-0.5">
          <YarnIcon className="size-4" />
          {points.toLocaleString("ko-KR")}
        </span>
      </p>
      <Button variant="primary" disabled={isBusy || lacks > 0} onClick={onUnlock} className="mt-4 h-12 w-full gap-1">
        {lacks > 0 ? (
          `실타래가 ${lacks.toLocaleString("ko-KR")}개 모자라요`
        ) : isBusy ? (
          "여는 중"
        ) : (
          <>
            <YarnIcon className="size-4" />
            {price.toLocaleString("ko-KR")}로 열기
          </>
        )}
      </Button>
      {lacks > 0 && earnHint}
    </Modal>
  );
};

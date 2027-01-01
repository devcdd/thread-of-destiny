import { useState } from "react";
import { useGifts } from "@/features/gifts/queries";
import { WalletDialog } from "./WalletDialog";

/** 실타래를 어디서 받는지 보여 주는 창 */
export const EarnPointsDialog = (props: { onClose: () => void; onLeave?: () => void; onOpenLevel?: () => void }) => {
  const gifts = useGifts().data;
  return gifts && <WalletDialog gifts={gifts} {...props} />;
};

/** 실타래가 모자랄 때 사는 창에 두는 말. 누르면 실타래 창을 열어 어디서 받는지 보여 준다 */
export const PointsShortage = ({
  lacks,
  onLeave,
  onOpenLevel,
}: {
  /** 모자란 수를 버튼에 이미 적은 창에서는 뺀다 */
  lacks?: number;
  onLeave: () => void;
  onOpenLevel?: () => void;
}) => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)} className="mx-auto block min-h-11 px-2 text-center text-[0.85rem] break-keep text-thread active:opacity-60">
        {lacks !== undefined && (
          <>
            실타래가 <span className="tabular-nums">{lacks.toLocaleString("ko-KR")}</span>개 모자라요.{" "}
          </>
        )}
        <span className="underline underline-offset-2">출석하고 끄적끄적을 남기면 쌓여요</span>
      </button>
      {isOpen && <EarnPointsDialog onClose={() => setIsOpen(false)} onLeave={onLeave} onOpenLevel={onOpenLevel} />}
    </>
  );
};

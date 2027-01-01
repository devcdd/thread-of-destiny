import type { ReactNode } from "react";
import { GiftStage } from "@/features/gifts/components/GiftStage";
import { Button, HeartIcon, Modal } from "@/shared/ui/ui";
import { YarnBallIcon } from "./PetIcons";
import { formatNumber } from "./shop/YarnCount";

interface IYarnReceivedProps {
  points: number;
  /** 무엇을 해서 받았는지 */
  note: string;
  /** 실타래 대신 가운데에 크게 놓을 그림 */
  art?: ReactNode;
  /** note 아래에 더 보여 줄 것 */
  children?: ReactNode;
  onClose: () => void;
}

/** 레벨과 배지의 보상을 받으면 띄우는 팝업. 운영자가 실타래를 보냈을 때 뜨는 팝업(GiftWatcher)과 같은 모양이다 */
export const YarnReceived = ({ points, note, art, children, onClose }: IYarnReceivedProps) => (
  <Modal label="받은 실타래" onClose={onClose}>
    <div className="flex animate-[gift-open_320ms_ease-out] flex-col items-center pt-2 text-center">
      <GiftStage className="my-6 [--rays:16rem]">{art ?? <YarnBallIcon className="size-28 motion-safe:gift-sway" />}</GiftStage>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-[1.05rem] font-bold break-keep">
        <span>실타래 {formatNumber(points)}개를 받았어요</span>
        <HeartIcon filled className="size-5 shrink-0 text-thread" />
      </p>
      <p className="mt-1.5 text-[0.9rem] break-keep text-muted">{note}</p>
      {children}
    </div>
    <div className="mt-6 flex justify-center">
      <Button variant="primary" onClick={onClose}>
        고마워요
      </Button>
    </div>
  </Modal>
);

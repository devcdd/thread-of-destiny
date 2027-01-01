import type { TGarden } from "@/features/pet/meet/useGarden";
import { GardenCard } from "./GardenCard";
import { GardenSheet } from "./GardenSheet";

/** 만나기의 텃밭 시트와, 거둔 것을 알리는 카드. cardClass는 카드가 놓일 자리고, 그 자리에 다른 것이 떠 있는 동안에는 isBusy로 미룬다 */
export const GardenLayer = ({ garden, partnerName, cardClass, isBusy }: { garden: TGarden; partnerName: string; cardClass: string; isBusy: boolean }) => (
  <>
    {garden.harvested && !isBusy && (
      <GardenCard key={garden.harvested.round} garden={garden.harvested} partnerName={partnerName} className={cardClass} onPickSeed={() => garden.open("seeds")} onClose={garden.dismiss} />
    )}
    {garden.view && <GardenSheet view={garden.view} partnerName={partnerName} onView={garden.setView} onWatered={garden.water} onClose={garden.close} />}
  </>
);
